#include "UveBm3dPlugin.h"
#include "Bm3dShader.h"

#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QJsonObject>

namespace uvebm3d {

namespace {
const QString kId = QStringLiteral("org.uveplayer.uvebm3d");
constexpr int kApplyDelayMs = 250;   // sliders: build the shader once the value settles
constexpr int kDefStrength = 8, kDefChroma = 5, kDefQuality = 1;
} // namespace

Bm3dController::Bm3dController(uve::IPlayerHost *host, QObject *parent) : QObject(parent), m_host(host)
{
    m_applyTimer.setSingleShot(true);
    m_applyTimer.setInterval(kApplyDelayMs);
    connect(&m_applyTimer, &QTimer::timeout, this, &Bm3dController::apply);
    const QString lang = host->call(kId, QStringLiteral("app.info")).toMap().value(QStringLiteral("language")).toString();
    if (!lang.isEmpty()) m_language = lang;
    load();
    // Leftovers of an earlier session (the player gets a fresh file name on every change)
    QDir dir(m_host->pluginDataDir(kId));
    for (const QString &f : dir.entryList({QStringLiteral("uvebm3d-*.glsl")}, QDir::Files)) dir.remove(f);
}

QString Bm3dController::text(const QString &de, const QString &en) const
{
    return m_language.startsWith(QLatin1String("de")) ? de : en;
}

void Bm3dController::setLanguage(const QString &code)
{
    if (code.isEmpty() || code == m_language) return;
    m_language = code;
    emit languageChanged();
    if (!m_error) apply();   // status text in the new language
}

void Bm3dController::load()
{
    const QJsonObject s = m_host->loadPluginSettings(kId);
    m_enabled = s.value(QStringLiteral("enabled")).toBool(false);
    m_strength = qBound(1, s.value(QStringLiteral("strength")).toInt(kDefStrength), 50);
    m_chroma = s.value(QStringLiteral("chroma")).toBool(true);
    m_chromaStrength = qBound(1, s.value(QStringLiteral("chromaStrength")).toInt(kDefChroma), 50);
    m_quality = qBound(0, s.value(QStringLiteral("quality")).toInt(kDefQuality), 2);
}

void Bm3dController::save()
{
    QJsonObject s = m_host->loadPluginSettings(kId);
    s.insert(QStringLiteral("enabled"), m_enabled);
    s.insert(QStringLiteral("strength"), m_strength);
    s.insert(QStringLiteral("chroma"), m_chroma);
    s.insert(QStringLiteral("chromaStrength"), m_chromaStrength);
    s.insert(QStringLiteral("quality"), m_quality);
    m_host->savePluginSettings(kId, s);
}

void Bm3dController::changed()
{
    save();
    emit settingsChanged();
    m_applyTimer.start();
}

void Bm3dController::setEnabled(bool on)
{
    if (on == m_enabled) return;
    m_enabled = on;
    if (on) m_error = false;
    save();
    emit settingsChanged();
    apply();   // switching on/off acts immediately
}

void Bm3dController::setStrength(int v)
{
    v = qBound(1, v, 50);
    if (v == m_strength) return;
    m_strength = v;
    changed();
}

void Bm3dController::setChroma(bool on)
{
    if (on == m_chroma) return;
    m_chroma = on;
    changed();
}

void Bm3dController::setChromaStrength(int v)
{
    v = qBound(1, v, 50);
    if (v == m_chromaStrength) return;
    m_chromaStrength = v;
    changed();
}

void Bm3dController::setQuality(int q)
{
    q = qBound(0, q, 2);
    if (q == m_quality) return;
    m_quality = q;
    changed();
}

void Bm3dController::resetDefaults()
{
    m_strength = kDefStrength;
    m_chroma = true;
    m_chromaStrength = kDefChroma;
    m_quality = kDefQuality;
    changed();
}

void Bm3dController::toggle()
{
    setEnabled(!m_enabled);
    m_host->showOsd(m_enabled ? text(QStringLiteral("BM3D-Entrauschen: an"), QStringLiteral("BM3D denoising: on"))
                              : text(QStringLiteral("BM3D-Entrauschen: aus"), QStringLiteral("BM3D denoising: off")), 1500);
}

void Bm3dController::setActive(bool active)
{
    m_active = active;
    if (active) apply();
    else { m_applyTimer.stop(); removeStage(); }
}

void Bm3dController::removeStage()
{
    if (m_stageFile.isEmpty()) return;
    m_host->setShaderStage(kId, QString());
    QFile::remove(m_stageFile);
    m_stageFile.clear();
}

void Bm3dController::setStatus(const QString &s, bool error)
{
    if (s == m_status && error == m_error) return;
    m_status = s;
    m_error = error;
    emit statusChanged();
}

void Bm3dController::apply()
{
    m_applyTimer.stop();
    if (!m_active || !m_enabled) {
        removeStage();
        if (!m_error) setStatus(text(QStringLiteral("Aus"), QStringLiteral("Off")), false);
        return;
    }
    const Bm3dParams p = presetParams(m_quality, m_strength, m_chroma ? m_chromaStrength : 0.0);
    const QString dir = m_host->pluginDataDir(kId);
    QDir().mkpath(dir);
    // mpv caches shaders by path: every change gets a new file name
    const QString file = QDir(dir).filePath(QStringLiteral("uvebm3d-%1.glsl").arg(++m_seq));
    QFile f(file);
    if (!f.open(QIODevice::WriteOnly | QIODevice::Truncate) || f.write(buildBm3dShader(p).toUtf8()) < 0) {
        m_enabled = false;
        emit settingsChanged();
        removeStage();
        setStatus(text(QStringLiteral("Shader-Datei konnte nicht geschrieben werden: %1"),
                       QStringLiteral("Could not write the shader file: %1")).arg(f.errorString()), true);
        return;
    }
    f.close();
    const QString old = m_stageFile;
    m_stageFile = file;
    m_host->setShaderStage(kId, file);
    if (!old.isEmpty() && old != file) QFile::remove(old);
    static const char *names[][2] = {{"Schnell", "Fast"}, {"Ausgewogen", "Balanced"}, {"Hoch", "High"}};
    setStatus(text(QStringLiteral("Aktiv – %1, σ %2%3"), QStringLiteral("Active – %1, σ %2%3"))
                  .arg(text(QString::fromUtf8(names[m_quality][0]), QString::fromUtf8(names[m_quality][1])))
                  .arg(m_strength)
                  .arg(m_chroma ? text(QStringLiteral(", Farbe σ %1"), QStringLiteral(", colour σ %1")).arg(m_chromaStrength)
                                : QString()),
              false);
}

void Bm3dController::shaderFailed(const QString &message)
{
    m_applyTimer.stop();
    removeStage();
    m_enabled = false;
    save();
    emit settingsChanged();
    setStatus(text(QStringLiteral("Shader-Fehler, BM3D ausgeschaltet (benötigt OpenGL 4.3 mit Compute-Shadern): %1"),
                   QStringLiteral("Shader error, BM3D switched off (needs OpenGL 4.3 with compute shaders): %1"))
                  .arg(message.left(300)),
              true);
    m_host->log(kId, QStringLiteral("error"), message);
}

// ---------------------------------------------------------------------------------------------------------------

bool UveBm3dPlugin::initialize(uve::IPlayerHost *host, QString *error)
{
    Q_UNUSED(error);
    m_host = host;
    m_controller = new Bm3dController(host, this);
    return true;
}

void UveBm3dPlugin::activate()
{
    if (m_controller) m_controller->setActive(true);
}

void UveBm3dPlugin::suspend()
{
    if (m_controller) m_controller->setActive(false);
}

void UveBm3dPlugin::deactivate()
{
    if (m_controller) m_controller->setActive(false);
}

void UveBm3dPlugin::onShaderError(const QString &message)
{
    if (m_controller) m_controller->shaderFailed(message);
}

void UveBm3dPlugin::onEvent(const QString &name, const QVariantMap &data)
{
    if (!m_controller) return;
    if (name == QLatin1String("action.triggered")) {
        if (data.value(QStringLiteral("id")).toString() == QLatin1String("toggle")) m_controller->toggle();
    } else if (name == QLatin1String("language.changed")) {
        m_controller->setLanguage(data.value(QStringLiteral("code")).toString());
    }
}

} // namespace uvebm3d

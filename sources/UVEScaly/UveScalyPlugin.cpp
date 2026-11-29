#include "UveScalyPlugin.h"

#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QJsonObject>
#include <iterator>

#ifdef Q_OS_WIN
#include <windows.h>
#else
#include <dlfcn.h>
#endif

namespace uvescaly {

namespace {

const QString kId = QStringLiteral("org.uveplayer.uvescaly");
constexpr int kApplyDelayMs = 200;     // sliders: write the shader once the value settles
constexpr int kGovernorMs = 2000;      // WebScaly's 2-second load windows
constexpr double kDropLimit = 0.10;    // more than 10 % of the frames dropped = overloaded window

// Folder of this module (shaders/ lies next to it in the plugin folder, on every system)
QString moduleDir()
{
#ifdef Q_OS_WIN
    HMODULE module = nullptr;
    if (GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                           reinterpret_cast<LPCWSTR>(&moduleDir), &module)) {
        wchar_t path[MAX_PATH * 4];
        const DWORD n = GetModuleFileNameW(module, path, DWORD(std::size(path)));
        if (n > 0) return QFileInfo(QString::fromWCharArray(path, int(n))).absolutePath();
    }
#else
    Dl_info info;
    if (dladdr(reinterpret_cast<void *>(&moduleDir), &info) && info.dli_fname)
        return QFileInfo(QString::fromLocal8Bit(info.dli_fname)).absolutePath();
#endif
    return {};
}

double num(const QJsonObject &o, const char *key, double def) { return o.value(QLatin1String(key)).toDouble(def); }

} // namespace

ScalyController::ScalyController(uve::IPlayerHost *host, const QString &shaderDir, QObject *parent)
    : QObject(parent), m_host(host), m_shaderDir(shaderDir)
{
    m_applyTimer.setSingleShot(true);
    m_applyTimer.setInterval(kApplyDelayMs);
    connect(&m_applyTimer, &QTimer::timeout, this, &ScalyController::apply);
    m_heightTimer.setInterval(400);
    connect(&m_heightTimer, &QTimer::timeout, this, &ScalyController::pollHeight);
    m_governor.setInterval(kGovernorMs);
    connect(&m_governor, &QTimer::timeout, this, &ScalyController::governorTick);
    const QString lang = host->call(kId, QStringLiteral("app.info")).toMap().value(QStringLiteral("language")).toString();
    if (!lang.isEmpty()) m_language = lang;
    load();
    QDir dir(m_host->pluginDataDir(kId));
    for (const QString &f : dir.entryList({QStringLiteral("uvescaly-*.glsl")}, QDir::Files)) dir.remove(f);
}

QString ScalyController::text(const QString &de, const QString &en) const
{
    return m_language.startsWith(QLatin1String("de")) ? de : en;
}

void ScalyController::setLanguage(const QString &code)
{
    if (code.isEmpty() || code == m_language) return;
    m_language = code;
    emit languageChanged();
    if (!m_error) { m_stageKey.clear(); apply(); }
}

QString ScalyController::engineName(Engine e) const
{
    switch (e) {
    case Engine::Anime4K: return QStringLiteral("Anime4K");
    case Engine::Fsrcnnx: return QStringLiteral("FSRCNNX");
    case Engine::Spatial: break;
    }
    return text(QStringLiteral("Räumliche Details"), QStringLiteral("Spatial Detail"));
}

QVariantList ScalyController::presets() const
{
    QVariantList out;
    for (const Preset &p : builtinPresets())
        out << QVariantMap{{QStringLiteral("id"), QString::fromLatin1(p.id)},
                           {QStringLiteral("name"), text(QString::fromUtf8(p.nameDe), QString::fromUtf8(p.nameEn))}};
    return out;
}

void ScalyController::load()
{
    const QJsonObject o = m_host->loadPluginSettings(kId);
    const ScalySettings d;
    m_enabled = o.value(QStringLiteral("enabled")).toBool(false);
    m_s.engine = Engine(o.value(QStringLiteral("engine")).toInt(int(d.engine)));
    m_s.quality = Quality(o.value(QStringLiteral("quality")).toInt(int(d.quality)));
    m_s.strength = num(o, "strength", d.strength);
    m_s.denoise = num(o, "denoise", d.denoise);
    m_s.deband = num(o, "deband", d.deband);
    m_s.vibrance = num(o, "vibrance", d.vibrance);
    m_s.contrast = num(o, "contrast", d.contrast);
    m_s.brightness = num(o, "brightness", d.brightness);
    m_s.comparison = false;   // like WebScaly: the comparison is a viewing tool, not a saved picture setting
    m_s.split = num(o, "split", d.split);
    m_s = normalized(m_s);
    const int skip = o.value(QStringLiteral("skipAbove")).toInt(0);
    m_skipAbove = (skip == 720 || skip == 1080 || skip == 1440) ? skip : 0;
    m_adaptive = o.value(QStringLiteral("adaptive")).toBool(true);
}

void ScalyController::save()
{
    QJsonObject o = m_host->loadPluginSettings(kId);
    o.insert(QStringLiteral("enabled"), m_enabled);
    o.insert(QStringLiteral("engine"), int(m_s.engine));
    o.insert(QStringLiteral("quality"), int(m_s.quality));
    o.insert(QStringLiteral("strength"), m_s.strength);
    o.insert(QStringLiteral("denoise"), m_s.denoise);
    o.insert(QStringLiteral("deband"), m_s.deband);
    o.insert(QStringLiteral("vibrance"), m_s.vibrance);
    o.insert(QStringLiteral("contrast"), m_s.contrast);
    o.insert(QStringLiteral("brightness"), m_s.brightness);
    o.insert(QStringLiteral("split"), m_s.split);
    o.insert(QStringLiteral("skipAbove"), m_skipAbove);
    o.insert(QStringLiteral("adaptive"), m_adaptive);
    m_host->savePluginSettings(kId, o);
}

void ScalyController::changed(bool immediate)
{
    m_s = normalized(m_s);
    save();
    emit settingsChanged();
    if (immediate) apply();
    else m_applyTimer.start();
}

void ScalyController::setEnabled(bool on)
{
    if (on == m_enabled) return;
    m_enabled = on;
    if (on) m_error = false;
    changed(true);
}

// Choosing an engine or quality by hand resets the adaptive level (as WebScaly does on a new plan)
void ScalyController::setEngine(int e)
{
    if (e == int(m_s.engine) || e < 0 || e > 2) return;
    m_s.engine = Engine(e);
    m_level = 0; m_strikes = 0;
    changed(true);
}

void ScalyController::setQuality(int q)
{
    if (q == int(m_s.quality) || q < 0 || q > 2) return;
    m_s.quality = Quality(q);
    m_level = 0; m_strikes = 0;
    changed(true);
}

#define SCALY_SETTER(Name, member)                                    \
    void ScalyController::Name(double v)                              \
    {                                                                 \
        if (qAbs(v - m_s.member) < 1e-4) return;                      \
        m_s.member = v;                                               \
        changed();                                                    \
    }
SCALY_SETTER(setStrength, strength)
SCALY_SETTER(setDenoise, denoise)
SCALY_SETTER(setDeband, deband)
SCALY_SETTER(setVibrance, vibrance)
SCALY_SETTER(setContrast, contrast)
SCALY_SETTER(setBrightness, brightness)
SCALY_SETTER(setSplit, split)
#undef SCALY_SETTER

void ScalyController::setComparison(bool on)
{
    if (on == m_s.comparison) return;
    m_s.comparison = on;
    changed(true);
}

void ScalyController::setSkipAbove(int v)
{
    if (v != 720 && v != 1080 && v != 1440) v = 0;
    if (v == m_skipAbove) return;
    m_skipAbove = v;
    changed(true);
}

void ScalyController::setAdaptive(bool on)
{
    if (on == m_adaptive) return;
    m_adaptive = on;
    m_level = 0; m_strikes = 0;
    changed(true);
}

void ScalyController::applyPreset(const QString &id)
{
    for (const Preset &p : builtinPresets()) {
        if (id != QLatin1String(p.id)) continue;
        const bool cmp = m_s.comparison;
        const double split = m_s.split;
        m_s = p.picture;
        m_s.comparison = cmp;
        m_s.split = split;
        m_level = 0; m_strikes = 0;
        changed(true);
        m_host->showOsd(text(QStringLiteral("Bildprofil: %1"), QStringLiteral("Picture preset: %1"))
                            .arg(text(QString::fromUtf8(p.nameDe), QString::fromUtf8(p.nameEn))), 1500);
        return;
    }
}

void ScalyController::resetDefaults()
{
    const bool cmp = m_s.comparison;
    m_s = ScalySettings();
    m_s.comparison = cmp;
    m_skipAbove = 0;
    m_adaptive = true;
    m_level = 0; m_strikes = 0;
    changed(true);
}

void ScalyController::toggle()
{
    setEnabled(!m_enabled);
    m_host->showOsd(m_enabled ? text(QStringLiteral("UVEScaly: an"), QStringLiteral("UVEScaly: on"))
                              : text(QStringLiteral("UVEScaly: aus"), QStringLiteral("UVEScaly: off")), 1500);
}

void ScalyController::toggleComparison()
{
    if (!m_enabled) setEnabled(true);
    setComparison(!m_s.comparison);
    m_host->showOsd(m_s.comparison ? text(QStringLiteral("Vergleich: links Original"), QStringLiteral("Comparison: original on the left"))
                                   : text(QStringLiteral("Vergleich aus"), QStringLiteral("Comparison off")), 1500);
}

void ScalyController::cycleEngine()
{
    if (!m_enabled) setEnabled(true);
    setEngine((int(m_s.engine) + 1) % 3);
    m_host->showOsd(text(QStringLiteral("UVEScaly: %1"), QStringLiteral("UVEScaly: %1")).arg(engineName(m_s.engine)), 1500);
}

void ScalyController::setActive(bool active)
{
    m_active = active;
    if (active) {
        apply();
    } else {
        m_applyTimer.stop();
        m_governor.stop();
        removeStage();
    }
}

QVariant ScalyController::mpvGet(const char *name) const
{
    QString err;
    return m_host->call(kId, QStringLiteral("mpv.get"), {{QStringLiteral("name"), QString::fromLatin1(name)}}, &err);
}

void ScalyController::mediaLoaded()
{
    m_height = 0;
    m_heightTries = 0;
    m_level = 0; m_strikes = 0; m_cooldown = 1; m_lastDropped = -1;
    m_heightTimer.start();
    pollHeight();
}

void ScalyController::mediaEnded()
{
    m_heightTimer.stop();
}

// Video height and colour levels are known once the first frame is decoded ("skip above", comparison with FSRCNNX)
void ScalyController::pollHeight()
{
    const int h = mpvGet("video-params/h").toInt();
    if (h > 0 || ++m_heightTries > 25) {
        m_heightTimer.stop();
        const bool full = mpvGet("video-params/colorlevels").toString() == QLatin1String("full");
        if (h != m_height || full != m_fullRange) {
            m_height = h;
            m_fullRange = full;
            apply();
        }
    }
}

// WebScaly's governor: two overloaded 2-second windows in a row raise the level by one, a cooldown window follows
// every change. Levels only rise until the medium or the engine changes, so settings do not oscillate.
void ScalyController::governorTick()
{
    if (!m_active || !m_enabled || !m_adaptive) return;
    if (mpvGet("pause").toBool()) return;
    const QVariant dv = mpvGet("frame-drop-count");
    if (!dv.isValid()) return;
    const double dropped = dv.toDouble();
    double fps = mpvGet("estimated-vf-fps").toDouble();
    if (fps <= 0) fps = mpvGet("container-fps").toDouble();
    if (fps <= 0) fps = 30;
    const double last = m_lastDropped;
    m_lastDropped = dropped;
    if (last < 0 || dropped < last) return;
    if (m_cooldown > 0) { --m_cooldown; return; }
    const double share = (dropped - last) / (fps * kGovernorMs / 1000.0);
    if (share > kDropLimit) {
        if (++m_strikes >= 2) {
            QString note;
            const ScalySettings before = effective(&note);
            ++m_level;
            const ScalySettings after = effective(&note);
            if (after.engine == before.engine && after.quality == before.quality) { --m_level; return; }   // nothing lighter
            m_strikes = 0;
            m_cooldown = 1;
            apply();
            m_host->showOsd(text(QStringLiteral("UVEScaly entlastet: %1"), QStringLiteral("UVEScaly lighter: %1")).arg(note), 2000);
        }
    } else {
        m_strikes = 0;
    }
}

// Saved settings minus the adaptive steps: 1. lighter quality (as often as possible), 2. Spatial Detail
ScalySettings ScalyController::effective(QString *note) const
{
    ScalySettings s = m_s;
    QStringList notes;
    int applied = 0;
    while (applied < m_level && s.quality != Quality::Fast) {
        s.quality = Quality(int(s.quality) - 1);
        ++applied;
        notes = {text(QStringLiteral("Qualität %1"), QStringLiteral("quality %1"))
                     .arg(s.quality == Quality::Fast ? text(QStringLiteral("schnell"), QStringLiteral("fast"))
                                                     : text(QStringLiteral("ausgewogen"), QStringLiteral("balanced")))};
    }
    if (applied < m_level && s.engine != Engine::Spatial) {
        s.engine = Engine::Spatial;
        ++applied;
        notes = {engineName(Engine::Spatial)};
    }
    if (note) *note = notes.join(QStringLiteral(", "));
    return s;
}

void ScalyController::removeStage()
{
    if (!m_stageKey.isEmpty()) m_host->setShaderStage(kId, QString());
    for (const QString &f : std::as_const(m_generated)) QFile::remove(f);
    m_generated.clear();
    m_stageKey.clear();
}

void ScalyController::setStatus(const QString &s, bool error)
{
    if (s == m_status && error == m_error) return;
    m_status = s;
    m_error = error;
    emit statusChanged();
}

void ScalyController::apply()
{
    m_applyTimer.stop();
    if (!m_active || !m_enabled) {
        m_governor.stop();
        removeStage();
        if (!m_error) setStatus(text(QStringLiteral("Aus"), QStringLiteral("Off")), false);
        return;
    }
    if (m_skipAbove > 0 && m_height >= m_skipAbove) {
        m_governor.stop();
        removeStage();
        setStatus(text(QStringLiteral("Pausiert: Video hat %1p (Grenze %2p)"), QStringLiteral("Paused: video is %1p (limit %2p)"))
                      .arg(m_height).arg(m_skipAbove), false);
        return;
    }
    QString note;
    ScalySettings s = effective(&note);

    // Engine files from the plugin folder; missing files fall back to Spatial Detail
    QStringList engine;
    QString missing;
    for (const QString &f : engineFiles(s.engine, s.quality)) {
        const QString path = QDir(m_shaderDir).filePath(f);
        if (!QFileInfo::exists(path)) missing = f;
        engine << QDir::toNativeSeparators(path);
    }
    if (!missing.isEmpty()) {
        engine.clear();
        s.engine = Engine::Spatial;
    }

    const bool lumaEngine = s.engine == Engine::Fsrcnnx && !engine.isEmpty();
    const QString pre = (s.comparison ? originalPass(lumaEngine, m_fullRange) + QLatin1Char('\n') : QString()) + prefilterPass(s);
    const QString post = presentPass(s);
    const QString key = pre + QLatin1Char('\x1f') + engine.join(QLatin1Char('|')) + QLatin1Char('\x1f') + post;
    if (key != m_stageKey) {
        const QString dir = m_host->pluginDataDir(kId);
        QDir().mkpath(dir);
        QStringList files, generated;
        bool ok = true;
        // mpv caches shaders by path: generated passes get a new file name on every change
        auto write = [&](const QString &content) {
            const QString file = QDir(dir).filePath(QStringLiteral("uvescaly-%1.glsl").arg(++m_seq));
            QFile f(file);
            ok = ok && f.open(QIODevice::WriteOnly | QIODevice::Truncate) && f.write(content.toUtf8()) >= 0;
            generated << file;
            return QDir::toNativeSeparators(file);
        };
        if (!pre.isEmpty()) files << write(pre);
        files << engine;
        if (!post.isEmpty()) files << write(post);
        if (!ok) {
            for (const QString &f : std::as_const(generated)) QFile::remove(f);
            m_enabled = false;
            save();
            emit settingsChanged();
            removeStage();
            setStatus(text(QStringLiteral("Shader-Datei konnte nicht geschrieben werden (%1)"),
                           QStringLiteral("Could not write the shader file (%1)")).arg(dir), true);
            return;
        }
        const QStringList old = m_generated;
        m_generated = generated;
        m_stageKey = key;
        m_host->setShaderStage(kId, files.join(QLatin1Char('\n')));   // empty list = no stage
        for (const QString &f : old) QFile::remove(f);
    }
    if (m_adaptive) { if (!m_governor.isActive()) m_governor.start(); }
    else m_governor.stop();

    static const char *q[][2] = {{"schnell", "fast"}, {"ausgewogen", "balanced"}, {"hoch", "high"}};
    QString st = text(QStringLiteral("Aktiv – %1"), QStringLiteral("Active – %1")).arg(engineName(s.engine));
    if (s.engine == Engine::Anime4K) st += QStringLiteral(", ") + text(QString::fromUtf8(q[int(s.quality)][0]), QString::fromUtf8(q[int(s.quality)][1]));
    if (!note.isEmpty()) st += text(QStringLiteral(" · Adaptiv: %1"), QStringLiteral(" · Adaptive: %1")).arg(note);
    if (!missing.isEmpty())
        st += text(QStringLiteral(" · Shader %1 fehlt im Plugin-Ordner"), QStringLiteral(" · shader %1 missing in the plugin folder")).arg(missing);
    setStatus(st, !missing.isEmpty());
}

void ScalyController::shaderFailed(const QString &message)
{
    m_applyTimer.stop();
    m_governor.stop();
    removeStage();
    m_enabled = false;
    save();
    emit settingsChanged();
    setStatus(text(QStringLiteral("Shader-Fehler, UVEScaly ausgeschaltet: %1"), QStringLiteral("Shader error, UVEScaly switched off: %1"))
                  .arg(message.left(300)),
              true);
    m_host->log(kId, QStringLiteral("error"), message);
}

// ---------------------------------------------------------------------------------------------------------------

bool UveScalyPlugin::initialize(uve::IPlayerHost *host, QString *error)
{
    Q_UNUSED(error);
    m_controller = new ScalyController(host, QDir(moduleDir()).filePath(QStringLiteral("shaders")), this);
    return true;
}

void UveScalyPlugin::activate() { if (m_controller) m_controller->setActive(true); }
void UveScalyPlugin::suspend() { if (m_controller) m_controller->setActive(false); }
void UveScalyPlugin::deactivate() { if (m_controller) m_controller->setActive(false); }

void UveScalyPlugin::onShaderError(const QString &message)
{
    if (m_controller) m_controller->shaderFailed(message);
}

void UveScalyPlugin::onEvent(const QString &name, const QVariantMap &data)
{
    if (!m_controller) return;
    if (name == QLatin1String("action.triggered")) {
        const QString id = data.value(QStringLiteral("id")).toString();
        if (id == QLatin1String("toggle")) m_controller->toggle();
        else if (id == QLatin1String("compare")) m_controller->toggleComparison();
        else if (id == QLatin1String("engine")) m_controller->cycleEngine();
        else if (id.startsWith(QLatin1String("preset-"))) m_controller->applyPreset(id.mid(7));
    } else if (name == QLatin1String("media.loaded")) {
        m_controller->mediaLoaded();
    } else if (name == QLatin1String("media.ended") || name == QLatin1String("player.stopped")) {
        m_controller->mediaEnded();
    } else if (name == QLatin1String("language.changed")) {
        m_controller->setLanguage(data.value(QStringLiteral("code")).toString());
    }
}

} // namespace uvescaly

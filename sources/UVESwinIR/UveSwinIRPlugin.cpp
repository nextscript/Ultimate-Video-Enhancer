#include "UveSwinIRPlugin.h"

#include <QClipboard>
#include <QDateTime>
#include <QDesktopServices>
#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QGuiApplication>
#include <QImageReader>
#include <QJsonObject>
#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QRegularExpression>
#include <QStandardPaths>
#include <QUrl>
#include <iterator>

#ifdef Q_OS_WIN
#include <windows.h>
#else
#include <dlfcn.h>
#endif

namespace uveswinir {

namespace {

const QString kId = QStringLiteral("org.uveplayer.uveswinir");

// parts > 0: not in the package (GitHub's web upload takes at most 25 MB per file), downloaded on first use in `parts`
// pieces <file>.001, .002 … from the download address, joined and checked against sha256
struct ModelSpec
{
    const char *file; int scale; double maxInputPixels; const char *de; const char *en;
    int parts; qint64 size; const char *sha256;
};
// Input limits keep the result and the working memory reasonable (larger inputs are scaled down first)
const ModelSpec kModels[] = {
    {"swinir-real-x2.onnx", 2, 1920.0 * 1088, "Real-World ×2 (Videobilder, Kompression, Rauschen)", "Real-world ×2 (video frames, compression, noise)",
     2, 28598097, "eea483a5001493777daa7a24ac8ed0dd0c8004bc285d28114abc4eb5cd8b59b1"},
    {"swinir-real-x4.onnx", 4, 1280.0 * 720, "Real-World ×4 (kleine, stark komprimierte Bilder)", "Real-world ×4 (small, heavily compressed pictures)",
     2, 28672830, "10e7d3ae99d0762758db4aca654f0f4bb6b6a6bc6226f9716bc78cd795bcd77c"},
    {"swinir-light-x2.onnx", 2, 1920.0 * 1088, "Klassisch leicht ×2 (schnell, saubere Quellen)", "Classic lightweight ×2 (fast, clean sources)",
     0, 0, nullptr},
};
const QString kDefaultDownloadBase =
    QStringLiteral("https://raw.githubusercontent.com/nextscript/Ultimate-Video-Enhancer/uve-player-plugins/assets/UVESwinIR/");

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

QString defaultSaveDir()
{
    return QDir(QStandardPaths::writableLocation(QStandardPaths::PicturesLocation)).filePath(QStringLiteral("UVE Player SwinIR"));
}

} // namespace

SwinIRController::SwinIRController(uve::IPlayerHost *host, const QString &pluginDir, QObject *parent)
    : QObject(parent), m_host(host), m_pluginDir(pluginDir), m_engine(std::make_unique<SwinIREngine>())
{
    const QString lang = host->call(kId, QStringLiteral("app.info")).toMap().value(QStringLiteral("language")).toString();
    if (!lang.isEmpty()) m_language = lang;
    load();
    QDir data(m_host->pluginDataDir(kId));
    for (const QString &f : data.entryList({QStringLiteral("view-*.png"), QStringLiteral("rt-*.glsl")}, QDir::Files)) data.remove(f);
    m_status = text(QStringLiteral("Bereit. Strg+Alt+I verbessert das aktuelle Videobild."),
                    QStringLiteral("Ready. Ctrl+Alt+I enhances the current video frame."));
}

SwinIRController::~SwinIRController() { shutdown(); }

void SwinIRController::shutdown()
{
    m_cancel = true;
    if (m_dlReply) {
        m_dlReply->disconnect(this);
        m_dlReply->abort();
    }
    if (m_job) {
        m_job->wait();
        delete m_job;
        m_job = nullptr;
    }
}

QString SwinIRController::text(const QString &de, const QString &en) const
{
    return m_language.startsWith(QLatin1String("de")) ? de : en;
}

QStringList SwinIRController::modelNames() const
{
    QStringList out;
    for (const ModelSpec &m : kModels) out << text(QString::fromUtf8(m.de), QString::fromUtf8(m.en));
    return out;
}

void SwinIRController::setLanguage(const QString &code)
{
    if (code.isEmpty() || code == m_language) return;
    m_language = code;
    emit languageChanged();
}

void SwinIRController::load()
{
    const QJsonObject o = m_host->loadPluginSettings(kId);
    m_model = qBound(0, o.value(QStringLiteral("model")).toInt(0), int(std::size(kModels)) - 1);
    m_useGpu = o.value(QStringLiteral("useGpu")).toBool(true);
    m_autoPause = o.value(QStringLiteral("autoPause")).toBool(true);
    m_saveDir = o.value(QStringLiteral("saveDir")).toString();
    if (m_saveDir.isEmpty()) m_saveDir = defaultSaveDir();
    m_realtime = o.value(QStringLiteral("realtime")).toBool(false);
    m_rtQuality = qBound(0, o.value(QStringLiteral("realtimeQuality")).toInt(0), 1);
    m_rtAlways = o.value(QStringLiteral("realtimeAlways")).toBool(false);
    // Address of the model parts (settings.json only); default: the plugin branch of the player repository
    m_downloadBase = o.value(QStringLiteral("downloadBase")).toString().trimmed();
    if (m_downloadBase.isEmpty()) m_downloadBase = kDefaultDownloadBase;
}

void SwinIRController::save()
{
    QJsonObject o = m_host->loadPluginSettings(kId);
    o.insert(QStringLiteral("model"), m_model);
    o.insert(QStringLiteral("useGpu"), m_useGpu);
    o.insert(QStringLiteral("autoPause"), m_autoPause);
    o.insert(QStringLiteral("saveDir"), m_saveDir == defaultSaveDir() ? QString() : m_saveDir);
    o.insert(QStringLiteral("realtime"), m_realtime);
    o.insert(QStringLiteral("realtimeQuality"), m_rtQuality);
    o.insert(QStringLiteral("realtimeAlways"), m_rtAlways);
    m_host->savePluginSettings(kId, o);
}

// ---- real-time mode ---------------------------------------------------------------------------------------------

void SwinIRController::setRealtime(bool on)
{
    if (on == m_realtime) return;
    m_realtime = on;
    if (on) m_rtError = false;
    save();
    emit settingsChanged();
    applyRealtime();
}

void SwinIRController::setRealtimeQuality(int q)
{
    q = qBound(0, q, 1);
    if (q == m_rtQuality) return;
    m_rtQuality = q;
    save();
    emit settingsChanged();
    applyRealtime();
}

void SwinIRController::setRealtimeAlways(bool on)
{
    if (on == m_rtAlways) return;
    m_rtAlways = on;
    save();
    emit settingsChanged();
    applyRealtime();
}

void SwinIRController::toggleRealtime()
{
    setRealtime(!m_realtime);
    m_host->showOsd(m_realtime ? text(QStringLiteral("SwinIR-Echtzeit: an"), QStringLiteral("SwinIR real time: on"))
                               : text(QStringLiteral("SwinIR-Echtzeit: aus"), QStringLiteral("SwinIR real time: off")), 1500);
}

void SwinIRController::setActive(bool active)
{
    m_active = active;
    applyRealtime();
}

void SwinIRController::setRealtimeStatus(const QString &s, bool error)
{
    m_rtStatus = s;
    m_rtError = error;
    emit realtimeStatusChanged();
}

void SwinIRController::applyRealtime()
{
    auto removeStage = [this] {
        if (!m_rtStage.isEmpty()) m_host->setShaderStage(kId, QString());
        m_rtStage.clear();
        if (!m_rtGenerated.isEmpty()) QFile::remove(m_rtGenerated);
        m_rtGenerated.clear();
    };
    if (!m_active || !m_realtime) {
        removeStage();
        if (!m_rtError) setRealtimeStatus(text(QStringLiteral("Aus"), QStringLiteral("Off")), false);
        return;
    }
    const QString src = QDir(m_pluginDir).filePath(m_rtQuality == 1 ? QStringLiteral("shaders/swinir-rt-quality.glsl")
                                                                     : QStringLiteral("shaders/swinir-rt-fast.glsl"));
    QFile in(src);
    if (!in.open(QIODevice::ReadOnly)) {
        removeStage();
        setRealtimeStatus(text(QStringLiteral("Shader fehlt im Plugin-Ordner: %1"), QStringLiteral("Shader missing in the plugin folder: %1")).arg(src), true);
        return;
    }
    QString file = src;
    QString generated;
    if (m_rtAlways) {
        // Without the "only when enlarged by more than 1.2" condition; mpv caches by path → new name each time
        QString glsl = QString::fromUtf8(in.readAll());
        glsl.remove(QRegularExpression(QStringLiteral("^//!WHEN [^\\n]*\\n"), QRegularExpression::MultilineOption));
        const QString dir = m_host->pluginDataDir(kId);
        QDir().mkpath(dir);
        generated = QDir(dir).filePath(QStringLiteral("rt-%1.glsl").arg(++m_rtSeq));
        QFile out(generated);
        if (!out.open(QIODevice::WriteOnly) || out.write(glsl.toUtf8()) < 0) {
            removeStage();
            setRealtimeStatus(text(QStringLiteral("Shader-Datei konnte nicht geschrieben werden: %1"),
                                   QStringLiteral("Could not write the shader file: %1")).arg(generated), true);
            return;
        }
        file = generated;
    }
    const QString native = QDir::toNativeSeparators(file);
    if (native != m_rtStage) {
        const QString old = m_rtGenerated;
        m_host->setShaderStage(kId, native);
        m_rtStage = native;
        m_rtGenerated = generated;
        if (!old.isEmpty() && old != generated) QFile::remove(old);
    }
    setRealtimeStatus(text(QStringLiteral("Aktiv – %1%2"), QStringLiteral("Active – %1%2"))
                          .arg(m_rtQuality == 1 ? text(QStringLiteral("Qualität"), QStringLiteral("quality"))
                                                : text(QStringLiteral("schnell"), QStringLiteral("fast")))
                          .arg(m_rtAlways ? text(QStringLiteral(", auch ohne Vergrößerung"), QStringLiteral(", also without enlarging"))
                                          : text(QStringLiteral(", wenn das Video vergrößert angezeigt wird"), QStringLiteral(", when the video is shown enlarged"))),
                      false);
}

void SwinIRController::shaderFailed(const QString &message)
{
    m_realtime = false;
    save();
    emit settingsChanged();
    if (!m_rtStage.isEmpty()) m_host->setShaderStage(kId, QString());
    m_rtStage.clear();
    if (!m_rtGenerated.isEmpty()) QFile::remove(m_rtGenerated);
    m_rtGenerated.clear();
    setRealtimeStatus(text(QStringLiteral("Shader-Fehler, Echtzeit ausgeschaltet: %1"), QStringLiteral("Shader error, real time switched off: %1"))
                          .arg(message.left(300)), true);
    m_host->log(kId, QStringLiteral("error"), message);
}

void SwinIRController::setModel(int m)
{
    m = qBound(0, m, int(std::size(kModels)) - 1);
    if (m == m_model) return;
    m_model = m;
    save();
    emit settingsChanged();
}

void SwinIRController::setUseGpu(bool on)
{
    if (on == m_useGpu) return;
    m_useGpu = on;
    save();
    emit settingsChanged();
}

void SwinIRController::setAutoPause(bool on)
{
    if (on == m_autoPause) return;
    m_autoPause = on;
    save();
    emit settingsChanged();
}

void SwinIRController::setSaveDir(const QString &dir)
{
    const QString d = dir.trimmed().isEmpty() ? defaultSaveDir() : QDir::cleanPath(dir.trimmed());
    if (d == m_saveDir) return;
    m_saveDir = d;
    save();
    emit settingsChanged();
}

void SwinIRController::setSaveDirUrl(const QUrl &url)
{
    if (url.isLocalFile()) setSaveDir(url.toLocalFile());
}

void SwinIRController::setStatus(const QString &s, bool error)
{
    m_status = s;
    m_error = error;
    emit stateChanged();
}

// In the package (models/) or downloaded into the plugin's data folder (kept across plugin updates)
QString SwinIRController::modelFile(int m) const
{
    const QString name = QString::fromLatin1(kModels[m].file);
    const QString bundled = QDir(m_pluginDir).filePath(QStringLiteral("models/") + name);
    if (QFileInfo::exists(bundled)) return bundled;
    return QDir(m_host->pluginDataDir(kId)).filePath(QStringLiteral("models/") + name);
}

bool SwinIRController::modelInstalled() const
{
    return QFileInfo::exists(modelFile(m_model));
}

QString SwinIRController::modelDownloadSize() const
{
    const ModelSpec &spec = kModels[m_model];
    return spec.parts > 0 ? QStringLiteral("%1 MB").arg(spec.size / 1e6, 0, 'f', 1) : QString();
}

void SwinIRController::downloadModel()
{
    if (m_busy || modelInstalled() || kModels[m_model].parts <= 0) return;
    startDownload(m_model);
}

void SwinIRController::startDownload(int m)
{
    const ModelSpec &spec = kModels[m];
    if (!m_net) m_net = new QNetworkAccessManager(this);
    const QString dir = QDir(m_host->pluginDataDir(kId)).filePath(QStringLiteral("models"));
    QDir().mkpath(dir);
    m_dlModel = m;
    m_dlPart = 0;
    m_dlReceived = 0;
    m_dlHash = std::make_unique<QCryptographicHash>(QCryptographicHash::Sha256);
    m_dlFile = std::make_unique<QFile>(QDir(dir).filePath(QString::fromLatin1(spec.file) + QStringLiteral(".download")));
    if (!m_dlFile->open(QIODevice::WriteOnly | QIODevice::Truncate)) {
        setStatus(text(QStringLiteral("Modell kann nicht gespeichert werden: %1"), QStringLiteral("Cannot store the model: %1")).arg(m_dlFile->fileName()), true);
        m_dlFile.reset();
        return;
    }
    m_busy = true;
    m_cancel = false;
    m_progress = 0;
    m_progressText = text(QStringLiteral("Modell wird heruntergeladen …"), QStringLiteral("Downloading the model …"));
    emit progressChanged();
    setStatus(m_progressText, false);
    nextDownloadPart();
}

void SwinIRController::nextDownloadPart()
{
    const ModelSpec &spec = kModels[m_dlModel];
    QString base = m_downloadBase;
    if (!base.endsWith(QLatin1Char('/'))) base += QLatin1Char('/');
    const QUrl url(base + QStringLiteral("%1.%2").arg(QString::fromLatin1(spec.file)).arg(m_dlPart + 1, 3, 10, QLatin1Char('0')));
    QNetworkRequest req(url);
    req.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("UVE-Player-Plugin"));
    req.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::NoLessSafeRedirectPolicy);
    req.setTransferTimeout(60000);
    m_dlReply = m_net->get(req);
    connect(m_dlReply, &QNetworkReply::readyRead, this, [this] {
        if (!m_dlReply) return;
        const QByteArray chunk = m_dlReply->readAll();
        m_dlFile->write(chunk);
        m_dlHash->addData(chunk);
        m_dlReceived += chunk.size();
        const qint64 total = kModels[m_dlModel].size;
        m_progress = total > 0 ? qMin(1.0, double(m_dlReceived) / total) : 0;
        m_progressText = text(QStringLiteral("Modell wird heruntergeladen: %1 von %2 MB"), QStringLiteral("Downloading the model: %1 of %2 MB"))
                             .arg(m_dlReceived / 1e6, 0, 'f', 1).arg(total / 1e6, 0, 'f', 1);
        emit progressChanged();
        if (m_cancel) m_dlReply->abort();
    });
    connect(m_dlReply, &QNetworkReply::finished, this, [this] {
        QNetworkReply *reply = m_dlReply;
        m_dlReply = nullptr;
        reply->deleteLater();
        const int status = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        if (m_cancel) return finishDownload(text(QStringLiteral("Abgebrochen."), QStringLiteral("Cancelled.")), false);
        if (reply->error() != QNetworkReply::NoError || status != 200)
            return finishDownload(text(QStringLiteral("Download fehlgeschlagen (%1): %2"), QStringLiteral("Download failed (%1): %2"))
                                      .arg(status).arg(reply->errorString()), true);
        const QByteArray rest = reply->readAll();
        m_dlFile->write(rest);
        m_dlHash->addData(rest);
        m_dlReceived += rest.size();
        if (++m_dlPart < kModels[m_dlModel].parts) return nextDownloadPart();
        finishDownload({}, false);
    });
}

void SwinIRController::finishDownload(const QString &failure, bool error)
{
    const ModelSpec &spec = kModels[m_dlModel];
    const QString tmp = m_dlFile ? m_dlFile->fileName() : QString();
    if (m_dlFile) m_dlFile->close();
    m_dlFile.reset();
    QString problem = failure;
    if (problem.isEmpty() && (m_dlReceived != spec.size || m_dlHash->result().toHex() != QByteArray(spec.sha256)))
        problem = text(QStringLiteral("Heruntergeladenes Modell ist beschädigt (Prüfsumme falsch)"), QStringLiteral("Downloaded model is damaged (checksum mismatch)"));
    const QString target = QDir(QFileInfo(tmp).absolutePath()).filePath(QString::fromLatin1(spec.file));
    if (problem.isEmpty()) {
        QFile::remove(target);
        if (!QFile::rename(tmp, target)) problem = QStringLiteral("rename failed: %1").arg(target);
    }
    if (!problem.isEmpty()) QFile::remove(tmp);
    m_busy = false;
    m_progress = 0;
    m_progressText.clear();
    emit progressChanged();
    emit settingsChanged();   // modelInstalled
    if (!problem.isEmpty()) {
        m_pending = QImage();
        setStatus(problem, error || failure.isEmpty());
        if (error || failure.isEmpty()) m_host->log(kId, QStringLiteral("error"), problem);
        emit finished(false);
        return;
    }
    setStatus(text(QStringLiteral("Modell installiert."), QStringLiteral("Model installed.")), false);
    if (!m_pending.isNull()) {   // the picture that asked for the model
        const QImage img = m_pending;
        m_pending = QImage();
        enhanceImage(img, m_pendingName);
    } else {
        emit finished(true);
    }
}

void SwinIRController::openWindow(const QVariantMap &data)
{
    QString err;
    m_host->call(kId, QStringLiteral("modal.open"),
                 {{QStringLiteral("panel"), QStringLiteral("result")}, {QStringLiteral("data"), data}}, &err);
}

void SwinIRController::showWindow(bool pickFile)
{
    openWindow(pickFile ? QVariantMap{{QStringLiteral("pickFile"), true}} : QVariantMap{});
}

void SwinIRController::enhanceFrame()
{
    if (m_busy) { openWindow(); return; }
    if (m_autoPause && !m_host->isPaused()) m_host->setPaused(true);
    // Native size: the frame width of the video (the host scales down to maxWidth)
    QString err;
    int width = m_host->call(kId, QStringLiteral("mpv.get"), {{QStringLiteral("name"), QStringLiteral("video-params/w")}}, &err).toInt();
    if (width <= 0) width = 3840;
    const QImage frame = m_host->grabVideoFrame(width);
    if (frame.isNull()) {
        setStatus(text(QStringLiteral("Kein Videobild – erst ein Video abspielen."), QStringLiteral("No video frame – play a video first.")), true);
        m_host->showOsd(m_status, 2000);
        return;
    }
    QString name = QFileInfo(m_host->currentMediaPath()).completeBaseName();
    if (name.isEmpty()) name = QStringLiteral("frame");
    const int pos = int(m_host->currentPosition());
    name += QStringLiteral("_%1-%2-%3").arg(pos / 3600, 2, 10, QLatin1Char('0')).arg(pos / 60 % 60, 2, 10, QLatin1Char('0')).arg(pos % 60, 2, 10, QLatin1Char('0'));
    enhanceImage(frame, name);
}

void SwinIRController::enhanceFile(const QUrl &file)
{
    if (m_busy) return;
    const QString path = file.isLocalFile() ? file.toLocalFile() : file.toString();
    QImageReader reader(path);
    reader.setAutoTransform(true);
    const QImage img = reader.read();
    if (img.isNull()) {
        setStatus(text(QStringLiteral("Bild konnte nicht geladen werden: %1"), QStringLiteral("Could not load the picture: %1")).arg(reader.errorString()), true);
        return;
    }
    enhanceImage(img, QFileInfo(path).completeBaseName());
}

void SwinIRController::enhanceImage(const QImage &image, const QString &name)
{
    if (m_busy || image.isNull()) return;
    const ModelSpec &spec = kModels[m_model];
    const QString model = modelFile(m_model);
    if (!QFileInfo::exists(model)) {
        if (spec.parts > 0) {   // download first, then continue with this picture
            m_pending = image;
            m_pendingName = name;
            openWindow();
            startDownload(m_model);
            return;
        }
        setStatus(text(QStringLiteral("Modell fehlt im Plugin-Ordner: %1"), QStringLiteral("Model missing in the plugin folder: %1")).arg(model), true);
        return;
    }
    QImage input = image.convertToFormat(QImage::Format_RGB888);
    QString note;
    const double pixels = double(input.width()) * input.height();
    if (pixels > spec.maxInputPixels) {
        const double f = std::sqrt(spec.maxInputPixels / pixels);
        input = input.scaled(qMax(1, int(input.width() * f)), qMax(1, int(input.height() * f)), Qt::IgnoreAspectRatio, Qt::SmoothTransformation);
        note = text(QStringLiteral(" (vorher auf %1×%2 verkleinert)"), QStringLiteral(" (scaled down to %1×%2 first)")).arg(input.width()).arg(input.height());
    }
    m_input = input;
    m_inputName = name;
    m_result = QImage();
    m_savedPath.clear();
    m_busy = true;
    m_cancel = false;
    m_progress = 0;
    m_progressText = text(QStringLiteral("Modell wird geladen …"), QStringLiteral("Loading the model …"));
    m_resultInfo = QStringLiteral("%1×%2 → %3×%4%5").arg(input.width()).arg(input.height())
                       .arg(input.width() * spec.scale).arg(input.height() * spec.scale).arg(note);
    // Input preview for the window right away
    const QString dir = m_host->pluginDataDir(kId);
    QDir().mkpath(dir);
    const QString inPath = QDir(dir).filePath(QStringLiteral("view-%1-in.png").arg(++m_seq));
    input.save(inPath);
    m_inputUrl = QUrl::fromLocalFile(inPath).toString();
    m_resultUrl.clear();
    emit resultChanged();
    setStatus(text(QStringLiteral("SwinIR rechnet …"), QStringLiteral("SwinIR is working …")), false);
    emit progressChanged();
    openWindow();

    if (m_job) { m_job->wait(); delete m_job; m_job = nullptr; }
    m_clock.start();
    const bool gpu = m_useGpu;
    const QString libDir = m_pluginDir;
    SwinIREngine *engine = m_engine.get();
    m_job = QThread::create([this, engine, gpu, libDir, model, input] {
        QString err;
        QImage out;
        const EngineInfo info = engine->init(libDir, gpu);
        engine->setPreferGpu(gpu);
        if (!info.available) err = info.error;
        else if (engine->loadModel(model, &err))
            out = engine->process(input, [this](int done, int total) {
                QMetaObject::invokeMethod(this, [this, done, total] { jobProgress(done, total); }, Qt::QueuedConnection);
            }, m_cancel, &err);
        const QString device = engine->device();
        const double seconds = m_clock.elapsed() / 1000.0;
        QMetaObject::invokeMethod(this, [this, out, err, device, seconds] { jobDone(out, err, device, seconds); }, Qt::QueuedConnection);
    });
    m_job->start(QThread::LowPriority);
}

void SwinIRController::jobProgress(int done, int total)
{
    if (!m_busy || total <= 0) return;
    m_progress = double(done) / total;
    const double elapsed = m_clock.elapsed() / 1000.0;
    QString eta;
    if (done >= 2) {
        const int left = int(std::ceil(elapsed / done * (total - done)));
        eta = text(QStringLiteral(", noch ca. %1 s"), QStringLiteral(", about %1 s left")).arg(left);
    }
    m_progressText = text(QStringLiteral("Kachel %1 von %2%3"), QStringLiteral("Tile %1 of %2%3")).arg(done).arg(total).arg(eta);
    emit progressChanged();
}

void SwinIRController::jobDone(const QImage &result, const QString &error, const QString &device, double seconds)
{
    m_busy = false;
    m_progress = result.isNull() ? 0 : 1;
    m_progressText.clear();
    emit progressChanged();
    if (result.isNull()) {
        if (m_cancel) setStatus(text(QStringLiteral("Abgebrochen."), QStringLiteral("Cancelled.")), false);
        else {
            setStatus(text(QStringLiteral("SwinIR-Fehler: %1"), QStringLiteral("SwinIR error: %1")).arg(error.left(400)), true);
            m_host->log(kId, QStringLiteral("error"), error);
        }
        emit finished(false);
        return;
    }
    m_result = result;
    const QString path = QDir(m_host->pluginDataDir(kId)).filePath(QStringLiteral("view-%1-out.png").arg(m_seq));
    result.save(path);
    m_resultUrl = QUrl::fromLocalFile(path).toString();
    m_resultInfo += QStringLiteral(" · %1 s · %2").arg(seconds, 0, 'f', 1).arg(device);
    emit resultChanged();
    setStatus(text(QStringLiteral("Fertig: %1"), QStringLiteral("Done: %1")).arg(m_resultInfo), false);
    m_host->showOsd(text(QStringLiteral("SwinIR fertig (%1 s)"), QStringLiteral("SwinIR done (%1 s)")).arg(seconds, 0, 'f', 1), 2000);
    emit finished(true);
}

void SwinIRController::cancel()
{
    if (!m_busy) return;
    m_cancel = true;
    if (m_dlReply) m_dlReply->abort();
}

QString SwinIRController::saveResult()
{
    if (m_result.isNull()) return {};
    QDir().mkpath(m_saveDir);
    QString base = m_inputName;
    base.replace(QRegularExpression(QStringLiteral("[\\\\/:*?\"<>|]")), QStringLiteral("_"));
    const QString file = QDir(m_saveDir).filePath(QStringLiteral("%1_swinir-x%2_%3.png").arg(base).arg(kModels[m_model].scale)
                                                      .arg(QDateTime::currentDateTime().toString(QStringLiteral("yyyyMMdd-HHmmss"))));
    if (!m_result.save(file)) {
        setStatus(text(QStringLiteral("Speichern fehlgeschlagen: %1"), QStringLiteral("Saving failed: %1")).arg(file), true);
        return {};
    }
    m_savedPath = file;
    emit resultChanged();
    m_host->showOsd(text(QStringLiteral("Gespeichert: %1"), QStringLiteral("Saved: %1")).arg(QFileInfo(file).fileName()), 2000);
    return file;
}

bool SwinIRController::copyResult()
{
    if (m_result.isNull() || !QGuiApplication::clipboard()) return false;
    QGuiApplication::clipboard()->setImage(m_result);
    m_host->showOsd(text(QStringLiteral("Bild in die Zwischenablage kopiert"), QStringLiteral("Picture copied to the clipboard")), 1500);
    return true;
}

void SwinIRController::openFolder()
{
    QDir().mkpath(m_saveDir);
    QDesktopServices::openUrl(QUrl::fromLocalFile(m_saveDir));
}

// ---------------------------------------------------------------------------------------------------------------

bool UveSwinIRPlugin::initialize(uve::IPlayerHost *host, QString *error)
{
    Q_UNUSED(error);
    m_controller = new SwinIRController(host, moduleDir(), this);
    return true;
}

void UveSwinIRPlugin::activate()
{
    if (m_controller) m_controller->setActive(true);
}

void UveSwinIRPlugin::suspend()
{
    if (m_controller) m_controller->setActive(false);
}

void UveSwinIRPlugin::deactivate()
{
    if (!m_controller) return;
    m_controller->cancel();
    m_controller->setActive(false);
}

void UveSwinIRPlugin::onShaderError(const QString &message)
{
    if (m_controller) m_controller->shaderFailed(message);
}

void UveSwinIRPlugin::onEvent(const QString &name, const QVariantMap &data)
{
    if (!m_controller) return;
    if (name == QLatin1String("action.triggered")) {
        const QString id = data.value(QStringLiteral("id")).toString();
        if (id == QLatin1String("frame")) m_controller->enhanceFrame();
        else if (id == QLatin1String("file")) m_controller->showWindow(true);   // the window opens its file dialog
        else if (id == QLatin1String("window")) m_controller->showWindow(false);
        else if (id == QLatin1String("realtime")) m_controller->toggleRealtime();
    } else if (name == QLatin1String("language.changed")) {
        m_controller->setLanguage(data.value(QStringLiteral("code")).toString());
    } else if (name == QLatin1String("app.quit")) {
        m_controller->shutdown();
    }
}

} // namespace uveswinir

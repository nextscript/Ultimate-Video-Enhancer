#include "PlayerApp.h"
#include "MediaKeys.h"

#include "core/AppSettings.h"
#include "core/Logger.h"
#include "core/SafeMode.h"
#include "player/FragmentedMp4.h"
#include "player/MpvController.h"
#include "plugins/PluginManager.h"
#include "rendering/ShaderChain.h"
#include "services/HotkeyModel.h"
#include "services/MediaFiles.h"
#include "services/PlaylistModel.h"
#include "services/ToolUpdater.h"
#include "services/AppUpdater.h"
#include "services/PluginUpdater.h"
#include "services/optical/OpticalMediaService.h"
#include "services/optical/DiscSourceResolver.h"

#include <QClipboard>
#include <QCoreApplication>
#include <QDateTime>
#include <QElapsedTimer>
#include <QNetworkAccessManager>
#include <QNetworkProxyFactory>
#include <QNetworkReply>
#include "services/ProxyBridge.h"
#include "core/Translation.h"
#include <QQmlEngine>
#include <QDesktopServices>
#include <QDir>
#include <QFileInfo>
#include <QGuiApplication>
#include <QJsonArray>
#include <QJsonDocument>
#include <QImage>
#include <QJsonObject>
#include <QMouseEvent>
#include <QWheelEvent>
#include <QPropertyAnimation>
#include <QQuickItem>
#include <QStyleHints>
#include <QKeyEvent>
#include <algorithm>
#include <QProcess>
#include <QQuickWindow>
#include <QSaveFile>
#include <QFuture>
#include <QtConcurrent>
#include <QScreen>
#include <QStandardPaths>

using namespace uve;

PlayerApp::PlayerApp(AppSettings *settings, SafeMode *safe, const QString &mpvLibrary, QObject *parent)
    : QObject(parent), m_settings(settings), m_safe(safe), m_mpvLibrary(mpvLibrary)
{
    m_player = new MpvController(this);
    m_shaders = new ShaderChain(m_player, this);
    m_playlist = new PlaylistModel(this);
    m_hotkeys = new HotkeyModel(m_settings, this);
    m_disc = new OpticalMediaService(m_player, m_playlist, QCoreApplication::applicationDirPath(), this);
    connect(m_disc, &OpticalMediaService::playRequested, this, [this](int index) { playIndex(index); });
    connect(m_disc, &OpticalMediaService::osd, this, &PlayerApp::osd);
    connect(m_disc, &OpticalMediaService::openFailed, this, [this](const QString &message) {
        showOsd(message, 5000);
        Logger::write("disc", "nicht geöffnet: " + message);
    });
    m_updater = new ToolUpdater(QCoreApplication::applicationDirPath(), m_settings->dataDir(), this);
    m_appUpdater = new AppUpdater({QStringLiteral(UVE_PLAYER_VERSION), QStringLiteral(UVE_GIT_COMMIT), QStringLiteral(UVE_GIT_COMMIT_TIME)},
                                  QCoreApplication::applicationDirPath(), m_settings->dataDir(), this);
    connect(m_appUpdater, &AppUpdater::quitRequested, qApp, &QCoreApplication::quit, Qt::QueuedConnection);
    connect(m_appUpdater, &AppUpdater::restartRequested, this, &PlayerApp::restartApp, Qt::QueuedConnection);

    m_mediaKeys = new MediaKeys(this);
    connect(m_mediaKeys, &MediaKeys::pressed, this, &PlayerApp::emitMediaKey);
    connect(m_player, &MpvController::stateChanged, this, &PlayerApp::updateMediaKeys);
    connect(m_player, &MpvController::pausedChanged, this, &PlayerApp::updateMediaKeys);
    connect(m_player, &MpvController::mediaTitleChanged, this, &PlayerApp::updateMediaKeys);
    connect(m_player, &MpvController::tracksChanged, this, &PlayerApp::updateMediaKeys);
    connect(m_playlist, &PlaylistModel::currentIndexChanged, this, &PlayerApp::updateMediaKeys);
    connect(m_playlist, &PlaylistModel::countChanged, this, &PlayerApp::updateMediaKeys);

    m_playlist->setRepeat(m_settings->value("repeat").toString());
    m_playlist->setShuffle(m_settings->value("shuffle").toBool());
    connect(m_playlist, &PlaylistModel::repeatChanged, this, [this] { m_settings->setValue("repeat", m_playlist->repeat()); });
    connect(m_playlist, &PlaylistModel::shuffleChanged, this, [this] { m_settings->setValue("shuffle", m_playlist->shuffle()); });
    connect(m_playlist, &PlaylistModel::countChanged, this, &PlayerApp::saveSession);

    // Nahtlose Wiedergabe: der vorab an mpv gegebene nächste Eintrag muss zur Liste passen
    m_preloadTimer.setSingleShot(true);
    m_preloadTimer.setInterval(400);
    connect(&m_preloadTimer, &QTimer::timeout, this, &PlayerApp::startPreload);
    const auto recheckPreload = [this] {
        if (m_preload.index >= 0) {
            // Zufallswiedergabe: gewählter Eintrag bleibt gültig, solange er noch da ist; sonst muss er der nächste sein
            const bool stillThere = m_playlist->pathAt(m_preload.index) == m_preload.path;
            const bool stillNext = m_playlist->shuffle() || m_playlist->nextIndex(true) == m_preload.index;
            if (stillThere && stillNext) return;
            dropPreload();
        }
        schedulePreload();
    };
    connect(m_playlist, &PlaylistModel::countChanged, this, recheckPreload);
    connect(m_playlist, &PlaylistModel::rowsMoved, this, recheckPreload);
    connect(m_playlist, &PlaylistModel::modelReset, this, recheckPreload);
    connect(m_playlist, &PlaylistModel::repeatChanged, this, recheckPreload);
    connect(m_playlist, &PlaylistModel::shuffleChanged, this, [this] { dropPreload(); schedulePreload(); });

    connect(m_player, &MpvController::fileLoaded, this, &PlayerApp::onFileLoaded);
    connect(m_player, &MpvController::endOfFile, this, &PlayerApp::onEndOfFile);
    connect(m_player, &MpvController::volumeChanged, this, [this] { m_settings->setValue("volume", qRound(m_player->volume())); });
    connect(m_player, &MpvController::mutedChanged, this, [this] { m_settings->setValue("muted", m_player->muted()); });
    connect(m_player, &MpvController::mediaTitleChanged, this, [this] {
        // Netzwerkstreams: lesbaren Titel (z. B. YouTube-Videotitel) übernehmen
        const int i = m_playlist->currentIndex();
        if (i >= 0 && media::isUrl(m_playlist->pathAt(i)) && !media::isDiscEntry(m_playlist->pathAt(i)) && !m_player->mediaTitle().isEmpty())
            m_playlist->setTitle(i, m_player->mediaTitle());
    });
    connect(m_player, &MpvController::pausedChanged, this, [this] { if (m_player->paused()) saveResume(); });

    m_resumeTimer.setInterval(5000);
    connect(&m_resumeTimer, &QTimer::timeout, this, &PlayerApp::saveResume);
    m_resumeTimer.start();

    connect(m_updater, &ToolUpdater::checkFinished, this, [this](const QVariantList &updates, const QStringList &errors) {
        if (!errors.isEmpty()) Logger::write("update", errors.join("; "));
        // übersprungene Versionen ausfiltern
        const auto skipped = m_settings->object("skippedToolVersions");
        QVariantList visible;
        for (const auto &u : updates) {
            const auto m = u.toMap();
            if (skipped.value(m.value("tool").toString()).toString() != m.value("id").toString()) visible << u;
        }
        if (!visible.isEmpty()) emit toolUpdatesAvailable(visible);
    });
}

PlayerApp::~PlayerApp() = default;

QObject *PlayerApp::playerObject() const { return m_player; }
QObject *PlayerApp::playlistObject() const { return m_playlist; }
QObject *PlayerApp::pluginsObject() const { return m_plugins; }
QObject *PlayerApp::hotkeysObject() const { return m_hotkeys; }
QObject *PlayerApp::updaterObject() const { return m_updater; }
QObject *PlayerApp::appUpdaterObject() const { return m_appUpdater; }
QObject *PlayerApp::pluginUpdaterObject() const { return m_pluginUpdater; }
QObject *PlayerApp::shadersObject() const { return m_shaders; }
QObject *PlayerApp::settingsObject() const { return m_settings; }
QObject *PlayerApp::discObject() const { return m_disc; }
QString PlayerApp::version() const { return QCoreApplication::applicationVersion(); }
QString PlayerApp::mpvVersion() const { return m_player->mpvVersion(); }
QString PlayerApp::qtVersion() const { return QString::fromLatin1(qVersion()); }
QString PlayerApp::dataDir() const { return m_settings->dataDir(); }
bool PlayerApp::safeMode() const { return m_safe->active(); }
QString PlayerApp::safeModeReason() const { return m_safe->reason(); }
QStringList PlayerApp::recentFiles() const { return m_settings->recentFiles(); }
QString PlayerApp::fileDialogFilter() const { return media::fileDialogFilter(); }
QString PlayerApp::theme() const { return m_settings->value("theme", "dark").toString(); }
QString PlayerApp::logFile() const { return Logger::filePath(); }

void PlayerApp::setTheme(const QString &t)
{
    m_settings->setValue("theme", t == "light" ? "light" : "dark");
    emit themeChanged();
}

QVariant PlayerApp::setting(const QString &key, const QVariant &def) const { return m_settings->value(key, def); }

void PlayerApp::setSetting(const QString &key, const QVariant &value)
{
    m_settings->setValue(key, value);
    if (key == "streamQualityLimit") applyYtdlOptions();
    if (key == "subAuto") m_player->setProperty("sub-auto", value.toBool() ? "fuzzy" : "no");
    if (key == "subAutoSelect") m_player->setSubtitleAutoSelect(value.toBool());
    if (key == "subFontSize") m_player->setProperty("sub-font-size", value.toInt());
    if (key == "subLanguages") m_player->setProperty("slang", value.toString());
    if (key == "audioLanguages") m_player->setProperty("alang", value.toString());
    if (key == "rememberHistory" && !value.toBool()) clearRecentFiles();
    emit settingChanged(key, value);
}

bool PlayerApp::initializePlayer(QString *error)
{
    const QVariantMap opts{
        {"hwdec", m_settings->value("hwdec", "auto-safe")},
        {"volume", m_settings->value("volume", 100)},
        {"mute", m_settings->value("muted").toBool() ? "yes" : "no"},
        {"sub-auto", m_settings->value("subAuto", true).toBool() ? "fuzzy" : "no"},
        {"sub-font-size", m_settings->value("subFontSize", 46)},
        {"slang", m_settings->value("subLanguages", "de,ger,deu,en,eng")},
        {"alang", m_settings->value("audioLanguages", "de,ger,deu,en,eng")},
        {"osd-level", "0"},     // eigenes OSD in QML
        {"audio-client-name", "UVE Player"},
    };
    // Diagnose: ausführliches mpv-Protokoll (z. B. Shader-Kompilierung) über UVE_MPV_LOGFILE
    QVariantMap optsDiag = opts;
    if (qEnvironmentVariableIsSet("UVE_MPV_LOGFILE")) {
        optsDiag.insert("log-file", qEnvironmentVariable("UVE_MPV_LOGFILE"));
        optsDiag.insert("msg-level", "all=v");
    }
    const QVariantMap &opts2 = optsDiag;
    m_player->setSubtitleAutoSelect(m_settings->value("subAutoSelect", false).toBool());
    if (!m_player->initialize(opts2, error)) return false;
    m_disc->attach();   // Disc-Fähigkeiten der geladenen libmpv, CD-Leser anmelden
    applyRenderQuality(m_settings->value("renderQuality", "balanced").toString());
    m_proxy = uve::ProxyConfig::fromJson(QJsonObject::fromVariantMap(m_settings->value("proxy").toMap()));
    applyYtdlOptions();
    applyProxy();
    const QString dev = m_settings->value("audioDevice").toString();
    if (!dev.isEmpty()) m_player->setProperty("audio-device", dev);
    Logger::write("mpv", "initialisiert: " + m_player->mpvVersion() + " aus " + m_mpvLibrary);
    return true;
}

void PlayerApp::applyYtdlOptions()
{
    // yt-dlp: neueste vorhandene Version (Update im Benutzerordner oder mitgeliefert)
    const QString ytdlp = ToolUpdater::preferredYtdlp(QCoreApplication::applicationDirPath(), m_settings->dataDir());
    if (!ytdlp.isEmpty()) m_player->setProperty("script-opts", QStringLiteral("ytdl_hook-ytdl_path=%1").arg(ytdlp));
    // Standard: immer die beste Qualität (bestes Video + bestes Audio); optional begrenzt (Einstellungen)
    const int h = m_settings->value("streamQualityLimit", 0).toInt();
    m_player->setProperty("ytdl-format", h > 0
        ? QStringLiteral("bv*[height<=?%1]+ba/b[height<=?%1]/bv*+ba/b").arg(h)
        : QStringLiteral("bv*+ba/b"));
}

// ---------------------------------------------------------------- Stream-Auflösung
static bool isYtdlStream(const QString &path)
{
    const QUrl u(path);
    if (u.scheme() != QLatin1String("http") && u.scheme() != QLatin1String("https")) return false;
    const QString h = u.host().toLower();
    for (const char *d : {"youtube.com", "youtu.be", "twitch.tv"})
        if (h == QLatin1String(d) || h.endsWith(QLatin1Char('.') + QLatin1String(d))) return true;
    return false;
}

QString PlayerApp::ytdlFormatFor(const QString &id) const
{
    for (const auto &v : m_streamQualities) {
        const auto q = v.toMap();
        if (q.value("id").toString() == id) return q.value("format").toString();
    }
    return {};
}

void PlayerApp::loadPath(const QString &path, double start, bool paused)
{
    cancelPendingResolve();
    if (media::isDiscEntry(path)) {
        // Optische Disc: eigener Ladeplan (dvd://, bd://, Audio-CD), nicht über Plugin-Auflösung, yt-dlp oder Proxy
        m_sourcePath = path;
        if (m_plugins) m_plugins->emitEvent(QStringLiteral("media.loading"), {{"url", path}});
        clearStreamQualities();
        QString error;
        if (!m_disc->load(path, start, paused, &error)) {
            m_playlist->setError(m_playlist->currentIndex(), true);
            showOsd(error, 5000);
        }
        return;
    }
    if (m_plugins) {
        m_sourcePath = path;
        m_plugins->emitEvent(QStringLiteral("media.loading"), {{"url", path}});
        // Plugins dürfen die Adresse vorher übernehmen (contributes.urlHandlers, z. B. Link eines Webdienstes → tcp://-Stream)
        const quint64 id = ++m_resolveSeq;
        m_resolve = {id, path, start, paused};
        // Plugin mit "stream-quality": Liste kommt weiter von yt-dlp, die Auswahl geht mit der Anfrage ans Plugin
        const bool pluginSelectsQuality = m_plugins->resolverSupportsQuality(path);
        if (pluginSelectsQuality) prepareStreamQualities(path);
        if (!path.isEmpty() && m_plugins->resolveMedia(id, path, pluginSelectsQuality ? resolverQuality() : QString())) {
            if (m_resolve.id == id) {     // Plugin hat nicht schon synchron geantwortet
                if (!pluginSelectsQuality) clearStreamQualities();   // Auflösungen bestimmt das Plugin
                m_player->stop();
                m_resolveTimeout.start(90000);
            }
            return;
        }
        m_resolve = {};
    }
    prepareStreamQualities(path);
    m_player->load(routeThroughProxy(path), start, paused, streamFileOptions());
}

QStringList PlayerApp::streamFileOptions() const
{
    const QString format = m_streamQuality.isEmpty() ? QString() : ytdlFormatFor(m_streamQuality);
    return format.isEmpty() ? QStringList{} : QStringList{QStringLiteral("ytdl-format=") + format};
}

QString PlayerApp::resolverQuality() const
{
    if (!m_streamQualityChosen) return {};   // nichts gewählt: es gilt die Einstellung des Plugins
    for (const auto &v : m_streamQualities) {
        const auto q = v.toMap();
        if (q.value("id").toString() == m_streamQuality) return q.value("formatId").toString();
    }
    return QStringLiteral("best");
}

void PlayerApp::clearStreamQualities()
{
    if (m_formatProc) { m_formatProc->disconnect(this); m_formatProc->kill(); m_formatProc->deleteLater(); m_formatProc = nullptr; }
    m_qualityUrl.clear();
    m_streamQuality.clear();
    m_streamQualityChosen = false;
    m_streamQualities.clear();
    emit streamQualitiesChanged();
}

void PlayerApp::cancelPendingResolve()
{
    if (!m_resolve.id) return;
    m_resolveTimeout.stop();
    if (m_plugins) m_plugins->cancelResolve(m_resolve.id);
    m_resolve = {};
}

void PlayerApp::registerPluginCommands()
{
    using Args = QVariantMap;
    auto reg = [this](const char *name, PluginManager::Command fn) { m_plugins->registerCommand(QString::fromLatin1(name), std::move(fn)); };
    // Zeitleiste für Live-Streams mit Rückspul-Puffer: ein Plugin meldet Puffer und Abstand,
    // die Zeitleiste schickt Sprünge als Ereignis "seekbar.seek" {behind} bzw. "seekbar.live" an genau dieses Plugin
    reg("seekbar.live", [this](const QString &id, const Args &a, QString *) {
        if (!a.value("active").toBool()) {
            if (m_liveRewindOwner == id) { m_liveRewind.clear(); m_liveRewindOwner.clear(); emit liveRewindChanged(); }
            return QVariant(true);
        }
        QVariantMap m;
        m.insert("active", true);
        m.insert("path", a.value("path", m_loadedPath).toString());
        m.insert("window", qMax(0.0, a.value("window").toDouble()));
        m.insert("limit", qBound(0.0, a.value("limit").toDouble(), m.value("window").toDouble()));
        m.insert("behind", qMax(0.0, a.value("behind").toDouble()));
        m.insert("atLive", a.value("atLive").toBool());
        m.insert("busy", a.value("busy").toBool());
        if (m != m_liveRewind || m_liveRewindOwner != id) { m_liveRewind = m; m_liveRewindOwner = id; emit liveRewindChanged(); }
        return QVariant(true);
    });
    reg("player.state", [this](const QString &, const Args &, QString *) {
        return QVariant(QVariantMap{{"path", m_loadedPath}, {"source", m_sourcePath}, {"title", m_player->mediaTitle()},
                                    {"position", m_player->position()}, {"duration", m_player->duration()},
                                    {"paused", m_player->paused()}, {"state", int(m_player->state())},
                                    {"playlistIndex", m_playlist->currentIndex()}});
    });
    reg("player.load", [this](const QString &, const Args &a, QString *error) {
        const QStringList urls = a.contains("urls") ? a.value("urls").toStringList() : QStringList{a.value("url").toString()};
        if (urls.isEmpty() || urls.first().isEmpty()) { if (error) *error = QStringLiteral("url missing"); return QVariant(false); }
        openPaths(urls, true, a.value("next").toBool());
        return QVariant(true);
    });
    reg("playlist.add", [this](const QString &, const Args &a, QString *) {
        const QStringList urls = a.value("urls").toStringList();
        const bool next = a.value("next").toBool();
        // Optional (seit 1.2.1): Titel und Dauer je Eintrag, z. B. von Plugins, die die Liste schon kennen
        const QVariantList titles = a.value("titles").toList();
        const QVariantList durations = a.value("durations").toList();
        // replace (seit 1.2.1): bisherige Wiedergabeliste vorher leeren, z. B. beim Wählen einer anderen Playlist
        if (a.value("replace").toBool() && !urls.isEmpty()) m_playlist->clear();
        const int before = m_playlist->count();
        const int at = (next && m_playlist->currentIndex() >= 0) ? m_playlist->currentIndex() + 1 : before;
        openPaths(urls, a.value("play").toBool(), next);
        // Nur zuordnen, wenn jeder Eintrag angekommen ist – sonst stimmen die Positionen nicht
        if ((!titles.isEmpty() || !durations.isEmpty()) && m_playlist->count() - before == urls.size()) {
            for (int i = 0; i < urls.size(); ++i) {
                const QString title = titles.value(i).toString();
                const double seconds = durations.value(i).toDouble();
                if (!title.isEmpty()) m_playlist->setTitle(at + i, title);
                if (seconds > 0) m_playlist->setDuration(at + i, seconds);
            }
        }
        return QVariant(m_playlist->count());
    });
    reg("playlist.items", [this](const QString &, const Args &, QString *) {
        QVariantList l;
        for (int i = 0; i < m_playlist->count(); ++i)
            l << QVariantMap{{"path", m_playlist->pathAt(i)}, {"title", m_playlist->titleAt(i)}, {"current", i == m_playlist->currentIndex()}};
        return QVariant(l);
    });
    reg("playlist.play", [this](const QString &, const Args &a, QString *) { playIndex(a.value("index").toInt()); return QVariant(true); });
    reg("player.pause", [this](const QString &, const Args &a, QString *) {
        m_player->setPaused(a.contains("paused") ? a.value("paused").toBool() : !m_player->paused());
        return QVariant(m_player->paused());
    });
    reg("player.stop", [this](const QString &, const Args &, QString *) { stop(); return QVariant(true); });
    reg("player.next", [this](const QString &, const Args &, QString *) { next(); return QVariant(true); });
    reg("player.previous", [this](const QString &, const Args &, QString *) { previous(); return QVariant(true); });
    reg("player.seek", [this](const QString &, const Args &a, QString *) {
        const double s = a.value("seconds").toDouble();
        if (a.value("relative").toBool()) m_player->seekRelative(s); else m_player->seek(s);
        return QVariant(true);
    });
    reg("player.reload", [this](const QString &, const Args &, QString *) {
        const int i = m_playlist->currentIndex();
        if (i >= 0) playIndex(i);
        return QVariant(i >= 0);
    });
}

void PlayerApp::onMediaResolved(quint64 requestId, const QString &resolvedUrl, const QString &error, const QString &pluginName,
                                const QString &title)
{
    if (requestId && requestId == m_preload.requestId) {
        m_preload.requestId = 0;
        // Inzwischen anderer nächster Eintrag oder Liste geändert: verwerfen
        if (resolvedUrl.isEmpty() || m_playlist->pathAt(m_preload.index) != m_preload.path || m_loadedIndex != m_playlist->currentIndex()) {
            if (resolvedUrl.isEmpty()) Logger::write("plugin", QStringLiteral("%1: vorab %2 – %3").arg(pluginName, m_preload.path, error));
            m_preload = {};
            return;
        }
        QVariantMap opts;
        if (!title.isEmpty()) opts.insert(QStringLiteral("force-media-title"), title);
        m_preload.appended = m_player->appendNext(routeThroughProxy(resolvedUrl), opts);
        Logger::write("plugin", QStringLiteral("%1: vorab %2 → %3").arg(pluginName, m_preload.path, resolvedUrl.left(120)));
        return;
    }
    if (requestId != m_resolve.id) return;   // veraltet (inzwischen anderes Medium gewählt)
    m_resolveTimeout.stop();
    const PendingResolve r = m_resolve;
    m_resolve = {};
    if (resolvedUrl.isEmpty()) {
        const int i = m_playlist->currentIndex();
        if (i >= 0) m_playlist->setError(i, true);
        showOsd(QStringLiteral("%1: %2").arg(pluginName, error), 6000);
        Logger::write("plugin", QStringLiteral("%1: %2 – %3").arg(pluginName, r.path, error));
        return;
    }
    Logger::write("plugin", QStringLiteral("%1: %2 → %3").arg(pluginName, r.path, resolvedUrl));
    if (resolvedUrl == r.path) {   // Plugin lässt die Adresse unverändert (z. B. ausgeschaltet): normaler Weg über yt-dlp
        prepareStreamQualities(r.path);
        m_player->load(routeThroughProxy(r.path), r.start, r.paused, streamFileOptions());
        return;
    }
    m_player->load(routeThroughProxy(resolvedUrl), r.start, r.paused, {});
}

QVariantMap PlayerApp::liveRewind() const
{
    if (m_liveRewind.isEmpty() || m_liveRewind.value("path").toString() != m_loadedPath) return {};
    return m_liveRewind;
}

void PlayerApp::liveRewindSeek(double behindSeconds)
{
    if (!m_plugins || liveRewind().isEmpty()) return;
    Logger::write("play", QStringLiteral("Zeitleiste: %1 s hinter Live").arg(qRound(behindSeconds)));
    m_plugins->emitEvent(QStringLiteral("seekbar.seek"), {{"behind", qMax(0.0, behindSeconds)}}, m_liveRewindOwner);
}

void PlayerApp::liveRewindGoLive()
{
    if (!m_plugins || liveRewind().isEmpty()) return;
    Logger::write("play", QStringLiteral("Zeitleiste: zurück zu Live"));
    m_plugins->emitEvent(QStringLiteral("seekbar.live"), {}, m_liveRewindOwner);
}

void PlayerApp::prepareStreamQualities(const QString &path)
{
    if (path == m_qualityUrl) return;              // gleicher Stream: Liste und Auswahl behalten
    if (m_formatProc) { m_formatProc->disconnect(this); m_formatProc->kill(); m_formatProc->deleteLater(); m_formatProc = nullptr; }
    m_qualityUrl = path;
    m_streamQuality.clear();
    m_streamQualityChosen = false;
    m_streamQualities.clear();
    if (!isYtdlStream(path)) { emit streamQualitiesChanged(); return; }
    const QString ytdlp = ToolUpdater::preferredYtdlp(QCoreApplication::applicationDirPath(), m_settings->dataDir());
    if (ytdlp.isEmpty()) { emit streamQualitiesChanged(); return; }

    QStringList args{"-J", "--no-playlist", "--no-warnings"};
    if (!m_ytdlProxy.isEmpty()) args << "--proxy" << m_ytdlProxy;
    args << path;
    auto *p = new QProcess(this);
    m_formatProc = p;
    connect(p, &QProcess::finished, this, [this, p, path](int code, QProcess::ExitStatus st) {
        p->deleteLater();
        if (m_formatProc != p) return;
        m_formatProc = nullptr;
        const auto info = QJsonDocument::fromJson(p->readAllStandardOutput()).object();
        if (st != QProcess::NormalExit || code != 0 || info.isEmpty())
            Logger::write("ytdl", "Formatliste nicht ermittelbar: " + QString::fromUtf8(p->readAllStandardError()).trimmed().left(300));
        // je Auflösung + Bildrate die Variante mit der höchsten Bitrate
        struct Q { int h = 0; int fps = 0; double tbr = -1; QString id; bool hasAudio = false; };
        QMap<QPair<int, int>, Q> best;
        for (const auto &v : info.value("formats").toArray()) {
            const auto f = v.toObject();
            const int h = f.value("height").toInt();
            if (h <= 0 || f.value("vcodec").toString() == QLatin1String("none")) continue;
            if (f.value("format_note").toString().contains(QLatin1String("storyboard"), Qt::CaseInsensitive)) continue;
            const int fps = qRound(f.value("fps").toDouble());
            const QPair<int, int> key{h, fps > 30 ? fps : 30};
            const double tbr = f.value("tbr").toDouble();
            auto &b = best[key];
            if (tbr > b.tbr) {
                const QString ac = f.value("acodec").toString();
                b = Q{h, fps, tbr, f.value("format_id").toString(), !ac.isEmpty() && ac != QLatin1String("none")};
            }
        }
        QVariantList list;
        for (auto it = best.constEnd(); it != best.constBegin();) {
            --it;
            const Q &q = it.value();
            if (q.id.isEmpty() || q.id.contains(QLatin1Char(','))) continue;
            QString label = QString::number(q.h) + QLatin1Char('p');
            if (q.fps > 30) label += QString::number(q.fps);
            list << QVariantMap{{"id", label}, {"label", label}, {"height", q.h}, {"formatId", q.id},
                                {"format", q.hasAudio ? q.id : q.id + QStringLiteral("+ba/") + q.id}};
        }
        m_streamQualities = list;
        Logger::write("ytdl", QStringLiteral("%1 Auflösungen für %2").arg(list.size()).arg(path));
        emit streamQualitiesChanged();
    });
    emit streamQualitiesChanged();
    p->start(ytdlp, args);
}

void PlayerApp::setStreamQuality(const QString &id)
{
    if (id == m_streamQuality || m_qualityUrl.isEmpty()) return;
    m_streamQuality = id;
    m_streamQualityChosen = true;
    emit streamQualitiesChanged();
    // an der aktuellen Stelle neu laden (Livestreams ohne Dauer: live bleiben)
    const double dur = m_player->duration();
    const double pos = dur > 0 ? m_player->position() : 0;
    const bool paused = m_player->paused();
    loadPath(m_qualityUrl, pos > 1 ? pos : 0, paused);
    showOsd(tr("Auflösung: %1").arg(id.isEmpty() ? tr("Beste (automatisch)") : id), 2000);
}

// ---------------------------------------------------------------- Proxy
uve::ProxyConfig PlayerApp::proxyFromMap(const QVariantMap &m) const
{
    uve::ProxyConfig c = m_proxy;
    c.mode = m.value("mode", c.mode).toString();
    c.type = m.value("type", c.type).toString();
    c.host = m.value("host", c.host).toString().trimmed();
    c.port = m.value("port", c.port).toInt();
    c.user = m.value("user", c.user).toString();
    if (m.contains("password") && !m.value("password").isNull()) c.password = m.value("password").toString(); // fehlt → gespeichertes behalten
    if (m.value("clearPassword").toBool()) c.password.clear();
    c.bypass = m.value("bypass", c.bypass).toString();
    return c;
}

QVariantMap PlayerApp::proxySettings() const
{
    const auto sys = uve::ProxyConfig::fromSystem();
    return {{"mode", m_proxy.mode}, {"type", m_proxy.type}, {"host", m_proxy.host}, {"port", m_proxy.port},
            {"user", m_proxy.user}, {"hasPassword", !m_proxy.password.isEmpty()}, {"bypass", m_proxy.bypass},
            {"systemProxy", sys.active() ? sys.url(false) : tr("direkte Verbindung")}};
}

QString PlayerApp::setProxy(const QVariantMap &settings)
{
    const uve::ProxyConfig c = proxyFromMap(settings);
    const QString err = c.validate();
    if (!err.isEmpty()) return err;
    m_proxy = c;
    m_settings->setValue("proxy", m_proxy.toJson().toVariantMap());
    applyProxy();
    showOsd(tr("Proxy: ") + m_proxyStatus, 2200);
    return {};
}

void PlayerApp::applyProxy()
{
    // Effektive Konfiguration (System → aufgelöster Proxy)
    const uve::ProxyConfig eff = m_proxy.mode == QLatin1String("system") ? uve::ProxyConfig::fromSystem() : m_proxy;

    // 1) Eigene Downloads (Updates, LUT-Pakete): Qt-Anwendungsproxy
    if (m_proxy.mode == QLatin1String("system")) {
        QNetworkProxyFactory::setUseSystemConfiguration(true);
    } else {
        QNetworkProxyFactory::setUseSystemConfiguration(false);
        QNetworkProxy::setApplicationProxy(m_proxy.toQNetworkProxy());
    }

    // 2) FFmpeg: Ausnahmen über no_proxy; "kein Proxy" bedeutet direkt (Umgebungsproxys ignorieren)
    qputenv("no_proxy", eff.bypass.toUtf8());
    qputenv("NO_PROXY", eff.bypass.toUtf8());
    if (m_proxy.mode == QLatin1String("none"))
        for (const char *v : {"http_proxy", "HTTP_PROXY", "https_proxy", "HTTPS_PROXY", "all_proxy", "ALL_PROXY"}) qunsetenv(v);

    // 3) mpv/FFmpeg: HTTP-Proxy direkt; SOCKS5 über die lokale Brücke (auch für tcp://-Weiterleitungen)
    if (!m_bridge) m_bridge = new uve::ProxyBridge(this);
    m_bridge->stop();
    m_proxiedOriginal.clear();
    QString mpvProxy;
    if (eff.active()) {
        QString err;
        if (m_bridge->start(eff.toQNetworkProxy(), &err)) {
            mpvProxy = eff.isSocks() ? m_bridge->proxyUrl() : eff.url();
        } else {
            Logger::write("proxy", "Brücke konnte nicht starten: " + err);
            mpvProxy = eff.isSocks() ? QString() : eff.url();
        }
    }
    m_player->setProperty("http-proxy", mpvProxy);

    // 4) yt-dlp: dieselbe Adresse wie mpv. Wichtig: mpvs ytdl_hook übernimmt den yt-dlp-Proxy als
    //    file-local "http-proxy" – ein socks5://-Wert würde die Brücke für die Mediendaten aushebeln.
    //    Ohne Proxy: Option nicht setzen.
    QVariantMap raw;
    if (!mpvProxy.isEmpty()) raw.insert("proxy", mpvProxy);
    else if (eff.active()) raw.insert("proxy", eff.url()); // Notfall: Brücke nicht startbar
    m_player->setProperty("ytdl-raw-options", raw);
    m_ytdlProxy = raw.value("proxy").toString();

    updateProxyStatus();
    Logger::write("proxy", m_proxyStatus); // ohne Zugangsdaten
}

void PlayerApp::updateProxyStatus()
{
    const uve::ProxyConfig eff = m_proxy.mode == QLatin1String("system") ? uve::ProxyConfig::fromSystem() : m_proxy;
    if (!eff.active()) m_proxyStatus = m_proxy.mode == QLatin1String("system") ? tr("System – direkte Verbindung") : tr("kein Proxy");
    else m_proxyStatus = QStringLiteral("%1%2 (%3)").arg(m_proxy.mode == QLatin1String("system") ? tr("System: ") : QString(),
                                                          eff.url(false), eff.isSocks() ? tr("SOCKS5 über lokale Brücke") : QStringLiteral("HTTP"));
    emit proxyChanged();
}

// ---------------------------------------------------------------- Sprache
QString PlayerApp::language() const { return m_languages ? m_languages->current() : QStringLiteral("de"); }
QVariantList PlayerApp::languages() const { return m_languages ? m_languages->available() : QVariantList(); }
QStringList PlayerApp::languageFolders() const
{
    QStringList out;
    if (m_languages) for (const auto &d : m_languages->searchDirs()) out << QDir::toNativeSeparators(d);
    return out;
}

QString PlayerApp::setLanguage(const QString &code)
{
    if (!m_languages) return QStringLiteral("no language manager");
    QString err;
    const bool ok = m_languages->apply(code, &err);
    if (ok) m_settings->setValue("language", code);
    if (m_plugins) m_plugins->setLanguage(m_languages->current());
    // Oberfläche neu übersetzen: QML-Bindungen mit qsTr() und C++-Texte (Signale)
    if (m_engine) m_engine->retranslate();
    updateProxyStatus();
    m_hotkeys->notifyLanguageChanged();
    emit languageChanged();
    return ok ? QString() : err;
}

QString PlayerApp::routeThroughProxy(const QString &url)
{
    // Rohe TCP-Streams kennen keinen Proxy → über eine lokale Weiterleitung durch den Proxy führen
    if (!m_bridge || !m_bridge->running()) return url;
    const QUrl u(url);
    if (u.scheme() != QLatin1String("tcp") || u.host().isEmpty() || u.port() <= 0) return url;
    const uve::ProxyConfig eff = m_proxy.mode == QLatin1String("system") ? uve::ProxyConfig::fromSystem() : m_proxy;
    for (const auto &b : eff.bypass.split(',', Qt::SkipEmptyParts))
        if (u.host().compare(b.trimmed(), Qt::CaseInsensitive) == 0) return url;
    const quint16 local = m_bridge->forwardTcp(u.host(), quint16(u.port()));
    if (!local) return url;
    QUrl l = u;
    l.setHost(QStringLiteral("127.0.0.1"));
    l.setPort(local);
    m_proxiedOriginal.insert(l.toString(), url);
    return l.toString();
}

QVariantMap PlayerApp::proxyStats() const
{
    if (!m_bridge) return {};
    const auto &s = m_bridge->stats();
    QVariantMap hosts;
    for (auto it = s.hosts.begin(); it != s.hosts.end(); ++it) hosts.insert(it.key(), it.value());
    return {{"running", m_bridge->running()}, {"connections", s.connections}, {"bytesDown", s.bytesDown}, {"bytesUp", s.bytesUp}, {"hosts", hosts}};
}

void PlayerApp::testProxy(const QVariantMap &settings)
{
    uve::ProxyConfig c = proxyFromMap(settings);
    const QString err = c.validate();
    if (!err.isEmpty()) { emit proxyTestFinished(false, err); return; }
    if (c.mode == QLatin1String("system")) c = uve::ProxyConfig::fromSystem();
    auto *nam = new QNetworkAccessManager(this);
    nam->setProxy(c.toQNetworkProxy());
    QNetworkRequest req(QUrl(QStringLiteral("https://www.youtube.com/generate_204")));
    req.setTransferTimeout(12000);
    req.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("UVE-Player/1.0.0"));
    auto *timer = new QElapsedTimer;
    timer->start();
    auto *reply = nam->get(req);
    const QString via = c.active() ? c.url(false) : QStringLiteral("direkt");
    connect(reply, &QNetworkReply::finished, this, [this, reply, nam, timer, via] {
        const qint64 ms = timer->elapsed();
        delete timer;
        const int http = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
        if (reply->error() == QNetworkReply::NoError && (http == 204 || http == 200))
            emit proxyTestFinished(true, tr("Verbindung OK über %1 – YouTube antwortet (HTTP %2) in %3 ms").arg(via).arg(http).arg(ms));
        else
            emit proxyTestFinished(false, tr("Fehlgeschlagen über %1: %2").arg(via, reply->errorString()));
        reply->deleteLater();
        nam->deleteLater();
    });
}

void PlayerApp::startPlugins()
{
    const QStringList dirs{
        QDir(m_settings->dataDir()).filePath("plugins"),                 // Benutzer-Plugins (Vorrang)
        QDir(QCoreApplication::applicationDirPath()).filePath("plugins"), // mitgelieferte Plugins
    };
    m_plugins = new PluginManager(m_settings, m_player, m_shaders, dirs, m_safe->active(), this);
    connect(m_plugins, &PluginManager::osdRequested, this, &PlayerApp::osd);
    connect(m_plugins, &PluginManager::mediaResolved, this, [this](quint64 id, const QString &url, const QString &error,
                                                                    const QString &name, const QString &title) {
        onMediaResolved(id, url, error, name, title);
    });
    connect(m_plugins, &PluginManager::panelRequested, this, &PlayerApp::pluginPanelRequested);
    connect(m_plugins, &PluginManager::hotkeysChanged, this, [this] { m_hotkeys->setExtraActions(m_plugins->hotkeyActions()); });
    m_plugins->setQmlEngine(m_engine);
    m_plugins->setLanguage(language());
    m_pluginUpdater = new PluginUpdater(m_plugins, m_settings->dataDir(), this);
    registerPluginCommands();
    m_resolveTimeout.setSingleShot(true);
    connect(&m_resolveTimeout, &QTimer::timeout, this, [this] {
        if (!m_resolve.id) return;
        const quint64 id = m_resolve.id;
        if (m_plugins) m_plugins->cancelResolve(id);   // Plugin-Antwort kommt danach nicht mehr an
        onMediaResolved(id, QString(), tr("keine Antwort (Zeitüberschreitung)"), tr("Plugin"));
    });
}

void PlayerApp::finishStartup()
{
    if (m_shuttingDown) return;
    if (!m_safe->active()) m_safe->markPluginsLoading();
    m_plugins->discoverAndStart();
    // Nach 10 s stabiler Laufzeit gilt der Plugin-Start als erfolgreich (Absturzerkennung)
    QTimer::singleShot(10000, this, [this] { if (!m_safe->active()) m_safe->markPluginsStable(); });

    if (m_settings->value("checkToolUpdates", true).toBool() && !m_selftest)
        QTimer::singleShot(2500, m_updater, &ToolUpdater::check);
    if (m_settings->value("checkPlayerUpdates", true).toBool() && !m_selftest)
        QTimer::singleShot(3000, m_appUpdater, &AppUpdater::check);
}

void PlayerApp::restartApp()
{
    // Portable EXE und AppImage entpacken sich in einen temporären Ordner: Neu starten muss die Datei selbst
    QString program = qEnvironmentVariable("UVE_PORTABLE_EXE");
    if (program.isEmpty()) program = qEnvironmentVariable("APPIMAGE");
    if (program.isEmpty()) program = QCoreApplication::applicationFilePath();

    QProcess p;
    p.setProgram(program);
    p.setArguments({QStringLiteral("--wait-for-pid=%1").arg(QCoreApplication::applicationPid())});
    p.setWorkingDirectory(QFileInfo(program).absolutePath());
#ifndef Q_OS_WIN
    // Variablen des AppImage-Starters dürfen nicht an den neuen Start vererbt werden
    auto env = QProcessEnvironment::systemEnvironment();
    for (const char *name : {"LD_LIBRARY_PATH", "QT_PLUGIN_PATH", "QML2_IMPORT_PATH", "APPDIR", "APPIMAGE", "ARGV0", "OWD"})
        if (!qEnvironmentVariableIsEmpty("APPIMAGE")) env.remove(QString::fromLatin1(name));
    p.setProcessEnvironment(env);
#endif
    if (!p.startDetached()) {
        Logger::write("restart", program + ": " + p.errorString());
        emit osd(tr("Neustart fehlgeschlagen – bitte den Player selbst neu starten"), 5000);
        return;
    }
    QMetaObject::invokeMethod(qApp, &QCoreApplication::quit, Qt::QueuedConnection);
}

void PlayerApp::resetSafeMode()
{
    m_safe->reset();
    emit safeModeChanged();
    showOsd(tr("Safe Mode beendet – Plugins werden beim nächsten Start geladen"), 3000);
}

void PlayerApp::restoreSessionAndOpen(const QStringList &args)
{
    QStringList files;
    for (const auto &a : args) if (!a.startsWith("--")) files << a;
    if (!files.isEmpty()) { openPaths(files, true); return; }
    if (!m_settings->value("restoreSession", true).toBool()) return;
    QStringList session;
    for (const auto &v : m_settings->value("session").toList()) session << v.toString();
    const auto entries = media::expand(session);
    if (entries.isEmpty()) return;
    m_playlist->add(entries);
    const int idx = m_settings->value("sessionIndex", -1).toInt();
    if (idx >= 0 && idx < m_playlist->count()) {
        m_playlist->setCurrentIndex(idx);
        // Sitzung pausiert an der gemerkten Position wiederherstellen
        const QString path = m_playlist->pathAt(idx);
        const double pos = m_settings->value("resumePlayback", true).toBool() ? m_settings->resumePosition(path) : 0;
        loadPath(path, pos, true);
    }
}

// ---------------------------------------------------------------- Öffnen
void PlayerApp::openPaths(const QStringList &pathsOrUrls, bool play, bool insertNext)
{
    QStringList subs, rest;
    for (const auto &p : pathsOrUrls) {
        const QString local = p.startsWith("file:", Qt::CaseInsensitive) ? QUrl(p).toLocalFile() : p;
        media::YoutubePlaylistLink link;
        if (media::parseYoutubePlaylist(local, &link)) { openYoutubePlaylist(local, link, play, insertNext); continue; }
        if (!media::isUrl(local)) {
            // DVD-/Blu-ray-Ordner und Disc-Images: als Disc öffnen (Erkennung am Inhalt, nicht an der Endung)
            const QFileInfo fi(local);
            const bool image = fi.isFile() && QStringList{"iso", "img", "udf"}.contains(fi.suffix().toLower());
            if (image || (fi.isDir() && optical::resolver::detectFolder(local).kind != optical::DiscKind::Unknown)) {
                m_disc->openSource(local, m_settings->value("discStartInMenu", true).toBool());
                continue;
            }
        }
        if (media::isSubtitleFile(local) && !media::isUrl(local)) subs << local; else rest << local;
    }
    if (subs.isEmpty() && rest.isEmpty()) return;   // nur YouTube-Listen: werden im Hintergrund aufgelöst
    for (const auto &s : subs) {
        if (!m_player->path().isEmpty()) { m_player->addSubtitle(s); showOsd(tr("Untertitel: ") + QFileInfo(s).fileName()); }
    }
    const auto entries = media::expand(rest);
    if (entries.isEmpty()) {
        if (subs.isEmpty() && !rest.isEmpty()) showOsd(tr("Nichts Abspielbares gefunden"), 2500);
        return;
    }
    const int at = m_playlist->add(entries, insertNext);
    if (play || m_playlist->currentIndex() < 0) playIndex(at);
}

void PlayerApp::openYoutubePlaylist(const QString &url, const media::YoutubePlaylistLink &link, bool play, bool insertNext)
{
    // Ohne Auflösung bleibt wenigstens das Video aus v= (ohne Liste, sonst lädt mpv die ganze Liste selbst)
    const auto fallback = [this, link, play, insertNext](const QString &why) {
        Logger::write("ytdl", "Wiedergabeliste nicht auflösbar: " + why);
        if (!link.videoId.isEmpty()) openPaths({media::youtubeVideoUrl(link.videoId)}, play, insertNext);
        else showOsd(tr("YouTube-Wiedergabeliste konnte nicht geladen werden"), 4000);
    };
    const QString ytdlp = ToolUpdater::preferredYtdlp(QCoreApplication::applicationDirPath(), m_settings->dataDir());
    if (ytdlp.isEmpty()) { fallback(QStringLiteral("yt-dlp nicht gefunden")); return; }

    showOsd(tr("YouTube-Wiedergabeliste wird geladen …"), 15000);
    QStringList args{"-J", "--flat-playlist", "--yes-playlist", "--no-warnings"};
    // Mixe (RD…) sind endlos (yt-dlp liefert >2000 Videos in ~30 s): 200 ab der gewählten Stelle genügen
    if (link.listId.startsWith(QLatin1String("RD"))) args << "--playlist-end" << QString::number(std::max(link.index, 1) + 199);
    if (!m_ytdlProxy.isEmpty()) args << "--proxy" << m_ytdlProxy;
    args << url;
    auto *p = new QProcess(this);
    QTimer::singleShot(60000, p, [p] { p->kill(); });
    connect(p, &QProcess::finished, this, [this, p, link, play, insertNext, fallback](int code, QProcess::ExitStatus st) {
        p->deleteLater();
        const auto info = QJsonDocument::fromJson(p->readAllStandardOutput()).object();
        QStringList ids, urls, titles;
        QList<double> durations;
        for (const auto &v : info.value("entries").toArray()) {
            const auto e = v.toObject();
            const QString id = e.value("id").toString();
            if (id.isEmpty()) continue;
            ids << id;
            urls << media::youtubeVideoUrl(id);
            titles << e.value("title").toString();
            durations << e.value("duration").toDouble();
        }
        if (ids.isEmpty()) {
            fallback(st != QProcess::NormalExit ? QStringLiteral("Zeitüberschreitung")
                                                : QString::fromUtf8(p->readAllStandardError()).trimmed().left(300)
                                                      + QStringLiteral(" (Code %1)").arg(code));
            return;
        }
        const int at = m_playlist->add(urls, insertNext);
        for (int i = 0; i < ids.size(); ++i) {
            if (!titles[i].isEmpty()) m_playlist->setTitle(at + i, titles[i]);
            if (durations[i] > 0) m_playlist->setDuration(at + i, durations[i]);
        }
        const int start = media::youtubePlaylistStart(ids, link);
        Logger::write("ytdl", QStringLiteral("Wiedergabeliste %1: %2 Videos, Start bei %3").arg(link.listId).arg(ids.size()).arg(start + 1));
        showOsd(tr("YouTube-Wiedergabeliste: %1 Videos").arg(ids.size()), 2500);
        if (play || m_playlist->currentIndex() < 0) playIndex(at + start);
    });
    p->start(ytdlp, args);
}

void PlayerApp::openUrls(const QList<QUrl> &urls, bool play)
{
    QStringList list;
    for (const auto &u : urls) list << (u.isLocalFile() ? u.toLocalFile() : u.toString());
    openPaths(list, play);
}

QString PlayerApp::validateUrl(const QString &text) const
{
    const QString t = text.trimmed();
    if (t.isEmpty()) return tr("Bitte eine Adresse eingeben");
    if (!media::isUrl(t)) return tr("Adresse muss mit einem Schema beginnen (z. B. https://, tcp://)");
    if (!media::isAllowedUrlScheme(t)) return tr("Nicht unterstütztes Adressformat oder fehlender Host");
    return {};
}

void PlayerApp::playIndex(int index, double startAt)
{
    const QString path = m_playlist->pathAt(index);
    if (path.isEmpty()) return;
    ++m_loadGeneration;
    dropPreload();
    m_loadedIndex = -1;
    if (!m_retrying) { m_retryPath.clear(); m_retryCount = 0; }   // neue Auswahl → neue Versuche
    saveResume();
    m_stoppedByUser = false;
    m_playlist->setCurrentIndex(index);
    double start = startAt;
    if (start < 0) {
        start = 0;
        if (m_settings->value("resumePlayback", true).toBool() && !media::isUrl(path)) {
            start = m_settings->resumePosition(path);
            if (start > 10) showOsd(tr("Fortgesetzt bei %1").arg(formatTime(start)), 2200);
            else start = 0;
        }
    }
    loadPath(path, start, false);
    saveSession();
}

void PlayerApp::next()
{
    const int i = m_playlist->nextIndex(false);
    if (i >= 0) playIndex(i);
}

void PlayerApp::previous()
{
    if (m_player->position() > 5) { m_player->seek(0); return; }
    const int i = m_playlist->previousIndex();
    if (i >= 0) playIndex(i);
}

void PlayerApp::stop()
{
    cancelPendingResolve();
    if (m_plugins) m_plugins->emitEvent(QStringLiteral("player.stopped"), {{"path", m_loadedPath}});
    saveResume();
    m_stoppedByUser = true;
    dropPreload();
    m_loadedIndex = -1;
    m_player->stop();
}

void PlayerApp::onFileLoaded()
{
    if (m_shuttingDown) return;
    const int i = m_playlist->currentIndex();
    // Direkt bei mpv abfragen: die beobachtete Eigenschaft "path" kann erst nach FILE_LOADED eintreffen
    m_loadedPath = m_player->getProperty(QStringLiteral("path")).toString();
    m_loadedPath = m_proxiedOriginal.value(m_loadedPath, m_loadedPath);
    m_playlist->setError(i, false);
    if (m_retryCount > 0) Logger::write("play", QStringLiteral("Netzlaufwerk: geöffnet nach %1 Wiederholung(en)").arg(m_retryCount));
    m_retryPath.clear();
    m_retryCount = 0;
    if (m_player->duration() > 0) m_playlist->setDuration(i, m_player->duration());
    QTimer::singleShot(1500, this, [this, i] { if (m_player->duration() > 0) m_playlist->setDuration(i, m_player->duration()); });
    m_loadedIndex = i;
    schedulePreload();
    if (!media::isDiscEntry(m_playlist->pathAt(i))) {   // Discs sind nicht dauerhaft da
        m_settings->addRecentFile(m_playlist->pathAt(i));
        emit recentFilesChanged();
    }
    if (m_plugins) {
        m_plugins->notifyMediaChanged(m_loadedPath);
        if (!m_liveRewind.isEmpty()) emit liveRewindChanged();   // gilt nur für das gemeldete Medium
        m_plugins->emitEvent(QStringLiteral("media.loaded"), {{"path", m_loadedPath}, {"source", m_playlist->pathAt(i)},
                                                             {"title", m_player->mediaTitle()}, {"duration", m_player->duration()}});
    }
    Logger::write("play", "geladen: " + m_loadedPath);
}

void PlayerApp::onEndOfFile(const QString &reason)
{
    if (m_shuttingDown) return;
    const int i = m_playlist->currentIndex();
    if (m_plugins) m_plugins->emitEvent(QStringLiteral("media.ended"), {{"reason", reason}, {"path", m_loadedPath},
                                                                        {"source", m_playlist->pathAt(i)}, {"error", reason == QLatin1String("error") ? m_player->errorString() : QString()}});
    if (reason == "error") {
        // Netzlaufwerk: erneut versuchen (1, 2, 3, 4, dann alle 5 s – insgesamt gut eine Minute)
        static constexpr int kDelaysMs[] = {1000, 2000, 3000, 4000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000, 5000};
        static constexpr int kMaxRetries = int(std::size(kDelaysMs));
        const QString path = m_playlist->pathAt(i);
        if (!m_stoppedByUser && media::isNetworkPath(path)) {
            if (m_retryPath != path) { m_retryPath = path; m_retryCount = 0; }
            if (m_retryCount < kMaxRetries) {
                if (m_preload.appended) { m_preload = {}; m_player->stop(); }   // mpv wäre schon zum nächsten gesprungen
                const int delay = kDelaysMs[m_retryCount++];
                if (m_retryCount == 1)
                    Logger::write("play", "Netzlaufwerk: " + path + " – " + m_player->errorString() + ", neuer Versuch");
                showOsd(tr("Netzlaufwerk antwortet noch nicht – neuer Versuch (%1/%2) …").arg(m_retryCount).arg(kMaxRetries),
                        delay + 1500);
                const quint64 gen = m_loadGeneration;
                QTimer::singleShot(delay, this, [this, i, path, gen] {
                    // inzwischen etwas anderes gewählt, gestoppt oder Liste geändert → nicht mehr wiederholen
                    if (gen != m_loadGeneration || m_stoppedByUser || m_playlist->pathAt(i) != path) return;
                    m_retrying = true;
                    playIndex(i);
                    m_retrying = false;
                });
                return;
            }
        }
        m_retryPath.clear();
        m_retryCount = 0;
        if (media::isDiscEntry(m_playlist->pathAt(i))) {
            // Disc: Ursache nennen (z. B. entfernt) und nicht automatisch die übrigen Spuren durchprobieren
            const QString why = m_disc->failureText();
            m_playlist->setError(i, true);
            showOsd(why.isEmpty() ? m_player->errorString() : why, 5000);
            Logger::write("disc", "Fehler: " + m_playlist->pathAt(i) + " – " + m_player->errorString() + " – " + why);
            return;
        }
        m_playlist->setError(i, true);
        showOsd(tr("Nicht abspielbar: %1 (%2)").arg(m_playlist->titleAt(i), m_player->errorString()), 4000);
        Logger::write("play", "Fehler: " + m_playlist->pathAt(i) + " – " + m_player->errorString());
        if (advanceToPreloaded()) return;   // mpv spielt den vorab angehängten Titel schon
        const int n = m_playlist->nextIndex(true);
        if (n >= 0 && n != i) QTimer::singleShot(1500, this, [this, n] { playIndex(n); });
        return;
    }
    if (reason != "eof" || m_stoppedByUser) return;
    // DVD-/Blu-ray-Menü als Standbild: libmpv meldet das Ende des Menü-Abschnitts, die Disc wartet aber auf eine Auswahl
    if (media::isDiscEntry(m_playlist->pathAt(i)) && m_disc->menuActive()) return;
    m_settings->clearResumePosition(m_playlist->pathAt(i));
    if (advanceToPreloaded()) return;   // nahtlos: mpv spielt den nächsten Titel bereits
    const int n = m_playlist->nextIndex(true);
    if (n >= 0) playIndex(n, 0);
}

void PlayerApp::schedulePreload()
{
    m_preloadTimer.start();
}

void PlayerApp::startPreload()
{
    // Nur während eine Datei läuft und keine Auflösung offen ist
    const int current = m_playlist->currentIndex();
    if (m_preload.index >= 0 || current < 0 || m_loadedIndex != current || m_resolve.id || m_stoppedByUser) return;
    if (!m_settings->value("gaplessPlayback", true).toBool()) return;
    if (media::isDiscEntry(m_playlist->pathAt(current))) return;
    const int n = m_playlist->nextIndex(true);   // einmal festlegen: Zufallswiedergabe wählt beim Weiterschalten denselben
    const QString path = m_playlist->pathAt(n);
    if (n < 0 || path.isEmpty() || media::isDiscEntry(path)) return;
    if (!media::isUrl(path)) {
        if (!QFileInfo::exists(path)) return;
        m_preload = {n, path, 0, false};
        if (fmp4::isCandidate(path) && media::isCloudMount(path)) {
            // Vorab öffnet mpv ohne dateilokale Optionen und würde fragmentierte Aufnahmen ganz laden → erst beim Wechsel öffnen
            QtConcurrent::run(&fmp4::needsDirectStart, path).then(this, [this, n, path](bool direct) {
                if (direct || m_preload.index != n || m_preload.path != path || m_preload.appended || m_preload.requestId) return;
                m_preload.appended = m_player->appendNext(path);
                if (!m_preload.appended) m_preload = {};
            });
            return;
        }
        m_preload.appended = m_player->appendNext(path);
        if (!m_preload.appended) m_preload = {};
        return;
    }
    // Adressen nur über Plugins, die vorab auflösen können; yt-dlp-Adressen löst mpv erst beim Start auf
    if (!m_plugins || !m_plugins->resolverSupportsPreload(path)) return;
    const quint64 id = ++m_resolveSeq;
    m_preload = {n, path, id, false};
    if (!m_plugins->resolveMedia(id, path, {}, true)) m_preload = {};
}

void PlayerApp::dropPreload()
{
    m_preloadTimer.stop();
    if (m_preload.requestId && m_plugins) m_plugins->cancelResolve(m_preload.requestId);
    if (m_preload.appended) m_player->clearQueued();
    m_preload = {};
}

bool PlayerApp::advanceToPreloaded()
{
    if (!m_preload.appended || m_stoppedByUser || m_playlist->pathAt(m_preload.index) != m_preload.path) return false;
    const int n = m_preload.index;
    const QString path = m_preload.path;
    m_preload = {};
    // mpv hat den Titel schon geöffnet: nur die Wiedergabeliste nachziehen, nicht neu laden
    ++m_loadGeneration;
    m_retryPath.clear();
    m_retryCount = 0;
    m_loadedIndex = -1;
    m_playlist->setCurrentIndex(n);
    m_sourcePath = path;
    if (m_plugins) m_plugins->emitEvent(QStringLiteral("media.loading"), {{"url", path}});
    if (media::isUrl(path)) clearStreamQualities(); else prepareStreamQualities(path);
    saveSession();
    Logger::write("play", "nahtlos weiter: " + path);
    return true;
}

void PlayerApp::saveResume()
{
    if (!m_settings->value("resumePlayback", true).toBool()) return;
    const QString path = m_player->path();
    if (path.isEmpty() || media::isUrl(path)) return;
    const double d = m_player->duration(), t = m_player->position();
    if (d < 60) return;
    if (t > 10 && t < d - 10) m_settings->setResumePosition(path, t, d);
    else m_settings->clearResumePosition(path);
}

void PlayerApp::saveSession()
{
    m_settings->setValue("session", m_playlist->paths());
    m_settings->setValue("sessionIndex", m_playlist->currentIndex());
}

void PlayerApp::setWindow(QQuickWindow *w)
{
    m_window = w;
    if (!w) return;
    w->installEventFilter(this);
    qApp->installEventFilter(this);   // Mausrad an Listen/Seiten (scrollFlickable)
    if (m_mediaKeys->attach(w->winId())) Logger::write("app", "Medientasten: Windows-Mediensteuerung aktiv");
    else Logger::write("app", "Medientasten: Windows-Mediensteuerung nicht verfügbar (" + m_mediaKeys->lastError() + "), nur bei aktivem Fenster");
    // Gespeicherte Geometrie nur übernehmen, wenn die Titelleiste auf einem vorhandenen Bildschirm liegt
    const QJsonObject g = m_settings->object(QStringLiteral("window"));
    const QRect r(g.value("x").toInt(), g.value("y").toInt(), g.value("width").toInt(), g.value("height").toInt());
    if (r.width() >= w->minimumWidth() && r.height() >= w->minimumHeight()) {
        bool onScreen = false;
        for (QScreen *sc : QGuiApplication::screens()) {
            const QRect hit = sc->availableGeometry().intersected(QRect(r.x(), r.y(), r.width(), 30));
            if (hit.width() >= 100 && hit.height() >= 20) { onScreen = true; break; }
        }
        if (onScreen) w->setGeometry(r);
        else w->resize(r.size());
    }
    m_windowMaximized = g.value("maximized").toBool();
    m_normalGeometry = w->geometry();

    // Geometrie verzögert übernehmen: beim Maximieren kommen Größenänderungen vor dem Zustandswechsel
    m_geometryTimer.setSingleShot(true);
    m_geometryTimer.setInterval(300);
    connect(&m_geometryTimer, &QTimer::timeout, this, &PlayerApp::captureWindowGeometry);
    auto schedule = [this] { m_geometryTimer.start(); };
    connect(w, &QWindow::xChanged, this, schedule);
    connect(w, &QWindow::yChanged, this, schedule);
    connect(w, &QWindow::widthChanged, this, schedule);
    connect(w, &QWindow::heightChanged, this, schedule);
    connect(w, &QWindow::windowStateChanged, this, schedule);

    if (m_windowMaximized) w->showMaximized();
    else w->show();
}

void PlayerApp::captureWindowGeometry()
{
    if (!m_window || !m_window->isVisible()) return;
    const Qt::WindowStates st = m_window->windowStates();
    if (st & (Qt::WindowFullScreen | Qt::WindowMinimized)) return;   // Zustand vor dem Vollbild bleibt erhalten
    m_windowMaximized = st & Qt::WindowMaximized;
    if (st == Qt::WindowNoState) m_normalGeometry = m_window->geometry();
}

void PlayerApp::saveWindowGeometry()
{
    if (!m_window || !m_normalGeometry.isValid()) return;
    if (m_geometryTimer.isActive()) { m_geometryTimer.stop(); captureWindowGeometry(); }
    m_settings->setObject(QStringLiteral("window"), QJsonObject{
        {"x", m_normalGeometry.x()}, {"y", m_normalGeometry.y()},
        {"width", m_normalGeometry.width()}, {"height", m_normalGeometry.height()},
        {"maximized", m_windowMaximized}});
}

void PlayerApp::shutdown()
{
    beginShutdown();
    saveWindowGeometry();
    saveSession();
    if (m_plugins) m_plugins->shutdown();
    m_settings->flush();
}

void PlayerApp::beginShutdown()
{
    if (m_shuttingDown) return;
    m_shuttingDown = true;
    m_resumeTimer.stop();
    m_preloadTimer.stop();
    m_resolveTimeout.stop();
    ++m_loadGeneration;
    saveResume();
    cancelPendingResolve();
    clearStreamQualities();
    if (m_player) m_player->stop();
}

bool PlayerApp::savePlaylist(const QUrl &file)
{
    const bool ok = m_playlist->saveM3U(toLocalFile(file));
    showOsd(ok ? tr("Wiedergabeliste gespeichert") : tr("Speichern fehlgeschlagen"));
    return ok;
}

void PlayerApp::addSubtitle(const QUrl &file)
{
    m_player->addSubtitle(toLocalFile(file));
    showOsd(tr("Untertitel: ") + QFileInfo(toLocalFile(file)).fileName());
}

QString PlayerApp::snapshot()
{
    const QString dir = QDir(QStandardPaths::writableLocation(QStandardPaths::PicturesLocation)).filePath("UVE Player");
    const QString file = m_player->screenshot(dir);
    showOsd(tr("Bildschirmfoto: ") + QFileInfo(file).fileName(), 2500);
    return file;
}

QString PlayerApp::formatTime(double s) const
{
    if (!(s > 0)) s = 0;
    const qint64 t = qint64(s);
    const int h = int(t / 3600), m = int((t % 3600) / 60), sec = int(t % 60);
    return h > 0 ? QStringLiteral("%1:%2:%3").arg(h).arg(m, 2, 10, QChar('0')).arg(sec, 2, 10, QChar('0'))
                 : QStringLiteral("%1:%2").arg(m, 2, 10, QChar('0')).arg(sec, 2, 10, QChar('0'));
}

QVariantMap PlayerApp::mediaInfo() const
{
    QVariantMap m;
    const auto g = [this](const char *p) { return m_player->getProperty(QString::fromLatin1(p)); };
    m.insert(tr("Datei / Adresse"), m_player->path());
    m.insert(tr("Titel"), m_player->mediaTitle());
    m.insert(tr("Container"), g("file-format"));
    m.insert(tr("Dauer"), formatTime(m_player->duration()));
    m.insert(tr("Größe"), g("file-size").isValid() ? QString::number(g("file-size").toDouble() / 1048576.0, 'f', 1) + " MB" : QString("–"));
    m.insert(tr("Video-Codec"), g("video-codec"));
    m.insert(tr("Auflösung"), QStringLiteral("%1 × %2").arg(g("video-params/w").toInt()).arg(g("video-params/h").toInt()));
    m.insert(tr("Pixelformat"), g("video-params/pixelformat"));
    m.insert(tr("Farbraum"), QStringLiteral("%1 / %2").arg(g("video-params/primaries").toString(), g("video-params/gamma").toString()));
    m.insert(tr("Bildrate"), QString::number(g("container-fps").toDouble(), 'f', 3));
    m.insert(tr("Hardware-Dekodierung"), g("hwdec-current").toString().isEmpty() ? tr("nein (Software)") : g("hwdec-current"));
    m.insert(tr("Audio-Codec"), g("audio-codec-name"));
    m.insert(tr("Audio"), tr("%1 Kanäle · %2 Hz").arg(g("audio-params/channel-count").toInt()).arg(g("audio-params/samplerate").toInt()));
    m.insert(tr("Audiospuren"), m_player->audioTracks().size());
    m.insert(tr("Untertitelspuren"), m_player->subtitleTracks().size());
    m.insert(tr("Aktive Shader"), m_shaders->activeShaders().join(", "));
    return m;
}

void PlayerApp::clearRecentFiles() { m_settings->clearRecentFiles(); emit recentFilesChanged(); }

void PlayerApp::clearResumePositions()
{
    m_settings->setObject("resume", QJsonObject());
    showOsd(tr("Gemerkte Positionen gelöscht"));
}

void PlayerApp::openFolder(const QString &path) const
{
    if (QDesktopServices::openUrl(QUrl::fromLocalFile(path))) return;
#ifdef Q_OS_WIN
    // Rückfall, falls kein Standard-Handler registriert ist
    if (QFileInfo::exists(path)) QProcess::startDetached(QStringLiteral("explorer.exe"), {QDir::toNativeSeparators(path)});
#endif
}

void PlayerApp::openPluginFolder(bool user) const
{
    const QString dir = user ? QDir(m_settings->dataDir()).filePath(QStringLiteral("plugins"))
                             : QDir(QCoreApplication::applicationDirPath()).filePath(QStringLiteral("plugins"));
    QDir().mkpath(dir);   // vorher öffnete der Button einen nicht vorhandenen Ordner → es passierte nichts
    openFolder(dir);
}

void PlayerApp::showInExplorer(const QString &path) const
{
#ifdef Q_OS_WIN
    QProcess::startDetached("explorer.exe", {"/select,", QDir::toNativeSeparators(path)});
#else
    QDesktopServices::openUrl(QUrl::fromLocalFile(QFileInfo(path).absolutePath()));
#endif
}

void PlayerApp::copyText(const QString &text) const { QGuiApplication::clipboard()->setText(text); }

void PlayerApp::applyHwdec(const QString &mode)
{
    m_settings->setValue("hwdec", mode);
    m_player->setProperty("hwdec", mode);
    showOsd(tr("Hardware-Dekodierung: ") + mode);
}

// Skalierung der Videoausgabe: mpvs Standard (Lanczos, Linearlicht-/Sigmoid-Durchgänge) kostet je Bild mehrere
// Durchgänge über die ganze Fläche. "high" stellt genau die mpv-Standardwerte wieder her.
void PlayerApp::applyRenderQuality(const QString &mode)
{
    struct Option { const char *name, *balanced, *fast; };
    static const Option options[] = {
        {"scale", "catmull_rom", "bilinear"},
        {"cscale", "bilinear", "bilinear"},
        {"dscale", "hermite", "bilinear"},
        {"correct-downscaling", "yes", "no"},
        {"linear-downscaling", "no", "no"},
        {"sigmoid-upscaling", "no", "no"},
    };
    for (const auto &o : options) {
        const QString name = QString::fromLatin1(o.name);
        if (!m_renderDefaults.contains(name))
            m_renderDefaults.insert(name, m_player->getProperty(QStringLiteral("option-info/%1/default-value").arg(name)));
        const QVariant value = mode == QLatin1String("high") ? m_renderDefaults.value(name)
                             : mode == QLatin1String("fast") ? QVariant(QString::fromLatin1(o.fast))
                                                             : QVariant(QString::fromLatin1(o.balanced));
        if (!m_player->setProperty(name, value)) Logger::write("mpv", "Renderoption nicht gesetzt: " + name);
    }
}

void PlayerApp::setRenderQuality(const QString &mode)
{
    m_settings->setValue("renderQuality", mode);
    applyRenderQuality(mode);
}

QVariantList PlayerApp::audioDevices() const
{
    QVariantList out;
    for (const auto &d : m_player->getProperty("audio-device-list").toList()) {
        const auto m = d.toMap();
        out << QVariantMap{{"name", m.value("name")}, {"description", m.value("description")}};
    }
    return out;
}

void PlayerApp::setAudioDevice(const QString &name)
{
    m_settings->setValue("audioDevice", name);
    m_player->setProperty("audio-device", name.isEmpty() ? QStringLiteral("auto") : name);
}

// ---------------------------------------------------------------- Selbsttest
// Aufruf: uve-player --selftest <ausgabe.json> [dateien/urls …]
// Spielt jede Quelle an, prüft Zustand, Dekodierung, Ton, Shader-Kette und einen Sprung; schreibt JSON.
void PlayerApp::setSelftest(const QString &outFile, const QStringList &files)
{
    m_selftest = true;
    m_selftestOut = outFile;
    m_selftestFiles = files;
    // UI-Modus (UVE_SELFTEST_UI=1): Oberfläche mit echten Mausereignissen prüfen (Main.qml steuert)
    m_selftestUiMode = qEnvironmentVariableIntValue("UVE_SELFTEST_UI") == 1;
    QTimer::singleShot(1500, this, [this] {
        for (const auto &f : m_selftestFiles) m_playlist->add(media::expand({f}));
        m_selftestIndex = -1;
        if (m_selftestUiMode) { playIndex(0, 0); return; }
        runSelftestStep();
    });
    QTimer::singleShot(240000, this, [this] { Logger::write("selftest", "Zeitüberschreitung"); QCoreApplication::exit(2); });
}

void PlayerApp::reportSelftestUi(const QVariantMap &ui)
{
    m_selftestUi = ui;
    if (m_selftestUiMode && ui.value("done").toBool()) finishSelftest();
}

void PlayerApp::simulateClick(qreal x, qreal y, int button, bool doubleClick)
{
    if (!m_window) return;
    const QPointF local(x, y);
    const QPointF global = m_window->mapToGlobal(local);
    const Qt::MouseButton b = button == 2 ? Qt::RightButton : Qt::LeftButton;
    auto send = [&](QEvent::Type t, Qt::MouseButtons buttons) {
        QMouseEvent e(t, local, local, global, b, buttons, Qt::NoModifier);
        QCoreApplication::sendEvent(m_window, &e);
    };
    send(QEvent::MouseButtonPress, b);
    send(QEvent::MouseButtonRelease, Qt::NoButton);
    if (doubleClick) {
        send(QEvent::MouseButtonPress, b);
        send(QEvent::MouseButtonDblClick, b);
        send(QEvent::MouseButtonRelease, Qt::NoButton);
    }
}

void PlayerApp::simulateMove(qreal x, qreal y)
{
    if (!m_window) return;
    const QPointF local(x, y);
    QMouseEvent e(QEvent::MouseMove, local, local, m_window->mapToGlobal(local), Qt::NoButton, Qt::NoButton, Qt::NoModifier);
    QCoreApplication::sendEvent(m_window, &e);
}

void PlayerApp::simulateWheel(qreal x, qreal y, int angleDeltaY)
{
    if (!m_window) return;
    const QPointF local(x, y);
    QWheelEvent e(local, m_window->mapToGlobal(local), QPoint(), QPoint(0, angleDeltaY), Qt::NoButton, Qt::NoModifier,
                  Qt::NoScrollPhase, false);
    QCoreApplication::sendEvent(m_window, &e);
}

void PlayerApp::emitMediaKey(const QString &action)
{
    // Eine Tastenbetätigung kann mehrfach ankommen (Tastenereignis, WM_APPCOMMAND, Windows-Mediensteuerung) → nur einmal ausführen
    if (m_lastMediaKey.isValid() && m_lastMediaKey.elapsed() < 300) return;
    m_lastMediaKey.start();
    Logger::write("app", "Medientaste: " + action);
    emit mediaKey(action);
}

void PlayerApp::updateMediaKeys()
{
    if (!m_mediaKeys->available()) return;
    using S = MediaKeys::Status;
    switch (m_player->state()) {
    case MpvController::Idle: m_mediaKeys->setStatus(m_playlist->count() > 0 ? S::Stopped : S::Closed); break;
    case MpvController::Ended:
    case MpvController::Error: m_mediaKeys->setStatus(S::Stopped); break;
    default: m_mediaKeys->setStatus(m_player->paused() ? S::Paused : S::Playing); break;
    }
    QString title = m_playlist->titleAt(m_playlist->currentIndex());
    if (title.isEmpty()) title = m_player->mediaTitle();
    if (title != m_mediaKeysTitle || m_player->hasVideo() != m_mediaKeysVideo) {
        m_mediaKeysTitle = title;
        m_mediaKeysVideo = m_player->hasVideo();
        m_mediaKeys->setTitle(title.isEmpty() ? QStringLiteral("UVE Player") : title, QString(), m_mediaKeysVideo);
    }
}

// Mausrad über Listen und Seiten (Flickable/ListView/ScrollView): selbst scrollen. Qt setzt pro Raste eine
// Mindestgeschwindigkeit an, dadurch hätte die Scroll-Empfindlichkeit dort kaum Wirkung. Die Raddrehung ist zu
// diesem Zeitpunkt bereits mit der Empfindlichkeit skaliert (Fensterfilter).
bool PlayerApp::scrollFlickable(QQuickItem *it, QWheelEvent *w)
{
    if (!it->isEnabled() || !it->property("interactive").toBool()) return false;
    const qreal contentH = it->property("contentHeight").toReal(), viewH = it->height();
    const qreal originY = it->property("originY").toReal();
    const qreal top = originY - it->property("topMargin").toReal();
    const qreal bottom = originY + contentH + it->property("bottomMargin").toReal() - viewH;
    if (bottom <= top + 0.5) return false;   // nichts zu scrollen → Qt reicht an das äußere Element weiter
    const bool pixel = !w->pixelDelta().isNull();
    // Windows-Einstellung „Zeilen pro Raste“, mindestens 3 (= 120 px pro Raste bei 100 %)
    const qreal lines = std::max(3, QGuiApplication::styleHints()->wheelScrollLines());
    const qreal dy = pixel ? w->pixelDelta().y() : w->angleDelta().y() / 120.0 * lines * 40.0;
    if (dy == 0) return false;
    const bool same = m_wheelAnim && m_wheelAnim->targetObject() == it && m_wheelAnim->state() == QAbstractAnimation::Running;
    const qreal from = it->property("contentY").toReal();
    const qreal target = std::clamp((same ? m_wheelTarget : from) - dy, top, bottom);
    QMetaObject::invokeMethod(it, "cancelFlick");
    if (!m_wheelAnim) {
        m_wheelAnim = new QPropertyAnimation(this);
        m_wheelAnim->setPropertyName("contentY");
        m_wheelAnim->setEasingCurve(QEasingCurve::OutCubic);
        m_wheelAnim->setDuration(140);
    }
    m_wheelAnim->stop();
    m_wheelTarget = target;
    if (pixel) { it->setProperty("contentY", target); return true; }   // Touchpad: direkt folgen
    m_wheelAnim->setTargetObject(it);
    m_wheelAnim->setStartValue(from);
    m_wheelAnim->setEndValue(target);
    m_wheelAnim->start();
    return true;
}

bool PlayerApp::eventFilter(QObject *watched, QEvent *event)
{
    if (watched == m_window && event->type() == QEvent::Close) beginShutdown();
    if (event->type() == QEvent::KeyPress && watched == m_window) {
        // Medientasten bei aktivem Fenster (Qt meldet sie als Tasten); im Hintergrund kommt dasselbe über MediaKeys
        static const QHash<int, QString> keys{{Qt::Key_MediaTogglePlayPause, "play.toggle"}, {Qt::Key_MediaPlay, "play.play"},
                                              {Qt::Key_MediaPause, "play.pause"}, {Qt::Key_MediaStop, "play.stop"},
                                              {Qt::Key_MediaNext, "play.next"}, {Qt::Key_MediaPrevious, "play.prev"}};
        const auto *k = static_cast<QKeyEvent *>(event);
        const auto it = keys.constFind(k->key());
        if (it != keys.cend()) {
            if (!k->isAutoRepeat()) emitMediaKey(*it);
            return true;
        }
    }
    if (event->type() == QEvent::Wheel && watched != m_window) {
        // Zustellung an ein Element (App-weiter Filter): Listen/Seiten selbst scrollen
        auto *item = qobject_cast<QQuickItem *>(watched);
        auto *we = static_cast<QWheelEvent *>(event);
        if (item && item->inherits("QQuickFlickable") && we->angleDelta().y() != 0
            && !(we->modifiers() & (Qt::ControlModifier | Qt::ShiftModifier)) && scrollFlickable(item, we)) {
            event->accept();
            return true;
        }
        return false;
    }
    if (event->type() != QEvent::Wheel || m_forwardingWheel || watched != m_window) return QObject::eventFilter(watched, event);
    auto *w = static_cast<QWheelEvent *>(event);
    const double f = std::clamp(m_settings->value("wheelSensitivity", 100).toInt(), 25, 400) / 100.0;
    if (qFuzzyCompare(f, 1.0)) return false;
    // Übrige Ziele (z. B. Lautstärke über dem Video): gleiches Ereignis mit skalierten Werten weiterreichen
    const QPoint angle(qRound(w->angleDelta().x() * f), qRound(w->angleDelta().y() * f));
    const QPoint pixel(qRound(w->pixelDelta().x() * f), qRound(w->pixelDelta().y() * f));
    QWheelEvent scaled(w->position(), w->globalPosition(), pixel, angle, w->buttons(), w->modifiers(), w->phase(), w->inverted(),
                       w->source(), w->pointingDevice());
    scaled.setTimestamp(w->timestamp());
    m_forwardingWheel = true;
    QCoreApplication::sendEvent(watched, &scaled);
    m_forwardingWheel = false;
    event->setAccepted(scaled.isAccepted());
    return true;
}

void PlayerApp::simulateDrag(qreal x1, qreal y1, qreal x2, qreal y2)
{
    if (!m_window) return;
    auto send = [this](QEvent::Type t, QPointF local, Qt::MouseButton button, Qt::MouseButtons buttons) {
        QMouseEvent e(t, local, local, m_window->mapToGlobal(local), button, buttons, Qt::NoModifier);
        QCoreApplication::sendEvent(m_window, &e);
    };
    send(QEvent::MouseMove, {x1, y1}, Qt::NoButton, Qt::NoButton);
    send(QEvent::MouseButtonPress, {x1, y1}, Qt::LeftButton, Qt::LeftButton);
    for (int i = 1; i <= 8; ++i)
        send(QEvent::MouseMove, {x1 + (x2 - x1) * i / 8, y1 + (y2 - y1) * i / 8}, Qt::NoButton, Qt::LeftButton);
    send(QEvent::MouseButtonRelease, {x2, y2}, Qt::LeftButton, Qt::NoButton);
}

double PlayerApp::selftestInkShare(qreal x, qreal y, qreal w, qreal h) const
{
    if (!m_window) return 0;
    const QImage img = m_window->grabWindow();
    const qreal dpr = img.devicePixelRatio();
    const QRect r = QRectF(x * dpr, y * dpr, w * dpr, h * dpr).toRect().intersected(img.rect());
    if (r.isEmpty()) return 0;
    const QColor bg = img.pixelColor(r.topLeft());
    qint64 ink = 0;
    for (int py = r.top(); py <= r.bottom(); ++py) {
        for (int px = r.left(); px <= r.right(); ++px) {
            const QColor c = img.pixelColor(px, py);
            if (std::abs(c.redF() - bg.redF()) + std::abs(c.greenF() - bg.greenF()) + std::abs(c.blueF() - bg.blueF()) > 0.5) ++ink;
        }
    }
    return double(ink) / (qint64(r.width()) * r.height());
}

QVariantMap PlayerApp::sampleWindow(qreal x, qreal y, qreal w, qreal h) const
{
    if (!m_window) return {};
    const QImage img = m_window->grabWindow();
    const qreal dpr = img.devicePixelRatio();
    const QRect r = QRectF(x * dpr, y * dpr, w * dpr, h * dpr).toRect().intersected(img.rect());
    double sr = 0, sg = 0, sb = 0, sat = 0;
    qint64 n = 0;
    for (int py = r.top(); py <= r.bottom(); py += 4) {
        for (int px = r.left(); px <= r.right(); px += 4) {
            const QColor c = img.pixelColor(px, py);
            sr += c.redF(); sg += c.greenF(); sb += c.blueF();
            const double mx = std::max({c.redF(), c.greenF(), c.blueF()}), mn = std::min({c.redF(), c.greenF(), c.blueF()});
            sat += mx - mn;
            ++n;
        }
    }
    if (n == 0) return {};
    return {{"r", sr / n}, {"g", sg / n}, {"b", sb / n}, {"chroma", sat / n}, {"samples", n}};
}

void PlayerApp::finishSelftest()
{
    // Abschluss: Ergebnis schreiben; Screenshot übernimmt main.cpp über selftestScreenshot
    bool ok = !m_selftestResults.isEmpty() || m_playlist->count() == 0 || m_selftestUiMode;
    for (const auto &r : m_selftestResults) ok = ok && r.toMap().value("ok").toBool();
    if (m_selftestUiMode) ok = ok && m_selftestUi.value("ok").toBool();
    {
        QJsonObject out{
            {"ok", ok}, {"version", version()}, {"mpv", mpvVersion()}, {"mpvLibrary", m_mpvLibrary}, {"qt", qtVersion()},
            {"safeMode", safeMode()}, {"results", QJsonArray::fromVariantList(m_selftestResults)},
            {"plugins", QJsonArray::fromVariantList([this] {
                 QVariantList l;
                 if (m_plugins) for (const auto &p : m_plugins->plugins()) {
                     auto m = p.toMap(); m.remove("controller");
                     l << QVariantMap{{"id", m.value("id")}, {"state", m.value("state")}, {"error", m.value("error")}, {"version", m.value("version")}};
                 }
                 return l; }())},
            {"activeShaders", QJsonArray::fromStringList(m_shaders->activeShaders())},
            {"shaderError", m_shaders->lastError()},
            {"ui", QJsonObject::fromVariantMap(m_selftestUi)},
            {"proxyStatus", m_proxyStatus},
            {"proxyStats", QJsonObject::fromVariantMap(proxyStats())},
        };
        QSaveFile f(m_selftestOut);
        if (f.open(QIODevice::WriteOnly)) { f.write(QJsonDocument(out).toJson()); f.commit(); }
        emit selftestScreenshot(QFileInfo(m_selftestOut).absolutePath() + "/selftest-" + (m_selftestUiMode ? QStringLiteral("ui") : QString::number(m_selftestResults.size())) + ".png");
        QTimer::singleShot(800, this, [ok] { QCoreApplication::exit(ok ? 0 : 1); });
    }
}

void PlayerApp::runSelftestStep()
{
    ++m_selftestIndex;
    if (m_selftestIndex >= m_playlist->count()) { finishSelftest(); return; }
    playIndex(m_selftestIndex, 0);
    const qint64 started = QDateTime::currentMSecsSinceEpoch();
    auto *poll = new QTimer(this);
    poll->setInterval(250);
    connect(poll, &QTimer::timeout, this, [this, poll, started] {
        const qint64 elapsed = QDateTime::currentMSecsSinceEpoch() - started;
        // UVE_SELFTEST_PLAYSEC: länger abspielen (z. B. Ruckel-Messung); Standard 2 s
        const double playSec = qEnvironmentVariableIsSet("UVE_SELFTEST_PLAYSEC") ? qEnvironmentVariable("UVE_SELFTEST_PLAYSEC").toDouble() : 2.0;
        const bool playing = m_player->state() == MpvController::Playing && m_player->position() > playSec;
        const bool failed = m_player->state() == MpvController::Error;
        if (!playing && !failed && elapsed < 45000) return;
        poll->stop();
        poll->deleteLater();
        QVariantMap r{
            {"source", m_playlist->pathAt(m_selftestIndex)}, {"state", QVariant::fromValue(m_player->state()).toString()},
            {"error", m_player->errorString()}, {"position", m_player->position()}, {"duration", m_player->duration()},
            {"audioTracks", m_player->audioTracks().size()}, {"subtitleTracks", m_player->subtitleTracks().size()}, {"sid", m_player->getProperty("sid")},
            {"title", m_player->mediaTitle()}, {"startMs", elapsed},
            {"hwdec", m_player->getProperty("hwdec-current")}, {"vo", m_player->getProperty("current-vo")},
            {"videoCodec", m_player->getProperty("video-codec")}, {"audioCodec", m_player->getProperty("audio-codec-name")},
            {"width", m_player->getProperty("video-params/w")}, {"height", m_player->getProperty("video-params/h")},
            {"glslShaders", m_player->getProperty("glsl-shaders")}, {"droppedFrames", m_player->getProperty("frame-drop-count")},
            {"audioPts", m_player->getProperty("audio-pts")},
            {"decoderDrops", m_player->getProperty("decoder-frame-drop-count")},
            {"voDelayedFrames", m_player->getProperty("vo-delayed-frame-count")},
            {"mistimedFrames", m_player->getProperty("mistimed-frame-count")},
            {"eq", QVariantMap{{"brightness", m_player->getProperty("brightness")}, {"contrast", m_player->getProperty("contrast")},
                               {"saturation", m_player->getProperty("saturation")}, {"hue", m_player->getProperty("hue")}}},
        };
        if (!playing) { r.insert("ok", false); m_selftestResults << r; runSelftestStep(); return; }
        // Sprung auf 40 % (bei Livestreams übersprungen)
        const double d = m_player->duration();
        if (d > 20 && m_player->seekable()) {
            const double target = d * 0.4;
            m_player->seek(target);
            const qint64 seekStart = QDateTime::currentMSecsSinceEpoch();
            auto *wait = new QTimer(this);
            wait->setInterval(200);
            connect(wait, &QTimer::timeout, this, [this, wait, r, target, seekStart]() mutable {
                const qint64 el = QDateTime::currentMSecsSinceEpoch() - seekStart;
                const bool reached = std::abs(m_player->position() - target) < 5 && m_player->state() == MpvController::Playing;
                if (!reached && el < 20000) return;
                wait->stop(); wait->deleteLater();
                r.insert("seekTarget", target);
                r.insert("seekReached", reached);
                r.insert("seekMs", el);
                r.insert("positionAfterSeek", m_player->position());
                r.insert("ok", reached);
                m_selftestResults << r;
                QTimer::singleShot(1500, this, &PlayerApp::runSelftestStep);
            });
            wait->start();
        } else {
            r.insert("ok", true);
            r.insert("live", d <= 0);
            m_selftestResults << r;
            QTimer::singleShot(1500, this, &PlayerApp::runSelftestStep);
        }
    });
    poll->start();
}

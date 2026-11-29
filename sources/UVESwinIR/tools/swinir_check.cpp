// Headless check of UVESwinIR: loads the plugin module against a fake host whose "video frame" is a picture file,
// runs every model through ONNX Runtime (real inference), cancels a job, saves, uses the CPU path and loads both pages.
//   swinir_check <uveswinir.dll> <data dir> <picture> <out dir>
#include "PluginApi.h"

#include <QDir>
#include <QElapsedTimer>
#include <QFileInfo>
#include <QGuiApplication>
#include <QImage>
#include <QPluginLoader>
#include <QQmlComponent>
#include <QQmlEngine>
#include <QTimer>
#include <cstdio>

namespace {

int g_fail = 0;
void check(bool ok, const QString &what)
{
    std::printf("%s  %s\n", ok ? "OK  " : "FAIL", qPrintable(what));
    if (!ok) ++g_fail;
}

class FakeHost : public uve::IPlayerHost
{
public:
    QString dataDir;
    QJsonObject settings;
    QImage frame;
    bool paused = false;
    int modalOpens = 0;
    QStringList osd;
    QString hostVersion() const override { return QStringLiteral("1.3.3"); }
    int apiVersion() const override { return 1; }
    QJsonObject loadPluginSettings(const QString &) const override { return settings; }
    void savePluginSettings(const QString &, const QJsonObject &s) override { settings = s; }
    QString pluginDataDir(const QString &) const override { return dataDir; }
    QString stage;
    void setShaderStage(const QString &, const QString &file) override { stage = file; }
    void showOsd(const QString &text, int) override { osd << text; }
    void log(const QString &, const QString &, const QString &m) override { std::printf("      log: %s\n", qPrintable(m)); }
    QString currentMediaPath() const override { return QStringLiteral("C:/videos/Test Clip.mkv"); }
    double currentPosition() const override { return 3725; }
    bool isPaused() const override { return paused; }
    void setPaused(bool p) override { paused = p; }
    QImage grabVideoFrame(int maxWidth) override { return frame.width() > maxWidth ? frame.scaledToWidth(maxWidth) : frame; }
    QVariant call(const QString &, const QString &command, const QVariantMap &args, QString *) override
    {
        if (command == QLatin1String("app.info")) return QVariantMap{{"language", "de"}};
        if (command == QLatin1String("mpv.get") && args.value("name") == QLatin1String("video-params/w")) return frame.width();
        if (command == QLatin1String("modal.open")) { ++modalOpens; return true; }
        return {};
    }
};

// Waits for finished(bool); returns its argument, false on timeout
bool waitFinished(QObject *c, int timeoutMs)
{
    if (c->property("busy").toBool()) {
        QEventLoop loop;
        auto conn = QObject::connect(c, SIGNAL(finished(bool)), &loop, SLOT(quit()));
        QTimer::singleShot(timeoutMs, &loop, &QEventLoop::quit);
        loop.exec();
        QObject::disconnect(conn);
    }
    return !c->property("busy").toBool() && !c->property("resultUrl").toString().isEmpty() && !c->property("error").toBool();
}

} // namespace

int main(int argc, char **argv)
{
    qputenv("QT_QPA_PLATFORM", "offscreen");
    QGuiApplication app(argc, argv);
    if (argc < 5) return 2;
    FakeHost host;
    host.dataDir = QString::fromLocal8Bit(argv[2]);
    QDir(host.dataDir).removeRecursively();
    QDir().mkpath(host.dataDir);
    host.frame = QImage(QString::fromLocal8Bit(argv[3]));
    const QString out = QString::fromLocal8Bit(argv[4]);
    QDir().mkpath(out);
    check(!host.frame.isNull(), QStringLiteral("test picture %1×%2").arg(host.frame.width()).arg(host.frame.height()));

    // Model download from a local server (UVESWINIR_TEST_BASE), like raw.githubusercontent.com in real use
    if (qEnvironmentVariableIsSet("UVESWINIR_TEST_BASE"))
        host.settings.insert("downloadBase", qEnvironmentVariable("UVESWINIR_TEST_BASE"));

    QPluginLoader loader(QString::fromLocal8Bit(argv[1]));
    check(loader.metaData().value("MetaData").toObject().value("id").toString() == QLatin1String("org.uveplayer.uveswinir"), "embedded manifest id");
    QObject *inst = loader.instance();
    if (!inst) { std::printf("%s\n", qPrintable(loader.errorString())); return 1; }
    auto *plugin = qobject_cast<uve::IPlayerPlugin *>(inst);
    auto *events = qobject_cast<uve::IPluginEvents *>(inst);
    QString err;
    check(plugin && events && plugin->initialize(&host, &err), "initialize");
    plugin->activate();
    QObject *c = plugin->controller();
    c->setProperty("saveDir", out + QStringLiteral("/saved"));

    if (qEnvironmentVariableIsSet("UVESWINIR_EXPECT_DOWNLOAD_FAIL")) {   // damaged part on the server
        c->setProperty("model", 0);
        check(!c->property("modelInstalled").toBool(), "real ×2 not installed");
        QMetaObject::invokeMethod(c, "downloadModel");
        waitFinished(c, 300000);
        std::printf("      status: %s\n", qPrintable(c->property("status").toString()));
        check(!c->property("modelInstalled").toBool() && c->property("error").toBool(), "damaged download is rejected");
        std::printf("%s\n", g_fail ? "FAILED" : "ALL PASSED");
        return g_fail ? 1 : 0;
    }
    c->setProperty("model", 0);
    check(!c->property("modelInstalled").toBool() && c->property("modelDownloadSize").toString() == "28.6 MB", "real ×2 not in the package (28.6 MB to download)");
    c->setProperty("model", 2);
    check(c->property("modelInstalled").toBool(), "lightweight ×2 is in the package");

    const char *names[] = {"real-x2", "real-x4", "light-x2"};
    const int scales[] = {2, 4, 2};
    for (int m = 0; m < 3; ++m) {
        c->setProperty("model", m);
        host.paused = false;
        QElapsedTimer t; t.start();
        events->onEvent("action.triggered", {{"id", "frame"}});   // hotkey / menu
        check(c->property("busy").toBool() && host.paused && host.modalOpens > 0, QStringLiteral("%1: started, playback paused, window opened").arg(names[m]));
        bool ok = waitFinished(c, 600000);
        if (ok && c->property("resultUrl").toString().isEmpty()) ok = false;
        if (m < 2) check(c->property("modelInstalled").toBool(), QStringLiteral("%1: downloaded, checked and installed").arg(names[m]));
        const int w = c->property("resultWidth").toInt(), h = c->property("resultHeight").toInt();
        std::printf("      %s\n", qPrintable(c->property("resultInfo").toString()));
        check(ok && w == host.frame.width() * scales[m] && h == host.frame.height() * scales[m],
              QStringLiteral("%1: result %2×%3 in %4 s").arg(names[m]).arg(w).arg(h).arg(t.elapsed() / 1000.0, 0, 'f', 1));
        const QString url = c->property("resultUrl").toString();
        QImage(QUrl(url).toLocalFile()).save(QDir(out).filePath(QStringLiteral("%1.png").arg(names[m])));
    }

    QString saved;
    QMetaObject::invokeMethod(c, "saveResult", Q_RETURN_ARG(QString, saved));
    check(!saved.isEmpty() && QFileInfo::exists(saved) && saved.contains("Test Clip_01-02-05_swinir-x2"), QStringLiteral("save: %1").arg(saved));

    // Cancel: real ×4 on a larger picture, cancel after the first tile
    c->setProperty("model", 1);
    host.frame = host.frame.scaled(host.frame.width() * 2, host.frame.height() * 2);
    QMetaObject::invokeMethod(c, "enhanceFrame");
    QEventLoop wait;
    QObject::connect(c, SIGNAL(progressChanged()), &wait, SLOT(quit()));
    QTimer::singleShot(60000, &wait, &QEventLoop::quit);
    while (c->property("busy").toBool() && c->property("progress").toDouble() <= 0) wait.exec();
    QMetaObject::invokeMethod(c, "cancel");
    waitFinished(c, 60000);
    check(!c->property("busy").toBool() && c->property("status").toString().contains("Abgebrochen"), "cancel stops the job");

    // CPU path (small picture, lightweight model)
    host.frame = QImage(QString::fromLocal8Bit(argv[3])).copy(0, 0, 160, 120);
    c->setProperty("useGpu", false);
    c->setProperty("model", 2);
    QMetaObject::invokeMethod(c, "enhanceFrame");
    const bool cpuOk = waitFinished(c, 600000);
    std::printf("      %s\n", qPrintable(c->property("resultInfo").toString()));
    check(cpuOk && c->property("resultInfo").toString().contains("CPU"), "CPU path works");

    // Missing frame
    host.frame = QImage();
    QMetaObject::invokeMethod(c, "enhanceFrame");
    check(c->property("error").toBool() && !c->property("busy").toBool(), "no video frame → message");

    // Real-time mode (shader stage)
    check(host.stage.isEmpty(), "real time off by default");
    events->onEvent("action.triggered", {{"id", "realtime"}});
    check(host.stage.endsWith("swinir-rt-fast.glsl") && QFileInfo::exists(host.stage), QStringLiteral("hotkey: real time on → %1").arg(host.stage));
    c->setProperty("realtimeQuality", 1);
    check(host.stage.endsWith("swinir-rt-quality.glsl"), "quality level → quality shader");
    c->setProperty("realtimeAlways", true);
    {
        QFile f(host.stage);
        const bool open = f.open(QIODevice::ReadOnly);
        const QByteArray glsl = open ? f.readAll() : QByteArray();
        check(open && glsl.contains("//!HOOK LUMA") && !glsl.contains("//!WHEN"), "also without enlarging → copy without //!WHEN");
    }
    std::printf("      status: %s\n", qPrintable(c->property("realtimeStatus").toString()));
    const QString generated = host.stage;
    c->setProperty("realtimeAlways", false);
    check(host.stage.endsWith("swinir-rt-quality.glsl") && !QFileInfo::exists(generated), "back to the original file, copy removed");
    plugin->suspend();
    check(host.stage.isEmpty(), "suspend removes the stage");
    plugin->activate();
    check(!host.stage.isEmpty(), "activate restores the stage");
    plugin->onShaderError("compile error");
    check(host.stage.isEmpty() && !c->property("realtime").toBool() && c->property("realtimeError").toBool(), "shader error → real time off + message");

    QQmlEngine engine;
    for (const char *page : {"qrc:/uveswinir/SwinIRPanel.qml", "qrc:/uveswinir/SwinIRResult.qml"}) {
        QQmlComponent comp(&engine, QUrl(QString::fromLatin1(page)));
        QObject *o = comp.createWithInitialProperties({{"controller", QVariant::fromValue(c)}});
        if (!o) std::printf("%s\n", qPrintable(comp.errorString()));
        check(o != nullptr, QStringLiteral("page loads: %1").arg(QString::fromLatin1(page)));
        delete o;
    }
    plugin->deactivate();
    std::printf("%s\n", g_fail ? "FAILED" : "ALL PASSED");
    return g_fail ? 1 : 0;
}

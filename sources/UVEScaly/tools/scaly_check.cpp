// Headless check of UVEScaly: loads the plugin module against a fake host (switching, presets, hotkeys, adaptive level,
// errors, settings page) and then renders the shader stages the plugin hands over through libmpv's render API into an
// offscreen OpenGL FBO (no visible window, no focus change).
//   scaly_check <uvescaly.dll> <data dir> [video] [out dir]
#include "PluginApi.h"

#include <mpv/client.h>
#include <mpv/render_gl.h>

#include <QDir>
#include <QElapsedTimer>
#include <QFile>
#include <QFileInfo>
#include <QGuiApplication>
#include <QImage>
#include <QOffscreenSurface>
#include <QOpenGLContext>
#include <QOpenGLFramebufferObject>
#include <QOpenGLFunctions>
#include <QPluginLoader>
#include <QQmlComponent>
#include <QQmlEngine>
#include <QThread>
#include <QTimer>
#include <clocale>
#include <cmath>
#include <cstdio>

namespace {

int g_fail = 0;
void check(bool ok, const char *what)
{
    std::printf("%s  %s\n", ok ? "OK  " : "FAIL", what);
    if (!ok) ++g_fail;
}

class FakeHost : public uve::IPlayerHost
{
public:
    QString dataDir;
    QJsonObject settings;
    QString stage;
    QStringList osd;
    QVariantMap mpv{{"video-params/h", 360}, {"pause", false}, {"frame-drop-count", 0}, {"estimated-vf-fps", 30.0}};
    QString hostVersion() const override { return QStringLiteral("1.3.3"); }
    int apiVersion() const override { return 1; }
    QJsonObject loadPluginSettings(const QString &) const override { return settings; }
    void savePluginSettings(const QString &, const QJsonObject &s) override { settings = s; }
    QString pluginDataDir(const QString &) const override { return dataDir; }
    void setShaderStage(const QString &, const QString &file) override { stage = file; }
    void showOsd(const QString &text, int) override { osd << text; }
    void log(const QString &, const QString &, const QString &) override {}
    QString currentMediaPath() const override { return {}; }
    double currentPosition() const override { return 0; }
    bool isPaused() const override { return false; }
    void setPaused(bool) override {}
    QImage grabVideoFrame(int) override { return {}; }
    QVariant call(const QString &, const QString &command, const QVariantMap &args, QString *error) override
    {
        if (command == QLatin1String("app.info")) return QVariantMap{{"language", "de"}};
        if (command == QLatin1String("mpv.get")) return mpv.value(args.value("name").toString());
        if (error) *error = QStringLiteral("unknown command");
        return {};
    }
};

void spin(int ms)
{
    QEventLoop loop;
    QTimer::singleShot(ms, &loop, &QEventLoop::quit);
    loop.exec();
}

QString readAll(const QString &stage)
{
    QString s;
    for (const QString &f : stage.split('\n', Qt::SkipEmptyParts)) {
        QFile in(f);
        if (in.open(QIODevice::ReadOnly)) s += QString::fromUtf8(in.readAll());
    }
    return s;
}

// The plugin deletes its generated files when the stage changes: keep copies for rendering later
QString snapshot(const QString &stage, const QString &dir)
{
    static int n = 0;
    QStringList out;
    for (const QString &f : stage.split(QChar(10), Qt::SkipEmptyParts)) {
        if (!QFileInfo(f).fileName().startsWith(QLatin1String("uvescaly-"))) { out << f; continue; }
        const QString copy = QDir(dir).filePath(QStringLiteral("snap-%1-%2").arg(++n).arg(QFileInfo(f).fileName()));
        QFile::copy(f, copy);
        out << copy;
    }
    return out.join(QChar(10));
}

void *procAddr(void *, const char *name)
{
    auto *c = QOpenGLContext::currentContext();
    return c ? reinterpret_cast<void *>(c->getProcAddress(QByteArray(name))) : nullptr;
}

int g_mpvErrors = 0;
void drain(mpv_handle *h, bool *flag = nullptr, int event = 0)
{
    while (mpv_event *e = mpv_wait_event(h, 0)) {
        if (e->event_id == MPV_EVENT_NONE) break;
        if (flag && e->event_id == event) *flag = true;
        if (e->event_id == MPV_EVENT_LOG_MESSAGE) {
            auto *m = static_cast<mpv_event_log_message *>(e->data);
            if (!qstrcmp(m->level, "error") || !qstrcmp(m->level, "fatal")) {
                std::fprintf(stderr, "    mpv [%s] %s: %s", m->prefix, m->level, m->text);
                ++g_mpvErrors;
            }
        }
    }
}

struct RenderResult { QImage image; double ms = 0; int errors = 0; };

// Renders `video` at 1 s with the stage files (as the player's ShaderChain sets them) into a 1920×1080 FBO
RenderResult render(QOpenGLContext &gl, const QString &video, const QString &stage)
{
    RenderResult r;
    g_mpvErrors = 0;
    QOpenGLFramebufferObject fbo(1920, 1080);
    std::setlocale(LC_NUMERIC, "C");
    mpv_handle *h = mpv_create();
    mpv_set_option_string(h, "vo", "libmpv");
    mpv_set_option_string(h, "ao", "null");
    mpv_set_option_string(h, "hwdec", "no");
    mpv_set_option_string(h, "pause", "yes");
    mpv_set_option_string(h, "keep-open", "yes");
    mpv_request_log_messages(h, "warn");
    mpv_initialize(h);
    for (const QString &f : stage.split('\n', Qt::SkipEmptyParts)) {
        const QByteArray p = f.toUtf8();
        const char *cmd[] = {"change-list", "glsl-shaders", "append", p.constData(), nullptr};
        mpv_command(h, cmd);
    }
    mpv_opengl_init_params init{&procAddr, nullptr};
    mpv_render_param params[] = {{MPV_RENDER_PARAM_API_TYPE, const_cast<char *>(MPV_RENDER_API_TYPE_OPENGL)},
                                 {MPV_RENDER_PARAM_OPENGL_INIT_PARAMS, &init}, {MPV_RENDER_PARAM_INVALID, nullptr}};
    mpv_render_context *ctx = nullptr;
    mpv_render_context_create(&ctx, h, params);
    const QByteArray v = video.toUtf8();
    const char *load[] = {"loadfile", v.constData(), nullptr};
    mpv_command(h, load);
    bool loaded = false, restarted = false;
    QElapsedTimer t; t.start();
    while (!loaded && t.elapsed() < 15000) { drain(h, &loaded, MPV_EVENT_FILE_LOADED); QThread::msleep(5); }
    const char *seek[] = {"seek", "1.0", "absolute+exact", nullptr};
    mpv_command(h, seek);
    t.restart();
    while (!restarted && t.elapsed() < 15000) { drain(h, &restarted, MPV_EVENT_PLAYBACK_RESTART); QThread::msleep(5); }
    auto draw = [&] {
        mpv_opengl_fbo mfbo{int(fbo.handle()), fbo.width(), fbo.height(), 0};
        int flip = 0, block = 0;
        mpv_render_param p[] = {{MPV_RENDER_PARAM_OPENGL_FBO, &mfbo}, {MPV_RENDER_PARAM_FLIP_Y, &flip},
                                {MPV_RENDER_PARAM_BLOCK_FOR_TARGET_TIME, &block}, {MPV_RENDER_PARAM_INVALID, nullptr}};
        mpv_render_context_render(ctx, p);
        gl.functions()->glFinish();
    };
    t.restart();
    while (t.elapsed() < 1200) {
        drain(h);
        if (mpv_render_context_update(ctx) & MPV_RENDER_UPDATE_FRAME) draw();
        QThread::msleep(2);
    }
    draw();
    r.image = fbo.toImage().convertToFormat(QImage::Format_RGB32);
    const char *play[] = {"set", "pause", "no", nullptr};
    mpv_command(h, play);
    double total = 0;
    int n = 0;
    t.restart();
    while (t.elapsed() < 2000 && n < 40) {
        drain(h);
        if (mpv_render_context_update(ctx) & MPV_RENDER_UPDATE_FRAME) {
            QElapsedTimer rt; rt.start();
            draw();
            if (n++ >= 3) total += rt.nsecsElapsed() / 1e6;
        } else {
            QThread::yieldCurrentThread();
        }
    }
    r.ms = n > 3 ? total / (n - 3) : 0;
    drain(h);
    r.errors = g_mpvErrors;
    mpv_render_context_free(ctx);
    mpv_terminate_destroy(h);
    return r;
}

double meanDiff(const QImage &a, const QImage &b)
{
    double sum = 0;
    int n = 0;
    for (int y = 0; y < a.height(); y += 4) {
        const auto *la = reinterpret_cast<const QRgb *>(a.constScanLine(y));
        const auto *lb = reinterpret_cast<const QRgb *>(b.constScanLine(y));
        for (int x = 0; x < a.width(); x += 4, ++n)
            sum += std::abs(qRed(la[x]) - qRed(lb[x])) + std::abs(qGreen(la[x]) - qGreen(lb[x])) + std::abs(qBlue(la[x]) - qBlue(lb[x]));
    }
    return sum / (3.0 * n);
}

} // namespace

int main(int argc, char **argv)
{
    QGuiApplication app(argc, argv);   // Windows: QOffscreenSurface = hidden native window
    if (argc < 3) return 2;
    FakeHost host;
    host.dataDir = QString::fromLocal8Bit(argv[2]);
    QDir(host.dataDir).removeRecursively();
    QDir().mkpath(host.dataDir);
    const QString snapDir = host.dataDir + QStringLiteral("-snap");
    QDir(snapDir).removeRecursively();
    QDir().mkpath(snapDir);

    QPluginLoader loader(QString::fromLocal8Bit(argv[1]));
    check(loader.metaData().value("MetaData").toObject().value("id").toString() == QLatin1String("org.uveplayer.uvescaly"), "embedded manifest id");
    QObject *inst = loader.instance();
    check(inst, "plugin loads");
    if (!inst) { std::printf("%s\n", qPrintable(loader.errorString())); return 1; }
    auto *plugin = qobject_cast<uve::IPlayerPlugin *>(inst);
    auto *events = qobject_cast<uve::IPluginEvents *>(inst);
    QString err;
    check(plugin && events && plugin->initialize(&host, &err), "initialize");
    plugin->activate();
    QObject *c = plugin->controller();
    check(!c->property("enabled").toBool() && host.stage.isEmpty(), "off by default");

    c->setProperty("enabled", true);
    QString s = readAll(host.stage);
    check(s.contains("UVEScaly prefilter") && s.contains("UVEScaly present"), "default: prefilter + present (Spatial Detail)");
    const QString spatialStage = snapshot(host.stage, snapDir);

    c->setProperty("engine", 1);
    s = readAll(host.stage);
    check(s.contains("Restore-CNN-Soft-(M)") && s.contains("Upscale-CNN-x2-(M)"), "Anime4K balanced: Restore Soft M + x2 M");
    const QString animeStage = snapshot(host.stage, snapDir);
    c->setProperty("quality", 2);
    check(readAll(host.stage).contains("Upscale-CNN-x2-(VL)"), "Anime4K high: x2 VL");
    const QString animeVlStage = snapshot(host.stage, snapDir);
    c->setProperty("quality", 0);
    s = readAll(host.stage);
    check(!s.contains("Restore-CNN") && s.contains("Upscale-CNN-x2-(M)"), "Anime4K fast: x2 M only");

    c->setProperty("engine", 2);
    check(readAll(host.stage).contains("FSRCNNX") || host.stage.contains("FSRCNNX"), "FSRCNNX engine");
    const QString fsrStage = snapshot(host.stage, snapDir);

    c->setProperty("comparison", true);
    s = readAll(host.stage);
    check(s.contains("//!SAVE SCALYORIG") && s.contains("//!BIND SCALYORIG"), "comparison: original saved and bound");
    const QString compareStage = snapshot(host.stage, snapDir);
    c->setProperty("comparison", false);

    c->setProperty("vibrance", 0.4);
    spin(350);
    check(readAll(host.stage).contains("#define GRADE 1"), "slider change → regenerated with colour grade");
    std::printf("      status: %s\n", qPrintable(c->property("status").toString()));

    QMetaObject::invokeMethod(c, "applyPreset", Q_ARG(QString, QStringLiteral("anime")));
    check(c->property("engine").toInt() == 1 && std::abs(c->property("deband").toDouble() - 0.35) < 1e-6, "preset Anime");
    events->onEvent("action.triggered", {{"id", "preset-battery"}});
    check(c->property("engine").toInt() == 0 && c->property("quality").toInt() == 0, "preset Battery via menu");

    events->onEvent("action.triggered", {{"id", "engine"}});
    check(c->property("engine").toInt() == 1, "hotkey: next engine");
    events->onEvent("action.triggered", {{"id", "toggle"}});
    check(!c->property("enabled").toBool() && host.stage.isEmpty(), "hotkey: off");
    events->onEvent("action.triggered", {{"id", "toggle"}});
    check(c->property("enabled").toBool() && !host.stage.isEmpty(), "hotkey: on");

    // Skip above: 1080p video with limit 1080 → no stage
    c->setProperty("skipAbove", 1080);
    host.mpv["video-params/h"] = 1080;
    events->onEvent("media.loaded", {});
    check(host.stage.isEmpty(), "skip above 1080p: 1080p video untouched");
    host.mpv["video-params/h"] = 720;
    events->onEvent("media.loaded", {});
    check(!host.stage.isEmpty(), "skip above 1080p: 720p video enhanced");
    c->setProperty("skipAbove", 0);

    // Adaptive: Anime4K high, 30 % dropped frames per window → quality steps down, then Spatial Detail
    c->setProperty("engine", 1);
    c->setProperty("quality", 2);
    events->onEvent("media.loaded", {});
    double dropped = 0;
    for (int i = 0; i < 18; ++i) {
        dropped += 18;   // 18 of 60 frames per 2-second window
        host.mpv["frame-drop-count"] = dropped;
        spin(2050);
        if (readAll(host.stage).contains("Upscale-CNN") == false) break;
    }
    s = readAll(host.stage);
    check(!s.contains("Upscale-CNN") && c->property("status").toString().contains("Adaptiv"), "adaptive: steps down to Spatial Detail under load");
    std::printf("      status: %s\n", qPrintable(c->property("status").toString()));

    plugin->suspend();
    check(host.stage.isEmpty(), "suspend removes stage");
    plugin->activate();
    plugin->onShaderError("test error");
    check(!c->property("enabled").toBool() && host.stage.isEmpty() && c->property("error").toBool(), "shader error → off + message");

    QQmlEngine engine;
    QQmlComponent comp(&engine, QUrl("qrc:/uvescaly/ScalyPanel.qml"));
    QObject *page = comp.createWithInitialProperties({{"controller", QVariant::fromValue(c)}});
    if (!page) std::printf("%s\n", qPrintable(comp.errorString()));
    check(page && page->property("implicitHeight").toDouble() > 200, "settings page loads");
    delete page;

    // Rendering through libmpv (real renderer)
    if (argc > 3) {
        const QString video = QString::fromLocal8Bit(argv[3]);
        const QString out = argc > 4 ? QString::fromLocal8Bit(argv[4]) : host.dataDir;
        QOpenGLContext gl;
        QOffscreenSurface surface;
        gl.create();
        surface.setFormat(gl.format());
        surface.create();
        if (!gl.makeCurrent(&surface)) { check(false, "OpenGL context"); return 1; }
        const RenderResult off = render(gl, video, {});
        off.image.save(QDir(out).filePath("off.png"));
        const struct { const char *name; QString stage; } runs[] = {
            {"spatial", spatialStage}, {"anime4k-m", animeStage}, {"anime4k-vl", animeVlStage}, {"fsrcnnx", fsrStage}, {"compare", compareStage}};
        std::printf("      off: %.2f ms\n", off.ms);
        for (const auto &run : runs) {
            const RenderResult r = render(gl, video, run.stage);
            r.image.save(QDir(out).filePath(QStringLiteral("%1.png").arg(run.name)));
            const double d = meanDiff(off.image, r.image);
            std::printf("      %-10s %.2f ms, difference to off %.2f\n", run.name, r.ms, d);
            check(r.errors == 0 && d > 0.05, run.name);
        }
    }
    std::printf("%s\n", g_fail ? "FAILED" : "ALL PASSED");
    return g_fail ? 1 : 0;
}

// Headless check of the generated BM3D shader on mpv's real render path (libmpv render API + OpenGL FBO, offscreen).
// No visible window, no focus change. Usage:
//   bm3d_render <video> <out.png> [seconds] [sigma] [quality] [chromaSigma] [width height]
// sigma 0 = no shader (reference). Prints render time per frame (ms, glFinish included) and mpv errors.
#include "Bm3dShader.h"

#include <mpv/client.h>
#include <mpv/render_gl.h>

#include <QDir>
#include <QElapsedTimer>
#include <QFile>
#include <QGuiApplication>
#include <QImage>
#include <QOffscreenSurface>
#include <QOpenGLContext>
#include <QOpenGLFramebufferObject>
#include <QOpenGLFunctions>
#include <QThread>
#include <clocale>
#include <cstdio>

static void *procAddr(void *, const char *name)
{
    auto *c = QOpenGLContext::currentContext();
    return c ? reinterpret_cast<void *>(c->getProcAddress(QByteArray(name))) : nullptr;
}

static int g_errors = 0;

static void drain(mpv_handle *h, bool *loaded = nullptr, bool *restarted = nullptr)
{
    while (mpv_event *e = mpv_wait_event(h, 0)) {
        if (e->event_id == MPV_EVENT_NONE) break;
        if (e->event_id == MPV_EVENT_FILE_LOADED && loaded) *loaded = true;
        if (e->event_id == MPV_EVENT_PLAYBACK_RESTART && restarted) *restarted = true;
        if (e->event_id == MPV_EVENT_LOG_MESSAGE) {
            auto *m = static_cast<mpv_event_log_message *>(e->data);
            std::fprintf(stderr, "[%s] %s: %s", m->prefix, m->level, m->text);
            if (!qstrcmp(m->level, "error") || !qstrcmp(m->level, "fatal")) ++g_errors;
        }
    }
}

int main(int argc, char **argv)
{
    // Windows: QOffscreenSurface is a hidden native window (no focus change); the "offscreen" QPA has no OpenGL there
    QGuiApplication app(argc, argv);
    std::setlocale(LC_NUMERIC, "C");
    if (argc < 3) { std::fprintf(stderr, "usage: bm3d_render <video> <out.png> [seconds] [sigma] [quality] [chroma] [w h]\n"); return 2; }
    const QString video = QString::fromLocal8Bit(argv[1]), out = QString::fromLocal8Bit(argv[2]);
    const double seconds = argc > 3 ? atof(argv[3]) : 1.0;
    const double sigma = argc > 4 ? atof(argv[4]) : 0.0;
    const int quality = argc > 5 ? atoi(argv[5]) : 1;
    const double chroma = argc > 6 ? atof(argv[6]) : 0.0;
    const int w = argc > 8 ? atoi(argv[7]) : 1280, hgt = argc > 8 ? atoi(argv[8]) : 720;

    QOpenGLContext gl;
    QSurfaceFormat fmt;
    fmt.setRenderableType(QSurfaceFormat::OpenGL);
    gl.setFormat(fmt);
    if (!gl.create()) { std::fprintf(stderr, "no OpenGL context\n"); return 3; }
    QOffscreenSurface surface;
    surface.setFormat(gl.format());
    surface.create();
    if (!gl.makeCurrent(&surface)) { std::fprintf(stderr, "makeCurrent failed\n"); return 3; }
    std::fprintf(stderr, "OpenGL %d.%d %s\n", gl.format().majorVersion(), gl.format().minorVersion(),
                 reinterpret_cast<const char *>(gl.functions()->glGetString(GL_RENDERER)));
    QOpenGLFramebufferObject fbo(w, hgt);

    std::setlocale(LC_NUMERIC, "C");
    mpv_handle *h = mpv_create();
    mpv_set_option_string(h, "vo", "libmpv");
    mpv_set_option_string(h, "ao", "null");
    mpv_set_option_string(h, "hwdec", qEnvironmentVariableIsSet("UVEBM3D_HWDEC") ? qgetenv("UVEBM3D_HWDEC").constData() : "no");
    mpv_set_option_string(h, "pause", "yes");
    mpv_set_option_string(h, "keep-open", "yes");
    mpv_request_log_messages(h, "warn");
    if (mpv_initialize(h) < 0) return 4;

    QString shaderPath;
    if (sigma > 0.0) {
        shaderPath = QDir::temp().filePath(QStringLiteral("uvebm3d-test-%1.glsl").arg(QCoreApplication::applicationPid()));
        QFile f(shaderPath);
        if (!f.open(QIODevice::WriteOnly)) return 5;
        // UVEBM3D_SHADER=<file>: use that shader text instead of the generated one (experiments)
        uvebm3d::Bm3dParams bp = uvebm3d::presetParams(quality, sigma, chroma);
        // UVEBM3D_PARAMS="K,R,stride,steps": override the preset (tuning)
        const QStringList ov = qEnvironmentVariable("UVEBM3D_PARAMS").split(QLatin1Char(','), Qt::SkipEmptyParts);
        if (ov.size() == 4) {
            bp.groupSize = ov[0].toInt(); bp.searchRadius = ov[1].toInt(); bp.stride = ov[2].toInt(); bp.twoStep = ov[3].toInt() > 1;
        }
        QByteArray text = uvebm3d::buildBm3dShader(bp).toUtf8();
        if (qEnvironmentVariableIsSet("UVEBM3D_SHADER")) {
            QFile in(qEnvironmentVariable("UVEBM3D_SHADER"));
            if (in.open(QIODevice::ReadOnly)) text = in.readAll();
        }
        f.write(text);
        f.close();
        const QByteArray p = QDir::toNativeSeparators(shaderPath).toUtf8();
        const char *cmd[] = {"change-list", "glsl-shaders", "append", p.constData(), nullptr};
        mpv_command(h, cmd);
    }

    mpv_opengl_init_params init{&procAddr, nullptr};
    mpv_render_param params[] = {{MPV_RENDER_PARAM_API_TYPE, const_cast<char *>(MPV_RENDER_API_TYPE_OPENGL)},
                                 {MPV_RENDER_PARAM_OPENGL_INIT_PARAMS, &init}, {MPV_RENDER_PARAM_INVALID, nullptr}};
    mpv_render_context *ctx = nullptr;
    if (mpv_render_context_create(&ctx, h, params) < 0) { std::fprintf(stderr, "render context failed\n"); return 4; }

    const QByteArray v = video.toUtf8();
    const char *load[] = {"loadfile", v.constData(), nullptr};
    mpv_command(h, load);
    bool loaded = false, restarted = false;
    QElapsedTimer t; t.start();
    while (!loaded && t.elapsed() < 15000) { drain(h, &loaded); QThread::msleep(5); }
    if (!loaded) { std::fprintf(stderr, "file not loaded\n"); return 6; }
    const QByteArray pos = QByteArray::number(seconds);
    const char *seek[] = {"seek", pos.constData(), "absolute+exact", nullptr};
    restarted = false;
    mpv_command(h, seek);
    t.restart();
    while (!restarted && t.elapsed() < 15000) { drain(h, nullptr, &restarted); QThread::msleep(5); }

    auto render = [&] {
        mpv_opengl_fbo mfbo{int(fbo.handle()), fbo.width(), fbo.height(), 0};
        int flip = 0, block = 0;
        mpv_render_param p[] = {{MPV_RENDER_PARAM_OPENGL_FBO, &mfbo}, {MPV_RENDER_PARAM_FLIP_Y, &flip},
                                {MPV_RENDER_PARAM_BLOCK_FOR_TARGET_TIME, &block}, {MPV_RENDER_PARAM_INVALID, nullptr}};
        mpv_render_context_render(ctx, p);
        gl.functions()->glFinish();
    };
    // Settle: wait until the new frame has been rendered a few times
    t.restart();
    int frames = 0;
    while (t.elapsed() < 1500) {
        drain(h);
        if (mpv_render_context_update(ctx) & MPV_RENDER_UPDATE_FRAME) { render(); ++frames; }
        QThread::msleep(2);
    }
    render();
    drain(h);
    fbo.toImage().convertToFormat(QImage::Format_RGB32).save(out);
    // Timing during playback: mpv redraws a paused frame from its cache, so only new frames run the shader chain
    const char *play[] = {"set", "pause", "no", nullptr};
    mpv_command(h, play);
    double total = 0, worst = 0;
    int runs = 0;
    t.restart();
    while (t.elapsed() < 2500 && runs < 60) {
        drain(h);
        if (mpv_render_context_update(ctx) & MPV_RENDER_UPDATE_FRAME) {
            QElapsedTimer rt; rt.start();
            render();
            const double ms = rt.nsecsElapsed() / 1e6;
            if (runs++ >= 3) { total += ms; worst = std::max(worst, ms); }   // first frames: shader compilation
        } else {
            QThread::yieldCurrentThread();
        }
    }
    const double ms = runs > 3 ? total / (runs - 3) : 0.0;
    // GPU time per shader pass as measured by mpv (timer queries), "fresh" = newly decoded frames
    if (qEnvironmentVariableIsSet("UVEBM3D_PASSES")) {
        mpv_node node;
        const int pr = mpv_get_property(h, "vo-passes", MPV_FORMAT_NODE, &node);
        if (pr < 0) std::printf("vo-passes: %s\n", mpv_error_string(pr));
        if (pr >= 0) {
            for (int i = 0; node.format == MPV_FORMAT_NODE_MAP && i < node.u.list->num; ++i) {
                if (qstrcmp(node.u.list->keys[i], "fresh")) continue;
                const mpv_node &arr = node.u.list->values[i];
                for (int j = 0; arr.format == MPV_FORMAT_NODE_ARRAY && j < arr.u.list->num; ++j) {
                    const mpv_node &pass = arr.u.list->values[j];
                    QByteArray desc;
                    double avg = 0;
                    for (int k = 0; pass.format == MPV_FORMAT_NODE_MAP && k < pass.u.list->num; ++k) {
                        const mpv_node &v = pass.u.list->values[k];
                        if (!qstrcmp(pass.u.list->keys[k], "desc") && v.format == MPV_FORMAT_STRING) desc = v.u.string;
                        if (!qstrcmp(pass.u.list->keys[k], "avg") && v.format == MPV_FORMAT_INT64) avg = v.u.int64 / 1e6;
                    }
                    std::printf("  %7.3f ms  %s\n", avg, desc.constData());
                }
            }
            mpv_free_node_contents(&node);
        }
    }
    std::printf("frames=%d render_ms=%.3f worst_ms=%.3f errors=%d shader=%s\n", runs, ms, worst, g_errors, qPrintable(shaderPath));
    mpv_render_context_free(ctx);
    mpv_terminate_destroy(h);
    if (!shaderPath.isEmpty() && !qEnvironmentVariableIsSet("UVEBM3D_KEEP")) QFile::remove(shaderPath);
    return g_errors ? 1 : 0;
}

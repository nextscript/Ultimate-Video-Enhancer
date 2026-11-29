#include "SwinIREngine.h"

#include "onnxruntime_c_api.h"

#include <QDir>
#include <QFile>
#include <QFileInfo>
#include <QLibrary>
#include <algorithm>
#include <cmath>
#include <vector>

#ifdef Q_OS_WIN
#include <windows.h>
#endif

namespace uveswinir {

namespace {

constexpr int kOverlap = 32;   // input pixels shared by neighbouring tiles (blended); SwinIR's own --tile default

// First member of OrtDmlApi (dml_provider_factory.h pulls in d3d12.h/DirectML.h, which the plugin does not need)
struct DmlApiHead
{
    OrtStatus *(ORT_API_CALL *SessionOptionsAppendExecutionProvider_DML)(OrtSessionOptions *options, int device_id) NO_EXCEPTION;
};

using GetApiBaseFn = const OrtApiBase *(ORT_API_CALL *)();

} // namespace

struct SwinIREngine::Impl
{
    const OrtApi *api = nullptr;
    OrtEnv *env = nullptr;
    OrtSession *session = nullptr;
    OrtMemoryInfo *memory = nullptr;
    bool triedInit = false;
    EngineInfo info;
    bool gpu = false;
#ifdef Q_OS_WIN
    HMODULE ort = nullptr;
#else
    QLibrary ort;
#endif

    bool ok(OrtStatus *status, QString *error)
    {
        if (!status) return true;
        if (error) *error = QString::fromUtf8(api->GetErrorMessage(status));
        api->ReleaseStatus(status);
        return false;
    }

    void releaseSession()
    {
        if (session) api->ReleaseSession(session);
        session = nullptr;
    }

    ~Impl()
    {
        if (!api) return;
        releaseSession();
        if (memory) api->ReleaseMemoryInfo(memory);
        if (env) api->ReleaseEnv(env);
        // The runtime library stays loaded: ONNX Runtime does not support being unloaded and loaded again
    }
};

SwinIREngine::SwinIREngine() : d(std::make_unique<Impl>()) {}
SwinIREngine::~SwinIREngine() = default;

EngineInfo SwinIREngine::init(const QString &libDir, bool preferGpu)
{
    if (d->triedInit) return d->info;
    d->triedInit = true;
    d->gpu = preferGpu;
    GetApiBaseFn getApiBase = nullptr;
#ifdef Q_OS_WIN
    // Full paths: Windows ships an older onnxruntime.dll/DirectML.dll in System32, which must not be picked up
    const QString dir = QDir::toNativeSeparators(QDir(libDir).absolutePath());
    const std::wstring dml = (dir + QStringLiteral("\\DirectML.dll")).toStdWString();
    const std::wstring ort = (dir + QStringLiteral("\\onnxruntime.dll")).toStdWString();
    if (preferGpu) LoadLibraryExW(dml.c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH);
    d->ort = LoadLibraryExW(ort.c_str(), nullptr, LOAD_WITH_ALTERED_SEARCH_PATH);
    if (!d->ort) {
        d->info.error = QStringLiteral("onnxruntime.dll not found in %1").arg(dir);
        return d->info;
    }
    getApiBase = reinterpret_cast<GetApiBaseFn>(GetProcAddress(d->ort, "OrtGetApiBase"));
#else
#ifdef Q_OS_MACOS
    d->ort.setFileName(QDir(libDir).filePath(QStringLiteral("libonnxruntime.dylib")));
#else
    d->ort.setFileName(QDir(libDir).filePath(QStringLiteral("libonnxruntime.so")));
#endif
    if (!d->ort.load()) {
        d->ort.setFileName(QStringLiteral("onnxruntime"));   // system installation
        if (!d->ort.load()) {
            d->info.error = QStringLiteral("ONNX Runtime not found (%1)").arg(d->ort.errorString());
            return d->info;
        }
    }
    getApiBase = reinterpret_cast<GetApiBaseFn>(d->ort.resolve("OrtGetApiBase"));
#endif
    const OrtApiBase *base = getApiBase ? getApiBase() : nullptr;
    d->api = base ? base->GetApi(ORT_API_VERSION) : nullptr;
    if (!d->api) {
        d->info.error = QStringLiteral("ONNX Runtime %1 is too old (API %2 needed)")
                            .arg(base ? QString::fromUtf8(base->GetVersionString()) : QStringLiteral("?")).arg(ORT_API_VERSION);
        return d->info;
    }
    QString err;
    if (!d->ok(d->api->CreateEnv(ORT_LOGGING_LEVEL_ERROR, "uveswinir", &d->env), &err) ||
        !d->ok(d->api->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &d->memory), &err)) {
        d->info.error = err;
        d->api = nullptr;
        return d->info;
    }
    d->info.available = true;
    d->info.device = preferGpu ? QStringLiteral("DirectML") : QStringLiteral("CPU");
    return d->info;
}

void SwinIREngine::setPreferGpu(bool gpu)
{
    if (gpu == d->gpu) return;
    d->gpu = gpu;
    if (d->api) d->releaseSession();
    m_modelPath.clear();
}

bool SwinIREngine::loadModel(const QString &path, QString *error)
{
    if (!d->api) {
        if (error) *error = d->info.error;
        return false;
    }
    if (d->session && path == m_modelPath) return true;
    d->releaseSession();
    m_modelPath.clear();
    const OrtApi *api = d->api;

    auto create = [&](bool gpu, QString *err) -> bool {
        OrtSessionOptions *opts = nullptr;
        if (!d->ok(api->CreateSessionOptions(&opts), err)) return false;
        bool good = d->ok(api->SetSessionGraphOptimizationLevel(opts, ORT_ENABLE_ALL), err);
        if (good && gpu) {
            // DirectML requires sequential execution without memory patterns
            const DmlApiHead *dml = nullptr;
            good = d->ok(api->DisableMemPattern(opts), err) && d->ok(api->SetSessionExecutionMode(opts, ORT_SEQUENTIAL), err) &&
                   d->ok(api->GetExecutionProviderApi("DML", ORT_API_VERSION, reinterpret_cast<const void **>(&dml)), err) &&
                   dml && d->ok(dml->SessionOptionsAppendExecutionProvider_DML(opts, 0), err);
        }
        if (good) {
#ifdef Q_OS_WIN
            const std::wstring p = QDir::toNativeSeparators(path).toStdWString();
            good = d->ok(api->CreateSession(d->env, p.c_str(), opts, &d->session), err);
#else
            const QByteArray p = QFile::encodeName(path);
            good = d->ok(api->CreateSession(d->env, p.constData(), opts, &d->session), err);
#endif
        }
        api->ReleaseSessionOptions(opts);
        return good;
    };

    QString err;
    bool good = false;
#ifdef Q_OS_WIN
    if (d->gpu) {
        good = create(true, &err);
        if (good) m_device = QStringLiteral("DirectML");
    }
#endif
    if (!good) {
        QString cpuErr;
        good = create(false, &cpuErr);
        if (good) m_device = err.isEmpty() ? QStringLiteral("CPU") : QStringLiteral("CPU (DirectML: %1)").arg(err.left(120));
        else err = cpuErr;
    }
    if (!good) {
        if (error) *error = err;
        return false;
    }

    // Scale and tile from the metadata written by export_onnx.py
    m_scale = 0;
    m_tile = 0;
    OrtModelMetadata *meta = nullptr;
    OrtAllocator *alloc = nullptr;
    if (d->ok(api->SessionGetModelMetadata(d->session, &meta), nullptr) && d->ok(api->GetAllocatorWithDefaultOptions(&alloc), nullptr)) {
        auto lookup = [&](const char *key) {
            char *value = nullptr;
            int out = 0;
            if (d->ok(api->ModelMetadataLookupCustomMetadataMap(meta, alloc, key, &value), nullptr) && value) {
                out = atoi(value);
                api->AllocatorFree(alloc, value);
            }
            return out;
        };
        m_scale = lookup("uvescale");
        m_tile = lookup("uvetile");
    }
    if (meta) api->ReleaseModelMetadata(meta);
    if (m_scale < 1 || m_scale > 8 || m_tile < 32 || m_tile > 1024) {
        d->releaseSession();
        if (error) *error = QStringLiteral("model has no valid uvescale/uvetile metadata");
        return false;
    }
    m_modelPath = path;
    return true;
}

QImage SwinIREngine::process(const QImage &inputImage, const std::function<void(int, int)> &progress,
                             const std::atomic_bool &cancel, QString *error)
{
    if (!d->session) {
        if (error) *error = QStringLiteral("no model loaded");
        return {};
    }
    const OrtApi *api = d->api;
    const QImage src = inputImage.convertToFormat(QImage::Format_RGB888);
    const int W = src.width(), H = src.height(), T = m_tile, s = m_scale;
    if (W <= 0 || H <= 0) {
        if (error) *error = QStringLiteral("empty image");
        return {};
    }
    // Tile origins: stride T - overlap, the last tile aligned with the edge; images smaller than a tile are padded
    auto origins = [&](int size) {
        std::vector<int> o;
        if (size <= T) { o.push_back(0); return o; }
        for (int p = 0;; p += T - kOverlap) {
            if (p + T >= size) { o.push_back(size - T); break; }
            o.push_back(p);
        }
        return o;
    };
    const std::vector<int> xs = origins(W), ys = origins(H);
    const int total = int(xs.size() * ys.size());
    const int OW = W * s, OH = H * s;
    std::vector<float> acc(size_t(OW) * OH * 3, 0.0f), wsum(size_t(OW) * OH, 0.0f);
    std::vector<float> in(size_t(3) * T * T);
    // Feathered blending: weight rises over the overlap from each tile edge
    std::vector<float> ramp(size_t(T) * s);
    for (int i = 0; i < T * s; ++i) {
        const float x = (i + 0.5f) / s;
        ramp[i] = std::clamp(std::min(x, T - x) / kOverlap, 1e-3f, 1.0f);
    }
    const int64_t inShape[4] = {1, 3, T, T};
    const char *inNames[] = {"input"};
    const char *outNames[] = {"output"};
    int done = 0;
    for (int ty : ys) {
        for (int tx : xs) {
            if (cancel) return {};
            for (int y = 0; y < T; ++y) {
                const uchar *line = src.constScanLine(std::min(ty + y, H - 1));
                for (int x = 0; x < T; ++x) {
                    const uchar *p = line + 3 * std::min(tx + x, W - 1);
                    for (int c = 0; c < 3; ++c) in[(size_t(c) * T + y) * T + x] = p[c] / 255.0f;
                }
            }
            OrtValue *inVal = nullptr, *outVal = nullptr;
            QString err;
            if (!d->ok(api->CreateTensorWithDataAsOrtValue(d->memory, in.data(), in.size() * sizeof(float), inShape, 4,
                                                           ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &inVal), &err) ||
                !d->ok(api->Run(d->session, nullptr, inNames, &inVal, 1, outNames, 1, &outVal), &err)) {
                if (inVal) api->ReleaseValue(inVal);
                if (error) *error = err;
                return {};
            }
            float *out = nullptr;
            d->ok(api->GetTensorMutableData(outVal, reinterpret_cast<void **>(&out)), &err);
            const int TS = T * s;
            const int maxY = std::min(TS, OH - ty * s), maxX = std::min(TS, OW - tx * s);
            for (int y = 0; y < maxY; ++y) {
                const size_t row = size_t(ty * s + y) * OW;
                for (int x = 0; x < maxX; ++x) {
                    const float w = ramp[x] * ramp[y];
                    const size_t o = row + size_t(tx * s + x);
                    for (int c = 0; c < 3; ++c) acc[o * 3 + c] += w * out[(size_t(c) * TS + y) * TS + x];
                    wsum[o] += w;
                }
            }
            api->ReleaseValue(outVal);
            api->ReleaseValue(inVal);
            if (progress) progress(++done, total);
        }
    }
    QImage result(OW, OH, QImage::Format_RGB888);
    for (int y = 0; y < OH; ++y) {
        uchar *line = result.scanLine(y);
        for (int x = 0; x < OW; ++x) {
            const size_t o = size_t(y) * OW + x;
            const float w = wsum[o] > 0 ? 1.0f / wsum[o] : 0.0f;
            for (int c = 0; c < 3; ++c) line[3 * x + c] = uchar(std::lround(std::clamp(acc[o * 3 + c] * w, 0.0f, 1.0f) * 255.0f));
        }
    }
    return result;
}

} // namespace uveswinir

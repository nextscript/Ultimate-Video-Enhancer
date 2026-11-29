#pragma once
// SwinIR inference with ONNX Runtime, loaded at run time from the plugin folder (no link dependency, so the plugin also
// builds where ONNX Runtime is not installed). Windows: DirectML (any DirectX 12 GPU), fallback CPU.
//
// The networks are exported with a fixed tile size (tools/export_onnx.py); an image is processed tile by tile with an
// overlap and feathered blending, as SwinIR's own main_test_swinir.py --tile does.
#include <QImage>
#include <QString>
#include <atomic>
#include <functional>
#include <memory>

namespace uveswinir {

struct EngineInfo
{
    bool available = false;
    QString device;   // "DirectML" / "CPU"
    QString error;
};

class SwinIREngine
{
public:
    SwinIREngine();
    ~SwinIREngine();
    SwinIREngine(const SwinIREngine &) = delete;
    SwinIREngine &operator=(const SwinIREngine &) = delete;

    // Loads ONNX Runtime from `libDir` (once). preferGpu: try DirectML first.
    EngineInfo init(const QString &libDir, bool preferGpu);
    // GPU (DirectML) or CPU for the next loadModel; ONNX Runtime allows one environment per process, so this keeps it
    void setPreferGpu(bool gpu);
    // Loads a model (cached until another path is requested). Reads scale and tile from the model metadata.
    bool loadModel(const QString &path, QString *error);
    int scale() const { return m_scale; }
    int tile() const { return m_tile; }
    QString device() const { return m_device; }

    // Upscales `input`; progress(done, total) per tile, returns a null image on error or when `cancel` is set
    QImage process(const QImage &input, const std::function<void(int, int)> &progress, const std::atomic_bool &cancel,
                   QString *error);

private:
    struct Impl;
    std::unique_ptr<Impl> d;
    int m_scale = 0;
    int m_tile = 0;
    QString m_device;
    QString m_modelPath;
};

} // namespace uveswinir

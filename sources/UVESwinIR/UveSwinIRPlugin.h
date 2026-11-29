#pragma once
// UVESwinIR: restores and upscales the current video frame (or an image file) with SwinIR, the Swin-Transformer
// image restoration network (Liang et al., ICCVW 2021). Runs in the background with ONNX Runtime (DirectML on Windows);
// the result opens in a window with a before/after comparison and can be saved or copied.
#include "PluginApi.h"
#include "SwinIREngine.h"

#include <QCryptographicHash>
#include <QElapsedTimer>
#include <QFile>
#include <QImage>
#include <QObject>
#include <QPointer>
#include <QThread>

class QNetworkAccessManager;
class QNetworkReply;
#include <atomic>
#include <memory>

namespace uveswinir {

class SwinIRController : public QObject
{
    Q_OBJECT
    Q_PROPERTY(int model READ model WRITE setModel NOTIFY settingsChanged)        // 0 real x2, 1 real x4, 2 light x2
    Q_PROPERTY(bool useGpu READ useGpu WRITE setUseGpu NOTIFY settingsChanged)
    Q_PROPERTY(bool autoPause READ autoPause WRITE setAutoPause NOTIFY settingsChanged)
    Q_PROPERTY(QString saveDir READ saveDir WRITE setSaveDir NOTIFY settingsChanged)
    Q_PROPERTY(bool busy READ busy NOTIFY stateChanged)
    Q_PROPERTY(double progress READ progress NOTIFY progressChanged)
    Q_PROPERTY(QString progressText READ progressText NOTIFY progressChanged)
    Q_PROPERTY(QString status READ status NOTIFY stateChanged)
    Q_PROPERTY(bool error READ error NOTIFY stateChanged)
    Q_PROPERTY(QString inputUrl READ inputUrl NOTIFY resultChanged)
    Q_PROPERTY(QString resultUrl READ resultUrl NOTIFY resultChanged)
    Q_PROPERTY(QString resultInfo READ resultInfo NOTIFY resultChanged)
    Q_PROPERTY(int resultWidth READ resultWidth NOTIFY resultChanged)
    Q_PROPERTY(int resultHeight READ resultHeight NOTIFY resultChanged)
    Q_PROPERTY(QString savedPath READ savedPath NOTIFY resultChanged)
    Q_PROPERTY(QString language READ language NOTIFY languageChanged)
    // Real-time mode: a small network trained to imitate SwinIR (distillation) as mpv shader on the luma plane
    Q_PROPERTY(bool realtime READ realtime WRITE setRealtime NOTIFY settingsChanged)
    Q_PROPERTY(int realtimeQuality READ realtimeQuality WRITE setRealtimeQuality NOTIFY settingsChanged)   // 0 fast, 1 quality
    Q_PROPERTY(bool realtimeAlways READ realtimeAlways WRITE setRealtimeAlways NOTIFY settingsChanged)     // also without enlarging
    Q_PROPERTY(QString realtimeStatus READ realtimeStatus NOTIFY realtimeStatusChanged)
    Q_PROPERTY(bool realtimeError READ realtimeError NOTIFY realtimeStatusChanged)
    // Large models are downloaded on first use (not in the package)
    Q_PROPERTY(bool modelInstalled READ modelInstalled NOTIFY settingsChanged)
    Q_PROPERTY(QString modelDownloadSize READ modelDownloadSize NOTIFY settingsChanged)
public:
    SwinIRController(uve::IPlayerHost *host, const QString &pluginDir, QObject *parent = nullptr);
    ~SwinIRController() override;

    int model() const { return m_model; }
    void setModel(int m);
    bool useGpu() const { return m_useGpu; }
    void setUseGpu(bool on);
    bool autoPause() const { return m_autoPause; }
    void setAutoPause(bool on);
    QString saveDir() const { return m_saveDir; }
    void setSaveDir(const QString &dir);
    bool busy() const { return m_busy; }
    double progress() const { return m_progress; }
    QString progressText() const { return m_progressText; }
    QString status() const { return m_status; }
    bool error() const { return m_error; }
    QString inputUrl() const { return m_inputUrl; }
    QString resultUrl() const { return m_resultUrl; }
    QString resultInfo() const { return m_resultInfo; }
    int resultWidth() const { return m_result.width(); }
    int resultHeight() const { return m_result.height(); }
    QString savedPath() const { return m_savedPath; }
    QString language() const { return m_language; }
    void setLanguage(const QString &code);
    bool realtime() const { return m_realtime; }
    void setRealtime(bool on);
    int realtimeQuality() const { return m_rtQuality; }
    void setRealtimeQuality(int q);
    bool realtimeAlways() const { return m_rtAlways; }
    void setRealtimeAlways(bool on);
    QString realtimeStatus() const { return m_rtStatus; }
    bool realtimeError() const { return m_rtError; }
    void setActive(bool active);
    void shaderFailed(const QString &message);
    void toggleRealtime();
    bool modelInstalled() const;
    QString modelDownloadSize() const;
    Q_INVOKABLE void downloadModel();

    Q_INVOKABLE void enhanceFrame();
    Q_INVOKABLE void enhanceFile(const QUrl &file);
    Q_INVOKABLE void enhanceImage(const QImage &image, const QString &name);   // also used by the tests
    Q_INVOKABLE void cancel();
    Q_INVOKABLE void showWindow(bool pickFile);
    Q_INVOKABLE QString saveResult();
    Q_INVOKABLE bool copyResult();
    Q_INVOKABLE void openFolder();
    Q_INVOKABLE void setSaveDirUrl(const QUrl &url);
    Q_INVOKABLE QString text(const QString &de, const QString &en) const;
    Q_INVOKABLE QStringList modelNames() const;

    QImage resultImage() const { return m_result; }
    void shutdown();

signals:
    void settingsChanged();
    void stateChanged();
    void progressChanged();
    void resultChanged();
    void languageChanged();
    void finished(bool ok);
    void realtimeStatusChanged();

private:
    void startDownload(int m);
    void nextDownloadPart();
    void finishDownload(const QString &failure, bool error);
    void applyRealtime();
    void setRealtimeStatus(const QString &s, bool error);
    void load();
    void save();
    void setStatus(const QString &s, bool error);
    void openWindow(const QVariantMap &data = {});
    void jobProgress(int done, int total);
    void jobDone(const QImage &result, const QString &error, const QString &device, double seconds);
    QString modelFile(int m) const;

    uve::IPlayerHost *m_host;
    QString m_pluginDir;
    int m_model = 0;
    bool m_useGpu = true;
    bool m_autoPause = true;
    QString m_saveDir;
    bool m_busy = false;
    double m_progress = 0;
    QString m_progressText;
    QString m_status;
    bool m_error = false;
    QString m_language = QStringLiteral("de");
    QImage m_input, m_result;
    QString m_inputName;
    QString m_inputUrl, m_resultUrl, m_resultInfo, m_savedPath;
    int m_seq = 0;
    QElapsedTimer m_clock;
    std::unique_ptr<SwinIREngine> m_engine;   // used only by the job thread while busy
    bool m_engineGpu = true;
    QThread *m_job = nullptr;
    std::atomic_bool m_cancel{false};
    bool m_realtime = false;
    int m_rtQuality = 0;
    bool m_rtAlways = false;
    bool m_active = false;
    QString m_rtStatus;
    bool m_rtError = false;
    QString m_rtStage;          // shader file of the active stage
    QString m_rtGenerated;      // our own copy (variant without the enlargement condition)
    int m_rtSeq = 0;
    // model download
    QString m_downloadBase;
    QNetworkAccessManager *m_net = nullptr;
    QPointer<QNetworkReply> m_dlReply;
    std::unique_ptr<QFile> m_dlFile;
    std::unique_ptr<QCryptographicHash> m_dlHash;
    int m_dlModel = 0;
    int m_dlPart = 0;
    qint64 m_dlReceived = 0;
    QImage m_pending;           // picture waiting for its model
    QString m_pendingName;
};

class UveSwinIRPlugin : public QObject, public uve::IPlayerPlugin, public uve::IPluginEvents
{
    Q_OBJECT
    Q_PLUGIN_METADATA(IID UVE_PLAYER_PLUGIN_IID FILE "manifest.json")
    Q_INTERFACES(uve::IPlayerPlugin uve::IPluginEvents)
public:
    bool initialize(uve::IPlayerHost *host, QString *error) override;
    void activate() override;
    void suspend() override;
    void deactivate() override;
    QObject *controller() override { return m_controller; }
    QUrl panelQml() const override { return {}; }
    QString panelTitle() const override { return {}; }
    void onShaderError(const QString &message) override;
    void onEvent(const QString &name, const QVariantMap &data) override;

private:
    SwinIRController *m_controller = nullptr;
};

} // namespace uveswinir

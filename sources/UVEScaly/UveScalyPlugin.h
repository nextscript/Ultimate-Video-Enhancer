#pragma once
// UVEScaly: WebScaly's enhancement pipeline (prefilter → Spatial Detail / Anime4K / FSRCNNX → sharpen + colour) as a GPU
// shader stage of the player, with WebScaly's presets, adaptive load reduction and the comparison split.
#include "PluginApi.h"
#include "ScalyShaders.h"

#include <QObject>
#include <QTimer>
#include <QVariantList>

namespace uvescaly {

class ScalyController : public QObject
{
    Q_OBJECT
    Q_PROPERTY(bool enabled READ enabled WRITE setEnabled NOTIFY settingsChanged)
    Q_PROPERTY(int engine READ engine WRITE setEngine NOTIFY settingsChanged)            // 0 Spatial, 1 Anime4K, 2 FSRCNNX
    Q_PROPERTY(int quality READ quality WRITE setQuality NOTIFY settingsChanged)         // 0 fast, 1 balanced, 2 high
    Q_PROPERTY(double strength READ strength WRITE setStrength NOTIFY settingsChanged)
    Q_PROPERTY(double denoise READ denoise WRITE setDenoise NOTIFY settingsChanged)
    Q_PROPERTY(double deband READ deband WRITE setDeband NOTIFY settingsChanged)
    Q_PROPERTY(double vibrance READ vibrance WRITE setVibrance NOTIFY settingsChanged)
    Q_PROPERTY(double contrast READ contrast WRITE setContrast NOTIFY settingsChanged)
    Q_PROPERTY(double brightness READ brightness WRITE setBrightness NOTIFY settingsChanged)
    Q_PROPERTY(bool comparison READ comparison WRITE setComparison NOTIFY settingsChanged)
    Q_PROPERTY(double split READ split WRITE setSplit NOTIFY settingsChanged)
    Q_PROPERTY(int skipAbove READ skipAbove WRITE setSkipAbove NOTIFY settingsChanged)  // 0, 720, 1080, 1440
    Q_PROPERTY(bool adaptive READ adaptive WRITE setAdaptive NOTIFY settingsChanged)
    Q_PROPERTY(QVariantList presets READ presets NOTIFY languageChanged)
    Q_PROPERTY(QString status READ status NOTIFY statusChanged)
    Q_PROPERTY(bool error READ error NOTIFY statusChanged)
    Q_PROPERTY(QString language READ language NOTIFY languageChanged)
public:
    ScalyController(uve::IPlayerHost *host, const QString &shaderDir, QObject *parent = nullptr);

    bool enabled() const { return m_enabled; }
    void setEnabled(bool on);
    int engine() const { return int(m_s.engine); }
    void setEngine(int e);
    int quality() const { return int(m_s.quality); }
    void setQuality(int q);
    double strength() const { return m_s.strength; }
    void setStrength(double v);
    double denoise() const { return m_s.denoise; }
    void setDenoise(double v);
    double deband() const { return m_s.deband; }
    void setDeband(double v);
    double vibrance() const { return m_s.vibrance; }
    void setVibrance(double v);
    double contrast() const { return m_s.contrast; }
    void setContrast(double v);
    double brightness() const { return m_s.brightness; }
    void setBrightness(double v);
    bool comparison() const { return m_s.comparison; }
    void setComparison(bool on);
    double split() const { return m_s.split; }
    void setSplit(double v);
    int skipAbove() const { return m_skipAbove; }
    void setSkipAbove(int v);
    bool adaptive() const { return m_adaptive; }
    void setAdaptive(bool on);
    QVariantList presets() const;
    QString status() const { return m_status; }
    bool error() const { return m_error; }
    QString language() const { return m_language; }
    void setLanguage(const QString &code);

    Q_INVOKABLE void applyPreset(const QString &id);
    Q_INVOKABLE void resetDefaults();
    Q_INVOKABLE QString text(const QString &de, const QString &en) const;

    void setActive(bool active);
    void mediaLoaded();
    void mediaEnded();
    void shaderFailed(const QString &message);
    void toggle();
    void toggleComparison();
    void cycleEngine();
    int adaptiveLevel() const { return m_level; }

signals:
    void settingsChanged();
    void statusChanged();
    void languageChanged();

private:
    void load();
    void save();
    void changed(bool immediate = false);
    void apply();
    void removeStage();
    void setStatus(const QString &s, bool error);
    void pollHeight();
    void governorTick();
    ScalySettings effective(QString *note) const;
    QVariant mpvGet(const char *name) const;
    QString engineName(Engine e) const;

    uve::IPlayerHost *m_host;
    QString m_shaderDir;
    ScalySettings m_s;
    bool m_enabled = false;
    int m_skipAbove = 0;
    bool m_adaptive = true;
    bool m_active = false;
    bool m_error = false;
    QString m_status;
    QString m_language = QStringLiteral("de");
    QStringList m_generated;    // our generated files of the active stage
    QString m_stageKey;         // content of the active stage (avoid needless reloads)
    int m_seq = 0;
    QTimer m_applyTimer;
    QTimer m_heightTimer;
    int m_heightTries = 0;
    int m_height = 0;           // video height of the current medium (0 = unknown)
    bool m_fullRange = false;   // colour levels of the current medium
    QTimer m_governor;
    int m_level = 0;            // adaptive load reduction
    int m_strikes = 0;
    int m_cooldown = 0;
    double m_lastDropped = -1;
};

class UveScalyPlugin : public QObject, public uve::IPlayerPlugin, public uve::IPluginEvents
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
    ScalyController *m_controller = nullptr;
};

} // namespace uvescaly

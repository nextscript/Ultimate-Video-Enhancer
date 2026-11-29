#pragma once
// UVEBM3D: BM3D denoising (block matching + collaborative 3D filtering) as a GPU shader stage of the player.
// The shader is generated from the settings (Bm3dShader.cpp) and handed to the player via setShaderStage –
// no player change needed.
#include "PluginApi.h"

#include <QObject>
#include <QTimer>

namespace uvebm3d {

class Bm3dController : public QObject
{
    Q_OBJECT
    Q_PROPERTY(bool enabled READ enabled WRITE setEnabled NOTIFY settingsChanged)
    Q_PROPERTY(int strength READ strength WRITE setStrength NOTIFY settingsChanged)        // σ luma, 8-bit levels
    Q_PROPERTY(bool chroma READ chroma WRITE setChroma NOTIFY settingsChanged)
    Q_PROPERTY(int chromaStrength READ chromaStrength WRITE setChromaStrength NOTIFY settingsChanged)   // σ chroma
    Q_PROPERTY(int quality READ quality WRITE setQuality NOTIFY settingsChanged)          // 0 fast, 1 balanced, 2 high
    Q_PROPERTY(QString status READ status NOTIFY statusChanged)
    Q_PROPERTY(bool error READ error NOTIFY statusChanged)
    Q_PROPERTY(QString language READ language NOTIFY languageChanged)
public:
    explicit Bm3dController(uve::IPlayerHost *host, QObject *parent = nullptr);

    bool enabled() const { return m_enabled; }
    void setEnabled(bool on);
    int strength() const { return m_strength; }
    void setStrength(int v);
    bool chroma() const { return m_chroma; }
    void setChroma(bool on);
    int chromaStrength() const { return m_chromaStrength; }
    void setChromaStrength(int v);
    int quality() const { return m_quality; }
    void setQuality(int q);
    QString status() const { return m_status; }
    bool error() const { return m_error; }
    QString language() const { return m_language; }
    void setLanguage(const QString &code);

    Q_INVOKABLE void resetDefaults();
    Q_INVOKABLE QString text(const QString &de, const QString &en) const;

    void setActive(bool active);     // plugin active (not suspended / deactivated)
    void shaderFailed(const QString &message);
    void toggle();

signals:
    void settingsChanged();
    void statusChanged();
    void languageChanged();

private:
    void load();
    void save();
    void changed();
    void apply();
    void removeStage();
    void setStatus(const QString &s, bool error);

    uve::IPlayerHost *m_host;
    QTimer m_applyTimer;
    bool m_enabled = false;
    int m_strength = 8;
    bool m_chroma = true;
    int m_chromaStrength = 5;
    int m_quality = 1;
    bool m_active = false;
    bool m_error = false;
    QString m_status;
    QString m_language = QStringLiteral("de");
    QString m_stageFile;
    int m_seq = 0;
};

class UveBm3dPlugin : public QObject, public uve::IPlayerPlugin, public uve::IPluginEvents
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
    uve::IPlayerHost *m_host = nullptr;
    Bm3dController *m_controller = nullptr;
};

} // namespace uvebm3d

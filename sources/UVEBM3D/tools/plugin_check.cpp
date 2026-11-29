// Headless check of the plugin module: loads the DLL with QPluginLoader against a fake host, switches the effect on,
// changes settings, simulates a shader error and loads the settings page offscreen. No player, no window.
//   plugin_check <path to uvebm3d.dll> <data dir>
#include "PluginApi.h"

#include <QCoreApplication>
#include <QDir>
#include <QFile>
#include <QGuiApplication>
#include <QJsonDocument>
#include <QPluginLoader>
#include <QQmlComponent>
#include <QQmlEngine>
#include <QQuickItem>
#include <QTimer>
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
    QStringList osd, logs;
    QString hostVersion() const override { return QStringLiteral("1.3.3"); }
    int apiVersion() const override { return 1; }
    QJsonObject loadPluginSettings(const QString &) const override { return settings; }
    void savePluginSettings(const QString &, const QJsonObject &s) override { settings = s; }
    QString pluginDataDir(const QString &) const override { return dataDir; }
    void setShaderStage(const QString &, const QString &file) override { stage = file; }
    void showOsd(const QString &text, int) override { osd << text; }
    void log(const QString &, const QString &level, const QString &message) override { logs << level + ": " + message; }
    QString currentMediaPath() const override { return {}; }
    double currentPosition() const override { return 0; }
    bool isPaused() const override { return true; }
    void setPaused(bool) override {}
    QImage grabVideoFrame(int) override { return {}; }
    QVariant call(const QString &, const QString &command, const QVariantMap &, QString *error) override
    {
        if (command == QLatin1String("app.info")) return QVariantMap{{"language", "de"}, {"version", "1.3.3"}};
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

QString readFile(const QString &path)
{
    QFile f(path);
    return f.open(QIODevice::ReadOnly) ? QString::fromUtf8(f.readAll()) : QString();
}

} // namespace

int main(int argc, char **argv)
{
    qputenv("QT_QPA_PLATFORM", "offscreen");
    QGuiApplication app(argc, argv);
    if (argc < 3) return 2;
    FakeHost host;
    host.dataDir = QString::fromLocal8Bit(argv[2]);
    QDir(host.dataDir).removeRecursively();
    QDir().mkpath(host.dataDir);
    QFile(QDir(host.dataDir).filePath("uvebm3d-99.glsl")).open(QIODevice::WriteOnly);   // leftover of an old session

    QPluginLoader loader(QString::fromLocal8Bit(argv[1]));
    const QJsonObject meta = loader.metaData().value("MetaData").toObject();
    check(meta.value("id").toString() == QLatin1String("org.uveplayer.uvebm3d"), "embedded manifest id");
    QObject *inst = loader.instance();
    check(inst, "plugin loads");
    if (!inst) { std::printf("%s\n", qPrintable(loader.errorString())); return 1; }
    auto *plugin = qobject_cast<uve::IPlayerPlugin *>(inst);
    auto *events = qobject_cast<uve::IPluginEvents *>(inst);
    check(plugin && events, "IPlayerPlugin + IPluginEvents");
    QString err;
    check(plugin->initialize(&host, &err), "initialize");
    check(!QFile::exists(QDir(host.dataDir).filePath("uvebm3d-99.glsl")), "old shader files removed");
    plugin->activate();
    QObject *c = plugin->controller();
    check(c && !c->property("enabled").toBool() && host.stage.isEmpty(), "off by default, no stage");

    c->setProperty("enabled", true);
    check(!host.stage.isEmpty() && QFile::exists(host.stage), "enabled → stage file set");
    const QString s1 = readFile(host.stage);
    check(s1.contains("//!HOOK LUMA") && s1.contains("//!HOOK CHROMA") && s1.contains("//!COMPUTE"), "shader has LUMA + CHROMA compute passes");
    check(host.settings.value("enabled").toBool(), "setting saved");

    const QString first = host.stage;
    c->setProperty("strength", 20);
    c->setProperty("quality", 0);
    spin(400);
    check(host.stage != first && !QFile::exists(first), "change → new file name, old file deleted");
    const QString s2 = readFile(host.stage);
    check(s2.contains("sigma=20") && s2.contains("steps=1"), "new parameters in shader");
    c->setProperty("chroma", false);
    spin(400);
    check(!readFile(host.stage).contains("//!HOOK CHROMA"), "chroma off → luma only");
    std::printf("      status: %s\n", qPrintable(c->property("status").toString()));

    events->onEvent("action.triggered", {{"id", "toggle"}});
    check(!c->property("enabled").toBool() && host.stage.isEmpty() && !host.osd.isEmpty(), "hotkey toggles off with OSD");
    events->onEvent("action.triggered", {{"id", "toggle"}});
    check(c->property("enabled").toBool() && !host.stage.isEmpty(), "hotkey toggles on");

    plugin->suspend();
    check(host.stage.isEmpty(), "suspend removes stage");
    plugin->activate();
    check(!host.stage.isEmpty(), "activate restores stage");

    plugin->onShaderError("compute shaders not supported");
    check(!c->property("enabled").toBool() && host.stage.isEmpty() && c->property("error").toBool(), "shader error → off + error status");
    std::printf("      status: %s\n", qPrintable(c->property("status").toString()));

    events->onEvent("language.changed", {{"code", "en"}});
    c->setProperty("enabled", true);
    check(c->property("status").toString().startsWith("Active"), "language switch → English status");

    // Settings page offscreen
    QQmlEngine engine;
    QQmlComponent comp(&engine, QUrl("qrc:/uvebm3d/Bm3dPanel.qml"));
    QObject *page = comp.createWithInitialProperties({{"controller", QVariant::fromValue(c)}});
    if (!page) std::printf("%s\n", qPrintable(comp.errorString()));
    check(page && page->property("implicitHeight").toDouble() > 100, "settings page loads");
    if (auto *sw = page ? page->findChild<QObject *>("uvebm3dEnabled") : nullptr) check(sw->property("checked").toBool(), "switch shows state");
    delete page;

    plugin->deactivate();
    check(host.stage.isEmpty(), "deactivate removes stage");
    std::printf("%s\n", g_fail ? "FAILED" : "ALL PASSED");
    return g_fail ? 1 : 0;
}

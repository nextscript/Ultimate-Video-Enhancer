// Integrationstest gegen die echte libmpv (ohne Fenster: vo=null, ao=null).
// Prüft Laden, Spurenerkennung, Audiospurwechsel, Untertitel, Sprung, Dateiende und Fehlerfall.
#include "player/FragmentedMp4.h"
#include "player/MpvController.h"
#include "services/MediaFiles.h"

#include <QBuffer>
#include <QDir>
#include <QElapsedTimer>
#include <QFile>
#include <QSignalSpy>
#include <QTemporaryDir>
#include <QtTest>
#include <clocale>

using namespace uve;

class TstMpvIntegration : public QObject
{
    Q_OBJECT
    MpvController *m = nullptr;
    const QString mkv = QStringLiteral(UVE_TEST_MEDIA "/test-2audio-sub.mkv");
    const QString fragmented = QStringLiteral(UVE_TEST_MEDIA "/test-fragmented.mp4");
    const QString avi = QStringLiteral(UVE_TEST_MEDIA "/test-legacy.avi");

private slots:
    void initTestCase()
    {
        std::setlocale(LC_NUMERIC, "C");
        m = new MpvController(this);
        QString err;
        QVERIFY2(m->initialize({{"vo", "null"}, {"ao", "null"}, {"hwdec", "no"}}, &err), qPrintable(err));
        m->markRenderReady(); // vo=null braucht keinen Render-Kontext
        QVERIFY(m->mpvVersion().startsWith("mpv"));
    }

    void prefersListOrderOverExactLanguageMatch_data()
    {
        QTest::addColumn<QString>("langA");
        QTest::addColumn<QString>("langB");
        QTest::addColumn<int>("selected");
        QTest::addColumn<QString>("languages");
        QTest::addColumn<int>("expected");
        const QString standard = QStringLiteral("de,ger,deu,en,eng");
        QTest::newRow("regional tag loses to exact match in mpv") << "de-DE" << "en" << 2 << standard << 1;
        QTest::newRow("three-letter track code") << "ger" << "en" << 2 << standard << 1;
        QTest::newRow("three-letter preference") << "de-DE" << "en" << 2 << QStringLiteral("ger,en") << 1;
        QTest::newRow("preferred already selected") << "de-DE" << "en" << 1 << standard << 0;
        QTest::newRow("list prefers selected english") << "de-DE" << "en" << 2 << QStringLiteral("en,de") << 0;
        QTest::newRow("same language, other region stays") << "de-DE" << "de-AT" << 2 << standard << 0;
        QTest::newRow("no track in the list") << "fr" << "it" << 1 << standard << 0;
        QTest::newRow("selected track not in the list") << "de" << "fr" << 2 << QStringLiteral("de") << 0;
        QTest::newRow("empty list") << "de-DE" << "en" << 2 << QString() << 0;
        QTest::newRow("nothing selected") << "de-DE" << "en" << 0 << standard << 0;
    }

    void prefersListOrderOverExactLanguageMatch()
    {
        QFETCH(QString, langA);
        QFETCH(QString, langB);
        QFETCH(int, selected);
        QFETCH(QString, languages);
        QFETCH(int, expected);
        const QVariantList tracks{
            QVariantMap{{"id", 1}, {"type", "video"}, {"selected", true}},
            QVariantMap{{"id", 1}, {"type", "audio"}, {"lang", langA}, {"selected", selected == 1}},
            QVariantMap{{"id", 2}, {"type", "audio"}, {"lang", langB}, {"selected", selected == 2}},
        };
        QCOMPARE(MpvController::preferredTrackId(tracks, "audio", languages.split(',', Qt::SkipEmptyParts)), expected);
    }

    void languagePreferenceKeepsExternalAndPicksDefaultTrack()
    {
        // Externe Datei hat Vorrang, auch wenn eine eingebettete Spur besser passt
        QCOMPARE(MpvController::preferredTrackId(
                     {QVariantMap{{"id", 1}, {"type", "sub"}, {"lang", "de-DE"}},
                      QVariantMap{{"id", 2}, {"type", "sub"}, {"lang", "en"}, {"selected", true}, {"external", true}}},
                     "sub", QStringList{"de", "en"}), 0);
        // Mehrere Spuren in der gewünschten Sprache: die als Standard markierte
        QCOMPARE(MpvController::preferredTrackId(
                     {QVariantMap{{"id", 1}, {"type", "sub"}, {"lang", "de-DE"}},
                      QVariantMap{{"id", 2}, {"type", "sub"}, {"lang", "en"}, {"selected", true}},
                      QVariantMap{{"id", 3}, {"type", "sub"}, {"lang", "de-DE"}, {"default", true}}},
                     "sub", QStringList{"de", "en"}), 3);
    }

    void loadsMkvWithTracks()
    {
        QSignalSpy loaded(m, &MpvController::fileLoaded);
        m->load(mkv);
        QVERIFY(loaded.wait(10000));
        QTRY_VERIFY_WITH_TIMEOUT(m->duration() > 9.5, 5000);
        QCOMPARE(m->audioTracks().size(), 2);
        QCOMPARE(m->subtitleTracks().size(), 1);
        // Untertitel starten standardmäßig aus (1.3.2), die Spur bleibt wählbar
        QVERIFY(!m->subtitleTracks().at(0).toMap().value("selected").toBool());
        QVERIFY(m->hasVideo());
        QTRY_COMPARE_WITH_TIMEOUT(m->state(), MpvController::Playing, 5000);
        // Bezeichnungen enthalten Sprache und Codec
        QVERIFY(m->audioTracks().at(1).toMap().value("label").toString().contains("ENG"));
        QVERIFY(m->audioTracks().at(1).toMap().value("label").toString().contains("AC3"));
    }

    void switchesAudioTrack()
    {
        m->setAudioTrack(2);
        QTRY_VERIFY_WITH_TIMEOUT(m->audioTracks().at(1).toMap().value("selected").toBool(), 5000);
        QCOMPARE(m->getProperty("audio-codec-name").toString(), QString("ac3"));
    }

    void subtitleToggle()
    {
        m->setSubtitleTrack(0);
        QTRY_VERIFY_WITH_TIMEOUT(!m->subtitleTracks().at(0).toMap().value("selected").toBool(), 3000);
        m->setSubtitleTrack(1);
        QTRY_VERIFY_WITH_TIMEOUT(m->subtitleTracks().at(0).toMap().value("selected").toBool(), 3000);
    }

    void seeksAndPauses()
    {
        m->seek(6.0, true);
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->position() - 6.0) < 0.6, 5000);
        m->setPaused(true);
        QTRY_COMPARE_WITH_TIMEOUT(m->state(), MpvController::Paused, 3000);
        m->setPaused(false);
        QTRY_COMPARE_WITH_TIMEOUT(m->state(), MpvController::Playing, 3000);
    }

    void reportsEndOfFile()
    {
        QSignalSpy end(m, &MpvController::endOfFile);
        m->seek(9.0, true);
        QVERIFY(end.wait(8000));
        QCOMPARE(end.first().first().toString(), QString("eof"));
        QCOMPARE(m->state(), MpvController::Ended);
    }

    void playsLegacyAvi()
    {
        QSignalSpy loaded(m, &MpvController::fileLoaded);
        m->load(avi);
        QVERIFY(loaded.wait(10000));
        QTRY_VERIFY_WITH_TIMEOUT(m->position() > 0.5, 6000);
        QCOMPARE(m->getProperty("video-codec").toString().contains("MPEG-4", Qt::CaseInsensitive) ||
                     m->getProperty("video-format").toString() == "mpeg4", true);
    }

    void recognisesFragmentedMp4()
    {
        QFile f(fragmented), normal(QStringLiteral(UVE_TEST_MEDIA "/denoise-light-noise.mp4")), other(avi);
        QVERIFY(f.open(QIODevice::ReadOnly) && normal.open(QIODevice::ReadOnly) && other.open(QIODevice::ReadOnly));
        QVERIFY(fmp4::isFragmented(f));
        QVERIFY(!fmp4::isFragmented(normal));
        QVERIFY(!fmp4::isFragmented(other));
        QVERIFY(std::fabs(fmp4::duration(f) - 30.0) < 0.1);
        QCOMPARE(fmp4::duration(other), 0.0);
        // abgebrochene Aufnahme: letztes mdat reicht über das Dateiende hinaus
        f.seek(0);
        QByteArray cut = f.readAll().chopped(1000);
        QBuffer b(&cut);
        QVERIFY(b.open(QIODevice::ReadOnly));
        QVERIFY(fmp4::isFragmented(b));
        QVERIFY(std::fabs(fmp4::duration(b) - 30.0) < 0.1);
        // nur der Anfang (kein ganzes Stück) und Datenmüll: keine Länge, kein Absturz
        QByteArray head = cut.left(1300), junk = cut.left(1275) + QByteArray(5000, 'x') + "moof" + QByteArray(5000, '\xff');
        QBuffer h(&head), j(&junk);
        QVERIFY(h.open(QIODevice::ReadOnly) && j.open(QIODevice::ReadOnly));
        QCOMPARE(fmp4::duration(h), 0.0);
        QCOMPARE(fmp4::duration(j), 0.0);
        // lokale Festplatte: wie bisher öffnen
        QVERIFY(!media::isCloudMount(fragmented));
        QVERIFY(!fmp4::needsDirectStart(fragmented));
        QVERIFY(fmp4::isCandidate(QStringLiteral("Z:/a/b.MP4")));
        QVERIFY(!fmp4::isCandidate(QStringLiteral("https://example.com/a.mp4")));
        QVERIFY(!fmp4::isCandidate(avi));
    }

    // Das nachgebildete Verzeichnis muss dieselben Bilder und Töne zur selben Zeit liefern wie die Datei
    void indexedFileKeepsAllSamples()
    {
        const auto index = fmp4::IndexedFile::create(fragmented);
        QVERIFY(index);
        QVERIFY(std::fabs(index->duration() - 30.0) < 0.1);
        QVERIFY(!fmp4::IndexedFile::create(QStringLiteral(UVE_TEST_MEDIA "/denoise-light-noise.mp4")));
        fmp4::IndexedFile::Reader forward(index), jump(index);
        QVERIFY(forward.open() && jump.open());
        const qint64 slot = qint64(1) << 30, header = forward.size() - 3 * slot;
        QVERIFY(header > 0 && header < 4096);
        // vorwärts gelesen und direkt angesprungen: gleicher Inhalt
        QList<QByteArray> parts;
        for (int i = 0; i < 3; ++i) {
            QByteArray d(400000, 0);
            QVERIFY(forward.seek(header + i * slot));
            for (qint64 n = 0; n < d.size();) { const qint64 r = forward.read(d.data() + n, d.size() - n); QVERIFY(r > 0); n += r; }
            parts << d;
        }
        for (int i : {2, 0, 1}) {
            QByteArray d(400000, 0);
            fmp4::IndexedFile::Reader fresh(index);
            QVERIFY(fresh.open() && fresh.seek(header + i * slot));
            for (qint64 n = 0; n < d.size();) { const qint64 r = fresh.read(d.data() + n, d.size() - n); QVERIFY(r > 0); n += r; }
            QCOMPARE(d, parts[i]);
        }
        QVERIFY(jump.seek(jump.size()));
        char c;
        QCOMPARE(jump.read(&c, 1), qint64(0));
        jump.cancel();
        QVERIFY(jump.seek(0));
        QCOMPARE(jump.read(&c, 1), qint64(-1));
    }

    void startsFragmentedMp4Directly()
    {
        m->setDirectStartCheck([](const QString &path) { return path.endsWith(QLatin1String("test-fragmented.mp4")); });
        QSignalSpy loaded(m, &MpvController::fileLoaded);
        m->load(fragmented);
        QVERIFY(loaded.wait(10000));
        // nachgebildetes Inhaltsverzeichnis: mpv kennt die ganze Länge, Pfad und Titel bleiben die der Datei
        QCOMPARE(m->getProperty("stream-open-filename").toString(), QStringLiteral("uvefmp4://recording"));
        QCOMPARE(QDir::fromNativeSeparators(m->getProperty("path").toString()), fragmented);
        QCOMPARE(m->getProperty("media-title").toString(), QStringLiteral("test-fragmented.mp4"));
        QVERIFY(std::fabs(m->getProperty("duration").toDouble() - 30.0) < 0.2);
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->duration() - 30.0) < 0.2, 5000);
        QTRY_COMPARE_WITH_TIMEOUT(m->state(), MpvController::Playing, 5000);
        m->seek(20.0, true);
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->position() - 20.0) < 0.6, 5000);
        // genau auf und um Abschnittsgrenzen springen: richtiges Bild, und danach läuft es ohne Rücksprung weiter
        for (const double target : {10.0, 20.5, 9.9, 20.0, 0.5}) {
            m->seek(target, true);
            QTRY_VERIFY_WITH_TIMEOUT(!m->getProperty("seeking").toBool() && std::fabs(m->position() - target) < 0.6, 5000);
            double last = m->position();
            QElapsedTimer t;
            for (t.start(); t.elapsed() < 400; QTest::qWait(10)) {
                QVERIFY2(m->position() >= last && m->position() < target + 1.5, qPrintable(QStringLiteral("%1 -> %2").arg(last).arg(m->position())));
                last = m->position();
            }
            QVERIFY(last > target + 0.1);
        }
        m->seekPercent(10);
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->position() - 3.0) < 1.2, 5000);
        // gemerkte Position und Dateiende
        loaded.clear();
        m->load(fragmented, 25.0);
        QVERIFY(loaded.wait(10000));
        QTRY_VERIFY_WITH_TIMEOUT(m->position() >= 24.0, 5000);
        QSignalSpy end(m, &MpvController::endOfFile);
        QTRY_VERIFY_WITH_TIMEOUT(!end.isEmpty() && end.last().first().toString() == "eof", 12000);
        QVERIFY(m->position() > 29);
        // Aufbau, für den sich kein Verzeichnis bilden lässt (mdat vor dem ersten moof): der Reihe nach lesen, Länge vom Ende
        QTemporaryDir dir;
        const QString odd = dir.filePath("odd-test-fragmented.mp4");
        {
            QFile in(fragmented), out(odd);
            QVERIFY(in.open(QIODevice::ReadOnly) && out.open(QIODevice::WriteOnly));
            QByteArray d = in.readAll();
            d.insert(1275, QByteArray("\0\0\0\x08mdat", 8));
            out.write(d);
        }
        QVERIFY(!fmp4::IndexedFile::create(odd));
        loaded.clear();
        m->load(odd);
        QVERIFY(loaded.wait(10000));
        QVERIFY(m->getProperty("duration").toDouble() < 29);
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->duration() - 30.0) < 0.1, 5000);
        m->seekPercent(50);
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->position() - 15.0) < 1.2, 5000);
        // gilt nur für diese Datei
        loaded.clear();
        m->load(mkv);
        QVERIFY(loaded.wait(10000));
        QTRY_VERIFY_WITH_TIMEOUT(std::fabs(m->duration() - m->getProperty("duration").toDouble()) < 0.01, 3000);
        QVERIFY(m->getProperty("demuxer-lavf-o").toMap().isEmpty());
        m->setDirectStartCheck(&fmp4::needsDirectStart);
    }

    void reportsErrorForMissingFile()
    {
        QSignalSpy end(m, &MpvController::endOfFile);
        m->load(QStringLiteral(UVE_TEST_MEDIA "/gibt-es-nicht.mkv"));
        // Zuerst "stop" für die laufende Datei, danach "error" für die fehlende
        QTRY_COMPARE_WITH_TIMEOUT(end.isEmpty() ? QString() : end.last().first().toString(), QString("error"), 8000);
        QCOMPARE(m->state(), MpvController::Error);
        QVERIFY(!m->errorString().isEmpty());
    }
};

QTEST_MAIN(TstMpvIntegration)
#include "tst_mpv_integration.moc"

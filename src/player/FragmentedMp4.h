#pragma once
#include <QByteArray>
#include <QFile>
#include <QHash>
#include <QString>

#include <atomic>
#include <map>
#include <memory>

class QIODevice;

// Fragmentierte MP4-Aufnahmen (viele moof/mdat-Stücke, kein Index): FFmpeg liest beim Öffnen jedes Stück an.
// Auf einem Cloud-Laufwerk (rclone) wird dadurch vor dem ersten Bild die ganze Datei geladen.
namespace uve::fmp4 {

// Liest nur die ersten Box-Köpfe. true: Stücke ohne vorangestellten Index (sidx)
bool isFragmented(QIODevice &file);

// Ende des letzten Stücks in Sekunden (liest moov und höchstens die letzten 32 MiB); 0 = unbekannt
double duration(QIODevice &file);

// Datei auf einem Cloud-Laufwerk, die ohne Vorab-Durchlauf geöffnet werden soll (blockiert: nicht im GUI-Thread)
bool needsDirectStart(const QString &path);

// Dateityp, bei dem sich die Prüfung lohnt (lokaler Pfad, MP4-Familie); ohne Dateizugriff
bool isCandidate(const QString &path);

struct Track { quint32 timescale = 0, duration = 0, size = 0, flags = 0; bool video = false; };   // Vorgaben aus trex

// Stellt eine fragmentierte MP4 so dar, als hätte sie ein Inhaltsverzeichnis (sidx): Sprünge treffen sofort die richtige
// Stelle, ohne den Teil dazwischen zu lesen. Die Datei selbst bleibt unverändert.
//
// Die Lage der Stücke ist vorab unbekannt. Deshalb wird ein gedachter Adressraum versprochen, in dem jeder Zeitabschnitt
// (kStep Sekunden) genau kSlot Bytes belegt. Erst beim Lesen eines Abschnitts werden seine Stücke in der Datei gesucht
// (Näherung über Zeit/Dateiposition) und als ein einziges Stück ausgegeben:
//   [moof neu][mdat bis zum Ende des Abschnitts: Originalbytes, nach Spuren geordnet, dann Nullen]
// Keine eigene Füllbox dahinter: FFmpeg läse den folgenden Abschnitt sonst doppelt ein.
// Je Spur entsteht genau ein trun: mehrere sortiert FFmpeg falsch ein, wenn später ein früherer Abschnitt dazukommt.
class IndexedFile
{
public:
    // nullptr, wenn der Aufbau nicht passt. Liest den Anfang und höchstens die letzten 32 MiB.
    static std::shared_ptr<const IndexedFile> create(const QString &path);
    double duration() const { return m_end; }

    // Ein geöffneter Lesevorgang (nur aus einem Thread; cancel() aus jedem)
    class Reader
    {
    public:
        explicit Reader(std::shared_ptr<const IndexedFile> index);
        bool open() { return m_file.open(QIODevice::ReadOnly | QIODevice::Unbuffered); }
        qint64 size() const;
        bool seek(qint64 pos);
        qint64 read(char *buf, qint64 max);   // 0 = Ende, -1 = Fehler
        void cancel() { m_cancelled = true; }

    private:
        // Stück mit der Bezugsspur; folgende Stücke ohne sie (Ton in eigenen Stücken) gehören dazu. next: 0 = noch unbekannt
        struct Fragment { qint64 offset = 0; double time = 0; QByteArray moof; qint64 next = 0; QList<std::pair<qint64, QByteArray>> extra; };
        struct Piece { qint64 at = 0, position = 0, size = 0; };   // at: Stelle in den Daten des Abschnitts, position: in der Datei
        struct Slot { QByteArray head; qint64 length = 0; QList<Piece> pieces; };
        QByteArray readMoof(qint64 offset);
        const Fragment *load(qint64 offset);
        qint64 nextOf(Fragment &f);
        const Fragment *scan(qint64 from, qint64 to);
        Fragment *locate(double time);
        const Slot *slot(int number);

        std::shared_ptr<const IndexedFile> m_index;
        QFile m_file;
        qint64 m_pos = 0;
        std::map<qint64, Fragment> m_fragments;   // nach Dateiposition
        std::map<int, Slot> m_slots;
        std::atomic<bool> m_cancelled{false};
    };

private:
    static constexpr double kStep = 10;
    static constexpr qint64 kSlot = qint64(1) << 30;
    QString m_path;
    QByteArray m_header;              // Original bis zum ersten Stück + sidx
    QHash<quint32, Track> m_tracks;
    quint32 m_reference = 0;          // Spur, nach deren Zeit gesucht wird
    qint64 m_size = 0, m_first = 0, m_last = 0;   // Dateigröße, erstes und letztes Stück mit der Bezugsspur
    double m_start = 0, m_end = 0;
    int m_count = 0;
};

} // namespace uve::fmp4

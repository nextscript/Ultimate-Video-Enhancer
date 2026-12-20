#include "FragmentedMp4.h"

#include "services/MediaFiles.h"

#include <QFile>
#include <QFileInfo>
#include <QHash>
#include <QMap>
#include <QtEndian>

#include <algorithm>
#include <cstring>
#include <functional>

namespace uve::fmp4 {
namespace {

struct Box { QByteArray type; qint64 pos = 0, header = 0, size = 0; };

quint32 u32(const QByteArray &d, qint64 at) { return at >= 0 && at + 4 <= d.size() ? qFromBigEndian<quint32>(d.constData() + at) : 0; }
quint64 u64(const QByteArray &d, qint64 at) { return at >= 0 && at + 8 <= d.size() ? qFromBigEndian<quint64>(d.constData() + at) : 0; }

// Box-Kopf aus den Bytes ab "at"; available = Bytes bis zum Ende des umgebenden Bereichs
bool parseHeader(const QByteArray &d, qint64 at, qint64 available, Box *out)
{
    if (at < 0 || at + 8 > d.size()) return false;
    out->type = d.mid(at + 4, 4);
    out->header = 8;
    out->size = u32(d, at);
    if (out->size == 0) out->size = available;
    else if (out->size == 1) {
        if (at + 16 > d.size()) return false;
        out->header = 16;
        out->size = qint64(u64(d, at + 8));
    }
    return out->size >= out->header && out->size <= available;
}

bool readHeader(QIODevice &f, qint64 pos, Box *out)
{
    if (!f.seek(pos)) return false;
    out->pos = pos;
    return parseHeader(f.read(16), 0, f.size() - pos, out);
}

void forEachBox(const QByteArray &d, const std::function<void(const QByteArray &type, const QByteArray &body)> &fn)
{
    Box b;
    for (qint64 at = 0; parseHeader(d, at, d.size() - at, &b); at += b.size)
        fn(b.type, d.mid(at + b.header, b.size - b.header));
}

QHash<quint32, Track> readTracks(const QByteArray &moov)
{
    QHash<quint32, Track> tracks;
    QHash<quint32, Track> defaults;
    forEachBox(moov, [&](const QByteArray &type, const QByteArray &body) {
        if (type == "trak") {
            quint32 id = 0, scale = 0;
            bool video = false;
            forEachBox(body, [&](const QByteArray &t, const QByteArray &b) {
                if (t == "tkhd") id = u32(b, b.startsWith('\1') ? 20 : 12);
                else if (t == "mdia") forEachBox(b, [&](const QByteArray &t2, const QByteArray &b2) {
                    if (t2 == "mdhd") scale = u32(b2, b2.startsWith('\1') ? 20 : 12);
                    else if (t2 == "hdlr") video = b2.mid(8, 4) == "vide";
                });
            });
            if (id && scale) { tracks[id].timescale = scale; tracks[id].video = video; }
        } else if (type == "mvex") {
            forEachBox(body, [&](const QByteArray &t, const QByteArray &b) { if (t == "trex") defaults[u32(b, 4)] = {0, u32(b, 12), u32(b, 16), u32(b, 20)}; });
        }
    });
    for (auto it = tracks.begin(); it != tracks.end(); ++it) {
        const Track d = defaults.value(it.key());
        it->duration = d.duration; it->size = d.size; it->flags = d.flags;
    }
    return tracks;
}

struct Sample { quint32 duration = 0, size = 0, flags = 0, shift = 0; };
struct Run { quint32 track = 0; quint64 time = 0; qint64 position = 0; QList<Sample> samples; };   // position: in der Datei

// moof (mit Kopf) an der Dateiposition offset → Läufe aufeinanderfolgender Bilder/Töne. Ohne Zeitangabe (tfdt): leer.
QList<Run> readRuns(const QByteArray &moof, qint64 offset, const QHash<quint32, Track> &tracks)
{
    QList<Run> runs;
    qint64 previousEnd = offset;
    Box whole;
    if (!parseHeader(moof, 0, moof.size(), &whole)) return runs;
    forEachBox(moof.mid(whole.header), [&](const QByteArray &type, const QByteArray &traf) {
        if (type != "traf") return;
        Track track;
        quint32 id = 0;
        quint64 time = 0;
        qint64 base = previousEnd, position = previousEnd;
        bool haveTime = false;
        forEachBox(traf, [&](const QByteArray &t, const QByteArray &b) {
            const quint32 flags = u32(b, 0) & 0xffffff;
            if (t == "tfhd") {
                id = u32(b, 4);
                track = tracks.value(id);
                int at = 8;
                if (flags & 0x1) { base = qint64(u64(b, at)); at += 8; }
                else if (flags & 0x20000) base = offset;
                if (flags & 0x2) at += 4;
                if (flags & 0x8) { track.duration = u32(b, at); at += 4; }
                if (flags & 0x10) { track.size = u32(b, at); at += 4; }
                if (flags & 0x20) track.flags = u32(b, at);
                position = base;
            } else if (t == "tfdt") {
                time = b.startsWith('\1') ? u64(b, 4) : u32(b, 4);
                haveTime = true;
            } else if (t == "trun" && haveTime && track.timescale) {
                const quint32 count = u32(b, 4);
                qint64 at = 8;
                if (flags & 0x1) { position = base + qint32(u32(b, at)); at += 4; }
                const bool first = flags & 0x4;
                const quint32 firstFlags = first ? u32(b, at) : 0;
                if (first) at += 4;
                const int step = 4 * (bool(flags & 0x100) + bool(flags & 0x200) + bool(flags & 0x400) + bool(flags & 0x800));
                if (count > 1000000 || at + qint64(count) * step > b.size()) return;   // beschädigt
                Run run{id, time, position, {}};
                run.samples.reserve(count);
                for (quint32 i = 0; i < count; ++i) {
                    Sample s{track.duration, track.size, i == 0 && first ? firstFlags : track.flags, 0};
                    if (flags & 0x100) { s.duration = u32(b, at); at += 4; }
                    if (flags & 0x200) { s.size = u32(b, at); at += 4; }
                    if (flags & 0x400) { s.flags = u32(b, at); at += 4; }
                    if (flags & 0x800) { s.shift = u32(b, at); at += 4; }
                    time += s.duration;
                    position += s.size;
                    run.samples << s;
                }
                previousEnd = position;
                runs << run;
            }
        });
    });
    return runs;
}

double fragmentEnd(const QByteArray &moof, const QHash<quint32, Track> &tracks)
{
    double end = 0;
    for (const Run &run : readRuns(moof, 0, tracks)) {
        quint64 time = run.time;
        for (const Sample &s : run.samples) time += s.duration;
        end = qMax(end, double(time) / tracks.value(run.track).timescale);
    }
    return end;
}

// Beginn eines Stücks in der Bezugsspur in Sekunden; -1 = kommt darin nicht vor
double fragmentStart(const QByteArray &moof, const QHash<quint32, Track> &tracks, quint32 reference)
{
    for (const Run &run : readRuns(moof, 0, tracks))
        if (run.track == reference) return double(run.time) / tracks.value(reference).timescale;
    return -1;
}

void put32(QByteArray &d, quint32 v) { char b[4]; qToBigEndian(v, b); d.append(b, 4); }
void put64(QByteArray &d, quint64 v) { char b[8]; qToBigEndian(v, b); d.append(b, 8); }
QByteArray makeBox(const char *type, const QByteArray &body)
{
    QByteArray d;
    put32(d, quint32(body.size() + 8));
    return d.append(type, 4).append(body);
}

// Kopf bis zum ersten Stück: moov-Inhalt auswerten, Position hinter den Vorspann-Boxen liefern (-1 = unpassend)
qint64 readIntro(QIODevice &file, QHash<quint32, Track> *tracks)
{
    Box b;
    qint64 pos = 0;
    for (int i = 0; i < 32 && readHeader(file, pos, &b); ++i, pos += b.size) {
        if (b.type == "moof" || b.type == "mdat") break;
        if (b.type == "moov" && b.size < (64 << 20) && file.seek(pos + b.header)) *tracks = readTracks(file.read(b.size - b.header));
    }
    return tracks->isEmpty() ? -1 : pos;
}

// Letztes Stück der Datei (liest höchstens die letzten 32 MiB), mit reference das letzte mit dieser Spur.
// end: Ende des spätesten Stücks in Sekunden; moof leer = nicht gefunden
struct Last { qint64 offset = 0; QByteArray moof; double end = 0; };
Last readLast(QIODevice &file, const QHash<quint32, Track> &tracks, quint32 reference = 0)
{
    double end = 0;
    const qint64 total = file.size();
    qint64 covered = 0;   // Bytes vom Ende, die schon durchsucht sind
    QByteArray tail;
    for (const qint64 want : {qint64(4) << 20, qint64(12) << 20, qint64(32) << 20}) {
        const qint64 start = qMax<qint64>(0, total - want);
        if (!file.seek(start)) return {};
        const QByteArray more = file.read(total - covered - start);
        if (more.size() != total - covered - start) return {};
        tail.prepend(more);
        covered = total - start;
        // vom Ende her: "moof" kann auch zufällig in den Bilddaten stehen, deshalb Aufbau prüfen (mfhd zuerst, danach mdat).
        // Das letzte mdat darf über das Dateiende hinausreichen: abgebrochene Aufnahme.
        for (qint64 at = tail.lastIndexOf("moof"); at >= 4; at = tail.lastIndexOf("moof", at - 1)) {
            Box moof;
            if (!parseHeader(tail, at - 4, tail.size() - at + 4, &moof)) continue;
            if (tail.mid(at + 8, 4) != "mfhd" || tail.mid(at + moof.size, 4) != "mdat") continue;
            const QByteArray bytes = tail.mid(at - 4, moof.size);
            end = qMax(end, fragmentEnd(bytes, tracks));
            if (end > 0 && (!reference || fragmentStart(bytes, tracks, reference) >= 0)) return {start + at - 4, bytes, end};
        }
        if (start == 0) break;
    }
    return {};
}

} // namespace

bool isFragmented(QIODevice &file)
{
    bool moov = false;
    Box b;
    qint64 pos = 0;
    for (int i = 0; i < 32 && readHeader(file, pos, &b); ++i, pos += b.size) {
        if (b.type == "moov") moov = true;
        else if (b.type == "sidx") return false;
        else if (b.type == "moof") return moov;
        else if (b.type == "mdat") {   // "moov mdat moof …": erstes Stück ohne eigenes moof
            Box next;
            return moov && readHeader(file, pos + b.size, &next) && next.type == "moof";
        }
    }
    return false;
}

double duration(QIODevice &file)
{
    QHash<quint32, Track> tracks;
    if (readIntro(file, &tracks) < 0) return 0;
    return readLast(file, tracks).end;
}

bool isCandidate(const QString &path)
{
    if (path.isEmpty() || media::isUrl(path) || media::isDiscEntry(path)) return false;
    const QString ext = QFileInfo(path).suffix().toLower();
    return ext == "mp4" || ext == "m4v" || ext == "mov" || ext == "f4v" || ext == "3gp";
}

bool needsDirectStart(const QString &path)
{
    if (!isCandidate(path) || !media::isCloudMount(path)) return false;
    QFile f(path);
    return f.open(QIODevice::ReadOnly) && isFragmented(f);
}

// ---------------------------------------------------------------- IndexedFile
std::shared_ptr<const IndexedFile> IndexedFile::create(const QString &path)
{
    auto x = std::make_shared<IndexedFile>();
    x->m_path = path;
    QFile f(path);
    if (!f.open(QIODevice::ReadOnly) || !isFragmented(f)) return nullptr;
    x->m_size = f.size();
    x->m_first = readIntro(f, &x->m_tracks);
    Box moof;
    // Nur die übliche Form "… moov moof mdat moof mdat …" (nicht: erstes mdat ohne eigenes moof)
    if (x->m_first < 0 || !readHeader(f, x->m_first, &moof) || moof.type != "moof" || moof.size > (64 << 20)) return nullptr;
    for (auto it = x->m_tracks.cbegin(); it != x->m_tracks.cend(); ++it)
        if (it->video && (!x->m_reference || it.key() < x->m_reference)) x->m_reference = it.key();
    if (!x->m_reference)
        for (auto it = x->m_tracks.cbegin(); it != x->m_tracks.cend(); ++it)
            if (!x->m_reference || it.key() < x->m_reference) x->m_reference = it.key();

    if (!f.seek(x->m_first)) return nullptr;
    x->m_start = fragmentStart(f.read(moof.size), x->m_tracks, x->m_reference);
    const Last last = readLast(f, x->m_tracks, x->m_reference);
    if (x->m_start < 0 || last.moof.isEmpty()) return nullptr;
    x->m_last = last.offset;
    x->m_end = last.end;
    const double lastStart = fragmentStart(last.moof, x->m_tracks, x->m_reference);
    if (x->m_end <= x->m_start || lastStart < x->m_start) return nullptr;
    const double slotCount = (lastStart - x->m_start) / kStep + 1;
    // Anzahl passt in das Verzeichnis (16 Bit), und ein Abschnitt passt auch bei stark schwankender Bitrate in seinen Platz
    if (slotCount > 65000 || double(x->m_size) / slotCount > double(kSlot) / 8) return nullptr;
    x->m_count = int(slotCount);

    // Nur für die Bezugsspur; die übrigen folgen ihr (seek_streams_individually=0, siehe MpvController)
    const quint32 scale = x->m_tracks.value(x->m_reference).timescale;
    QByteArray body;
    put32(body, 0x01000000);
    put32(body, x->m_reference);
    put32(body, scale);
    put64(body, quint64(x->m_start * scale + 0.5));
    put64(body, 0);
    put32(body, quint32(x->m_count));   // reserved (16) + reference_count (16)
    for (int i = 0; i < x->m_count; ++i) {
        const double length = i + 1 < x->m_count ? kStep : x->m_end - x->m_start - i * kStep;
        put32(body, quint32(kSlot));
        put32(body, quint32(length * scale + 0.5));
        put32(body, 0x90000000);        // beginnt mit einem Schlüsselbild
    }
    if (!f.seek(0)) return nullptr;
    x->m_header = f.read(x->m_first);
    if (x->m_header.size() != x->m_first) return nullptr;
    x->m_header += makeBox("sidx", body);
    return x;
}

IndexedFile::Reader::Reader(std::shared_ptr<const IndexedFile> index) : m_index(std::move(index)), m_file(m_index->m_path) {}

qint64 IndexedFile::Reader::size() const { return m_index->m_header.size() + m_index->m_count * kSlot; }

bool IndexedFile::Reader::seek(qint64 pos)
{
    if (pos < 0 || pos > size()) return false;
    m_pos = pos;
    return true;
}

QByteArray IndexedFile::Reader::readMoof(qint64 offset)
{
    Box b;
    if (m_cancelled || !m_file.seek(offset)) return {};
    QByteArray d = m_file.read(16 * 1024);
    if (!parseHeader(d, 0, m_index->m_size - offset, &b) || b.type != "moof" || b.size > (64 << 20)) return {};
    if (d.size() < b.size) d += m_file.read(b.size - d.size());
    d.truncate(b.size);
    return d.size() == b.size ? d : QByteArray();
}

// Stück mit der Bezugsspur an genau dieser Dateiposition
const IndexedFile::Reader::Fragment *IndexedFile::Reader::load(qint64 offset)
{
    if (const auto it = m_fragments.find(offset); it != m_fragments.end()) return &it->second;
    const QByteArray d = readMoof(offset);
    const double time = d.isEmpty() ? -1 : fragmentStart(d, m_index->m_tracks, m_index->m_reference);
    if (time < 0) return nullptr;
    return &m_fragments.emplace(offset, Fragment{offset, time, d, 0, {}}).first->second;
}

// Position des folgenden Stücks; Dateigröße, wenn keines mehr kommt; -1 bei Fehler
qint64 IndexedFile::Reader::nextOf(Fragment &f)
{
    if (f.next) return f.next;
    Box b;
    f.extra.clear();
    for (qint64 pos = f.offset + f.moof.size(); !m_cancelled && readHeader(m_file, pos, &b); pos += b.size) {
        if (b.type != "moof") continue;
        const QByteArray d = readMoof(pos);
        if (d.isEmpty()) break;
        if (fragmentStart(d, m_index->m_tracks, m_index->m_reference) >= 0) return f.next = pos;
        f.extra << std::pair(pos, d);
    }
    // hinter dem letzten Stück: Dateiende (oder abgeschnittenes mdat)
    return f.offset >= m_index->m_last && !m_cancelled ? f.next = m_index->m_size : -1;
}

// Erstes Stück, das in [from, to) beginnt
const IndexedFile::Reader::Fragment *IndexedFile::Reader::scan(qint64 from, qint64 to)
{
    constexpr qint64 kBlock = 512 * 1024;
    QByteArray d;
    for (qint64 base = from; base < to && !m_cancelled;) {
        const qint64 at = base + d.size();
        if (!m_file.seek(at)) return nullptr;
        const QByteArray more = m_file.read(kBlock);
        d += more;
        for (qint64 i = d.indexOf("moof"); i >= 0 && base + i - 4 < to; i = d.indexOf("moof", i + 1)) {
            if (i < 4 || i + 12 > d.size()) continue;
            if (d.mid(i + 8, 4) != "mfhd") continue;
            if (const Fragment *f = load(base + i - 4)) return f;
        }
        if (more.isEmpty()) return nullptr;
        const qint64 keep = qMin<qint64>(d.size(), 16);   // Kennung kann auf der Blockgrenze liegen
        base += d.size() - keep;
        d = d.last(keep);
    }
    return nullptr;
}

// Letztes Stück, das zu diesem Zeitpunkt schon begonnen hat
IndexedFile::Reader::Fragment *IndexedFile::Reader::locate(double time)
{
    if (!load(m_index->m_first) || !load(m_index->m_last)) return nullptr;
    qint64 bound = m_index->m_size;   // zwischen hier und dem nächsten bekannten Stück beginnt keines
    for (int round = 0; round < 10000 && !m_cancelled; ++round) {
        // die bekannten Stücke links und rechts davon
        auto hi = m_fragments.begin();
        for (++hi; hi != m_fragments.end() && hi->second.time <= time; ++hi) {}
        Fragment &lo = std::prev(hi)->second;
        if (hi == m_fragments.end() || lo.next == hi->first) return &lo;
        bound = qMin(bound, hi->first);
        const qint64 gap = bound - lo.offset;
        const double span = hi->second.time - lo.time, rest = time - lo.time;
        if (round < 24 && rest > 12 && gap > (8 << 20)) {
            // Position schätzen, etwas davor ansetzen; hilft das mehrmals nicht, halbieren
            const double share = round < 8 ? qMax(0.0, (rest - 6) / span) : 0.5;
            const qint64 guess = lo.offset + lo.moof.size() + qint64(double(gap) * share);
            if (guess < bound) {
                if (!scan(guess, bound)) bound = guess;
                if (m_cancelled) return nullptr;
                continue;   // Grenze oder neuer Nachbar bekannt → enger weitersuchen
            }
        }
        const qint64 next = nextOf(lo);
        if (next < 0 || (next < m_index->m_size && !load(next))) return nullptr;
        if (next >= m_index->m_size) return &lo;
    }
    return nullptr;
}

const IndexedFile::Reader::Slot *IndexedFile::Reader::slot(int number)
{
    if (const auto it = m_slots.find(number); it != m_slots.end()) return &it->second;
    const bool isLast = number + 1 >= m_index->m_count;
    Fragment *f = locate(m_index->m_start + number * kStep);
    if (!f) return nullptr;
    Slot s;
    // Stücke bis zum Beginn des nächsten Abschnitts einsammeln
    QList<Run> runs;
    const double limit = m_index->m_start + (number + 1) * kStep;
    for (;;) {
        const qint64 next = nextOf(*f);
        if (next < 0) return nullptr;
        const Fragment *following = next < m_index->m_size ? load(next) : nullptr;
        if (next < m_index->m_size && !following) return nullptr;
        // gehört schon zum nächsten Abschnitt (letztes Stück, das bei dessen Beginn läuft)
        if (!isLast && (!following || following->time > limit)) break;
        runs += readRuns(f->moof, f->offset, m_index->m_tracks);
        for (const auto &[offset, moof] : std::as_const(f->extra)) runs += readRuns(moof, offset, m_index->m_tracks);
        if (!following) break;
        f = &m_fragments.find(next)->second;
    }

    // Je Spur ein durchgehender Lauf; die Daten der Spuren liegen hintereinander
    struct Merged { quint64 time = 0, end = 0; qint64 at = 0; QList<Sample> samples; QList<Piece> pieces; };
    QMap<quint32, Merged> byTrack;
    for (const Run &run : std::as_const(runs)) {
        Merged &m = byTrack[run.track];
        if (m.samples.isEmpty()) {
            m.time = m.end = run.time;
        } else {   // Lücke oder Überschneidung zum vorherigen Lauf mit der Dauer des letzten Bildes ausgleichen
            const qint64 d = qint64(m.samples.last().duration) + qint64(run.time - m.end);
            if (d >= 0 && d < (qint64(1) << 31)) { m.samples.last().duration = quint32(d); m.end = run.time; }
        }
        qint64 size = 0;
        for (const Sample &x : run.samples) {
            if (run.position + size + x.size > m_index->m_size) break;   // abgebrochene Aufnahme: hinter dem Dateiende
            size += x.size;
            m.end += x.duration;
            m.samples << x;
        }
        if (size) m.pieces << Piece{0, run.position, size};
    }
    for (Merged &m : byTrack) {
        m.at = s.length;
        for (Piece &p : m.pieces) { p.at = s.length; s.length += p.size; s.pieces << p; }
    }
    const auto build = [&](qint64 dataStart) {
        QByteArray seq;
        put32(seq, 0);
        put32(seq, quint32(number + 1));
        QByteArray body = makeBox("mfhd", seq);
        for (auto it = byTrack.cbegin(); it != byTrack.cend(); ++it) {
            if (it->samples.isEmpty()) continue;
            QByteArray tfhd, tfdt, trun;
            put32(tfhd, 0x020000);
            put32(tfhd, it.key());
            put32(tfdt, 0x01000000);
            put64(tfdt, it->time);
            put32(trun, 0x01000f01);   // data_offset, duration, size, flags, shift (mit Vorzeichen)
            put32(trun, quint32(it->samples.size()));
            put32(trun, quint32(dataStart + it->at));
            for (const Sample &x : it->samples) { put32(trun, x.duration); put32(trun, x.size); put32(trun, x.flags); put32(trun, x.shift); }
            body += makeBox("traf", makeBox("tfhd", tfhd) + makeBox("tfdt", tfdt) + makeBox("trun", trun));
        }
        return makeBox("moof", body);
    };
    s.head = build(build(0).size() + 16);
    put32(s.head, 1);
    s.head += "mdat";
    put64(s.head, quint64(kSlot - s.head.size() + 8));   // ab der Größenangabe "1" gezählt
    if (s.head.size() + s.length > kSlot) return nullptr;
    return &m_slots.emplace(number, s).first->second;
}

qint64 IndexedFile::Reader::read(char *buf, qint64 max)
{
    const QByteArray &header = m_index->m_header;
    if (m_cancelled) return -1;
    if (m_pos >= size() || max <= 0) return 0;
    const auto give = [&](const QByteArray &d, qint64 from) {
        const qint64 n = qMin(max, d.size() - from);
        memcpy(buf, d.constData() + from, size_t(n));
        m_pos += n;
        return n;
    };
    if (m_pos < header.size()) return give(header, m_pos);
    const qint64 number = (m_pos - header.size()) / kSlot, at = (m_pos - header.size()) % kSlot;
    const Slot *s = slot(int(number));
    if (!s) return -1;
    if (at < s->head.size()) return give(s->head, at);
    const qint64 data = at - s->head.size(), length = s->length;
    if (data < length) {
        const auto piece = std::prev(std::upper_bound(s->pieces.cbegin(), s->pieces.cend(), data, [](qint64 v, const Piece &p) { return v < p.at; }));
        const qint64 skip = data - piece->at;
        if (!m_file.seek(piece->position + skip)) return -1;
        const qint64 n = m_file.read(buf, qMin(max, piece->size - skip));
        if (n <= 0) return -1;
        m_pos += n;
        return n;
    }
    const qint64 n = qMin(max, kSlot - at);
    memset(buf, 0, size_t(n));
    m_pos += n;
    return n;
}

} // namespace uve::fmp4

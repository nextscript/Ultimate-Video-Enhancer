#include "Bm3dShader.h"

#include <QStringList>
#include <QtGlobal>
#include <algorithm>
#include <cmath>

namespace uvebm3d {

namespace {

constexpr double kPi = 3.14159265358979323846;
constexpr double kLambdaHT = 2.7;      // hard-threshold factor from the BM3D paper
constexpr double kKaiserBeta = 2.0;    // aggregation window from the BM3D paper (N = 8)
constexpr int kThreads = 256;          // threads per workgroup
constexpr int kSharedBudget = 32768;   // bytes; minimum every OpenGL 4.3 driver guarantees

QString num(double v) { return QString::number(v, 'g', 9); }

double besselI0(double x)
{
    double sum = 1.0, term = 1.0;
    for (int k = 1; k < 40; ++k) {
        term *= (x / (2.0 * k)) * (x / (2.0 * k));
        sum += term;
    }
    return sum;
}

QString floatArray(const char *name, const double *v, int n)
{
    QStringList parts;
    for (int i = 0; i < n; ++i) parts << num(v[i]);
    return QStringLiteral("const float %1[%2] = float[%2](%3);\n").arg(QLatin1String(name)).arg(n).arg(parts.join(QStringLiteral(", ")));
}

// Orthonormal DCT-II, DCT[u*8 + x]
QString dctMatrix()
{
    double d[64];
    for (int u = 0; u < 8; ++u)
        for (int x = 0; x < 8; ++x)
            d[u * 8 + x] = (u == 0 ? std::sqrt(1.0 / 8.0) : std::sqrt(2.0 / 8.0)) * std::cos((2 * x + 1) * u * kPi / 16.0);
    return floatArray("DCT", d, 64);
}

QString kaiserWindow()
{
    double w[8];
    for (int n = 0; n < 8; ++n) {
        const double r = 2.0 * n / 7.0 - 1.0;
        w[n] = besselI0(kKaiserBeta * std::sqrt(std::max(0.0, 1.0 - r * r))) / besselI0(kKaiserBeta);
    }
    return floatArray("KW", w, 8);
}

// Walsh–Hadamard transform along the group, fully unrolled into scalar registers (arrays would spill to local
// memory). Loads <var>0 … <var>K-1 from <src>[base + k * 64] and transforms them (normalized).
QString whtCode(const QString &var, const QString &src, int k)
{
    QString s;
    for (int i = 0; i < k; ++i) s += QStringLiteral("        T %1%2 = %3[base + %4];\n").arg(var).arg(i).arg(src).arg(i * 64);
    for (int h = 1; h < k; h <<= 1)
        for (int i = 0; i < k; i += 2 * h)
            for (int j = i; j < i + h; ++j)
                s += QStringLiteral("        { T a = %1%2, b = %1%3; %1%2 = a + b; %1%3 = a - b; }\n").arg(var).arg(j).arg(j + h);
    for (int i = 0; i < k; ++i) s += QStringLiteral("        %1%2 *= INVSQK;\n").arg(var).arg(i);
    return s;
}

// Separable forward 2D DCT of every 8×8 block in <g> (size M*K*64), via tmp
QString dctCode(const QString &g)
{
    QString s = QStringLiteral(R"GLSL(
    for (uint i = tid; i < uint(M * K * 64); i += uint(NT)) {
        int b = int(i) & ~63, y = (int(i) >> 3) & 7, u = int(i) & 7;
        T s = T(0.0);
        for (int x = 0; x < 8; x++) s += DCT[u * 8 + x] * @G@[b + y * 8 + x];
        tmp[i] = s;
    }
    barrier();
    for (uint i = tid; i < uint(M * K * 64); i += uint(NT)) {
        int b = int(i) & ~63, v = (int(i) >> 3) & 7, u = int(i) & 7;
        T s = T(0.0);
        for (int y = 0; y < 8; y++) s += DCT[v * 8 + y] * tmp[b + y * 8 + u];
        @G@[i] = s;
    }
    barrier();
)GLSL");
    s.replace(QStringLiteral("@G@"), g);
    return s;
}

struct Plane
{
    QString hook;     // LUMA / CHROMA
    QString prefix;   // texture name prefix
    int channels;     // 1 / 2
    double sigma;     // normalized 0 … 1
    int groupSize;    // K for this plane
};

int candidates(const Bm3dParams &p) { return (2 * p.searchRadius + 1) * (2 * p.searchRadius + 1); }

// Shared memory of one compute pass with m reference blocks per workgroup
int sharedBytes(const Bm3dParams &p, const Plane &pl, bool wiener, int m)
{
    const int tw = 8 + (m - 1) * p.stride + 2 * p.searchRadius, th = 8 + 2 * p.searchRadius;
    const int t = 4 * pl.channels;
    int b = tw * th * t * (wiener ? 2 : 1);                    // tiles
    b += m * pl.groupSize * 64 * t * (wiener ? 3 : 2);         // groups + tmp
    b += m * candidates(p) * 4 + m * 256 * 4 + m * 64 * 4;     // keys, histogram, ties
    b += m * pl.groupSize * 4 + m * 6 * 4 + m * 64 * 4;        // selection, counters, weights
    return b;
}

// Reference blocks per workgroup: as many as fit (more work per barrier, all threads busy in every stage)
int refsPerGroup(const Bm3dParams &p, const Plane &pl, bool wiener)
{
    for (int m : {4, 2})
        if (sharedBytes(p, pl, wiener, m) <= kSharedBudget) return m;
    return 1;
}

QString defines(const Bm3dParams &p, const Plane &pl, int m)
{
    const int rb = 4 * pl.channels + 1;
    QString s;
    s += QStringLiteral("#define BS 8\n#define K %1\n#define R %2\n#define S %3\n#define CH %4\n#define RB %5\n")
             .arg(pl.groupSize).arg(p.searchRadius).arg(p.stride).arg(pl.channels).arg(rb);
    s += QStringLiteral("#define M %1\n#define NT %2\n").arg(m).arg(kThreads);
    s += QStringLiteral("#define TWX (BS + (M - 1) * S + 2 * R)\n#define TWY (BS + 2 * R)\n");
    s += QStringLiteral("#define NC ((2 * R + 1) * (2 * R + 1))\n#define CENTRE (R * (2 * R + 1) + R)\n");
    s += QStringLiteral("#define SIGMA %1\n#define THR %2\n#define SIG2 %3\n#define INVSQK %4\n")
             .arg(num(pl.sigma), num(kLambdaHT * pl.sigma), num(pl.sigma * pl.sigma), num(1.0 / std::sqrt(double(pl.groupSize))));
    if (pl.channels == 1) {
        s += QStringLiteral(
            "#define T float\n"
            "#define SW x\n"
            "#define COMP(v, c) (v)\n"
            "#define NZ(c) float(abs(c) >= THR)\n"
            "#define KEEP(c) (abs(c) >= THR ? (c) : 0.0)\n");
    } else {
        s += QStringLiteral(
            "#define T vec2\n"
            "#define SW xy\n"
            "#define COMP(v, c) ((v)[c])\n"
            "#define NZ(c) dot(vec2(greaterThanEqual(abs(c), vec2(THR))), vec2(1.0))\n"
            "#define KEEP(c) mix(vec2(0.0), (c), greaterThanEqual(abs(c), vec2(THR)))\n");
    }
    // Distance key: 24 bits quantized block distance (0 = reference itself) + 8 bits candidate index
    s += QStringLiteral("#define DSCALE %1\n").arg(num(16777000.0 / (64.0 * pl.channels)));
    return s;
}

// Block selection, shared by both compute passes.
// keys[m*NC + c] = (distance << 8) | c for reference m. Afterwards keys[m*NC + 0 .. K-1] hold the K most similar
// blocks in ascending order (first = reference). Linear cost: a 256-bin histogram of the distances between their
// minimum and maximum finds the bin of the K-th block; only the few blocks in that bin are ranked. Deterministic.
const char *kSelect = R"GLSL(
shared uint keys[M * NC];
shared uint hist[M * 256];
shared uint selk[M * K];
shared uint tie[M * 64];
shared uint sq[M * 6];   // per reference: 0 min distance, 1 max distance, 2 selected, 3 ties, 4 threshold bin, 5 below it
shared float wpart[M * 64];

uint distBin(uint m, uint q)
{
    uint lo = sq[m * 6u];
    float span = float(max(sq[m * 6u + 1u] - lo, 1u));
    return min(uint(float(q - lo) * (255.0 / span)), 255u);
}

void selectBlocks(uint tid)
{
    for (uint i = tid; i < uint(M * 256); i += uint(NT)) hist[i] = 0u;
    for (uint m = tid; m < uint(M); m += uint(NT)) {
        sq[m * 6u] = 0xFFFFFFFFu; sq[m * 6u + 1u] = 0u; sq[m * 6u + 2u] = 0u; sq[m * 6u + 3u] = 0u;
    }
    barrier();
    for (uint t = tid; t < uint(M * NC); t += uint(NT)) {
        uint m = t / uint(NC), q = keys[t] >> 8;
        if (q != 0u) { atomicMin(sq[m * 6u], q); atomicMax(sq[m * 6u + 1u], q); }
    }
    barrier();
    for (uint t = tid; t < uint(M * NC); t += uint(NT)) {
        uint m = t / uint(NC), q = keys[t] >> 8;
        if (q != 0u) atomicAdd(hist[m * 256u + distBin(m, q)], 1u);
    }
    barrier();
    for (uint m = tid; m < uint(M); m += uint(NT)) {
        uint need = uint(K - 1), cum = 0u, b = 0u;
        for (; b < 255u; b++) {
            uint h = hist[m * 256u + b];
            if (cum + h >= need) break;
            cum += h;
        }
        sq[m * 6u + 4u] = b;
        sq[m * 6u + 5u] = cum;
        selk[m * uint(K)] = uint(CENTRE);   // reference: distance 0
    }
    barrier();
    for (uint t = tid; t < uint(M * NC); t += uint(NT)) {
        uint m = t / uint(NC), key = keys[t], q = key >> 8;
        if (q == 0u) continue;
        uint bin = distBin(m, q), tb = sq[m * 6u + 4u];
        if (bin < tb) selk[m * uint(K) + 1u + atomicAdd(sq[m * 6u + 2u], 1u)] = key;
        else if (bin == tb) {
            uint u = atomicAdd(sq[m * 6u + 3u], 1u);
            if (u < 64u) tie[m * 64u + u] = key;
        }
    }
    barrier();
    for (uint t = tid; t < uint(M * 64); t += uint(NT)) {
        uint m = t >> 6, i = t & 63u, nt = min(sq[m * 6u + 3u], 64u);
        if (i >= nt) continue;
        uint mine = tie[t], r = 0u;
        for (uint j = 0u; j < nt; j++) r += uint(tie[m * 64u + j] < mine);
        uint c1 = sq[m * 6u + 5u];
        if (c1 + r < uint(K - 1)) selk[m * uint(K) + 1u + c1 + r] = mine;
    }
    barrier();
    for (uint t = tid; t < uint(M * K); t += uint(NT)) {
        uint m = t / uint(K), mine = selk[t], r = 0u;
        for (int j = 0; j < K; j++) r += uint(selk[m * uint(K) + uint(j)] < mine);
        keys[m * uint(NC) + r] = mine;
    }
    barrier();
}

ivec2 candidate(uint m, uint k)
{
    int c = int(keys[m * uint(NC) + k] & 255u);
    return ivec2(c % (2 * R + 1), c / (2 * R + 1));
}
)GLSL";

// One compute pass. Step 1 (wiener = false): matching on the noisy plane, hard thresholding in the 3D transform
// domain. Step 2: matching on the basic estimate, empirical Wiener filter (from the basic group) on the noisy group.
// Each workgroup handles M horizontally adjacent reference blocks and writes, per block, its filtered pixels and
// aggregation weight to the block texture (4 × RB texels per block).
QString passCompute(const Bm3dParams &p, const Plane &pl, bool wiener)
{
    const int m = refsPerGroup(p, pl, wiener);
    const int rb = 4 * pl.channels + 1;
    const QString save = pl.prefix + (wiener ? QStringLiteral("_WI") : QStringLiteral("_HT"));
    const QString basic = pl.prefix + QStringLiteral("_BASIC");
    QString h = QStringLiteral("//!HOOK %1\n//!BIND HOOKED\n").arg(pl.hook);
    if (wiener) h += QStringLiteral("//!BIND %1\n").arg(basic);
    h += QStringLiteral("//!SAVE %1\n").arg(save);
    h += QStringLiteral("//!WIDTH HOOKED.w %1 + %2 / 4 *\n").arg(p.stride - 1).arg(p.stride);
    h += QStringLiteral("//!HEIGHT HOOKED.h %1 + %2 / %3 *\n").arg(p.stride - 1).arg(p.stride).arg(rb);
    h += QStringLiteral("//!COMPONENTS 4\n");
    h += QStringLiteral("//!DESC UVEBM3D %1 %2\n")
             .arg(pl.hook, wiener ? QStringLiteral("step 2 (block matching, Wiener filter)") : QStringLiteral("step 1 (block matching, hard threshold)"));
    h += QStringLiteral("//!COMPUTE %1 %2 16 %3\n").arg(4 * m).arg(rb).arg(kThreads / 16);

    QString s = h + defines(p, pl, m) + QStringLiteral("#define WI %1\n").arg(wiener ? 1 : 0) + dctMatrix();
    s += QStringLiteral(R"GLSL(
shared T tileN[TWX * TWY];
shared T grpN[M * K * 64];
shared T tmp[M * K * 64];
#if WI
shared T tileB[TWX * TWY];
shared T grpB[M * K * 64];
#define MT tileB
#else
#define MT tileN
#endif
)GLSL");
    s += QLatin1String(kSelect);
    QString body = QStringLiteral(R"GLSL(
void hook()
{
    uint tid = gl_LocalInvocationIndex;
    ivec2 size = ivec2(HOOKED_size);
    ivec2 n = (size + S - 1) / S;
    ivec2 ref0 = ivec2(int(gl_WorkGroupID.x) * M, int(gl_WorkGroupID.y));
    if (ref0.x >= n.x || ref0.y >= n.y) return;
    ivec2 org = ref0 * S - R;
    for (uint i = tid; i < uint(TWX * TWY); i += uint(NT)) {
        ivec2 q = clamp(org + ivec2(int(i) % TWX, int(i) / TWX), ivec2(0), size - 1);
        vec2 pos = (vec2(q) + 0.5) * HOOKED_pt;
        tileN[i] = HOOKED_tex(pos).SW;
#if WI
        tileB[i] = @BASIC@_tex(pos).SW;
#endif
    }
    barrier();

    for (uint t = tid; t < uint(M * NC); t += uint(NT)) {
        int m = int(t) / NC, c = int(t) % NC;
        int dx = c % (2 * R + 1), dy = c / (2 * R + 1);
        int rx = m * S + R, cx = m * S + dx;
        float d = 0.0;
        for (int y = 0; y < BS; y++)
            for (int x = 0; x < BS; x++) {
                T a = MT[(R + y) * TWX + rx + x] - MT[(dy + y) * TWX + cx + x];
                d += dot(a, a);
            }
        uint q = c == CENTRE ? 0u : min(uint(d * DSCALE), 0xFFFFFEu) + 1u;
        keys[t] = (q << 8) | uint(c);
    }
    barrier();
    selectBlocks(tid);

    for (uint t = tid; t < uint(M * K * 64); t += uint(NT)) {
        uint m = t / uint(K * 64), k = (t >> 6) % uint(K);
        int pi = int(t) & 63;
        ivec2 c = candidate(m, k);
        int ti = (c.y + (pi >> 3)) * TWX + int(m) * S + c.x + (pi & 7);
        grpN[t] = tileN[ti];
#if WI
        grpB[t] = tileB[ti];
#endif
    }
    barrier();
@DCT@
    for (uint t = tid; t < uint(M * 64); t += uint(NT)) {
        int base = int(t >> 6) * K * 64 + (int(t) & 63);
@WHT@        tmp[t] = acc * INVSQK;   // inverse transform along the group, reference slot only
        wpart[t] = wsum;
    }
    barrier();
    // Inverse 2D DCT of each reference block: tmp[m*64 ..] → grpN[m*64 ..] → tmp[M*64 + m*64 ..]
    for (uint t = tid; t < uint(M * 64); t += uint(NT)) {
        int b = int(t) & ~63, y = (int(t) >> 3) & 7, u = int(t) & 7;
        T s = T(0.0);
        for (int v = 0; v < 8; v++) s += DCT[v * 8 + y] * tmp[b + v * 8 + u];
        grpN[t] = s;
    }
    barrier();
    for (uint t = tid; t < uint(M * 64); t += uint(NT)) {
        int b = int(t) & ~63, y = (int(t) >> 3) & 7, x = int(t) & 7;
        T s = T(0.0);
        for (int u = 0; u < 8; u++) s += DCT[u * 8 + x] * grpN[b + y * 8 + u];
        tmp[uint(M * 64) + t] = s;
    }
    barrier();
    for (uint t = tid; t < uint(M * (16 * CH + 1)); t += uint(NT)) {
        uint m = t / uint(16 * CH + 1), r = t % uint(16 * CH + 1);
        ivec2 ref = ref0 + ivec2(int(m), 0);
        if (ref.x >= n.x) continue;
        ivec2 base = ref * ivec2(4, RB);
        if (r < uint(16 * CH)) {
            uint c = r / 16u, tt = r % 16u;
            vec4 o;
            for (uint j = 0u; j < 4u; j++) o[j] = COMP(tmp[uint(M * 64) + m * 64u + tt * 4u + j], c);
            imageStore(out_image, base + ivec2(int(tt % 4u), int((c * 16u + tt) / 4u)), o);
        } else {
            float w = 0.0;
            for (uint i = 0u; i < 64u; i++) w += wpart[m * 64u + i];
#if WI
            w = 1.0 / max(w, 0.05);
#else
            w = 1.0 / max(w, 1.0);
#endif
            imageStore(out_image, base + ivec2(0, 4 * CH), vec4(w, 0.0, 0.0, 1.0));
        }
    }
}
)GLSL");
    QString wht, dct;
    if (wiener) {
        wht = whtCode(QStringLiteral("b"), QStringLiteral("grpB"), pl.groupSize) + whtCode(QStringLiteral("e"), QStringLiteral("grpN"), pl.groupSize);
        wht += QStringLiteral("        T acc = T(0.0);\n        float wsum = 0.0;\n");
        for (int k = 0; k < pl.groupSize; ++k)
            wht += QStringLiteral("        { T bb = b%1 * b%1; T w = bb / (bb + T(SIG2)); acc += w * e%1; wsum += dot(w, w); }\n").arg(k);
        dct = dctCode(QStringLiteral("grpN")) + dctCode(QStringLiteral("grpB"));
    } else {
        wht = whtCode(QStringLiteral("v"), QStringLiteral("grpN"), pl.groupSize);
        wht += QStringLiteral("        T acc = T(0.0);\n        float wsum = 0.0;\n");
        for (int k = 0; k < pl.groupSize; ++k) wht += QStringLiteral("        acc += KEEP(v%1); wsum += NZ(v%1);\n").arg(k);
        dct = dctCode(QStringLiteral("grpN"));
    }
    body.replace(QStringLiteral("@BASIC@"), basic);
    body.replace(QStringLiteral("@DCT@"), dct);
    body.replace(QStringLiteral("@WHT@"), wht);
    return s + body;
}

// Aggregation: weighted average (Kaiser window × group weight) of all reference blocks covering the pixel
QString passAggregate(const Bm3dParams &p, const Plane &pl, const QString &blocks, const QString &save, const QString &desc)
{
    QString s = QStringLiteral("//!HOOK %1\n//!BIND HOOKED\n//!BIND %2\n").arg(pl.hook, blocks);
    if (!save.isEmpty()) s += QStringLiteral("//!SAVE %1\n").arg(save);
    s += QStringLiteral("//!DESC UVEBM3D %1 %2\n").arg(pl.hook, desc);
    s += defines(p, pl, 1) + kaiserWindow();
    QString body = QStringLiteral(R"GLSL(
#define FETCH(c) @B@_tex((vec2(c) + 0.5) * @B@_pt)
vec4 hook()
{
    ivec2 size = ivec2(HOOKED_size);
    ivec2 p = clamp(ivec2(HOOKED_pos * HOOKED_size), ivec2(0), size - 1);
    ivec2 n = (size + S - 1) / S;
    ivec2 hi = min(p / S, n - 1);
    ivec2 lo = max((p + 9 * S - 8) / S - 8, ivec2(0));   // ceil((p - 7) / S)
    T acc = T(0.0);
    float den = 0.0;
    for (int j = lo.y; j <= hi.y; j++) {
        for (int i = lo.x; i <= hi.x; i++) {
            ivec2 q = p - ivec2(i, j) * S;
            int pi = q.y * 8 + q.x;
            ivec2 bc = ivec2(i * 4, j * RB);
            float w = FETCH(bc + ivec2(0, 4 * CH)).x * KW[q.x] * KW[q.y];
            ivec2 tc = bc + ivec2((pi >> 2) & 3, pi >> 4);
#if CH == 1
            T v = FETCH(tc)[pi & 3];
#else
            T v = vec2(FETCH(tc)[pi & 3], FETCH(tc + ivec2(0, 4))[pi & 3]);
#endif
            acc += w * v;
            den += w;
        }
    }
    vec4 o = HOOKED_tex(HOOKED_pos);
    if (den > 0.0) o.SW = acc / den;
    return o;
}
)GLSL");
    body.replace(QStringLiteral("@B@"), blocks);
    return s + body;
}

QString planeShader(const Bm3dParams &p, const Plane &pl)
{
    const QString ht = pl.prefix + QStringLiteral("_HT");
    QString s = passCompute(p, pl, false) + QLatin1Char('\n');
    if (p.twoStep) {
        s += passAggregate(p, pl, ht, pl.prefix + QStringLiteral("_BASIC"), QStringLiteral("basic estimate")) + QLatin1Char('\n');
        s += passCompute(p, pl, true) + QLatin1Char('\n');
        s += passAggregate(p, pl, pl.prefix + QStringLiteral("_WI"), {}, QStringLiteral("final estimate")) + QLatin1Char('\n');
    } else {
        s += passAggregate(p, pl, ht, {}, QStringLiteral("estimate")) + QLatin1Char('\n');
    }
    return s;
}

} // namespace

Bm3dParams presetParams(int quality, double sigma, double chromaSigma)
{
    Bm3dParams p;
    p.sigma = sigma;
    p.chromaSigma = chromaSigma;
    switch (qBound(0, quality, 2)) {
    case 0: p.groupSize = 8; p.searchRadius = 4; p.stride = 4; p.twoStep = false; break;
    case 1: p.groupSize = 8; p.searchRadius = 6; p.stride = 4; p.twoStep = true; break;
    default: p.groupSize = 16; p.searchRadius = 7; p.stride = 3; p.twoStep = true; break;
    }
    return p;
}

QString buildBm3dShader(const Bm3dParams &in)
{
    Bm3dParams p = in;
    p.groupSize = p.groupSize >= 16 ? 16 : (p.groupSize >= 8 ? 8 : 4);
    p.searchRadius = qBound(2, p.searchRadius, 7);   // (2R+1)² ≤ 225 candidates (8-bit index), ≥ K
    p.stride = qBound(2, p.stride, 4);
    p.sigma = qBound(0.0, p.sigma, 100.0);
    p.chromaSigma = qBound(0.0, p.chromaSigma, 100.0);

    QString s = QStringLiteral(
        "// UVEBM3D – BM3D denoising (block matching + collaborative 3D filtering) as mpv user shader.\n"
        "// Own implementation after Dabov, Foi, Katkovnik, Egiazarian (IEEE TIP 2007). Generated, do not edit.\n"
        "// sigma=%1 chroma=%2 K=%3 R=%4 stride=%5 steps=%6\n\n")
        .arg(num(p.sigma), num(p.chromaSigma)).arg(p.groupSize).arg(p.searchRadius).arg(p.stride).arg(p.twoStep ? 2 : 1);
    if (p.sigma > 0.0) s += planeShader(p, {QStringLiteral("LUMA"), QStringLiteral("BM3DY"), 1, p.sigma / 255.0, p.groupSize});
    // Chroma: at most 8 blocks per group (keeps the two-channel Wiener pass within the shared memory budget)
    if (p.chromaSigma > 0.0)
        s += planeShader(p, {QStringLiteral("CHROMA"), QStringLiteral("BM3DC"), 2, p.chromaSigma / 255.0, std::min(p.groupSize, 8)});
    return s;
}

} // namespace uvebm3d

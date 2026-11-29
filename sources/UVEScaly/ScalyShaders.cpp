#include "ScalyShaders.h"

#include <QtGlobal>

namespace uvescaly {

namespace {

QString num(double v) { return QString::number(v, 'f', 6); }

ScalySettings picture(Engine e, Quality q, double strength, double denoise, double deband, double vibrance, double contrast)
{
    ScalySettings s;
    s.engine = e; s.quality = q; s.strength = strength; s.denoise = denoise; s.deband = deband;
    s.vibrance = vibrance; s.contrast = contrast;
    return s;
}

} // namespace

const QList<Preset> &builtinPresets()
{
    static const QList<Preset> presets = {
        {"anime", "Anime", "Anime", picture(Engine::Anime4K, Quality::Balanced, 0.15, 0.10, 0.35, 0.10, 0.0)},
        {"live", "Realfilm", "Live action", picture(Engine::Fsrcnnx, Quality::Balanced, 0.30, 0.12, 0.15, 0.0, 0.0)},
        {"rescue", "Niedrige Auflösung retten", "Low-res rescue", picture(Engine::Fsrcnnx, Quality::High, 0.45, 0.30, 0.30, 0.05, 0.05)},
        {"battery", "Akkuschonend", "Battery friendly", picture(Engine::Spatial, Quality::Fast, 0.30, 0.0, 0.0, 0.0, 0.0)},
    };
    return presets;
}

ScalySettings normalized(ScalySettings s)
{
    s.engine = Engine(qBound(0, int(s.engine), 2));
    s.quality = Quality(qBound(0, int(s.quality), 2));
    s.strength = qBound(0.0, s.strength, 1.0);
    s.denoise = qBound(0.0, s.denoise, 1.0);
    s.deband = qBound(0.0, s.deband, 1.0);
    s.vibrance = qBound(-1.0, s.vibrance, 1.0);
    s.contrast = qBound(-1.0, s.contrast, 1.0);
    s.brightness = qBound(-1.0, s.brightness, 1.0);
    s.split = qBound(0.0, s.split, 1.0);
    return s;
}

QString originalPass(bool lumaEngine, bool fullRange)
{
    if (!lumaEngine)
        return QStringLiteral(
            "//!HOOK MAIN\n//!BIND HOOKED\n//!SAVE SCALYORIG\n//!DESC UVEScaly original (comparison)\n"
            "vec4 hook() { return HOOKED_tex(HOOKED_pos); }\n");
    // FSRCNNX replaces the luma plane before MAIN exists. Keep the luma from before it and undo its change in MAIN:
    // luma enters R, G and B with the same coefficient (1 for full range, 255/219 for limited range), chroma is untouched.
    return QStringLiteral(
               "//!HOOK LUMA\n//!BIND HOOKED\n//!SAVE SCALYLUMA0\n//!DESC UVEScaly original luma (comparison)\n"
               "vec4 hook() { return HOOKED_tex(HOOKED_pos); }\n\n"
               "//!HOOK MAIN\n//!BIND HOOKED\n//!BIND LUMA\n//!BIND SCALYLUMA0\n//!SAVE SCALYORIG\n"
               "//!DESC UVEScaly original (comparison)\n"
               "vec4 hook()\n{\n    vec4 c = HOOKED_tex(HOOKED_pos);\n"
               "    c.rgb += vec3(%1 * (SCALYLUMA0_tex(HOOKED_pos).x - LUMA_tex(HOOKED_pos).x));\n    return c;\n}\n")
        .arg(fullRange ? QStringLiteral("1.0") : QStringLiteral("1.164383562"));
}

// Port of WebScaly src/core/shaders/prefilter.wgsl (MIT): edge-aware denoise, then deband with triangular dither
QString prefilterPass(const ScalySettings &in)
{
    const ScalySettings s = normalized(in);
    if (s.denoise <= 0.0 && s.deband <= 0.0) return {};
    QString g = QStringLiteral("//!HOOK MAIN\n//!BIND HOOKED\n//!DESC UVEScaly prefilter (denoise %1, deband %2)\n")
                    .arg(num(s.denoise), num(s.deband));
    g += QStringLiteral("#define DENOISE %1\n#define DEBAND %2\n").arg(num(s.denoise), num(s.deband));
    g += QStringLiteral(R"GLSL(
vec3 ld(ivec2 p)
{
    p = clamp(p, ivec2(0), ivec2(HOOKED_size) - 1);
    return HOOKED_tex((vec2(p) + 0.5) * HOOKED_pt).rgb;
}
float hash(uvec2 p)
{
    uint h = p.x * 1664525u + p.y * 1013904223u + 374761393u;
    h = (h ^ (h >> 16u)) * 2246822519u;
    h = (h ^ (h >> 13u)) * 3266489917u;
    h = h ^ (h >> 16u);
    return float(h) / 4294967295.0;
}
vec4 hook()
{
    ivec2 p = ivec2(HOOKED_pos * HOOKED_size);
    vec4 src = HOOKED_tex(HOOKED_pos);
    vec3 c = src.rgb;
    if (DENOISE > 0.0) {
        vec3 n = ld(p + ivec2(0, -1)), s = ld(p + ivec2(0, 1)), e = ld(p + ivec2(1, 0)), w = ld(p + ivec2(-1, 0));
        vec3 average = (n + s + e + w) * 0.25;
        vec3 lo = min(c, min(min(n, s), min(e, w)));
        vec3 hi = max(c, max(max(n, s), max(e, w)));
        float contrast = max(max(hi.r - lo.r, hi.g - lo.g), hi.b - lo.b);
        // Smooth flat regions only; edges keep their full contrast
        c = mix(c, average, DENOISE * (1.0 - smoothstep(0.01, 0.10, contrast)));
    }
    if (DEBAND > 0.0) {
        // Four samples on a randomly rotated cross: if all sit within the band threshold, the step is banding
        uvec2 g = uvec2(p);
        float radius = mix(4.0, 16.0, DEBAND);
        float threshold = mix(0.006, 0.02, DEBAND);
        float angle = hash(g) * 6.2831853;
        float reach = (0.5 + 0.5 * hash(g.yx + uvec2(17u, 5u))) * radius;
        ivec2 o = ivec2(round(vec2(cos(angle), sin(angle)) * reach));
        vec3 a = ld(p + o), b = ld(p - o), d = ld(p + ivec2(-o.y, o.x)), e = ld(p + ivec2(o.y, -o.x));
        vec3 spread = max(max(abs(a - c), abs(b - c)), max(abs(d - c), abs(e - c)));
        c = mix(c, (a + b + d + e) * 0.25, vec3(lessThan(spread, vec3(threshold))));
        // Triangular dither keeps the new gradient smooth after 8-bit display
        float t = hash(g * 3u + uvec2(1u, 2u)) - hash(g * 5u + uvec2(3u, 7u));
        c += vec3(t * DEBAND * 1.5 / 255.0);
    }
    return vec4(max(c, vec3(0.0)), src.a);
}
)GLSL");
    return g;
}

// Port of WebScaly src/core/shaders/present.wgsl (MIT): contrast-adaptive sharpening, vibrance/contrast/brightness and
// the original/enhanced comparison split, at display resolution on the display-encoded picture (OUTPUT: after mpv's
// colour management; SCALED can be linear light because of sigmoid upscaling)
QString presentPass(const ScalySettings &in)
{
    const ScalySettings s = normalized(in);
    const bool grade = s.vibrance != 0.0 || s.contrast != 0.0 || s.brightness != 0.0;
    if (s.strength <= 0.0 && !grade && !s.comparison) return {};
    QString g = QStringLiteral("//!HOOK OUTPUT\n//!BIND HOOKED\n");
    if (s.comparison) g += QStringLiteral("//!BIND SCALYORIG\n");
    g += QStringLiteral("//!DESC UVEScaly present (sharpen %1)\n").arg(num(s.strength));
    g += QStringLiteral("#define STRENGTH %1\n#define VIBRANCE %2\n#define CONTRAST %3\n#define BRIGHTNESS %4\n#define GRADE %5\n"
                        "#define COMPARE %6\n#define SPLIT %7\n")
             .arg(num(s.strength), num(s.vibrance), num(s.contrast), num(s.brightness))
             .arg(grade ? 1 : 0).arg(s.comparison ? 1 : 0).arg(num(s.split));
    g += QStringLiteral(R"GLSL(
vec3 px(ivec2 p)
{
    p = clamp(p, ivec2(0), ivec2(HOOKED_size) - 1);
    return HOOKED_tex((vec2(p) + 0.5) * HOOKED_pt).rgb;
}
vec3 sharpen(ivec2 p, vec3 c)
{
    if (STRENGTH <= 0.0) return c;
    vec3 n = px(p + ivec2(0, -1)), s = px(p + ivec2(0, 1)), e = px(p + ivec2(1, 0)), w = px(p + ivec2(-1, 0));
    vec3 lo = min(c, min(min(n, s), min(e, w)));
    vec3 hi = max(c, max(max(n, s), max(e, w)));
    // Less sharpening where local contrast is already high: strong edges and subtitles get no halos
    vec3 amount = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, vec3(1e-4)), vec3(0.0), vec3(1.0)));
    vec3 k = -amount * (STRENGTH * 0.2);
    return clamp((c + (n + s + e + w) * k) / (1.0 + 4.0 * k), vec3(0.0), vec3(1.0));
}
vec3 grade(vec3 c)
{
    vec3 x = c + BRIGHTNESS * 0.2;
    x = (x - 0.5) * (1.0 + CONTRAST * 0.5) + 0.5;
    float l = dot(x, vec3(0.2126, 0.7152, 0.0722));
    float chroma = clamp(max(x.r, max(x.g, x.b)) - min(x.r, min(x.g, x.b)), 0.0, 1.0);
    // Vibrance lifts muted colours more than saturated ones (skin stays natural)
    x = mix(vec3(l), x, 1.0 + VIBRANCE * (1.0 - chroma));
    return clamp(x, vec3(0.0), vec3(1.0));
}
vec4 hook()
{
    vec4 src = HOOKED_tex(HOOKED_pos);
#if COMPARE
    float divider = abs(HOOKED_pos.x - SPLIT) * HOOKED_size.x;
    if (divider < 1.0) return vec4(vec3(0.85), src.a);
    if (HOOKED_pos.x < SPLIT) return vec4(SCALYORIG_tex(HOOKED_pos).rgb, src.a);
#endif
    vec3 c = sharpen(ivec2(HOOKED_pos * HOOKED_size), src.rgb);
#if GRADE
    c = grade(c);
#endif
    return vec4(c, src.a);
}
)GLSL");
    return g;
}

// Anime4K as in WebScaly: Fast = 2× upscale (M) only, Balanced = Restore Soft M + 2× M, High = Restore Soft M + 2× VL.
// The 2× shaders run only when the picture is enlarged by more than 1.2 (their own //!WHEN); FSRCNNX above 1.3.
QStringList engineFiles(Engine engine, Quality quality)
{
    switch (engine) {
    case Engine::Anime4K:
        if (quality == Quality::Fast) return {QStringLiteral("Anime4K_Upscale_CNN_x2_M.glsl")};
        return {QStringLiteral("Anime4K_Restore_CNN_Soft_M.glsl"),
                quality == Quality::High ? QStringLiteral("Anime4K_Upscale_CNN_x2_VL.glsl") : QStringLiteral("Anime4K_Upscale_CNN_x2_M.glsl")};
    case Engine::Fsrcnnx:
        return {QStringLiteral("FSRCNNX_x2_16-0-4-1.glsl")};
    case Engine::Spatial:
        break;
    }
    return {};
}

} // namespace uvescaly

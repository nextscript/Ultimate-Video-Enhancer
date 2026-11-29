#pragma once
// UVEScaly – WebScaly's video enhancement pipeline as mpv user shaders.
// Port of WebScaly 0.5.0 (https://github.com/Lorcuz/WebScaly, MIT): prefilter.wgsl and present.wgsl translated to
// mpv GLSL hooks; the neural engines are the original mpv shaders WebScaly's WebGPU versions derive from
// (Anime4K by bloc97, MIT; FSRCNNX x2 16-0-4-1 by igv, LGPL-3.0), shipped unmodified in shaders/.
#include <QString>
#include <QStringList>

namespace uvescaly {

enum class Engine { Spatial = 0, Anime4K = 1, Fsrcnnx = 2 };
enum class Quality { Fast = 0, Balanced = 1, High = 2 };

struct ScalySettings
{
    Engine engine = Engine::Spatial;
    Quality quality = Quality::Balanced;
    double strength = 0.35;     // contrast-adaptive sharpening 0 … 1
    double denoise = 0.12;      // 0 … 1
    double deband = 0.0;        // 0 … 1
    double vibrance = 0.0;      // -1 … 1
    double contrast = 0.0;      // -1 … 1
    double brightness = 0.0;    // -1 … 1
    bool comparison = false;    // left of `split`: original
    double split = 0.5;         // 0 … 1
};

struct Preset
{
    const char *id;
    const char *nameDe;
    const char *nameEn;
    ScalySettings picture;
};

// WebScaly's built-in presets (Anime, Live action, Low-res rescue, Battery friendly)
const QList<Preset> &builtinPresets();

ScalySettings normalized(ScalySettings s);

// Generated passes (settings baked in as constants)
// Saves the unprocessed picture as SCALYORIG for the comparison. lumaEngine: an engine on LUMA (FSRCNNX) runs before it
QString originalPass(bool lumaEngine, bool fullRange);
QString prefilterPass(const ScalySettings &s);  // empty when denoise and deband are 0
QString presentPass(const ScalySettings &s);    // empty when nothing to do

// Vendor shader files (relative to the shaders/ folder) for the engine, in execution order
QStringList engineFiles(Engine engine, Quality quality);

} // namespace uvescaly

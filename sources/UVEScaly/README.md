# UVEScaly – picture enhancement after WebScaly

Port of [WebScaly](https://github.com/Lorcuz/WebScaly) 0.5.0 (Chrome extension, WebGPU) to UVE Player. The same
pipeline runs as mpv GPU shaders inside the player. Settings: *Settings → Scaly* (the page can be moved to the sidebar),
menu *Plugins → UVEScaly …*, shortcuts **Ctrl+Alt+E** (on/off), **Ctrl+Alt+V** (comparison), **Ctrl+Alt+N** (next engine).

## Pipeline

| WebScaly | UVEScaly (mpv hook) |
|---|---|
| Capture / working size | mpv decodes and converts itself |
| Prefilter: edge-aware denoise + deband with dither (`prefilter.wgsl`) | `MAIN`: GLSL port, same formulas |
| Engine: Spatial Detail / Anime4K / FSRCNNX | nothing / original Anime4K GLSL (`MAIN`) / original FSRCNNX GLSL (`LUMA`) |
| Scale (bilinear, Catmull-Rom, Lanczos) | mpv's own scaler (player settings) |
| Present: contrast-adaptive sharpening, vibrance, contrast, brightness, comparison split (`present.wgsl`) | `OUTPUT`: GLSL port, plus a divider line |
| Adaptive governor (2-second windows, two overloaded windows → one step lighter) | same rule on mpv's `frame-drop-count` |
| Built-in presets Anime, Live action, Low-res rescue, Battery friendly | same values |
| "Skip above" 720p/1080p/1440p | same, by the video height |

Anime4K: *Fast* = Upscale CNN x2 M, *Balanced* = Restore CNN Soft M + Upscale CNN x2 M, *High* = Restore CNN Soft M +
Upscale CNN x2 VL (as WebScaly does). The 2× networks only run when the picture is shown more than 1.2× enlarged,
FSRCNNX above 1.3×. That is how the original shaders are written, and it matches WebScaly, which only adds its 2× stage
when the display is larger than the working size.

The comparison shows the unprocessed picture left of the divider. With FSRCNNX, which replaces the luma plane before the
picture exists, the plugin keeps the luma from before FSRCNNX and puts it back for the left side.

Not ported, because the player covers these itself or they only make sense in a browser: site profiles and permissions,
working-size limit (`maxHeight`), scaling mode, WebGL fallback, snapshots, toolbar and content hint.

## Measurements

Render time per frame, 640×360 video shown at 1920×1080, GeForce RTX 5060 Ti, libmpv render API (OpenGL), headless:
off 2.1 ms (includes mpv's own scaling), Spatial Detail 0.7 ms, Anime4K M 1.5–1.9 ms, Anime4K VL 2.5–3.1 ms, FSRCNNX 2.2–2.5 ms.
No mpv errors with any engine.

## Licences

- Plugin code and the ported prefilter/present shaders: MIT. The WebScaly licence is in `licenses/WebScaly-MIT.txt`.
- `shaders/Anime4K_*.glsl`: Anime4K by bloc97, MIT (`licenses/Anime4K-MIT.txt`), unmodified from github.com/bloc97/Anime4K.
- `shaders/FSRCNNX_x2_16-0-4-1.glsl`: by igv, LGPL-3.0-or-later (`licenses/LGPL-3.0.txt`, `licenses/GPL-3.0.txt`),
  unmodified. SHA-256 `d5a24a271e5d9a3f7f7a053b150c460a44c25b3cf7f770857d57cc3a2e1c9965`, source
  https://github.com/igv/FSRCNN-TensorFlow/releases/tag/1.1. The plugin loads it as a separate file at runtime, so it can be
  replaced with a modified version.

## Build

```
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt 6.12> -DUVE_PLAYER_DIR=<UVE Player source>
cmake --build build
```

The package consists of the module, `manifest.json`, `shaders/` and `licenses/` (the build copies both folders next to the module).
Optional: `-DUVESCALY_TOOLS=ON -DUVESCALY_MPV_DIR=<player>/deps/mpv` builds `scaly_check`. It loads the module against a
fake host (engines, presets, hotkeys, skip above, adaptive steps, errors, settings page) and renders every engine through
libmpv's render API offscreen.

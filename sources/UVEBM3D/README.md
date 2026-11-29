# UVEBM3D – BM3D denoising for UVE Player

Real-time BM3D denoising (block matching and collaborative 3D filtering) as a GPU shader stage. Settings: *Settings → BM3D*
(the page can be moved to the sidebar), menu *Plugins → BM3D denoising on/off*, shortcut **Ctrl+Alt+B**.

## How it works

For every 8×8 reference block (every 4th pixel, every 3rd in *High*) the shader searches the most similar blocks in a
window around it, stacks them into a 3D group and filters the group in the transform domain (2D DCT + Walsh–Hadamard
along the stack):

1. **Step 1:** matching on the noisy picture, hard threshold at 2.7 σ → basic estimate (aggregation with Kaiser window)
2. **Step 2** (*Balanced*, *High*): matching on the basic estimate, empirical Wiener filter on the noisy group → final picture

Luma and chroma (4:2:0 planes) are filtered separately, each with its own σ. Everything runs as mpv user shader
(`//!COMPUTE` passes on `LUMA`/`CHROMA`); the plugin only generates the shader from the settings and hands it to the
player (`setShaderStage`). No player change is needed.

| Quality | Blocks per group | Search window | Steps | 720p | 1080p | 4K |
|---|---|---|---|---|---|---|
| Fast | 8 | 9×9 | 1 | 3 ms | 6 ms | 24 ms |
| Balanced | 8 | 13×13 | 2 | 7 ms | 15 ms | 71 ms |
| High | 16 | 15×15, stride 3 | 2 | 19 ms | 38 ms | – |

Total render time per frame (luma + chroma, GeForce RTX 5060 Ti, libmpv render API, OpenGL). Noisy test clip
(PSNR 25.2 dB) → 32.7 / 33.5 / 33.8 dB at 1080p. 8-bit and 10-bit give identical results; hardware decoding
(nvdec, d3d11va-copy) works.

## Requirements and limits

- OpenGL 4.3 with compute shaders (current NVIDIA, AMD and Intel drivers on Windows and Linux). macOS only offers
  OpenGL 4.1: the player reports a shader error and the plugin switches itself off with a notice.
- Works on YUV video (practically all videos). RGB sources (e.g. some screen recordings) have no LUMA/CHROMA planes and stay unfiltered.
- Only the reference block of each group is aggregated (dense reference grid), a GPU-friendly simplification of BM3D.
- Strength is the noise level σ in 8-bit levels. Values that are too high wash out fine detail.

## Method and licence

Own implementation after K. Dabov, A. Foi, V. Katkovnik, K. Egiazarian, "Image Denoising by Sparse 3-D Transform-Domain
Collaborative Filtering", IEEE Transactions on Image Processing 16(8), 2007. It contains no code or binaries from the
BM3D reference package of Tampere University (that package is for non-commercial use only and its binaries need MATLAB).
Plugin code: MIT.

## Build

```
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt 6.12> -DUVE_PLAYER_DIR=<UVE Player source>
cmake --build build
```

Optional tools (`-DUVEBM3D_TOOLS=ON -DUVEBM3D_MPV_DIR=<player>/deps/mpv`): `bm3d_render` renders a video frame through
libmpv's render API with the generated shader, offscreen, and measures the render time; `plugin_check` loads the
module against a fake host and checks switching, settings, error handling and the settings page.

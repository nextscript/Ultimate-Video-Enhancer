# UVESwinIR – SwinIR for UVE Player

Two modes:

1. **Real time in the video** (*Settings → SwinIR*, **Ctrl+Alt+R**). A small neural network trained to imitate SwinIR
   (distillation) runs as an mpv GPU shader on every frame. It doubles the luma resolution, sharpens edges and reduces compression
   artefacts. Chroma follows mpv's own scaler.
2. **Still picture with the full SwinIR** (**Ctrl+Alt+I**), see below.

## Real-time mode

| Level | Network | 360p→720p | 720p→1440p | 1080p→2160p | Luma PSNR vs SwinIR (held-out DIV2K) |
|---|---|---|---|---|---|
| Fast | 8 channels, 4 conv layers, 2,124 weights | 1.4 ms | 1.2 ms | 3.0 ms | 28.07 dB |
| Quality | 16 channels, 6 conv layers, 12,340 weights | 2.1 ms | 4.0 ms | 9.0 ms | 28.45 dB |
| (bicubic, for comparison) | – | | | | 26.44 dB |

Total render time per frame (including mpv's own work, which takes 0.8–1.3 ms alone), GeForce RTX 5060 Ti, libmpv render API.
By default the network runs only when the video is shown more than 1.2× enlarged, like FSRCNNX. *Also without enlarging*
removes that condition: the network then renders at 2× and mpv scales back down (1080p on a 1080p screen: 4.3 / 9.4 ms).

How it was made (`tools/realtime/`, reproducible):

1. `make_dataset.py`: the 100 DIV2K validation photos are scaled down to video resolution and degraded like streamed video
   (blur, noise σ 1–8, JPEG quality 30–90). SwinIR real-world ×2 restores 48 crops per photo (4,800 pairs, the last 10 photos
   are held out).
2. `train_student.py`: L1 loss on luma, flips/rotations, half of the samples in limited range (16–235) as video delivers it,
   40,000 steps (2–3 minutes on the GPU).
3. `export_glsl.py`: writes one fragment pass per 4 output channels plus a depth-to-space output pass (`shaders/`).
   Checked against PyTorch through mpv's real renderer: mean difference 0.4, maximum 2–3 of 255 levels (rounding and dithering).

The small network cannot reproduce the texture SwinIR's GAN model invents (brick, foliage). It gives a clearly sharper and
cleaner picture than normal scaling, but it is not the full SwinIR. For that, use the still-picture mode.

## Still picture

Enhances the current video frame (**Ctrl+Alt+I**, or *Plugins → SwinIR: enhance the current video frame*) or a picture file
with [SwinIR](https://github.com/JingyunLiang/SwinIR) (J. Liang, J. Cao, G. Sun, K. Zhang, L. Van Gool, R. Timofte:
"SwinIR: Image Restoration Using Swin Transformer", ICCV Workshops 2021). The picture is enlarged while noise,
compression artefacts and blur are removed. The result opens in a window with a draggable before/after divider, a fit
and a 1:1 view, *Save* (PNG to *Pictures/UVE Player SwinIR*, changeable), *Copy* and *Folder*.

## Why the full SwinIR does not run in real time

SwinIR is a transformer. Measured on a GeForce RTX 5060 Ti, the smallest model (SwinIR-S, 0.9 M parameters) needs about 0.8 s
in PyTorch for a single 640×360 → 1280×720 frame, and the real-world model (SwinIR-M, 11.8 M) about ten times as long. That is
far from 25–60 frames per second, so the plugin works on still pictures in the background instead of being a shader stage.

## Models

The lightweight model is in the package (`models/`). The two real-world models (28.6 MB each) do not fit GitHub's 25 MB web
upload limit, so they are downloaded on first use. Each one lies in two parts below 25 MB in the plugin branch
(`assets/UVESwinIR/<model>.onnx.001`, `.002`, served by raw.githubusercontent.com). The plugin joins the parts, checks the
SHA-256 written into the plugin and stores the model in its data folder, which is kept across plugin updates.
The download address can be changed in the plugin settings (`downloadBase`).


| Model | SwinIR weights | Use | 360p frame | 720p frame |
|---|---|---|---|---|
| Real-world ×2 | `003_realSR_BSRGAN_DFO_s64w8_SwinIR-M_x2_GAN` | video frames: compression, noise, blur | 4.7 s | 14.4 s |
| Real-world ×4 | `003_realSR_BSRGAN_DFO_s64w8_SwinIR-M_x4_GAN` | small, heavily compressed pictures | 5.1 s | 15.5 s |
| Classic lightweight ×2 | `002_lightweightSR_DIV2K_s64w8_SwinIR-S_x2` | fast, for clean sources | 2.0 s | 4.2 s |

Times: DirectML on an RTX 5060 Ti, including loading the model. The CPU is about 15 times slower. Inputs larger than 1920×1088 (×2)
or 1280×720 (×4) are scaled down first.

## How it works

- `tools/export_onnx.py` exports the official weights to ONNX with a fixed 128×128 tile, so the shifted-window masks
  are constant. Weights are stored as fp16 and cast to fp32 on load. That halves the size while computing in fp32, because a
  full fp16 conversion overflows in SwinIR-M on DirectML (measured: up to 0.47 off).
- The plugin loads ONNX Runtime 1.24.4 from its folder at run time: DirectML on any DirectX 12 GPU, CPU as fallback. It does
  not link against it, so it also builds on Linux/macOS, where it uses a `libonnxruntime` next to the module or installed
  on the system (CPU).
- Tiles overlap by 32 input pixels and are blended with a ramp, like SwinIR's own `--tile` mode.

Checked against PyTorch on the whole picture (448×320 photo from SwinIR's RealSRSet): lightweight ×2 55.4 dB (practically identical);
the GAN models 37.8 dB (×2) and 34.1 dB (×4). The GAN models invent fine texture (brick, foliage) slightly differently
depending on the visible context. There are no tile seams.

## Licences

Plugin code: MIT. SwinIR code and weights: Apache-2.0 (`licenses/SwinIR-Apache-2.0.txt`); the ONNX files are converted
from the official release v0.0 without retraining. ONNX Runtime: MIT (`licenses/ONNXRuntime-MIT.txt`, third-party notices
included). DirectML.dll: Microsoft redistributable licence (`licenses/DirectML-LICENSE.txt`).

## Build

```
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH=<Qt 6.12> -DUVE_PLAYER_DIR=<UVE Player source>
cmake --build build
```

Package next to the module: `models/` (export with `python tools/export_onnx.py <SwinIR repo> <weights> <out>`),
`licenses/`, and on Windows `onnxruntime.dll`, `onnxruntime_providers_shared.dll` (NuGet Microsoft.ML.OnnxRuntime.DirectML
1.24.4) and `DirectML.dll` (Microsoft.AI.DirectML 1.15.4). With `-DUVESWINIR_TOOLS=ON`, `swinir_check` runs every model
through the module with a fake host, and also tests cancelling, saving, the CPU path and both pages.

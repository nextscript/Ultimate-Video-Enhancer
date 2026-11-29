#pragma once
// BM3D (Block-Matching and 3D filtering) as mpv user shaders – own GPU implementation of the published algorithm:
//   K. Dabov, A. Foi, V. Katkovnik, K. Egiazarian, "Image Denoising by Sparse 3-D Transform-Domain Collaborative
//   Filtering", IEEE Trans. Image Processing 16(8), 2007.
// No code or binaries of the Tampere University reference package are used.
//
// Per plane (LUMA, and optionally CHROMA with both channels together) the shader has up to four passes:
//   1. compute: block matching on the noisy plane, 3D transform (2D DCT + Walsh–Hadamard along the group),
//      hard thresholding, reference block back-transformed → block texture (value + aggregation weight)
//   2. fragment: aggregation of all overlapping reference blocks with a Kaiser window → basic estimate
//   3. compute (two-step only): block matching on the basic estimate, empirical Wiener filter on the noisy group
//   4. fragment (two-step only): aggregation → final plane
// Only the reference block of each group is aggregated (dense reference grid, stride ≤ 4), so no scatter writes
// are needed. Requires compute shaders (OpenGL 4.3 / mpv "compute" capability).
#include <QString>

namespace uvebm3d {

struct Bm3dParams
{
    double sigma = 10.0;          // noise standard deviation in 8-bit levels (0 … 255)
    double chromaSigma = 6.0;     // for CHROMA; ≤ 0 = chroma untouched
    int groupSize = 8;            // K: 4, 8 or 16 blocks per group
    int searchRadius = 5;         // R: search window (2R+1)², 1 … 7
    int stride = 4;               // distance of reference blocks: 2 … 4
    bool twoStep = true;          // empirical Wiener step after hard thresholding
};

// Quality presets: 0 = fast (one step), 1 = balanced, 2 = high
Bm3dParams presetParams(int quality, double sigma, double chromaSigma);

// Complete shader file (all passes, LUMA and optionally CHROMA). Values are clamped to the supported ranges.
QString buildBm3dShader(const Bm3dParams &p);

} // namespace uvebm3d

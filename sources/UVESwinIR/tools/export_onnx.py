"""Exports SwinIR models (https://github.com/JingyunLiang/SwinIR, Apache-2.0) to ONNX with a fixed tile size.

usage: python export_onnx.py <SwinIR repo> <weights dir> <out dir> [tile]

Fixed shapes keep the shifted-window attention masks constant (SwinIR computes them in Python for other sizes); the
plugin runs the network tile by tile with overlap. Weights are stored as fp16 and cast to fp32 on load, so the model
halves in size while computing in fp32 (a full fp16 conversion overflows in the large models on DirectML).
Needs torch and onnx; timm is not needed (three helpers are stubbed below).
"""
import collections.abc
import sys
import types

import torch
import torch.nn as nn

# SwinIR imports three small timm helpers; inference needs none of timm itself
timm = types.ModuleType('timm'); models = types.ModuleType('timm.models'); layers = types.ModuleType('timm.models.layers')
layers.to_2tuple = lambda x: tuple(x) if isinstance(x, collections.abc.Iterable) else (x, x)
layers.trunc_normal_ = lambda t, std=1.0: nn.init.trunc_normal_(t, std=std)
class DropPath(nn.Module):
    def __init__(self, p=0.0):
        super().__init__()
    def forward(self, x):
        return x
layers.DropPath = DropPath
sys.modules.update({'timm': timm, 'timm.models': models, 'timm.models.layers': layers})

REPO, WEIGHTS, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
TILE = int(sys.argv[4]) if len(sys.argv) > 4 else 128
sys.path.insert(0, REPO + '/models')
from network_swinir import SwinIR  # noqa: E402

MODELS = {
    # name: (weights file, upscale, kind)
    'swinir-real-x2': ('003_realSR_BSRGAN_DFO_s64w8_SwinIR-M_x2_GAN.pth', 2, 'real'),
    'swinir-real-x4': ('003_realSR_BSRGAN_DFO_s64w8_SwinIR-M_x4_GAN.pth', 4, 'real'),
    'swinir-light-x2': ('002_lightweightSR_DIV2K_s64w8_SwinIR-S_x2.pth', 2, 'light'),
}


def build(kind, scale):
    if kind == 'light':
        return SwinIR(upscale=scale, in_chans=3, img_size=TILE, window_size=8, img_range=1., depths=[6] * 4,
                      embed_dim=60, num_heads=[6] * 4, mlp_ratio=2, upsampler='pixelshuffledirect', resi_connection='1conv')
    return SwinIR(upscale=scale, in_chans=3, img_size=TILE, window_size=8, img_range=1., depths=[6] * 6, embed_dim=180,
                  num_heads=[6] * 6, mlp_ratio=2, upsampler='nearest+conv', resi_connection='1conv')


def compress_weights(model):
    """Stores float initializers (>= 1024 values) as fp16 with a Cast back to fp32 in front of the graph."""
    import numpy as np
    from onnx import TensorProto, helper, numpy_helper
    g = model.graph
    casts = []
    for init in list(g.initializer):
        if init.data_type != TensorProto.FLOAT:
            continue
        a = numpy_helper.to_array(init)
        if a.size < 1024:
            continue
        half = numpy_helper.from_array(a.astype(np.float16), init.name + '__fp16')
        g.initializer.remove(init)
        g.initializer.append(half)
        casts.append(helper.make_node('Cast', [half.name], [init.name], to=TensorProto.FLOAT, name=init.name + '__cast'))
    for c in reversed(casts):
        g.node.insert(0, c)
    return model


def main():
    import onnx
    for name, (file, scale, kind) in MODELS.items():
        if len(sys.argv) > 5 and name not in sys.argv[5:]:
            continue
        model = build(kind, scale)
        state = torch.load(f'{WEIGHTS}/{file}', map_location='cpu', weights_only=True)
        for key in ('params_ema', 'params'):
            if key in state:
                state = state[key]
                break
        # attn_mask / relative_position_index are rebuilt for the tile size; only learned weights are loaded
        state = {k: v for k, v in state.items() if 'attn_mask' not in k and 'relative_position_index' not in k}
        missing, unexpected = model.load_state_dict(state, strict=False)
        assert not unexpected and all('attn_mask' in k or 'relative_position_index' in k for k in missing), (missing, unexpected)
        model.eval()
        x = torch.rand(1, 3, TILE, TILE)
        path32 = f'{OUT}/{name}-fp32.onnx'
        torch.onnx.export(model, x, path32, input_names=['input'], output_names=['output'], opset_version=17,
                          do_constant_folding=True, dynamo=False)
        m = onnx.load(path32)
        m16 = compress_weights(m)
        m16.metadata_props.add(key='uvescale', value=str(scale))
        m16.metadata_props.add(key='uvetile', value=str(TILE))
        onnx.save(m16, f'{OUT}/{name}.onnx')
        print(name, 'scale', scale, 'tile', TILE, 'ok')


if __name__ == '__main__':
    main()

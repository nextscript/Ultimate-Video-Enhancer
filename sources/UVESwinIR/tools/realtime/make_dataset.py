"""Training data for the real-time SwinIR student (distillation).

usage: python make_dataset.py <SwinIR repo> <weights dir> <HR image dir> <out.npz> [crops per image]

Each HR photo is scaled down to a typical video resolution and degraded like streamed video (blur, noise, JPEG blocks).
SwinIR real-world x2 (the teacher) restores the degraded crops; the student later learns to map degraded -> teacher.
"""
import collections.abc, glob, io, random, sys, types
import numpy as np
import torch
import torch.nn as nn
from PIL import Image, ImageFilter

timm = types.ModuleType('timm'); tm = types.ModuleType('timm.models'); tl = types.ModuleType('timm.models.layers')
tl.to_2tuple = lambda x: tuple(x) if isinstance(x, collections.abc.Iterable) else (x, x)
tl.trunc_normal_ = lambda t, std=1.0: nn.init.trunc_normal_(t, std=std)
class DropPath(nn.Module):
    def __init__(self, p=0.0): super().__init__()
    def forward(self, x): return x
tl.DropPath = DropPath
sys.modules.update({'timm': timm, 'timm.models': tm, 'timm.models.layers': tl})

REPO, WEIGHTS, HR, OUT = sys.argv[1:5]
CROPS = int(sys.argv[5]) if len(sys.argv) > 5 else 40
P = 96   # LR crop size (multiple of the window size 8, fixed so the attention masks stay buffers)
sys.path.insert(0, REPO + '/models')
from network_swinir import SwinIR  # noqa: E402

rng = random.Random(1234)


def degrade(img):
    """HR photo -> video-like low-resolution frame"""
    f = rng.uniform(2.0, 4.0)
    w, h = img.size
    lr = img.resize((max(P, int(w / f)), max(P, int(h / f))), rng.choice([Image.BICUBIC, Image.BILINEAR, Image.LANCZOS]))
    if rng.random() < 0.5:
        lr = lr.filter(ImageFilter.GaussianBlur(rng.uniform(0.2, 1.0)))
    a = np.asarray(lr, dtype=np.float32)
    if rng.random() < 0.7:
        a = a + np.random.default_rng(rng.randrange(1 << 30)).normal(0, rng.uniform(1, 8), a.shape)
    lr = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    if rng.random() < 0.85:
        buf = io.BytesIO()
        lr.save(buf, 'JPEG', quality=rng.randint(30, 90), subsampling=rng.choice([0, 2]))
        lr = Image.open(io.BytesIO(buf.getvalue())).convert('RGB')
    return lr


def main():
    teacher = SwinIR(upscale=2, in_chans=3, img_size=P, window_size=8, img_range=1., depths=[6] * 6, embed_dim=180,
                     num_heads=[6] * 6, mlp_ratio=2, upsampler='nearest+conv', resi_connection='1conv')
    st = torch.load(f'{WEIGHTS}/003_realSR_BSRGAN_DFO_s64w8_SwinIR-M_x2_GAN.pth', map_location='cpu', weights_only=True)
    st = {k: v for k, v in st.items() if 'attn_mask' not in k and 'relative_position_index' not in k}
    teacher.load_state_dict(st, strict=False)
    teacher = teacher.eval().cuda()
    files = sorted(glob.glob(HR + '/*.png'))
    lrs, hrs, split = [], [], []
    for i, f in enumerate(files):
        img = Image.open(f).convert('RGB')
        lr = np.asarray(degrade(img))
        h, w, _ = lr.shape
        batch = []
        for _ in range(CROPS):
            y, x = rng.randrange(0, h - P + 1), rng.randrange(0, w - P + 1)
            batch.append(lr[y:y + P, x:x + P])
        t = torch.from_numpy(np.stack(batch)).permute(0, 3, 1, 2).float().cuda() / 255
        with torch.inference_mode():
            out = torch.cat([teacher(t[j:j + 8]) for j in range(0, len(t), 8)])
        hrs.append((out.clamp(0, 1) * 255).round().byte().permute(0, 2, 3, 1).cpu().numpy())
        lrs.append(np.stack(batch))
        split += [1 if i >= len(files) - 10 else 0] * CROPS   # last 10 photos = validation
        print(f'{i + 1}/{len(files)} {f.split("/")[-1].split(chr(92))[-1]}', flush=True)
    np.savez(OUT, lr=np.concatenate(lrs), hr=np.concatenate(hrs), val=np.array(split, dtype=np.uint8))


if __name__ == '__main__':
    main()

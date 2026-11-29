"""Trains the real-time SwinIR student (luma, x2) on make_dataset.py output.

usage: python train_student.py <distill.npz> <out.pt> <channels> <layers> [iterations]

Student: 3x3 conv 1->C, (layers-1) x 3x3 conv C->C with ReLU, 3x3 conv C->4, depth-to-space x2, added to the bilinear
upscale of the input. Replicate padding = clamp-to-edge texture sampling in the mpv shader.
"""
import math, sys, time
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

KY = torch.tensor([0.2126, 0.7152, 0.0722]).view(1, 3, 1, 1)


class Student(nn.Module):
    def __init__(self, c, layers):
        super().__init__()
        self.first = nn.Conv2d(1, c, 3, padding=1, padding_mode='replicate')
        self.mid = nn.ModuleList([nn.Conv2d(c, c, 3, padding=1, padding_mode='replicate') for _ in range(layers - 1)])
        self.last = nn.Conv2d(c, 4, 3, padding=1, padding_mode='replicate')
        nn.init.zeros_(self.last.weight); nn.init.zeros_(self.last.bias)

    def forward(self, y):
        f = F.relu(self.first(y))
        for m in self.mid:
            f = F.relu(m(f))
        return F.interpolate(y, scale_factor=2, mode='bilinear', align_corners=False) + F.pixel_shuffle(self.last(f), 2)


def luma(u8):   # N,H,W,3 uint8 -> N,1,H,W float
    t = torch.from_numpy(u8).permute(0, 3, 1, 2).float() / 255
    return (t * KY).sum(1, keepdim=True)


def psnr(a, b, border=4):
    a = a[..., border:-border, border:-border]; b = b[..., border:-border, border:-border]
    return (10 * torch.log10(1 / ((a.clamp(0, 1) - b) ** 2).mean())).item()


def main():
    data, out, c, layers = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    iters = int(sys.argv[5]) if len(sys.argv) > 5 else 30000
    d = np.load(data)
    val = d['val'].astype(bool)
    lr, hr = luma(d['lr']).cuda(), luma(d['hr']).cuda()
    tl, th, vl, vh = lr[~val], hr[~val], lr[val], hr[val]
    torch.manual_seed(0)
    net = Student(c, layers).cuda()
    opt = torch.optim.AdamW(net.parameters(), lr=2e-3, weight_decay=0)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=2e-3, total_steps=iters, pct_start=0.05)
    n, P = len(tl), 48
    t0 = time.time()
    for it in range(iters):
        idx = torch.randint(0, n, (64,), device='cuda')
        y0, x0 = np.random.randint(0, 96 - P + 1, 2)
        a = tl[idx, :, y0:y0 + P, x0:x0 + P]
        b = th[idx, :, 2 * y0:2 * y0 + 2 * P, 2 * x0:2 * x0 + 2 * P]
        k = np.random.randint(8)   # flips / rotations
        if k & 1: a, b = a.flip(3), b.flip(3)
        if k & 2: a, b = a.flip(2), b.flip(2)
        if k & 4: a, b = a.transpose(2, 3), b.transpose(2, 3)
        if np.random.rand() < 0.5:   # video luma in limited range (16-235), as the mpv LUMA plane delivers it
            a, b = a * (219 / 255) + 16 / 255, b * (219 / 255) + 16 / 255
        loss = F.l1_loss(net(a), b)
        opt.zero_grad(set_to_none=True); loss.backward(); opt.step(); sched.step()
        if (it + 1) % 5000 == 0:
            with torch.no_grad():
                p = psnr(torch.cat([net(vl[j:j + 64]) for j in range(0, len(vl), 64)]), vh)
            print(f'  it {it + 1} loss {loss.item():.4f} val PSNR vs teacher {p:.2f} dB ({time.time() - t0:.0f} s)', flush=True)
    with torch.no_grad():
        bil = psnr(F.interpolate(vl, scale_factor=2, mode='bilinear', align_corners=False), vh)
        bic = psnr(F.interpolate(vl, scale_factor=2, mode='bicubic', align_corners=False), vh)
        stu = psnr(torch.cat([net(vl[j:j + 64]) for j in range(0, len(vl), 64)]), vh)
    params = sum(p.numel() for p in net.parameters())
    print(f'C={c} L={layers} params={params}: student {stu:.2f} dB, bicubic {bic:.2f} dB, bilinear {bil:.2f} dB (luma PSNR vs SwinIR)')
    torch.save({'c': c, 'layers': layers, 'state': net.state_dict(), 'psnr': stu, 'bicubic': bic}, out)


if __name__ == '__main__':
    main()

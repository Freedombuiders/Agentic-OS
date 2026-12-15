#!/usr/bin/env python3
"""Ảnh thật tách nền: mép bị cắt thẳng (chỗ mép ảnh gốc / khung cắt) → làm mờ dần, để người dẫn không lộ đường cắt dán.

Chạy SAU khop.py (chỉ sửa <bộ>/<tư thế>.png — thân nền trong; miếng vá miệng / mắt không đổi):
  uv run -q --with pillow --with numpy python3 mem-mep.py <thư mục bộ> [--rong 80]
Mép trái / phải / trên được coi là "cắt thẳng" khi dọc mép ấy có một đoạn đặc (alpha > 200) liền mạch ≥ 50 px —
tóc, vai tự nhiên bo tròn nên chỉ chạm mép vài px. Mép dưới giữ nguyên (đường cắt ngang ngực là cố ý).
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("bo")
ap.add_argument("--rong", type=int, default=80, help="bề rộng dải mờ (px, khung 1024)")
a = ap.parse_args()
BO = Path(a.bo).expanduser()

for f in sorted(BO.glob("*.png")):
    ten = f.stem
    if "-mieng-" in ten or ten.endswith("-mat-nham") or ten.endswith("-goc"):
        continue
    im = np.asarray(Image.open(f).convert("RGBA")).astype(np.float32)
    al = im[..., 3]
    ys, xs = np.where(al > 20)
    if len(xs) == 0:
        continue
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    H, W = al.shape
    sua = []
    rong = a.rong
    yy, xx = np.mgrid[0:H, 0:W]
    he = np.ones_like(al)
    canh = {"trái": (al[y0:y1 + 1, x0], lambda: np.clip((xx - x0) / rong, 0, 1)),
            "phải": (al[y0:y1 + 1, x1], lambda: np.clip((x1 - xx) / rong, 0, 1)),
            "trên": (al[y0, x0:x1 + 1], lambda: np.clip((yy - y0) / rong, 0, 1))}
    for k, (duong, ramp) in canh.items():
        dac, dai, dmax = duong > 200, 0, 0
        for v in dac:
            dai = dai + 1 if v else 0
            dmax = max(dmax, dai)
        if dmax >= 50:
            r = ramp()
            he = np.minimum(he, 0.5 - 0.5 * np.cos(np.pi * r))   # dốc mềm (cosine)
            sua.append(k)
    if sua:
        im[..., 3] = al * he
        Image.fromarray(im.clip(0, 255).astype(np.uint8)).save(f)
    print(f"{ten}: {'làm mờ mép ' + ', '.join(sua) if sua else 'không có mép cắt thẳng'}")

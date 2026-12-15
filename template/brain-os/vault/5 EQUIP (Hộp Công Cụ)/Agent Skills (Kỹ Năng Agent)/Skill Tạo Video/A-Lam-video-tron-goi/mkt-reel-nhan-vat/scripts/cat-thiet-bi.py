"""Ảnh thiết bị Codex vẽ (điện thoại / laptop, màn hình xanh #00FF00, nền trắng) → PNG nền trong + lỗ màn hình trong suốt + toạ độ màn hình.

uv run -q --with pillow --with numpy --with scipy python3 cat-thiet-bi.py <ảnh Codex.png> <ra.png> [--rong <px>]
Ra: <ra.png> (cắt sát thân máy, rộng --rong px) và <ra.json> = {"w", "h", "man": [x, y, w, h], "bo": bán kính góc màn}
— toạ độ theo px của <ra.png>. Khuôn dung.py (kiểu thiet-bi) đặt lớp màn HTML đúng ô "man", ảnh máy đè lên trên.
"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument("vao"); ap.add_argument("ra"); ap.add_argument("--rong", type=int, default=0)
A = ap.parse_args()
im = np.asarray(Image.open(A.vao).convert("RGB")).astype(np.float32)
r, g, b = im[..., 0], im[..., 1], im[..., 2]

# màn hình = cụm xanh lớn nhất (lấp lỗ camera đục lỗ)
xanh = (g > 150) & (g - np.maximum(r, b) > 60)
nhan, n = ndimage.label(xanh)
man = nhan == (np.argmax(ndimage.sum(xanh, nhan, range(1, n + 1))) + 1)
man_day = ndimage.binary_fill_holes(man)

# nền = trắng nối với mép ảnh
trang = im.min(axis=2) > 236
nh, _ = ndimage.label(trang)
mep = set(np.unique(np.concatenate([nh[0], nh[-1], nh[:, 0], nh[:, -1]]))) - {0}
nen = np.isin(nh, list(mep))

a = np.where(nen, 0.0, 1.0)
vien = ndimage.binary_dilation(nen, iterations=2) & ~nen          # viền chống răng cưa với nền trắng
a = np.where(vien, np.clip((255 - im.min(axis=2)) / 150.0, 0, 1), a)
a = np.where(man, 0.0, a)                                           # lỗ màn hình
gan = ndimage.binary_dilation(man, iterations=6) & ~man             # khử viền xanh quanh màn
du = g - np.maximum(r, b)
a = np.where(gan & (du > 40), 0.0, a)
g2 = np.where(gan | vien, np.minimum(g, np.maximum(r, b) + 6), g)
out = np.dstack([r, g2, b, a * 255]).clip(0, 255).astype(np.uint8)

ys, xs = np.where(a > 0.02)
x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
o = Image.fromarray(out[y0:y1, x0:x1])
s = A.rong / o.width if A.rong else 1.0
o = o.resize((round(o.width * s), round(o.height * s)), Image.LANCZOS)
my, mx = np.where(man_day)
hop = [(mx.min() - x0) * s, (my.min() - y0) * s, (mx.max() + 1 - mx.min()) * s, (my.max() + 1 - my.min()) * s]
# bán kính góc màn: hàng trên cùng của màn thiếu bao nhiêu px so với cạnh trái
hang = man_day[my.min() + 1]
bo = (np.argmax(hang[mx.min():]) if hang[mx.min():].any() else 0) * s
o.save(A.ra)
tt = {"w": o.width, "h": o.height, "man": [round(v, 1) for v in hop], "bo": round(float(bo) * 1.6, 1)}
Path(A.ra).with_suffix(".json").write_text(json.dumps(tt))
print(Path(A.ra).name, tt)

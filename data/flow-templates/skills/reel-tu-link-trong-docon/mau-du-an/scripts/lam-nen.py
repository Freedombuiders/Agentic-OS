import sys
from PIL import Image, ImageFilter
import numpy as np
# Phóng nền lên 1296×2304 (đủ nét khi zoom 110 %), nâng sáng nhẹ (gamma), tách lớp vệt sáng ở mép cho hiệu ứng loé.
#   python -I lam-nen.py <ảnh gốc> <ra nen.png> <ra vet.png> [gamma=0.93]
src, out, vet = sys.argv[1:4]
g = float(sys.argv[4]) if len(sys.argv) > 4 else 0.93
im = Image.open(src).convert('RGB').resize((1296, 2304), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=60, threshold=2))
im = Image.fromarray((255 * (np.asarray(im) / 255.0) ** g).round().clip(0, 255).astype(np.uint8))
im.save(out)
a = np.asarray(im).astype(float)
lum = a @ [0.299, 0.587, 0.114]
h, w = lum.shape
y, x = np.mgrid[0:h, 0:w]
r = np.sqrt(((x / w - 0.5) / 0.5) ** 2 + ((y / h - 0.48) / 0.5) ** 2)
edge = np.clip((r - 0.62) / 0.3, 0, 1); edge = edge * edge * (3 - 2 * edge)
alpha = np.clip((lum - 60) / 90, 0, 1) * edge
Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8), 'RGBA').save(vet)
print('ok', im.size, 'tb', round(lum.mean(), 1), 'vet px', int((alpha > .3).sum()))

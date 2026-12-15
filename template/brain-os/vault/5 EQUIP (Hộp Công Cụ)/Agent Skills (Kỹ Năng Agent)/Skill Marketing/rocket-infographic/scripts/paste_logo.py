#!/usr/bin/env python3
"""DỰ PHÒNG — chỉ dùng khi ChatGPT vẽ logo góc trên sai và edit vẫn không sửa được.
Làm mờ vùng logo sai rồi dán logo thật (trắng) vào giữa vùng đó.

  paste_logo.py anh.png anh-logo.png --box 28 14 172 106 --width 138
  (box, width tính trên khổ ngang 1254 — tự quy đổi theo kích thước ảnh)
"""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

LOGO = Path(__file__).resolve().parent.parent / "assets/logo-white.png"

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--box", type=int, nargs=4, required=True)
ap.add_argument("--width", type=int, required=True)
a = ap.parse_args()

im = Image.open(a.src).convert("RGB"); s = im.width / 1254
x0, y0, x1, y1 = [int(v * s) for v in a.box]
region = im.crop((x0, y0, x1, y1))
blurred = region.filter(ImageFilter.GaussianBlur(28)).point(lambda v: int(v * .85))
mask = Image.new("L", region.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, region.width - 1, region.height - 1), int(24 * s), fill=255)
im.paste(blurred, (x0, y0), mask.filter(ImageFilter.GaussianBlur(10)))
logo = Image.open(LOGO); w = int(a.width * s)
logo = logo.resize((w, int(logo.height * w / logo.width)), Image.LANCZOS)
im.paste(logo, ((x0 + x1 - w) // 2, (y0 + y1 - logo.height) // 2), logo)
im.save(a.dst); print(a.dst)

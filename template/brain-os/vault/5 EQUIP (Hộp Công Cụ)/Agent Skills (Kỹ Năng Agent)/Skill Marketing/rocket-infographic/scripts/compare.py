#!/usr/bin/env python3
"""Ghép các ảnh thành một bảng so sánh có nhãn, nền Void Black.

  compare.py --out bang.jpg --items "goc.jpg::GỐC::anh Lương" "a.png::A · LAUNCH PAD::từ framework"
"""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


def font(name, size):
    for p in [Path.home() / "Library/Fonts" / name, Path("/Library/Fonts") / name]:
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--items", nargs="+", required=True, help="đường_dẫn::nhãn::chú thích")
    ap.add_argument("--height", type=int, default=1000)
    a = ap.parse_args()
    f1, f2 = font("SpaceGrotesk[wght].ttf", 34), font("Inter[opsz,wght].ttf", 24)
    ims = []
    for it in a.items:
        path, label, sub = (it.split("::") + ["", ""])[:3]
        im = Image.open(path).convert("RGB")
        ims.append((im.resize((int(im.width * a.height / im.height), a.height)), label, sub))
    pad, top = 36, 110
    o = Image.new("RGB", (sum(i[0].width for i in ims) + pad * (len(ims) + 1), a.height + top + pad), (10, 10, 13))
    d, x = ImageDraw.Draw(o), pad
    for im, label, sub in ims:
        o.paste(im, (x, top)); d.text((x, 22), label, fill=(230, 230, 232), font=f1)
        d.text((x, 68), sub, fill=(160, 160, 170), font=f2); x += im.width + pad
    o.save(a.out, quality=86); print(a.out, o.size)


if __name__ == "__main__":
    main()

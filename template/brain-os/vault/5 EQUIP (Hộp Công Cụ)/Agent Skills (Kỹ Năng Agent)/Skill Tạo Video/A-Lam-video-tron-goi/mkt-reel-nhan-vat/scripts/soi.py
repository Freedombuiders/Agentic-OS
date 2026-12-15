"""Ghép thân + từng miếng vá thành một tờ để soi bằng mắt: mỗi hàng một tư thế, mỗi ô một dạng (phóng quanh mặt).

Chạy:  uv run -q --with pillow python3 soi.py <thư mục bộ> <soi.png>
Nhìn: không có vệt chữ nhật quanh miệng · mặt giống nhau giữa các ô · miệng nhỏ, đúng tính cách · mắt nhắm khớp mặt.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

BO, RA = Path(sys.argv[1]).expanduser(), Path(sys.argv[2]).expanduser()
vung = json.loads((BO / "vung.json").read_text())
O = 300   # cỡ ô trên tờ soi (px)
V = 420   # khung cắt quanh mặt (px trong khung 1024)
hang = []
for tt, (mx, my) in vung["_neo"].items():
    than = Image.open(BO / f"{tt}.png").convert("RGBA")
    hop = (int(mx) - V // 2, int(my) - V * 3 // 4, int(mx) + V // 2, int(my) + V // 4)
    o = [("than", than)]
    for k, h in vung.items():
        st = k[len(tt) + 1:]
        if k.startswith(tt + "-") and st.split("-")[0] in ("mieng", "mat"):
            x0, y0, x1, y1 = h
            anh = than.copy()
            anh.alpha_composite(Image.open(BO / f"{k}.png").convert("RGBA").resize((x1 - x0, y1 - y0)), (x0, y0))
            o.append((st, anh))
    cot = []
    for st, anh in o:
        nen = Image.new("RGBA", anh.size, "white"); nen.alpha_composite(anh)
        c = Image.new("RGB", (O, O + 22), "white")
        c.paste(nen.crop(hop).convert("RGB").resize((O, O), Image.LANCZOS), (0, 0))
        ImageDraw.Draw(c).text((6, O + 4), f"{tt} · {st}", fill=(40, 40, 40))
        cot.append(c)
    hang.append(cot)
W = max(len(c) for c in hang) * (O + 8)
to = Image.new("RGB", (W, len(hang) * (O + 30)), (235, 235, 240))
for i, cot in enumerate(hang):
    for j, c in enumerate(cot):
        to.paste(c, (j * (O + 8), i * (O + 30)))
to.save(RA)
print("ghi", RA, to.size)

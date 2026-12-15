"""Tờ so sánh kiểu lưới YouTube chế độ tối (Kallaway: ảnh có nổi giữa lưới không · ảnh + tiêu đề đọc cùng nhau).

Hàng 1: các ảnh bìa mới, cỡ thật trên lưới, kèm tiêu đề. Hàng dưới: ảnh đầu tiên chen giữa ảnh bìa gần đây của kênh.
Chạy:  uv run -q --with pillow python3 to-so-sanh.py --tieu-de "…" --thoi-luong 7:21 --kenh <thư mục k0.jpg…> --ra <tệp.jpg> anh1.jpg anh2.jpg …
"""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("anh", nargs="+")
ap.add_argument("--tieu-de", required=True)
ap.add_argument("--thoi-luong", default="")
ap.add_argument("--kenh", help="thư mục ảnh bìa của kênh (k0.jpg, k1.jpg …) — từ tai-thumb-kenh.sh")
ap.add_argument("--ten-kenh", default="Tony Hoang AI Automation Sharing")
ap.add_argument("--ra", required=True)
a = ap.parse_args()

FONT = Path(__file__).resolve().parents[1] / "assets/fonts"
f_t, f_s, f_h = (ImageFont.truetype(str(FONT / "BeVietnamPro-Bold.ttf"), s) for s in (21, 17, 26))
NEN, CHU, PHU = (15, 15, 15), (241, 241, 241), (170, 170, 170)
TW, TH, G, COT = 420, 236, 28, 4
moi = [Image.open(p).convert("RGB") for p in a.anh][:COT]
kenh = sorted(Path(a.kenh).glob("k*.jpg"), key=lambda p: int(p.stem[1:])) if a.kenh else []
kenh = [Image.open(p).convert("RGB") for p in kenh[:11]]
hang_duoi = 3 if kenh else 0
im = Image.new("RGB", (G + COT * (TW + G), 40 + TH + 150 + (60 + hang_duoi * (TH + 100) if kenh else 0)), NEN)
dr = ImageDraw.Draw(im)


def khung_16_9(anh):
    """Ảnh gốc Codex 3:2 → cắt giữa 16:9 như YouTube hiển thị (chỉ cho tờ xem thử, không sửa tệp ảnh bìa)."""
    w, h = anh.size
    ch = round(w * 9 / 16)
    return anh if ch >= h else anh.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))


def o(x, y, anh, tieu_de, vien=None):
    m = Image.new("L", (TW, TH), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, TW - 1, TH - 1), 14, fill=255)
    im.paste(khung_16_9(anh).resize((TW, TH), Image.LANCZOS), (x, y), m)
    if vien:
        dr.rounded_rectangle((x - 4, y - 4, x + TW + 3, y + TH + 3), 16, outline=vien, width=4)
    if not tieu_de:
        return
    if a.thoi_luong:   # chỉ ô của video này có nhãn thời lượng thật
        dr.rounded_rectangle((x + TW - 62, y + TH - 30, x + TW - 8, y + TH - 8), 4, fill=(0, 0, 0))
        dr.text((x + TW - 56, y + TH - 29), a.thoi_luong, font=f_s, fill=CHU)
    dong, d = [], ""
    for w in tieu_de.split():
        if d and f_t.getlength(d + " " + w) > TW - 10:
            dong.append(d); d = w
        else:
            d = (d + " " + w).strip()
    dong.append(d)
    for i, l in enumerate(dong[:2]):
        dr.text((x, y + TH + 12 + i * 28), l, font=f_t, fill=CHU)
    dr.text((x, y + TH + 14 + min(2, len(dong)) * 28), a.ten_kenh, font=f_s, fill=PHU)


dr.text((G, 24), "1 · Ảnh bìa mới với tiêu đề (cỡ thật trên lưới YouTube, chế độ tối)", font=f_h, fill=CHU)
for i, anh in enumerate(moi):
    o(G + i * (TW + G), 70, anh, f"{i + 1} · {a.tieu_de}")
if kenh:
    y0 = 40 + TH + 150
    dr.text((G, y0), "2 · Ảnh 1 giữa các video gần đây của kênh", font=f_h, fill=CHU)
    ds = kenh[:]
    ds.insert(min(5, len(ds)), "MOI")
    for i, anh in enumerate(ds[:12]):
        x, y = G + (i % COT) * (TW + G), y0 + 46 + (i // COT) * (TH + 100)
        o(x, y, moi[0], a.tieu_de, vien=(111, 0, 255)) if anh == "MOI" else o(x, y, anh, "")
im.save(a.ra, quality=88)
print(a.ra, im.size)

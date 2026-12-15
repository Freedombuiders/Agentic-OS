#!/usr/bin/env python3
"""Bước 3 — chụp khung hình đầy đủ độ phân giải tại các giây đã chọn, cắt bỏ nền thừa, ghép tờ kiểm.

Dùng:
  python3 -I cat-khung.py <video> --ra <thư mục ảnh> --kiem <thư mục nháp> --tien-to hormozi-1m- \\
      01-banh-xe-3-cap:0.2 02-kien-thuc-ky-nang-moi-truong:13.8 ...

- Mỗi mục "ten:giay" → <ra>/<tien-to><ten>.jpg
- Cắt nền tự động khi 4 góc ảnh cùng một màu (màn đồ hoạ nền phẳng); ảnh quay người thật giữ nguyên.
- Ghép tờ kiểm 3 ảnh / tờ vào <kiem>/kiem_XX.jpg — PHẢI mở xem từng tờ: khung chụp sát chỗ
  chuyển cảnh dễ dính cảnh sau (lỗi đã gặp: khung "3P" chụp ra màn "Target Avatar").
"""
import argparse, os, subprocess, sys
from PIL import Image, ImageChops


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("muc", nargs="+", help="ten:giay")
    ap.add_argument("--ra", required=True)
    ap.add_argument("--kiem", required=True)
    ap.add_argument("--tien-to", default="")
    ap.add_argument("--le", type=int, default=36, help="lề giữ lại khi cắt (px)")
    a = ap.parse_args()
    os.makedirs(a.ra, exist_ok=True)
    os.makedirs(a.kiem, exist_ok=True)

    outs = []
    for m in a.muc:
        ten, giay = m.rsplit(":", 1)
        out = os.path.join(a.ra, f"{a.tien_to}{ten}.jpg")
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", giay, "-i", a.video, "-frames:v", "1", "-q:v", "2", out],
                           capture_output=True, text=True)
        if r.returncode or not os.path.exists(out):
            sys.exit(f"Không chụp được {m}: {r.stderr[-300:]}")
        im = Image.open(out).convert("RGB")
        W, H = im.size
        corners = [im.getpixel(p) for p in ((5, 5), (W - 6, 5), (5, H - 6), (W - 6, H - 6))]
        same = all(sum(abs(c[i] - corners[0][i]) for i in range(3)) < 30 for c in corners)
        note = "giữ nguyên"
        if same:
            bg = Image.new("RGB", im.size, corners[0])
            mask = ImageChops.difference(im, bg).convert("L").point(lambda p: 255 if p > 70 else 0)
            box = mask.getbbox()
            if box:
                l, t, r_, b = box
                box = (max(0, l - a.le), max(0, t - a.le), min(W, r_ + a.le), min(H, b + a.le))
                im = im.crop(box)
                note = f"cắt nền → {im.size[0]}x{im.size[1]}"
        im.save(out, quality=92)
        outs.append(out)
        print(f"{os.path.basename(out)} · {giay}s · {note}")

    # Tờ kiểm: 3 ảnh một tờ, cao 700px
    for i in range(0, len(outs), 3):
        ims = [Image.open(p) for p in outs[i:i + 3]]
        ims = [im.resize((int(im.width * 700 / im.height), 700)) for im in ims]
        sheet = Image.new("RGB", (sum(im.width for im in ims) + 20 * (len(ims) - 1), 700), "white")
        x = 0
        for im in ims:
            sheet.paste(im, (x, 0))
            x += im.width + 20
        p = os.path.join(a.kiem, f"kiem_{i // 3 + 1:02d}.jpg")
        sheet.save(p, quality=85)
        print("tờ kiểm:", p)


if __name__ == "__main__":
    main()

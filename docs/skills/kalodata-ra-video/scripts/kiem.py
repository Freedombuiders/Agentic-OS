"""Kiểm clip AI và video thành phẩm. Ảnh ra để Claude mở xem (Read), số liệu in ra màn hình.

python -I kiem.py clip c1.mp4 --loi "Lưu ngay lại nha! ..."   -> luoi-c1.jpg (1 khung/giây) + lời Whisper + % khớp kịch bản
python -I kiem.py thanh-pham out.mp4                         -> thông số, LUFS, kiem-phu-de.jpg (dải phụ đề mỗi 0,5 s)
python -I kiem.py thanh-pham out.mp4 --khung-nguyen          -> dạng không lời: kiem-khung.jpg (nguyên khung mỗi giây)
"""
import argparse, difflib, json, os, re, subprocess, sys, unicodedata

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


SO = {"một": 1, "mốt": 1, "hai": 2, "ba": 3, "bốn": 4, "tư": 4, "năm": 5, "lăm": 5, "sáu": 6, "bảy": 7, "tám": 8,
      "chín": 9, "mười": 10, "mươi": None}


def so_thanh_chu_so(s):
    """Đổi số đọc bằng chữ ("ba lăm", "bốn mươi") thành chữ số, vì Whisper ghi "35", "40"."""
    tu, ra, cum = unicodedata.normalize("NFC", s.lower()).split(), [], []

    def xa():
        if not cum:
            return
        if "mươi" in cum:
            i = cum.index("mươi")
            v = (SO.get(cum[i - 1]) or 1) * 10 + sum(SO.get(w) or 0 for w in cum[i + 1:])
        elif cum[0] == "mười":
            v = 10 + sum(SO.get(w) or 0 for w in cum[1:])
        elif len(cum) == 2:
            v = SO[cum[0]] * 10 + SO[cum[1]]  # "ba lăm" = 35
        else:
            v = SO[cum[0]]
        ra.append(str(v))
        cum.clear()

    for w in tu:
        k = re.sub(r"[^\wđ]", "", w)
        if k in SO and (k != "mươi" or cum) and len(cum) < 3:
            cum.append(k)
            if k != w:  # dấu câu sau số: hết cụm
                xa()
        else:
            xa()
            ra.append(w)
    xa()
    return " ".join(ra)


def chuan(s):
    s = unicodedata.normalize("NFD", so_thanh_chu_so(s))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").replace("đ", "d")
    return re.findall(r"[a-z0-9]+", s)


def font(n):
    try:
        return ImageFont.truetype("arial.ttf", n)
    except OSError:
        return ImageFont.load_default()


def khung(file, giay, crop=None, rong=270):
    cap = cv2.VideoCapture(file)
    out = []
    for t in giay:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, im = cap.read()
        if not ok:
            continue
        im = Image.fromarray(im[:, :, ::-1])
        if crop:
            w, h = im.size
            im = im.crop((0, int(h * crop[0]), w, int(h * crop[1])))
        im = im.resize((rong, int(im.size[1] * rong / im.size[0])))
        ImageDraw.Draw(im).text((4, 2), f"{t:.1f}s", fill="red", font=font(18))
        out.append(im)
    return out


def ghep(ims, cot, ra):
    W, H = ims[0].size
    o = Image.new("RGB", (W * cot, H * ((len(ims) + cot - 1) // cot)), "black")
    for i, im in enumerate(ims):
        o.paste(im, ((i % cot) * W, (i // cot) * H))
    o.save(ra, quality=88)


def do_dai(file):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate",
                        "-of", "json", file], capture_output=True, text=True).stdout
    return json.loads(r)


def clip(a):
    from chep import chep
    dur = float(do_dai(a.file)["format"]["duration"])
    ten = os.path.splitext(os.path.basename(a.file))[0]
    ghep(khung(a.file, [i + 0.0 for i in range(int(dur))]), 10, f"luoi-{ten}.jpg")
    loi = chep(a.file)
    for s in loi:
        print(f"{s['s']:5.2f}-{s['e']:5.2f} {s['text']}")
    if loi:
        print(f"lời nói từ {loi[0]['s']:.2f}s đến {loi[-1]['e']:.2f}s (dùng để chọn tu/den khi dựng)")
    if a.loi:
        x, y = chuan(a.loi), chuan(" ".join(s["text"] for s in loi))
        r = difflib.SequenceMatcher(None, x, y, autojunk=False).ratio()
        print(f"khớp kịch bản {r:.0%}" + ("" if r >= 0.85 else "  <- THẤP: nghe lại, có thể nói thiếu/lặp chữ"))
    print(f"luoi-{ten}.jpg: mở ra xem mặt, áo, túi, tay có giữ nguyên không")


def thanh_pham(a):
    info = do_dai(a.file)
    v = [s for s in info["streams"] if "width" in s][0]
    dur = float(info["format"]["duration"])
    e = subprocess.run(["ffmpeg", "-hide_banner", "-i", a.file, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1])
    pk = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", e)[-1])
    print(f"{v['width']}x{v['height']} {v['r_frame_rate']} {dur:.2f}s  {I} LUFS  đỉnh {pk} dBFS")
    if not (v["width"], v["height"]) == (1080, 1920):
        print("  <- sai khổ, cần 1080x1920")
    if abs(I + 14) > 1.5:
        print("  <- độ to lệch quá 1,5 LU so với -14")
    if a.khung_nguyen:
        # Dạng không lời (dung_nhac.py) đặt chữ ở trên, dải đáy không thấy: xem nguyên khung mỗi giây.
        ghep(khung(a.file, [t + 0.5 for t in range(int(dur))], rong=270), 6, "kiem-khung.jpg")
        print("kiem-khung.jpg: mở xem; chữ đọc được, không che sản phẩm, chữ khớp hình")
        return
    ghep(khung(a.file, [t / 2 + 0.25 for t in range(int(dur * 2))], crop=(0.67, 0.78), rong=432), 4, "kiem-phu-de.jpg")
    print("kiem-phu-de.jpg: mở xem; mỗi ô chỉ được có một dòng, không chữ đè, không chữ mồ côi")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    c = sp.add_parser("clip"); c.add_argument("file"); c.add_argument("--loi"); c.set_defaults(fn=clip)
    t = sp.add_parser("thanh-pham"); t.add_argument("file")
    t.add_argument("--khung-nguyen", action="store_true", help="dạng không lời: xem nguyên khung mỗi giây thay dải phụ đề")
    t.set_defaults(fn=thanh_pham)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()

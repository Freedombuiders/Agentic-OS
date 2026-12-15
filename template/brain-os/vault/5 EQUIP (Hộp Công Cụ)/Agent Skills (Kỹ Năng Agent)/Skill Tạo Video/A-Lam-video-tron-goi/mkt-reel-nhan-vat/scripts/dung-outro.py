#!/usr/bin/env python3
"""Đoạn kết ≈ 3 giây cho một KOL: avatar (cắt từ bộ nhân vật) + tên + nút "+ Theo dõi" được bấm → "✓ Đã theo dõi"
+ câu kêu gọi + nhân vật vẫy chào nhép môi theo giọng. 1080 × 1920, 30 fps, −16 LUFS. Cùng phong cách khuôn dung.py
(nền chấm, viền mực, bóng cứng, Be Vietnam Pro, màu thương hiệu từ thuong-hieu.json).

Chạy:
  uv run -q --with pillow python3 dung-outro.py --bo <bộ nhân vật> --thuong-hieu <thuong-hieu.json> \\
      --giong <voice.wav> --handle @tonytrieu --ra outro.mp4
  Câu kết chuẩn của mỗi KOL nằm trong thuong-hieu.json: cau_ket (chữ) · cau_ket_doc (gửi máy đọc) · cau_ket_hien (chữ trên màn).
  Giọng: một câu ≈ 3–4 giây (HeyGen: giong-heygen.py; LucyLab: lucylab-tts.py). Rhubarb chạy tự động.
  --cau: chữ hiện; | = xuống dòng, `…` = khối màu chính.
Rồi ghép: OUTRO=<outro.mp4> bash ghep-outro.sh <video-chính.mp4> <ra.mp4>
"""
import argparse
import json
import math
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

K = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("--bo", required=True)
ap.add_argument("--thuong-hieu", required=True)
ap.add_argument("--giong", required=True)
ap.add_argument("--handle", default="")
ap.add_argument("--cau", help="chữ hiện (| xuống dòng, `…` khối màu chính); mặc định cau_ket_hien trong thuong-hieu.json")
ap.add_argument("--tu-the", default="vay-chao", help="tư thế nhân vật nói câu kết")
ap.add_argument("--avatar", default="khoanh-tay", help="tư thế lấy mặt làm avatar (miệng khép)")
ap.add_argument("--nx", type=int, default=860, help="toạ độ x tâm miệng người dẫn (mặc định 860 như khuôn; dáng có tay chìa sang phải → nhỏ hơn)")
ap.add_argument("--fonts", help="thư mục BeVietnamPro-*.ttf (mặc định: tải bằng tai-san.sh vào thư mục tạm)")
ap.add_argument("--ra", required=True)
a = ap.parse_args()

BO = Path(a.bo).expanduser()
TH = json.loads(Path(a.thuong_hieu).expanduser().read_text())
if not a.cau:
    a.cau = TH.get("cau_ket_hien") or exit("Thiếu --cau và thuong-hieu.json không có cau_ket_hien.")
C = TH.get("mau_chinh", "#6F00FF")
INK = TH.get("mau_dam", "#131628")
NHAT = TH.get("mau_chinh_nhat", "#F1E8FF")
SURF, MUTED = "#EFEFEE", "#5B6070"
W, H, FPS = 1080, 1920, 30
VAO, DUOI = 0.15, 0.32                   # giọng bắt đầu sau VAO giây; giữ DUOI giây sau giọng (0,3 giây hoà khi ghép)
vung = json.loads((BO / "vung.json").read_text())
cat = json.loads((BO / "cat.json").read_text())
tmp = Path(tempfile.mkdtemp(prefix="outro-"))

# ---------- font ----------
FD = Path(a.fonts).expanduser() if a.fonts else None
if not FD or not (FD / "BeVietnamPro-ExtraBold.ttf").exists():
    subprocess.run(["bash", str(K / "scripts/tai-san.sh"), str(tmp / "p")], check=True, capture_output=True)
    FD = tmp / "p/assets/fonts"
F = lambda w, s: ImageFont.truetype(str(FD / f"BeVietnamPro-{w}.ttf"), s)

# ---------- giọng + nhép môi ----------
wav = tmp / "giong.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(Path(a.giong).expanduser()), "-ar", "48000", "-ac", "1", "-c:a", "pcm_s16le", str(wav)], check=True)
GD = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)], capture_output=True, text=True).stdout)
subprocess.run(["bash", str(K / "scripts/nhep-moi.sh"), str(wav), str(tmp / "rh.json")], check=True, capture_output=True)
moc = json.loads((tmp / "rh.json").read_text())["mouthCues"]
D = round(VAO + GD + DUOI, 2)
MAP = {"A": ["dong"], "X": ["dong"], "B": ["rang", "he"], "C": ["he"], "D": ["mo", "he"], "E": ["tron", "he"],
       "F": ["chu", "tron", "he"], "G": ["rang-moi", "he"], "H": ["luoi", "he"]}

# ---------- tài sản tĩnh ----------
def nen():
    im = Image.new("RGB", (W, H), SURF)
    d = ImageDraw.Draw(im)
    for y in range(0, H, 40):
        for x in range(0, W, 40):
            d.ellipse([x - 2, y - 2, x + 2, y + 2], fill="#D6D5D3")
    return im
NEN = nen()

def avatar(r=190):
    g = Image.open(BO / f"{a.avatar}-goc.png").convert("RGB")
    mx, my = vung["_neo"][a.avatar]
    cx, cy, R = mx, my - 120, 250                    # đầu ≈ trên tâm miệng 120 px (khung 1024)
    o = g.crop((int(cx - R), int(cy - R), int(cx + R), int(cy + R))).resize((2 * r, 2 * r), Image.LANCZOS)
    m = Image.new("L", (2 * r, 2 * r), 0); ImageDraw.Draw(m).ellipse([0, 0, 2 * r - 1, 2 * r - 1], fill=255)
    out = Image.new("RGBA", (2 * r + 40, 2 * r + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    d.ellipse([14, 14, 2 * r + 34, 2 * r + 34], fill=INK)                      # bóng cứng
    d.ellipse([0, 0, 2 * r + 20, 2 * r + 20], fill=C)                          # vòng màu chính
    d.ellipse([8, 8, 2 * r + 12, 2 * r + 12], fill=INK)
    d.ellipse([14, 14, 2 * r + 6, 2 * r + 6], fill="white")
    out.paste(o, (10, 10), m)
    return out
AVA = avatar()

ANH = {}
def lay(ten):
    if ten not in ANH:
        ANH[ten] = Image.open(BO / f"{ten}.png").convert("RGBA")
    return ANH[ten]

def ease(x):          # power3.out
    x = max(0.0, min(1.0, x)); return 1 - (1 - x) ** 3
def back(x):          # back.out(1.8)
    x = max(0.0, min(1.0, x)); c = 1.8; return 1 + (c + 1) * (x - 1) ** 3 + c * (x - 1) ** 2

def nut(d, cx, cy, w, h, fill, text, color, sc=1.0):
    w, h = w * sc, h * sc
    x0, y0 = cx - w / 2, cy - h / 2
    d.rounded_rectangle([x0 + 9, y0 + 9, x0 + w + 9, y0 + h + 9], radius=h / 2, fill=INK)
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=h / 2, fill=fill, outline=INK, width=6)
    f = F("ExtraBold", int(58 * sc))
    if text.startswith("✓"):          # Be Vietnam Pro không có ký tự ✓ → vẽ dấu tích bằng nét, màu chính
        text = text[1:].strip()
        tw, dx = d.textlength(text, font=f), 30 * sc
        x = cx - (tw + 58 * sc) / 2
        d.line([(x, cy), (x + 16 * sc, cy + 16 * sc), (x + 44 * sc, cy - 18 * sc)], fill=C, width=int(10 * sc), joint="curve")
        d.text((x + 58 * sc + tw / 2, cy - 4 * sc), text, font=f, fill=color, anchor="mm")
        return
    d.text((cx, cy - 4 * sc), text, font=f, fill=color, anchor="mm")

def dong_chu(d, y, s, f, alpha):
    """Một dòng; `…` thành khối màu chính chữ trắng. Căn giữa."""
    phan = re.split(r"(`[^`]+`)", s)
    rong = sum(d.textlength(p.strip("`"), font=f) + (28 if p.startswith("`") else 0) for p in phan if p)
    x = W / 2 - rong / 2
    for p in phan:
        if not p:
            continue
        t = p.strip("`")
        tw = d.textlength(t, font=f)
        if p.startswith("`"):
            d.rectangle([x + 6, y - 6 + 8, x + tw + 28 + 6, y + 84 + 8], fill=INK)
            d.rectangle([x, y - 6, x + tw + 28, y + 84], fill=C)
            d.text((x + 14, y), t, font=f, fill="white")
            x += tw + 28
        else:
            d.text((x, y), t, font=f, fill=INK)
            x += tw

def con_tro(d, x, y):
    pts = [(0, 0), (0, 64), (16, 50), (28, 76), (40, 70), (28, 46), (50, 46)]
    pts = [(x + px, y + py) for px, py in pts]
    d.polygon(pts, fill="white", outline=INK)
    d.line(pts + [pts[0]], fill=INK, width=5, joint="curve")

def sao(d, cx, cy, r, color):
    p = []
    for i in range(8):
        a_ = math.pi / 4 * i - math.pi / 2
        rr = r if i % 2 == 0 else r * 0.32
        p.append((cx + rr * math.cos(a_), cy + rr * math.sin(a_)))
    d.polygon(p, fill=color)

# ---------- khung hình ----------
TT = a.tu_the
s_nv = min(1.1676 * 0.88 / cat[TT], 470 / 1024)   # cùng cỡ khuôn dung.py, nhưng đỉnh ảnh không lên quá y 1450 (không che câu kết — ảnh thật nửa người cao hơn hoạt hình)
neo_x = vung["_neo"][TT][0]
CHOP = VAO + GD * 0.62
T_BAM = 1.0
ten = TH.get("ten", "")
for i in range(int(D * FPS)):
    t = i / FPS
    im = NEN.copy()
    d = ImageDraw.Draw(im)
    nhan = TH.get("nhan", "").split("/")
    d.text((60, 214), nhan[0].strip() + (" /" if len(nhan) > 1 else ""), font=F("ExtraBold", 30), fill=INK)
    if len(nhan) > 1:
        d.text((60 + d.textlength(nhan[0].strip() + " / ", font=F("ExtraBold", 30)), 214), nhan[1].strip(), font=F("ExtraBold", 30), fill=C)
    # avatar bật lên
    k = back(t / 0.4)
    if k > 0.01:
        av = AVA.resize((max(1, int(AVA.width * k)), max(1, int(AVA.height * k))), Image.LANCZOS)
        im.paste(av, (int(W / 2 - av.width / 2 + 10), int(560 - av.height / 2)), av)
    # tên + handle
    e = ease((t - 0.12) / 0.35)
    if e > 0:
        d.text((W / 2, 845 + 30 * (1 - e)), ten, font=F("ExtraBold", 92), fill=INK, anchor="mm")
        if a.handle:
            d.text((W / 2, 935 + 30 * (1 - e)), a.handle, font=F("SemiBold", 42), fill=MUTED, anchor="mm")
    # nút
    e = back((t - 0.22) / 0.35)
    if e > 0.01:
        sc = e
        if T_BAM <= t < T_BAM + 0.08:
            sc = 0.92
        elif T_BAM + 0.08 <= t < T_BAM + 0.2:
            sc = 0.92 + 0.08 * ease((t - T_BAM - 0.08) / 0.12)
        if t < T_BAM + 0.04:
            nut(d, W / 2, 1110, 560, 132, C, "+ Theo dõi", "white", sc)
        else:
            nut(d, W / 2, 1110, 600, 132, INK, "✓ Đã theo dõi", "white", sc)
    # sao toả khi bấm
    if T_BAM + 0.04 <= t < T_BAM + 0.6:
        p = ease((t - T_BAM) / 0.5)
        for j, (dx, dy) in enumerate(((-340, -60), (330, -80), (-300, 70), (310, 60), (0, -120))):
            sao(d, W / 2 + dx * (0.7 + 0.3 * p), 1110 + dy * (0.7 + 0.3 * p), 26 * (1 - p * 0.6), C if j % 2 == 0 else INK)
    # câu kêu gọi
    e = ease((t - (T_BAM + 0.15)) / 0.35)
    if e > 0:
        lop = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dl = ImageDraw.Draw(lop)
        for j, dong in enumerate(a.cau.split("|")):
            dong_chu(dl, 1235 + j * 104 + 30 * (1 - e), dong.strip(), F("ExtraBold", 66), e)
        if e < 1:
            lop.putalpha(lop.getchannel("A").point(lambda v: int(v * e)))
        im.paste(lop, (0, 0), lop)
    # con trỏ
    if 0.45 <= t < T_BAM + 0.45:
        p = ease((t - 0.45) / 0.5)
        x, y = 930 + (600 - 930) * p, 1500 + (1110 - 1500) * p
        if T_BAM <= t < T_BAM + 0.1:
            x, y = x + 4, y + 6
        con_tro(d, x, y)
    # nhân vật nói câu kết
    than = lay(TT).copy()
    tg = t - VAO
    ma = next((c["value"] for c in moc if c["start"] <= tg < c["end"]), "X")
    for dang in MAP[ma]:
        kk = f"{TT}-mieng-{dang}"
        if kk in vung:
            x0, y0, _, _ = vung[kk]; than.alpha_composite(lay(kk), (x0, y0)); break
    kk = f"{TT}-mat-nham"
    if kk in vung and CHOP <= t < CHOP + 0.1:
        x0, y0, _, _ = vung[kk]; than.alpha_composite(lay(kk), (x0, y0))
    vao_nv = back(t / 0.35)
    s = s_nv * (0.96 + 0.04 * vao_nv)
    nv = than.resize((int(1024 * s), int(1024 * s)), Image.LANCZOS)
    nv = nv.rotate(0.8 * math.sin(2 * math.pi * t / 1.9), resample=Image.BICUBIC, center=(nv.width / 2, nv.height))
    nhun = 6 * math.sin(2 * math.pi * t / 1.3) + 260 * (1 - ease(t / 0.35))
    im.paste(nv, (int(a.nx - neo_x * s), int(H - nv.height + 4 + nhun)), nv)
    im.save(tmp / f"{i:05d}.png")

# ---------- tiếng: giọng + tiếng bấm ----------
click = next((p for p in [K / "scripts/../assets/sfx/click.mp3", FD.parent / "sfx/click.mp3"] if p.exists()), None)
if click is None:
    pr = tmp / "p2"; subprocess.run(["bash", str(K / "scripts/tai-san.sh"), str(pr)], capture_output=True)
    click = pr / "assets/sfx/click.mp3" if (pr / "assets/sfx/click.mp3").exists() else None
vao = ["-i", str(wav)] + (["-i", str(click)] if click else [])
loc = f"[1:a]adelay={int(VAO * 1000)}|{int(VAO * 1000)},apad[g]"
if click:
    loc += f";[2:a]volume=0.55,adelay={int(T_BAM * 1000)}|{int(T_BAM * 1000)},apad[c];[g][c]amix=inputs=2:normalize=0[m]"
else:
    loc += ";[g]anull[m]"
loc += f";[m]atrim=0:{D},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]"
Path(a.ra).expanduser().parent.mkdir(parents=True, exist_ok=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(tmp / "%05d.png")] + vao +
               ["-filter_complex", loc, "-map", "0:v", "-map", "[a]", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-ac", "2", "-t", str(D), "-movflags", "+faststart", str(Path(a.ra).expanduser())], check=True)
shutil.rmtree(tmp, ignore_errors=True)
print(f"ghi {a.ra} · {D} s (giọng {GD:.2f} s) · tư thế {TT} · avatar {a.avatar}")

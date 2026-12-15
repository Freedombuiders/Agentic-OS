# Dựng reel "visual codes": mock màn hình chat tối + 4 ảnh đã duyệt.
# Điểm cắt lấy đúng số khung của reel Cindie (30 fps), xem references/nhip.md.
# Xuất khung RGB thô ra stdout để ffmpeg mã hoá (dùng qua dung.sh).
#   render.py <thư mục ảnh>            → khung thô ra stdout
#   render.py <thư mục ảnh> --still 0 50 → lưu still_000.png, still_050.png
# Thư mục ảnh: 00-anh-goc.png + 4 ảnh kết quả + cau-hinh.json {"codes": [{"code": "/droneview", "file": "droneview.png"}, ...]}
import sys, math, json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
ROOT = sys.argv[1]  # thư mục ảnh của dự án (xem dòng đầu)
FONT = "/System/Library/Fonts/SFNS.ttf"

def font(size):
    return ImageFont.truetype(FONT, size)

F_INPUT, F_KEY, F_SUG, F_PILL, F_POP = font(46), font(50), font(38), font(44), font(70)

BG = (0, 0, 0)
CARD = (22, 22, 24)
CARD_EDGE = (44, 44, 48)
KB_BG = (28, 28, 30)
KEY = (70, 70, 74)
KEY_DARK = (48, 48, 52)
WHITE = (240, 240, 240)
GREY = (150, 150, 155)
BLUE = (10, 132, 255)
CYAN = (0, 200, 230)
PILL = (16, 48, 104)

# (code, file, khung bắt đầu, khung bấm gửi, khung ảnh hiện trong chat, khung toàn màn hình, khung kết thúc)
# Khung (bắt đầu, bấm gửi, ảnh hiện trong chat, toàn màn hình, kết thúc) của 4 vòng, đo trên reel Cindie.
FRAMES = [(0, 23, 28, 50, 69), (69, 84, 89, 122, 153), (153, 179, 185, 216, 241), (241, 262, 268, 285, 308)]
TOTAL = 308
CFG = json.load(open(os.path.join(ROOT, "cau-hinh.json")))
if len(CFG["codes"]) != 4:
    sys.exit("cau-hinh.json phải có đúng 4 lệnh")
ROUNDS = [(c["code"], c["file"], *fr) for c, fr in zip(CFG["codes"], FRAMES)]

def rounded(img, r):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, img.size[0] - 1, img.size[1] - 1], r, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.paste(img.convert("RGB"), (0, 0), m)
    return out

def load(name):
    return Image.open(f"{ROOT}/{name}").convert("RGB")

orig = load("00-anh-goc.png")
# Thumbnail vuông của ảnh gốc: lấy phần trên (đầu, mặt, vai) để nhận ra người.
ow, oh = orig.size
thumb_src = orig.crop((0, int(oh * 0.02), ow, int(oh * 0.02) + ow))
def thumb(size, r):
    return rounded(thumb_src.resize((size, size), Image.LANCZOS), r)
THUMB_C = thumb(320, 40)
THUMB_U = thumb(330, 44)

results = {}
for code, f, *_ in ROUNDS:
    im = load(f)
    # Toàn màn hình: fit giữ nguyên tỉ lệ; ảnh 9:16 nên vừa khít, phần dư (nếu có) dùng nền blur.
    s = min(W / im.width, H / im.height)
    fw, fh = round(im.width * s), round(im.height * s)
    full = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(40))
    full.paste(im.resize((fw, fh), Image.LANCZOS), ((W - fw) // 2, (H - fh) // 2))
    cw = 700
    ch = round(cw * im.height / im.width)
    card = rounded(im.resize((cw, ch), Image.LANCZOS), 44)
    results[code] = dict(full=full, card=card, fit=(fw, fh, s))

# ---------- vẽ các thành phần ----------
def icon_menu(d, cx, cy):
    d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(18, 18, 20), outline=(50, 50, 54), width=2)
    d.line([cx - 20, cy - 8, cx + 20, cy - 8], fill=WHITE, width=5)
    d.line([cx - 20, cy + 9, cx + 8, cy + 9], fill=WHITE, width=5)

def icon_circle(d, cx, cy):
    d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=(18, 18, 20), outline=(50, 50, 54), width=2)
    d.rounded_rectangle([cx - 20, cy - 18, cx + 20, cy + 12], 10, outline=WHITE, width=4)
    d.polygon([(cx - 8, cy + 10), (cx - 14, cy + 22), (cx + 2, cy + 10)], fill=WHITE)

def top_bar_new(d):
    icon_menu(d, 100, 100)
    icon_circle(d, 980, 100)

def top_bar_chat(img, d):
    icon_menu(d, 100, 90)
    d.rounded_rectangle([830, 44, 1040, 136], 46, fill=(30, 30, 33))
    # bút soạn mới
    d.rounded_rectangle([868, 70, 906, 108], 8, outline=WHITE, width=4)
    d.line([892, 92, 916, 64], fill=WHITE, width=5)
    for i in range(3):
        x = 975 + i * 20
        d.ellipse([x - 5, 85, x + 5, 95], fill=WHITE)

def mic(d, cx, cy, col=WHITE):
    d.rounded_rectangle([cx - 10, cy - 24, cx + 10, cy + 8], 10, outline=col, width=4)
    d.arc([cx - 18, cy - 12, cx + 18, cy + 18], 0, 180, fill=col, width=4)
    d.line([cx, cy + 18, cx, cy + 26], fill=col, width=4)

def plus(d, cx, cy):
    d.line([cx - 18, cy, cx + 18, cy], fill=WHITE, width=4)
    d.line([cx, cy - 18, cx, cy + 18], fill=WHITE, width=4)

def send_btn(d, cx, cy, stop=False):
    d.ellipse([cx - 42, cy - 42, cx + 42, cy + 42], fill=CYAN if stop else BLUE)
    if stop:
        d.rounded_rectangle([cx - 13, cy - 13, cx + 13, cy + 13], 4, fill=WHITE)
    else:
        d.line([cx, cy + 20, cx, cy - 18], fill=WHITE, width=6)
        d.line([cx - 16, cy - 2, cx, cy - 19], fill=WHITE, width=6)
        d.line([cx + 16, cy - 2, cx, cy - 19], fill=WHITE, width=6)

ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
KB_TOP = 1330

def key_rects():
    rects = {}
    kw, kh, gap = 92, 118, 14
    y0 = KB_TOP + 110
    for r, row in enumerate(ROWS):
        n = len(row)
        x0 = (W - (n * kw + (n - 1) * gap)) // 2
        y = y0 + r * (kh + 28)
        for i, ch in enumerate(row):
            x = x0 + i * (kw + gap)
            rects[ch] = (x, y, x + kw, y + kh)
    return rects, kw, kh

KEYS, KW, KH = key_rects()

def keyboard(img, d, word, pressed, dy=0):
    d.rounded_rectangle([0, KB_TOP + dy, W, H + 60 + dy], 50, fill=KB_BG)
    sug = f"“{word.lstrip('/')}”" if word.strip("/") else ""
    d.text((60, KB_TOP + 40 + dy), sug, font=F_SUG, fill=GREY)
    d.line([360, KB_TOP + 30 + dy, 360, KB_TOP + 80 + dy], fill=(60, 60, 64), width=2)
    d.line([720, KB_TOP + 30 + dy, 720, KB_TOP + 80 + dy], fill=(60, 60, 64), width=2)
    for ch, (x0, y0, x1, y1) in KEYS.items():
        y0 += dy; y1 += dy
        d.rounded_rectangle([x0, y0, x1, y1], 18, fill=KEY)
        d.text(((x0 + x1) / 2, (y0 + y1) / 2 - 4), ch, font=F_KEY, fill=WHITE, anchor="mm")
    zy0, zy1 = KEYS["z"][1] + dy, KEYS["z"][3] + dy
    d.rounded_rectangle([26, zy0, 150, zy1], 18, fill=KEY_DARK)  # shift
    d.polygon([(88, zy0 + 32), (60, zy0 + 64), (76, zy0 + 64), (76, zy0 + 86), (100, zy0 + 86), (100, zy0 + 64), (116, zy0 + 64)], outline=WHITE, width=4)
    d.rounded_rectangle([W - 150, zy0, W - 26, zy1], 18, fill=KEY_DARK)  # xoá
    bx = W - 88
    d.polygon([(bx - 38, zy0 + 59), (bx - 18, zy0 + 37), (bx + 32, zy0 + 37), (bx + 32, zy0 + 81), (bx - 18, zy0 + 81)], outline=WHITE, width=4)
    by0 = zy1 + 28
    d.rounded_rectangle([26, by0, 230, by0 + KH], 18, fill=KEY_DARK)
    d.text((128, by0 + KH / 2 - 4), "123", font=F_SUG, fill=WHITE, anchor="mm")
    d.rounded_rectangle([248, by0, W - 248, by0 + KH], 18, fill=KEY)
    d.rounded_rectangle([W - 230, by0, W - 26, by0 + KH], 18, fill=KEY_DARK)
    rx = W - 128; ry = by0 + KH / 2
    d.line([rx + 30, ry - 22, rx + 30, ry + 6, rx - 28, ry + 6], fill=WHITE, width=5, joint="curve")
    d.line([rx - 28, ry + 6, rx - 12, ry - 8], fill=WHITE, width=5)
    d.line([rx - 28, ry + 6, rx - 12, ry + 20], fill=WHITE, width=5)
    if pressed and pressed in KEYS:
        x0, y0, x1, y1 = KEYS[pressed]
        y0 += dy; y1 += dy
        cx = (x0 + x1) / 2
        d.rounded_rectangle([cx - 66, y0 - 150, cx + 66, y1], 26, fill=(96, 96, 100))
        d.text((cx, y0 - 70), pressed, font=F_POP, fill=WHITE, anchor="mm")

COMP = (36, 800, W - 36, 1290)

def composer(img, d, text, cursor, stop=False, with_thumb=True, dy=0):
    x0, y0, x1, y1 = COMP
    d.rounded_rectangle([x0, y0 + dy, x1, y1 + dy], 56, fill=CARD, outline=CARD_EDGE, width=2)
    if with_thumb:
        img.paste(THUMB_C, (x0 + 22, y0 + 20 + dy), THUMB_C)
        tx, ty = x0 + 22 + 320 - 36, y0 + 20 + 36 + dy
        d.ellipse([tx - 22, ty - 22, tx + 22, ty + 22], fill=(40, 40, 42))
        d.line([tx - 9, ty - 9, tx + 9, ty + 9], fill=WHITE, width=4)
        d.line([tx - 9, ty + 9, tx + 9, ty - 9], fill=WHITE, width=4)
    ry = y1 - 66 + dy
    plus(d, x0 + 64, ry)
    d.text((x0 + 120, ry), text, font=F_INPUT, fill=WHITE, anchor="lm")
    if cursor:
        cx = x0 + 120 + d.textlength(text, font=F_INPUT) + 4
        d.rectangle([cx, ry - 30, cx + 4, ry + 30], fill=BLUE)
    mic(d, x1 - 190, ry)
    send_btn(d, x1 - 74, ry, stop)

def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3

# Vị trí bubble người dùng trong màn hình chat (đã cuộn, ảnh đính kèm hơi khuất mép trên như reel mẫu).
U_THUMB = (W - 36 - 330, -40)
U_PILL_Y = 330

def pill(d, text, right, y, scale=1.0):
    f = F_PILL if scale == 1.0 else font(max(10, int(44 * scale)))
    tw = d.textlength(text, font=f)
    ph = 100 * scale
    d.rounded_rectangle([right - tw - 64 * scale, y, right, y + ph], ph / 2, fill=PILL)
    d.text((right - 32 * scale - tw / 2, y + ph / 2), text, font=f, fill=WHITE, anchor="mm")

def halftone(card, k, n):
    # Hiệu ứng ảnh vừa sinh: lộ dần qua lưới chấm rồi rõ hẳn (k/n).
    if k >= n:
        return card
    a = np.array(card)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    step = 22
    dx = (xx % step) - step / 2
    dyy = (yy % step) - step / 2
    r = step * (0.42 + 0.4 * k / n)
    m = (dx * dx + dyy * dyy) <= r * r
    a = a.copy()
    alpha = a[..., 3].astype(np.float32)
    a[..., 3] = (alpha * m).astype(np.uint8)
    return Image.fromarray(a)

def chat_screen(code, k):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    img.paste(THUMB_U, U_THUMB, THUMB_U)
    pill(d, code, W - 36, U_PILL_Y)
    card = halftone(results[code]["card"], k, 3)
    img.paste(card, (50, 470), card)
    top_bar_chat(img, d)
    iy = 470 + card.size[1] + 46
    if iy < H - 120:
        for i in range(4):
            cx = 76 + i * 76
            d.ellipse([cx - 14, iy - 14, cx + 14, iy + 14], outline=GREY, width=4)
    d.ellipse([W / 2 - 42, H - 120, W / 2 + 42, H - 36], fill=(26, 26, 28), outline=(60, 60, 64), width=2)
    d.line([W / 2, H - 100, W / 2, H - 58], fill=WHITE, width=5)
    d.line([W / 2 - 16, H - 74, W / 2, H - 56, W / 2 + 16, H - 74], fill=WHITE, width=5)
    return img

def typing_screen(code, fi, start, send):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    top_bar_new(d)
    n = len(code)
    dur = send - start
    p0 = math.ceil(n * 0.55)  # khung đầu đã gõ được nửa lệnh (hook đang gõ)
    t_end = start + max(2, int(dur * 0.55))
    rem = n - p0
    times = [start + round((i + 1) * (t_end - start) / rem) for i in range(rem)]
    typed = p0 + sum(1 for t in times if fi >= t)
    pressed = None
    if typed < n or True:
        last = [t for t in times if t <= fi]
        if last and fi - last[-1] < 3:
            pressed = code[typed - 1]
        elif fi - start < 2:
            pressed = code[p0 - 1]
    blink = typed < n or ((fi - t_end) // 8) % 2 == 0
    composer(img, d, code[:typed], blink)
    keyboard(img, d, code[:typed], pressed)
    return img

def send_screen(code, fi, send, appear):
    # Bấm gửi: tin nhắn bay lên góc phải trên, ô nhập trượt xuống, bàn phím rút.
    t = ease((fi - send + 1) / (appear - send))
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    top_bar_new(d)
    kb_dy = int(t * 640)
    comp_dy = int(t * 560)
    composer(img, d, "", False, stop=True, with_thumb=False, dy=comp_dy)
    keyboard(img, d, code, None, dy=kb_dy)
    sx, sy = COMP[0] + 22, COMP[1] + 20
    ex, ey = U_THUMB
    s = 1.0 + (330 / 320 - 1.0) * t
    th = thumb(int(320 * s), 40)
    x = int(sx + (ex - sx) * t)
    y = int(sy + (ey - sy) * t)
    img.paste(th, (x, y), th)
    psx, psy = COMP[0] + 120 + d.textlength(code, font=F_INPUT), COMP[3] - 116
    pex, pey = W - 36, U_PILL_Y
    pill(d, code, int(psx + (pex - psx) * t), int(psy + (pey - psy) * t), scale=0.7 + 0.3 * t)
    return img

def frame(fi):
    for code, _, start, send, appear, full, end in ROUNDS:
        if start <= fi < end:
            if fi < send:
                return typing_screen(code, fi, start, send)
            if fi < appear:
                return send_screen(code, fi, send, appear)
            if fi < full:
                return chat_screen(code, fi - appear)
            return results[code]["full"]
    raise ValueError(fi)

if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[2] == "--fit":
        for c, r in results.items():
            print(c, r["fit"])
        sys.exit()
    if len(sys.argv) > 2 and sys.argv[2] == "--still":
        for f in sys.argv[3:]:
            frame(int(f)).save(f"still_{int(f):03d}.png")
        sys.exit()
    out = sys.stdout.buffer
    for fi in range(TOTAL):
        out.write(frame(fi).tobytes())

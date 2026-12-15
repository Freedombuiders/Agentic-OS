"""Giọng gốc (làm sạch nhẹ) + nhạc nền nhịp nhanh + SFX tổng hợp bằng code → mix.wav"""
import json, math, re, unicodedata, subprocess
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, lfilter

W = Path(__file__).parent; SR = 48000
T = json.loads((W / "timing.json").read_text()); L = T["lines"]; TOTAL = T["total"]
s = lambda i: L[i]["s"]
def norm(x): return re.sub(r"[^\w]", "", unicodedata.normalize("NFC", x.lower()))
def kw(i, word, nth=0):
    c = 0
    for w in L[i]["words"]:
        if norm(w["w"]) == norm(word) or norm(w["w"]).startswith(norm(word)):
            if c == nth: return w["s"]
            c += 1
    return s(i)
rng = np.random.default_rng(7); N = int((TOTAL + 0.5) * SR)
tt = lambda d: np.arange(int(d * SR)) / SR
def bp(x, a, b): return sosfilt(butter(2, [a, b], "band", fs=SR, output="sos"), x)
def lp(x, f): return sosfilt(butter(2, f, "low", fs=SR, output="sos"), x)
def hp(x, f): return sosfilt(butter(2, f, "high", fs=SR, output="sos"), x)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def put(buf, x, t, g=1.0, pan=0.0):
    k = int(t * SR); x = x[-k:] if k < 0 else x; k = max(k, 0); n = min(len(x), len(buf) - k)
    if n <= 0: return
    l, r = math.cos((pan + 1) * math.pi / 4), math.sin((pan + 1) * math.pi / 4)
    buf[k:k + n, 0] += x[:n] * g * l * 1.414; buf[k:k + n, 1] += x[:n] * g * r * 1.414
ir_t = tt(1.8); IR = rng.standard_normal((len(ir_t), 2)) * np.exp(-ir_t / 0.35)[:, None]; IR /= np.abs(IR).sum(0).max() / 5
def verb(x, wet):
    return x * (1 - wet) + np.stack([fftconvolve(x[:, c], IR[:, c])[:len(x)] for c in range(2)], 1) * wet

# ═══ GIỌNG: lọc ù + giảm ồn nhẹ + nén ═══
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(W / "voice-raw.wav"), "-af",
    "highpass=f=80,afftdn=nr=10:nf=-50,acompressor=threshold=-24dB:ratio=3:attack=8:release=120:makeup=6dB,equalizer=f=3500:t=q:w=1.2:g=2",
    "-ar", str(SR), "-ac", "1", str(W / "voice.wav")], check=True)
voice, _ = sf.read(W / "voice.wav"); voice = np.pad(voice, (0, max(0, N - len(voice))))[:N]
voice = voice / np.abs(voice).max() * 0.85

# ═══ NHẠC 108 BPM ═══
BPM = 108; BEAT = 60 / BPM; BAR = 4 * BEAT
CH = [[45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [48, 55, 60, 64, 67], [43, 55, 59, 62, 67]]  # Am7 F C G
mus = np.zeros((N, 2))
# đoạn có trống: mặc định cả bài; muốn ngắt trống cho khoảnh khắc lặng thì ghi du-an.json → "nhac_trong": [[đầu, cuối], …]
FULL = [tuple(x) for x in json.loads((W / "du-an.json").read_text()).get("nhac_trong", [[0, TOTAL]])] if (W / "du-an.json").exists() else [(0, TOTAL)]
def drum_on(t): return any(a <= t < b for a, b in FULL) and t > 0.6
for b in range(int(TOTAL / BAR) + 2):
    t0 = b * BAR; ch = CH[b % 4]
    x = tt(BAR + 1.0); env = np.minimum(1, x / 0.4) * np.clip((BAR + 1.0 - x) / 1.0, 0, 1)
    pad = sum(np.sin(2 * np.pi * mtof(m) * 2 ** (d / 1200) * x) for m in ch[1:] for d in (-7, 7)) / 10
    put(mus, lp(pad * env, 1800), t0, 0.35)
    for k in range(8):  # bass nảy 8 phách
        t = t0 + k * BEAT / 2
        if t > TOTAL - 1: continue
        xb = tt(0.25); bass = np.sin(2 * np.pi * mtof(ch[0] - 12) * xb) * np.exp(-xb / 0.12)
        put(mus, bass, t, 0.35 if k % 2 == 0 else 0.2)
    for k in range(16):  # pluck 16 nốt
        t = t0 + k * BEAT / 4
        if t > TOTAL - 1 or k % 3 == 2: continue
        m = ch[1 + (k * 3) % 4] + 12; x = tt(0.4); f = mtof(m)
        pl = (np.sin(2 * np.pi * f * x) + .3 * np.sin(4 * np.pi * f * x)) * np.exp(-x / .12)
        put(mus, pl, t, 0.07, [-.5, .5][k % 2])
    for k in range(4):
        t = t0 + k * BEAT
        if not drum_on(t): continue
        x = tt(0.3); kick = np.sin(2 * np.pi * np.cumsum(48 + 90 * np.exp(-x / .025)) / SR) * np.exp(-x / .1)
        put(mus, kick, t, 0.55)
        if k % 2 == 1:
            sn = bp(rng.standard_normal(int(.2 * SR)), 900, 6000) * np.exp(-tt(.2) / .05); put(mus, sn, t, 0.18)
        for h in (0.5,):
            hh = hp(rng.standard_normal(int(.05 * SR)), 7000) * np.exp(-tt(.05) / .012); put(mus, hh, t + h * BEAT, 0.07, .3)
mus = verb(mus, 0.25)
mus[int((TOTAL - 1.5) * SR):] *= np.linspace(1, 0, len(mus) - int((TOTAL - 1.5) * SR))[:, None]

fx = np.zeros((N, 2))
def whoosh(d=0.5, lo=300, hi=4000):
    x = tt(d); n = rng.standard_normal(len(x) + 600); out = np.zeros(len(x))
    for i in range(0, len(x), 256):
        c = lo * (hi / lo) ** (i / len(x)); out[i:i + 256] = bp(n[i:i + 856], c * .7, min(c * 1.4, 20000))[:len(out[i:i + 256])]
    return out * np.sin(np.pi * x / d) ** 2
def pop(f=800):
    x = tt(.12); return np.sin(2 * np.pi * np.cumsum(f * (1 + .6 * np.exp(-x / .01))) / SR) * np.exp(-x / .03)
def click():
    x = tt(.03); return (hp(rng.standard_normal(len(x)), 2500) * .5 + np.sin(2 * np.pi * 2200 * x)) * np.exp(-x / .004)
def key():
    x = tt(.05); return bp(rng.standard_normal(len(x)), 1500, 6000) * np.exp(-x / .008)
def chime(f=880, d=1.4):
    x = tt(d); return sum(a * np.sin(2 * np.pi * f * r * x) * np.exp(-x / (d * dd)) for r, a, dd in ((1, 1, .45), (2, .4, .25), (3.01, .2, .15)))
def impact():
    x = tt(1.2); return np.sin(2 * np.pi * np.cumsum(40 + 70 * np.exp(-x / .07)) / SR) * np.exp(-x / .35) + lp(rng.standard_normal(len(x)), 1000) * np.exp(-x / .1) * .5
def stamp():
    x = tt(.4); return lp(rng.standard_normal(len(x)), 1800) * np.exp(-x / .05) + np.sin(2 * np.pi * 90 * x) * np.exp(-x / .08)
def buzz():
    x = tt(.45); return np.sign(np.sin(2 * np.pi * 140 * x)) * .4 * np.exp(-x / .2) * lp(np.ones(len(x)), 900)
def tick():
    x = tt(.04); return np.sin(2 * np.pi * 3000 * x) * np.exp(-x / .006)
def riser(d=1.2):
    x = tt(d); return np.sin(2 * np.pi * np.cumsum(200 * 4 ** (x / d)) / SR) * (x / d) ** 2 * .5

# ═══ SFX LÒ RÈN: kim loại thật (partial không điều hoà), ít cue, mỗi cue gắn một chuyển động ═══
fx = np.zeros((N, 2))
def anvil(f0=420, d=1.6, bright=1.0):
    # đe/búa: các partial lệch điều hoà của thanh kim loại, partial cao tắt nhanh hơn
    x = tt(d); out = np.zeros(len(x))
    for r, a, dc in ((1, 1, .9), (2.32, .7, .45), (4.25, .45 * bright, .22), (6.63, .3 * bright, .12), (9.38, .18 * bright, .07)):
        f = f0 * r
        if f > 18000: continue
        out += a * (np.sin(2 * np.pi * f * x) + .5 * np.sin(2 * np.pi * f * 1.003 * x)) * np.exp(-x / (d * dc))
    click = hp(rng.standard_normal(len(x)), 3000) * np.exp(-x / .004) * .6
    return (out / 2.5 + click)
def thud(d=.35):
    x = tt(d); return np.sin(2 * np.pi * np.cumsum(55 + 110 * np.exp(-x / .03)) / SR) * np.exp(-x / .09) + lp(rng.standard_normal(len(x)), 900) * np.exp(-x / .03) * .5
def slam(f0=380, g=1.0):
    a = anvil(f0, 0.9, 0.8); b = thud(); n = max(len(a), len(b))
    return np.pad(a, (0, n - len(a))) * .55 + np.pad(b, (0, n - len(b))) * .9
def crackle(d=.5, dens=900):
    x = tt(d); imp = (rng.random(len(x)) < dens / SR).astype(float) * rng.uniform(.3, 1, len(x))
    return bp(imp, 2500, 12000) * np.exp(-x / (d * .45)) * 3
def sizzle(d=.8):
    x = tt(d); env = np.minimum(1, x / .03) * np.exp(-x / (d * .5))
    return bp(rng.standard_normal(len(x)), 3000, 9000) * env * .35 + crackle(d, 500) * .6
def flow(d=.7):
    x = tt(d); env = np.sin(np.pi * x / d) ** 1.5
    return bp(rng.standard_normal(len(x)), 120, 700) * env * 1.2 + crackle(d, 300) * .4
def drop(d=.55):
    # tấm thép rơi xuống: luồng gió thấp rồi chạm
    x = tt(d); w = bp(rng.standard_normal(len(x)), 200, 2200) * (x / d) ** 2 * .5
    return w
def bell(f0=520, d=3.2):
    # chuông đồng: partial hum, prime, tierce, quint, nominal...
    x = tt(d); out = np.zeros(len(x))
    for r, a, dc in ((.5, .5, 1), (1, 1, .8), (1.19, .55, .55), (1.5, .35, .4), (2, .45, .35), (2.51, .2, .22), (3.01, .15, .15)):
        out += a * np.sin(2 * np.pi * f0 * r * x) * np.exp(-x / (d * dc))
    return out * np.minimum(1, x / .004) / 2.2
def clink(f0=1900):
    return anvil(f0, .25, .6) * .6
def key():
    x = tt(.05); return bp(rng.standard_normal(len(x)), 1500, 6000) * np.exp(-x / .008)
def riser(d=1.6):
    x = tt(d); return (bp(rng.standard_normal(len(x)), 300, 3000) * .25 + np.sin(2 * np.pi * np.cumsum(90 * 3 ** (x / d)) / SR) * .3) * (x / d) ** 2
def whoosh_low(d=.45):
    return whoosh(d, 1800, 150)
S_ = .22   # tiếng chạm của hàm slam() trong template rơi sau 0,24s
def hit(t, f0=380, g=.5, pan=0): put(fx, slam(f0), t + S_, g, pan)
def spk(t, g=.25, pan=0): put(fx, crackle(.6), t, g, pan)

# ═══ Ổ TIẾNG THẬT: vai nào đã có file tự thu (scripts/nap-sfx.py) thì dùng file, chưa có thì dùng bản tổng hợp ═══
import os
_SFX_CHO = [Path(os.environ["LOREN_SFX"])] if os.environ.get("LOREN_SFX") else []
_SFX_CHO += [Path(os.environ.get("MINDMIRROR_VAULT", Path.home() / ".mindmirror-vault")) / ".claude/skills/mindmirror-video-lo-ren/assets/sfx",
             Path.home() / ".claude/skills/mindmirror-video-lo-ren/assets/sfx"]
SFX_DIR = next((d for d in _SFX_CHO if d.is_dir()), _SFX_CHO[0])
rng_sfx = np.random.default_rng(11)
def that(vai):
    fs = sorted(SFX_DIR.glob(f"{vai}-*.flac")) + sorted(SFX_DIR.glob(f"{vai}-*.wav"))
    if not fs: return None
    y, sr = sf.read(fs[int(rng_sfx.integers(len(fs)))], dtype="float64")
    if y.ndim > 1: y = y.mean(1)
    if sr != SR: y = np.interp(np.arange(0, len(y), sr / SR), np.arange(len(y)), y)
    return y
def _boc(vai, tao):
    def f(*a, **k):
        y = that(vai)
        return y if y is not None else tao(*a, **k)
    return f
DUNG_THAT = {v: bool(list(SFX_DIR.glob(f"{v}-*.*"))) for v in ("dap", "clink", "roi-thep", "xeo", "tia-lua", "rot", "go-phim", "whoosh-tay", "chuong-dong")}
print("tiếng thật:", [v for v, c in DUNG_THAT.items() if c] or "chưa có — dùng bản tổng hợp")
slam = _boc("dap", slam); clink = _boc("clink", clink); drop = _boc("roi-thep", drop)
sizzle = _boc("xeo", sizzle); crackle = _boc("tia-lua", crackle); flow = _boc("rot", flow)
key = _boc("go-phim", key); whoosh_low = _boc("whoosh-tay", whoosh_low); bell = _boc("chuong-dong", bell)

# ═══ CUE RIÊNG TỪNG VIDEO: video 4 Script 4 — BỘ POSTER (gió quét + trống bass, không búa kim loại) ═══
def sweep(t): put(fx, whoosh(.32, 3500, 400), t - .05, .32, -.3)
def boom(t, g=.5): put(fx, impact(), t + .2, g)            # chữ khổng lồ chạm (BIG kéo 0,22 s)
def thump(t, g=.55): put(fx, thud(.4), t + .2, g)
def band(t): put(fx, whoosh(.4, 500, 3200), t, .26, .4)
def tick(t, p=0): put(fx, clink(2600), t, .14, p)
import json as _j
for a, b in (_j.loads((W / "che-rut-tay.json").read_text()) if (W / "che-rut-tay.json").exists() else []): put(fx, whoosh(.3, 3500, 500), max(0, a - .15), .26, -.4)
# 0
sweep(.1); boom(0.3); thump(kw(0, "nhau") - .12); band(kw(0, "đọc") - .25)
# 1
sweep(7.35); put(fx, whoosh(.4, 400, 2500), s(1) + .05, .2, -.5); boom(kw(1, "loay") - .12); thump(kw(1, "câu") - .12); band(kw(1, "chất") - .3)
# 2
sweep(20.25); boom(kw(2, "mỗi") - .12); thump(kw(2, "cách") - .12); band(kw(2, "kinh") - .35)
for w, p in (("kinh", -.4), ("quan", 0), ("giải", .4)): tick(kw(2, w), p)
boom(kw(2, "dấu") - .12, .55)
# 3
sweep(31.55); thump(kw(3, "hãy") - .1, .45); thump(kw(3, "quảng") - .25, .45); boom(kw(3, "thiếu") - .12, .6)
# 4
sweep(37.9); boom(kw(4, "Second") - .12); thump(kw(4, "Brain") - .05); band(kw(4, "lưu") - .35)
for w, p in (("lưu", -.4), ("tổ", 0), ("sử", .4)): tick(kw(4, w), p)
thump(kw(4, "quan") - .12, .4)
# 5
sweep(49.55); boom(kw(5, "Me") - .12, .6)
for w, n in (("ai", 1), ("nét", 0), ("phong", 0)): thump(kw(5, w, n) - .1, .4)
# 6
sweep(62.45); boom(kw(6, "nhật") - .12); thump(kw(6, "AI") - .08); band(kw(6, "đi") - .4)
for w, p in (("đi", -.6), ("làm", -.3), ("gặp", 0), ("cảm", .3), ("khó", .6)): tick(kw(6, w), p)
# 7
sweep(77.85); boom(kw(7, "khách") - .12); thump(kw(7, "vượt") - .12, .6); band(kw(7, "ghi") - .25)
# 8–9 poster full
sweep(87.9); boom(kw(8, "viết") - .12); thump(kw(8, "thế") - .12)
for k in range(10): put(fx, key(), kw(8, "thế") + .35 + k * .07, .25, -.2)
put(fx, whoosh(.3, 3000, 1200), kw(9, "chung") - .15, .25); boom(kw(9, "kinh") - .12, .5)
# 10
sweep(97.7); thump(kw(10, "ChatGPT") - .12); thump(kw(10, "Claude") - .12); boom(kw(10, "đúng") - .12, .5)
# 11
sweep(104.15); boom(kw(11, "cùng") - .12); thump(kw(11, "nơi") - .2, .6); band(kw(11, "mô") - .3)
# 12
sweep(119.05); boom(kw(12, "ghi") - .12); thump(kw(12, "hiểu") - .12); band(kw(12, "dấu") - .3)
# 13
sweep(131.95); boom(kw(13, "Brain") - .12); thump(kw(13, "OS") - .05, .6); band(kw(13, "link") - .25)
# 14
sweep(140.05); boom(s(14) + .25, .6); thump(kw(14, "PROMPT") - .08, .6)
put(fx, bell(520, 3.4), kw(14, "gửi") - .05, .32)
# ═══ HẾT CUE RIÊNG ═══
fx = verb(fx, 0.18)
# ═══ TRỘN: nhạc tự hạ khi có giọng ═══
env = (np.abs(voice) > 0.03).astype(float); r_ = math.exp(-1 / (0.45 * SR))
envf = lfilter([1 - r_], [1, -r_], env); duck = 1 - 0.7 * np.clip(envf * 1.8, 0, 1)
mus *= duck[:, None]; mus = mus / np.abs(mus).max() * 0.5; fx = fx / np.abs(fx).max() * 0.6
mix = voice[:, None] * 1.0 + mus * 0.28 + fx * 0.55
mix = mix[:int(TOTAL * SR)]; mix /= max(1.0, np.abs(mix).max() / 0.98)
sf.write(W / "mix.wav", mix, SR); print("ok")

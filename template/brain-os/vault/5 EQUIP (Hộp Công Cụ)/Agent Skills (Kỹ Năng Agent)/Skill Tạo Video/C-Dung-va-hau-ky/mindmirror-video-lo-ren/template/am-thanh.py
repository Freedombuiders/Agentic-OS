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

# ═══ CUE RIÊNG TỪNG VIDEO: mỗi chuyển động trong template.html một cue, cùng mốc kw() ═══
# HOOK
hit(0.2, 360, .45, -.4); spk(.44, .18, -.4)
hit(kw(0, "đâu") - .08, 300, .6, .4); spk(kw(0, "đâu") + .16, .25, .4)
# GIỚI THIỆU
put(fx, whoosh(.4, 400, 2500), s(1) + .02, .2, -.5)
hit(kw(1, "phổ") - .2, 260, .7, .5); spk(kw(1, "phổ") + .04, .3, .5)
# TRÁM 1
put(fx, whoosh_low(.45), 10.0, .5); put(fx, thud(.5), 10.36, .5)
put(fx, sizzle(1.0), 10.5, .18, .5)
hit(s(2) + .3, 420, .4, -.4); hit(kw(2, "ngày") - .1, 460, .4, .4)
for i in range(4): put(fx, clink(1700 + i * 260), kw(2, "rải") + .2 + i * .12, .2, [-.6, .6][i % 2])
hit(kw(2, "thời") - .3, 300, .55); put(fx, sizzle(.9), kw(2, "thời") - .06, .3)
put(fx, whoosh(.4, 3000, 400), 17.2, .3)
# SECOND BRAIN
put(fx, drop(.5), 17.25, .4); put(fx, thud(.45), 17.73, .7)
for w, f in (("lưu", 420), ("tổ", 400)): hit(kw(3, w) - .1, f, .4)
hit(kw(3, "truy") - .1, 340, .6); put(fx, sizzle(.8), kw(3, "truy") + .14, .3, .3)
put(fx, clink(2200), kw(3, "ngay") - .15 + S_, .3, .5)
# TRÁM 2
put(fx, whoosh_low(.45), 25.4, .5); put(fx, thud(.5), 25.78, .5)
hit(kw(4, "YouTube") - .25, 440, .4, -.5)
put(fx, flow(.7), kw(4, "phân") - .3, .5, -.2); hit(kw(4, "phân") + .2, 400, .4)
put(fx, flow(.7), kw(4, "lưu") - .2, .5, .2)
hit(kw(4, "Second") - .25, 320, .55, .5); put(fx, bell(660, 1.6), kw(4, "Second") + .05, .12, .5)
hit(32.5, 340, .45, -.5); put(fx, flow(.7), kw(5, "đọc") - .2, .5)
hit(kw(5, "đỡ") - .15, 300, .5); put(fx, sizzle(.7), kw(5, "đỡ") + .1, .25)
for w, f, p in (("mục", 420, -.3), ("công", 380, 0), ("cách", 340, .3)): hit(kw(6, w) - .15, f, .45, p)
put(fx, riser(2.6), kw(7, "bối") - .4, .35); put(fx, sizzle(1.2), kw(7, "sát") - .05, .3)
put(fx, whoosh(.4, 3000, 400), 44.6, .3)
# CHƯA ĐỦ
put(fx, drop(.5), 44.75, .4); put(fx, thud(.45), 45.2, .7)
put(fx, impact(), kw(8, "chưa") - .15 + S_, .6); hit(kw(8, "chưa") - .15, 240, .7); spk(kw(8, "chưa") + .09, .35)
for w, f in (("hiểu", 520), ("kiểm", 480)): hit(kw(8, w) - .12, f, .3)
hit(kw(8, "áp") - .12, 380, .45); put(fx, sizzle(.7), kw(8, "áp") + .12, .25, .3)
# WORKSHOP
put(fx, drop(.5), 49.45, .4); put(fx, thud(.45), 49.9, .7)
hit(kw(9, "Brain") - .2, 300, .55)
hit(kw(9, "2") - .12, 440, .4, -.3); hit(kw(9, "miễn") - .12, 340, .5, .3); spk(kw(9, "miễn") + .12, .25, .3)
put(fx, flow(1.8), kw(9, "con") - .2, .35); put(fx, clink(2600), kw(9, "con") + 1.6, .3)
# KÊU GỌI
put(fx, whoosh(.5, 2500, 300), 58.4, .3, -.5)
for k in range(12): put(fx, key(), kw(10, "comment") + .1 + k * .075, .35, -.2)
hit(kw(10, "comment") + .3, 360, .45, .5); spk(kw(10, "comment") + .54, .2, .5)
put(fx, clink(2000), kw(11, "đăng") - .1, .3, -.4)
hit(kw(11, "miễn") - .3, 280, .5, .4); put(fx, bell(520, 3.6), kw(11, "miễn") - .05, .35)
import json as _j
for a, b in (_j.loads((W / "che-rut-tay.json").read_text()) if (W / "che-rut-tay.json").exists() else []): put(fx, whoosh_low(.3), max(0, a - .15), .3, -.4)
# ═══ HẾT CUE RIÊNG ═══
fx = verb(fx, 0.18)
# ═══ TRỘN: nhạc tự hạ khi có giọng ═══
env = (np.abs(voice) > 0.03).astype(float); r_ = math.exp(-1 / (0.45 * SR))
envf = lfilter([1 - r_], [1, -r_], env); duck = 1 - 0.7 * np.clip(envf * 1.8, 0, 1)
mus *= duck[:, None]; mus = mus / np.abs(mus).max() * 0.5; fx = fx / np.abs(fx).max() * 0.6
mix = voice[:, None] * 1.0 + mus * 0.28 + fx * 0.55
mix = mix[:int(TOTAL * SR)]; mix /= max(1.0, np.abs(mix).max() / 0.98)
sf.write(W / "mix.wav", mix, SR); print("ok")

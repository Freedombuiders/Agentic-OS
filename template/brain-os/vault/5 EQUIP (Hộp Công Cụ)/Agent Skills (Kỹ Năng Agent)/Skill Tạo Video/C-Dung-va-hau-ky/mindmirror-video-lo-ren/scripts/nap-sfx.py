"""Nạp tiếng tự thu vào skill: mỗi file thô <vai>.m4a/.wav (nhiều lần thu, cách nhau ≥1 giây im lặng)
→ tách từng lần, cắt im lặng, lọc ù, chuẩn đỉnh −1 dBFS → assets/sfx/<vai>-NN.flac
Chạy: uv run -q --with numpy --with scipy --with soundfile python -I <skill>/scripts/nap-sfx.py <thư-mục-file-thô> [--out <thư-mục>]
Tên file thô phải đúng tên vai trong bảng VAI (vd. dap.m4a, chuong-dong.m4a)."""
import subprocess, sys, tempfile
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

VAI = {"dap", "de", "clink", "roi-thep", "keo-thep", "xeo", "tia-lua", "giot", "rot", "go-phim",
       "bung-tay", "lat-so", "whoosh-tay", "chuong-dong", "mo", "ting-ly"}
SR = 48000
args = sys.argv[1:]
if not args: sys.exit(__doc__)
src = Path(args[0]).expanduser()
out = Path(args[args.index("--out") + 1]).expanduser() if "--out" in args else Path(__file__).resolve().parent.parent / "assets" / "sfx"
out.mkdir(parents=True, exist_ok=True)
hp = butter(2, 40, "high", fs=SR, output="sos")

def doc(f):
    # ffmpeg đọc mọi định dạng iPhone (m4a, caf, mov) → mono 48k float
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-ac", "1", "-ar", str(SR), "-c:a", "pcm_f32le", t.name], check=True)
        x, _ = sf.read(t.name, dtype="float32")
    return x

def tach(x):
    # đường bao năng lượng 10 ms; một lần thu = vùng vượt ngưỡng, gộp khe hở < 0,25 s
    hop = SR // 100; n = len(x) // hop
    env = np.sqrt(np.mean(x[:n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    nen = np.percentile(env, 20); thr = max(nen * 6, env.max() * 0.04)
    on = env > thr; doan = []; i = 0
    while i < n:
        if on[i]:
            j = i
            while j < n and (on[j] or on[j:j + 25].any()): j += 1
            doan.append((max(0, i - 1) * hop, min(len(x), (j + 8) * hop))); i = j
        else: i += 1
    return [(a, b) for a, b in doan if 0.03 <= (b - a) / SR <= 6]

tong = 0
for f in sorted(src.iterdir()):
    vai = f.stem.lower()
    if f.suffix.lower() not in (".m4a", ".wav", ".caf", ".mp3", ".aif", ".aiff", ".mov", ".flac"): continue
    if vai not in VAI:
        print(f"  ⚠ bỏ qua {f.name}: tên không thuộc bảng vai {sorted(VAI)}"); continue
    x = doc(f)
    if np.abs(x).max() >= 0.999: print(f"  ⚠ {f.name} có đoạn bị vỡ tiếng (clip) — nên thu lại nhỏ hơn")
    for old in out.glob(f"{vai}-*.flac"): old.unlink()
    lan = tach(x)
    for k, (a, b) in enumerate(lan, 1):
        y = sosfilt(hp, x[a:b]); fo = min(len(y), int(0.03 * SR))
        y[-fo:] *= np.linspace(1, 0, fo); y[:48] *= np.linspace(0, 1, 48)
        y = y / (np.abs(y).max() + 1e-9) * 0.891   # −1 dBFS
        sf.write(out / f"{vai}-{k:02d}.flac", y, SR, subtype="PCM_24")
    tong += len(lan)
    print(f"  {vai:12s} {len(lan):2d} lần thu  ({', '.join(f'{(b-a)/SR:.2f}s' for a, b in lan[:8])}{'…' if len(lan) > 8 else ''})")
print(f"ok: {tong} tiếng → {out}")

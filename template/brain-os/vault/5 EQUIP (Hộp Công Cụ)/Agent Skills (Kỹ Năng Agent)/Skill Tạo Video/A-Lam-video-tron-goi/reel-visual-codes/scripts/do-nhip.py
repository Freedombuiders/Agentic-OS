# Đo tempo một file nhạc/video bằng tự tương quan spectral flux, và lưu đường flux để khop-nhac.py dùng.
#   uv run --with numpy python do-nhip.py <file.mp4|.m4a|.mp3> …   → in BPM, lưu <file>.flux.npy
# BPM có thể ra gấp đôi hoặc một nửa (172 ≈ 86). Runaway (Kanye, nhạc reel Cindie) đo ra ~87,6 BPM; Devil · Neko Fuzz (đăng 30/11) ~82 BPM.
import subprocess, sys
import numpy as np

SR, HOP, N = 22050, 256, 1024

def flux(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    fr = np.lib.stride_tricks.sliding_window_view(x, N)[::HOP] * np.hanning(N)
    S = np.log1p(np.abs(np.fft.rfft(fr, axis=1)))
    f = np.r_[0, np.maximum(0, np.diff(S, axis=0)).sum(1)]
    return np.arange(len(f)) * HOP / SR, f - np.convolve(f, np.ones(43) / 43, "same")

for p in sys.argv[1:]:
    t, f = flux(p)
    ac = np.correlate(f, f, "full")[len(f) - 1:]
    lags = np.arange(len(ac)) * HOP / SR
    m = (lags > 0.25) & (lags < 1.0)
    best = lags[m][np.argmax(ac[m])]
    print(f"{60 / best:6.1f} BPM  (chu kỳ {best:.3f} s)  {p}")
    np.save(p + ".flux.npy", np.vstack([t, f]))

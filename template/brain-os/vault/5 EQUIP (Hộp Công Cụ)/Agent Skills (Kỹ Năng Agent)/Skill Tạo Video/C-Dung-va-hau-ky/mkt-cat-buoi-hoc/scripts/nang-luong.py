#!/usr/bin/env python3
"""Điểm tiếng nhỏ nhất quanh một mốc giờ gốc (giữa hai chữ) — để cắt câu không cụt chữ.
Dùng: nang-luong.py <project> <giây> [<giây> …] [--xa 0.15]   → mốc đã bám + mức dB.
Làm module: import rồi đặt `nl.P = Path(project)` trước khi gọi env()/bam().
"""
import sys, wave
import numpy as np
from pathlib import Path

P = None


def env(t0, t1, hop=0.01):
    w = wave.open(str(P / "nguon/audio16k.wav"))
    sr = w.getframerate()
    w.setpos(int(max(t0, 0) * sr))
    x = np.frombuffer(w.readframes(int((t1 - t0) * sr)), dtype=np.int16).astype(float) / 32768
    n = int(hop * sr)
    k = len(x) // n
    r = np.sqrt((x[: k * n].reshape(k, n) ** 2).mean(1) + 1e-12)
    return 20 * np.log10(r), hop


def bam(t, xa=0.15):
    db, hop = env(t - xa - 0.05, t + xa + 0.05)
    m = np.convolve(db, np.ones(3) / 3, mode="same")
    i = int(np.argmin(m[2:-2])) + 2
    return round(t - xa - 0.05 + i * hop + hop / 2, 3), round(float(m[i]), 1)


if __name__ == "__main__":
    P = Path(sys.argv[1]).expanduser().resolve()
    a = sys.argv[2:]
    xa = 0.15
    if "--xa" in a:
        j = a.index("--xa"); xa = float(a[j + 1]); del a[j:j + 2]
    for t in a:
        print(t, *bam(float(t), xa))

#!/usr/bin/env python3
"""Chỗ ngắt hơi thật + nghe lại bằng whisper — cách chắc nhất để chốt mốc cắt (mốc chữ whisper trễ ~1 s, DTW không chạy).
  ngat-hoi.py <project> ds <vào> <ra> [ngưỡng dB]     → các chỗ ngắt: giữa · dài · dB
  ngat-hoi.py <project> nghe <vào> <ra> [<vào> <ra> …] → whisper đọc từng đoạn (kiểm chữ đầu/cuối)
Whisper với cửa sổ ngắn hay ảo giác "Hãy subscribe…" trên tiếng rõ → nghe lại cửa sổ dài hơn trước khi kết luận im lặng.
"""
import subprocess, sys, tempfile
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import import_module
nl = import_module("nang-luong")
P = Path(sys.argv[1]).expanduser().resolve()
nl.P = P
MODEL = Path.home() / ".cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin"


def ds(a, b, nguong=None):
    db, hop = nl.env(a, b)
    m = np.convolve(db, np.ones(3) / 3, mode="same")
    th = nguong if nguong is not None else max(np.percentile(m, 90) - 22, -48)
    low = m < th
    out, i = [], 0
    while i < len(low):
        if low[i]:
            j = i
            while j < len(low) and low[j]:
                j += 1
            if (j - i) * hop >= 0.09:
                out.append((a + (i + j) / 2 * hop, (j - i) * hop, float(m[i:j].min())))
            i = j
        else:
            i += 1
    print(f"ngưỡng {th:.1f} dB")
    for g, d, mn in out:
        print(f"  {g:9.2f}  dài {d:4.2f}  {mn:6.1f} dB")


def nghe(cap):
    tmp = Path(tempfile.mkdtemp())
    for k in range(0, len(cap), 2):
        a, b = cap[k], cap[k + 1]
        w = tmp / f"{k}.wav"
        subprocess.run(["ffmpeg", "-v", "quiet", "-y", "-ss", str(a), "-to", str(b), "-i", str(P / "nguon/audio16k.wav"),
                        "-af", "apad=pad_dur=0.6", str(w)], check=True)
        r = subprocess.run(["whisper-cli", "-m", str(MODEL), "-f", str(w), "-l", "vi", "-t", "8", "-nt"],
                           capture_output=True, text=True).stdout
        print(f"{a}–{b}: {' '.join(r.split())}")


if __name__ == "__main__":
    if sys.argv[2] == "ds":
        ds(float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]) if len(sys.argv) > 5 else None)
    else:
        nghe([float(x) for x in sys.argv[3:]])

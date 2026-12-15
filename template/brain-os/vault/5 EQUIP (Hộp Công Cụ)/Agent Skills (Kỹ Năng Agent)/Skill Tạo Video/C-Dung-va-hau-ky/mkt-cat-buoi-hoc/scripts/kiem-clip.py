#!/usr/bin/env python3
"""Nghe kiểm từng video ngắn bằng whisper: câu mở · 9 giây đầu nội dung · 11 giây cuối trước đoạn kết.
Bắt được: câu mở lặp lại ngay đầu nội dung, kết lửng giữa câu, vào giữa lúc đọc tên / thủ tục.
Dùng: kiem-clip.py <project> <thư mục video> [số …]
Whisper cửa sổ ngắn hay ảo giác "Hãy subscribe…" trên tiếng rõ → gặp thì nghe lại cửa sổ dài hơn trước khi sửa.
"""
import glob, json, subprocess, sys, tempfile
from pathlib import Path

P = Path(sys.argv[1]).expanduser().resolve()
D = sys.argv[2]
chon = {int(x) for x in sys.argv[3:]}
M = Path.home() / ".cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin"
tmp = Path(tempfile.mkdtemp())


def nghe(f, a, d, tag):
    w = tmp / f"{tag}.wav"
    subprocess.run(["ffmpeg", "-v", "quiet", "-y", "-ss", str(max(a, 0)), "-t", str(d), "-i", f, "-ac", "1", "-ar", "16000",
                    "-af", "apad=pad_dur=0.5", str(w)], check=True)
    r = subprocess.run(["whisper-cli", "-m", str(M), "-f", str(w), "-l", "vi", "-t", "8", "-mc", "0", "-nt"], capture_output=True, text=True)
    return " ".join(r.stdout.split())


for c in json.loads((P / "nguon/clip-ngan.json").read_text()):
    if chon and c["so"] not in chon:
        continue
    f = glob.glob(f"{D}/{c['so']:02d} — *.mp4")[0]
    mo = sum(b - a for a, b in c["cau_mo"])
    print(f"#{c['so']:02d} ({c['dai'] / 60:.2f}′, nhạc {c.get('nhac', '?')})")
    print("  MỞ :", nghe(f, 0, mo, f"{c['so']}a"))
    print("  VÀO:", nghe(f, mo, 9, f"{c['so']}b")[:140])
    print("  KẾT: …" + nghe(f, c["dai"] - 14, 11, f"{c['so']}c")[-160:])

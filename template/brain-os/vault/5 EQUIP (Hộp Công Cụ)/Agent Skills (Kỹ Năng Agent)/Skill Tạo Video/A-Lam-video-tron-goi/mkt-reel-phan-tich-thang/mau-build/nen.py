#!/usr/bin/env python3
"""Dựng nền từ reel gốc theo mốc giọng (vi/canh.json: order + seg): mỗi cảnh = các đoạn gốc (bắt đầu, kết thúc), co giãn nhẹ cho khớp.
  python3 -I nen.py <dự-án>  → comp/assets/nen.mp4 (hình, 30 fps) + work/goc-am.wav (tiếng gốc cùng nhịp)
"""
import json, os, subprocess, sys
P = sys.argv[1]
M = json.load(open(os.path.join(P, "vi/moc.json")))
TONG = M["tong"]
C = json.load(open(os.path.join(P, "vi/canh.json")))
ORDER, SEG = C["order"], {k: [tuple(x) for x in v] for k, v in C["seg"].items()}
first = {}
for d in M["doan"]:
    first.setdefault(d["canh"], d["bd"])
st = [0.0] + [round(first[c] - 0.2, 3) for c in ORDER[1:]] + [TONG]
fv, fa, n = [], [], 0
for i, c in enumerate(ORDER):
    want = st[i + 1] - st[i]
    have = sum(b - a for a, b in SEG[c])
    k = want / have  # >1: chậm lại
    for a, b in SEG[c]:
        fv.append(f"[0:v]trim={a}:{b},setpts=(PTS-STARTPTS)*{k:.5f},fps=30[v{n}]")
        fa.append(f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={1/k:.5f},aresample=48000[a{n}]")
        n += 1
    print(f"{c:8s} {st[i]:6.2f}–{st[i+1]:6.2f}  gốc {have:5.2f}s  ×{k:.3f}")
cv = "".join(f"[v{i}]" for i in range(n)) + f"concat=n={n}:v=1:a=0,trim=0:{TONG},setpts=PTS-STARTPTS[v]"
ca = "".join(f"[a{i}]" for i in range(n)) + f"concat=n={n}:v=0:a=1,atrim=0:{TONG},apad,atrim=0:{TONG}[a]"
subprocess.run(["ffmpeg", "-nostats", "-loglevel", "error", "-y", "-i", os.path.join(P, "nguon/goc.mp4"),
                "-filter_complex", ";".join(fv + fa + [cv, ca]), "-map", "[v]", "-c:v", "libx264", "-crf", "14",
                "-preset", "medium", "-pix_fmt", "yuv420p", "-g", "30", "-an", os.path.join(P, "comp/assets/nen.mp4"),
                "-map", "[a]", "-ac", "2", os.path.join(P, "work/goc-am.wav")], check=True)
print("xong nền", TONG)

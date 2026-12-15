#!/bin/bash
# Soát video đã xuất: khung quanh mọi ranh cảnh trám (du-an.json → tram) + khung giữa mỗi câu. Dùng: bash qa.sh "<file-xuất.mp4>"
set -e
V=${1:?"Dùng: bash qa.sh <file.mp4>"}
mkdir -p qa; rm -f qa/*.jpg
python3 - "$V" <<'PY'
import json, subprocess, sys
V = sys.argv[1]; D = json.load(open("du-an.json")); T = json.load(open("timing.json"))
ranh = []
for a, b in D.get("tram", []):
    ranh += [a - 0.3, a - 0.1, a + 0.05, b - 0.05, b + 0.1, b + 0.3]
giua = [(l["s"] + l["e"]) / 2 for l in T["lines"]]
for name, ts in (("ranh", ranh), ("cau", giua)):
    for i, t in enumerate(ts):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{max(0,t):.2f}", "-i", V, "-frames:v", "1", "-vf", "scale=270:480", f"qa/{name}-{i:02d}.jpg"], check=True)
    if ts:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-pattern_type", "glob", "-i", f"qa/{name}-*.jpg", "-vf", "tile=6x%d" % ((len(ts) + 5) // 6), f"qa/{name}.jpg"], check=True)
    print(name, [round(t, 2) for t in ts])
PY
ffmpeg -hide_banner -i "$V" -af ebur128=peak=true -f null - 2>&1 | grep -A8 Summary | grep -E " I:"
echo "→ mở qa/ranh.jpg và qa/cau.jpg ra NHÌN, đừng chỉ đọc log"

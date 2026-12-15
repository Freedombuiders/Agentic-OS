#!/bin/bash
# Dựng lại cả bản: cắt clip + xoá dấu kênh gốc → đặt giọng + hạ tiếng gốc → index.html → hyperframes check.
#   bash build/dung.sh            # đủ 3 bước
#   bash build/dung.sh --giu-clip # chỉ sửa lời / phụ đề / tiêu đề: bỏ bước cắt clip (≈ 10 giây)
set -euo pipefail
cd "$(dirname "$0")/.."
[ "${1:-}" = "--giu-clip" ] || python3 -I build/lam-clip.py
python3 -I build/dat-giong.py
node build/build.mjs
npx hyperframes check --json 2>/dev/null | python3 -I -c '
import json, sys, collections
d = json.load(sys.stdin); s = json.dumps(d, ensure_ascii=False)
loai = collections.Counter()
def di(o):
    if isinstance(o, dict):
        if "severity" in o: loai[(o["severity"], o.get("code", ""))] += 1; return
        for v in o.values(): di(v)
    elif isinstance(o, list):
        for v in o: di(v)
di(d)
print("check:", "OK" if d.get("ok") else "LỖI", "·", ", ".join(f"{sv} {c} ×{n}" for (sv, c), n in sorted(loai.items())))
'

#!/bin/bash
# Render mọi khung của project bằng N trình duyệt song song (mặc định 3). Chạy lại thì chỉ làm khung còn thiếu.
# Sửa kịch bản sau khi đã render: xoá khung từ giây đổi trở đi (f<giây×30>.jpg…) rồi chạy lại.
# Dùng: render.sh <project> [N]
set -euo pipefail
P="$(cd "${1:?thiếu project}" && pwd)"
N="${2:-3}"
TOTAL=$(python -X utf8 -I -c "import json,math;print(math.ceil(json.load(open(r'$P/timeline.json',encoding='utf-8'))['end']*30))")
PORT=$((8800 + RANDOM % 500))
(cd "$P" && exec python -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1) &
SV=$!
trap 'kill $SV 2>/dev/null || true' EXIT
sleep 1
mkdir -p "$P/khung"
T0=$(date +%s)
PIDS=()
for i in $(seq 0 $((N - 1))); do
  A=$((TOTAL * i / N)); B=$((TOTAL * (i + 1) / N))
  (cd "$P" && node render.mjs "http://127.0.0.1:$PORT/ban-do.html" khung $A $B > "khung/render-$i.log" 2>&1) &
  PIDS+=($!)
done
for p in "${PIDS[@]}"; do wait "$p"; done
for f in "$P"/khung/render-*.log; do tail -n 1 "$f"; done
HAVE=$(ls "$P/khung" | grep -c 'jpg$' || true)
echo "khung: $HAVE / $TOTAL · $(( $(date +%s) - T0 )) giây"
[ "$HAVE" -ge "$TOTAL" ]

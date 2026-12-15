#!/bin/bash
# Chụp thử các giây cho trước + ghép thành một tờ thu/to.jpg (3 cột) để soi bằng mắt.
# Dùng: chup-thu.sh <project> <giây> [giây…]
set -euo pipefail
P="$(cd "${1:?thiếu project}" && pwd)"; shift
PORT=$((8800 + RANDOM % 500))
(cd "$P" && exec python -m http.server $PORT --bind 127.0.0.1 >/dev/null 2>&1) &
SV=$!
trap 'kill $SV 2>/dev/null || true' EXIT
sleep 1
mkdir -p "$P/thu"
(cd "$P" && node thu.mjs "http://127.0.0.1:$PORT/ban-do.html" thu "$@")
N=$#
[ "$N" -gt 1 ] || exit 0
IN=(); F=""; L=""; LAY=""; i=0
for t in "$@"; do
  IN+=(-i "$P/thu/t$t.jpg")
  F+="[$i]scale=640:360[s$i];"
  L+="[s$i]"
  LAY+="$(( (i % 3) * 640 ))_$(( (i / 3) * 360 ))|"
  i=$((i + 1))
done
ffmpeg -v error -y "${IN[@]}" -filter_complex "${F}${L}xstack=inputs=$N:layout=${LAY%|}:fill=black" "$P/thu/to.jpg"
echo "tờ ghép: $P/thu/to.jpg"

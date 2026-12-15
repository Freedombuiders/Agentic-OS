#!/bin/bash
# Ráp → render SDR (1 worker) → trộn tiếng → ghép, chuẩn hoá −14 LUFS. Chạy từ thư mục dự án: bash render.sh "<file-xuất.mp4>"
set -e
OUT=${1:?"Dùng: bash render.sh <đường-dẫn-file-xuất.mp4>"}
python3 build.py
(cd comp && npx --no-install hyperframes render . --workers 1 --sdr -o ../hinh.mp4)
uv run -q --with numpy --with scipy --with soundfile python -I am-thanh.py
ffmpeg -v error -y -i hinh.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -af "loudnorm=I=-14:TP=-1:LRA=9" \
  -ar 48000 -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration:stream=color_transfer -of compact "$OUT"
echo "ok → $OUT"

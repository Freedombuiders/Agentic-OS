#!/bin/zsh
# Dựng reel visual codes 9:16 · 1080×1920 · 30 fps · 308 khung (10,267 s), audio im lặng để nền tảng không báo thiếu tiếng.
#   dung.sh <thư mục ảnh> <file mp4 ra>
# Thư mục ảnh: 00-anh-goc.png + 4 ảnh 9:16 + cau-hinh.json (mẫu: cau-hinh.mau.json).
set -euo pipefail
HERE=${0:A:h}
IN=${1:?thư mục ảnh}; OUT=${2:?file mp4 ra}
PY=(${=PY:-uv run --quiet --with pillow --with numpy python})
$PY "$HERE/render.py" "$IN" | ffmpeg -hide_banner -loglevel error -y \
  -f rawvideo -pix_fmt rgb24 -s 1080x1920 -r 30 -i - \
  -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=48000 \
  -map 0:v -map 1:a -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 18 -preset slow \
  -c:a aac -b:a 128k -shortest -movflags +faststart "$OUT"
ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=width,height,r_frame_rate,nb_read_frames -of csv=p=0 "$OUT"

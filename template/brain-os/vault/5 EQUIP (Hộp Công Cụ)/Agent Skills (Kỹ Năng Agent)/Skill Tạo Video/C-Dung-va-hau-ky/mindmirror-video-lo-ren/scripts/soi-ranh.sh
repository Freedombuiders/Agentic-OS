#!/bin/bash
# Ghép khung 0,2 giây quanh các mốc nghi là ranh đoạn cầm điện thoại. Dùng: soi-ranh.sh <thư-mục-dự-án> <giây> [giây…]
# Mỗi hàng 10 khung bắt đầu từ (giây − 1,0): khung thứ j = giây − 1,0 + 0,2×j
set -e
P=$1; shift
cd "$P"; mkdir -p soi; rm -f soi/r-*.jpg
i=0; for t in "$@"; do s=$(python3 -c "print(max(0,$t-1.0))"); ffmpeg -v error -y -ss $s -t 2 -i comp/assets/src.mp4 -vf "fps=5,scale=120:213,tile=10x1" -frames:v 1 soi/r-$(printf %02d $i).jpg; i=$((i+1)); done
inputs=(); for f in soi/r-*.jpg; do inputs+=(-i "$f"); done
ffmpeg -v error -y "${inputs[@]}" -filter_complex "vstack=inputs=$i" soi/ranh.jpg 2>/dev/null || cp soi/r-00.jpg soi/ranh.jpg
echo "→ $P/soi/ranh.jpg"

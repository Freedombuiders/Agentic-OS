#!/bin/bash
# Ghép khung video gốc (trái) cạnh khung bản mình (phải) ở các thời điểm tương ứng → một ảnh để soi bố cục, chữ, màu nhấn, hiệu ứng.
#   so-sanh.sh <gốc.mp4 hoặc thư mục ảnh> <mình.mp4> <ra.png> "<giây gốc>:<giây mình>" …      (8 cặp → lưới 2 × 4)
# Làm bước này trước khi giao mọi bản.
set -euo pipefail
G="${1:?gốc}"; M="${2:?mình}"; RA="${3:?ra}"; shift 3
F="${FONT:-$(ls ${REEL_PROJECTS:-$HOME/reel-projects}/*/assets/fonts/BeVietnamPro-Bold.ttf 2>/dev/null | head -1)}"
T="${TMPDIR:-/tmp}/so-sanh-$$"; mkdir -p "$T"; i=0; ds=()
for cap in "$@"; do
  tg="${cap%%:*}"; tm="${cap##*:}"; i=$((i+1))
  ffmpeg -v error -y -ss "$tg" -i "$G" -frames:v 1 -vf "scale=405:720,drawtext=fontfile=$F:text='GỐC ${tg}s':x=12:y=12:fontsize=26:fontcolor=white:box=1:boxcolor=0x131628@0.85:boxborderw=8" "$T/g$i.png"
  ffmpeg -v error -y -ss "$tm" -i "$M" -frames:v 1 -vf "scale=405:720,drawtext=fontfile=$F:text='MÌNH ${tm}s':x=12:y=12:fontsize=26:fontcolor=white:box=1:boxcolor=0x6F00FF@0.9:boxborderw=8" "$T/m$i.png"
  ffmpeg -v error -y -i "$T/g$i.png" -i "$T/m$i.png" -filter_complex "[0][1]hstack,pad=iw+20:ih+20:10:10:color=0xD9DCE5" "$T/c$i.png"
  ds+=(-i "$T/c$i.png")
done
n=$i; [ $((n % 2)) -eq 1 ] && { cp "$T/c$n.png" "$T/trong.png"; ffmpeg -v error -y -i "$T/trong.png" -vf "drawbox=c=0xEFEFEE:t=fill" "$T/c$((n+1)).png"; ds+=(-i "$T/c$((n+1)).png"); n=$((n+1)); }
f=""; for ((k=0; k<n; k+=2)); do f+="[$k][$((k+1))]hstack[h$k];"; done
if [ $n -eq 2 ]; then f="[0][1]hstack"; else for ((k=0; k<n; k+=2)); do f+="[h$k]"; done; f+="vstack=$((n/2))"; fi
ffmpeg -v error -y "${ds[@]}" -filter_complex "$f" "$RA"
rm -rf "$T"; echo "ghép $((i)) cặp → $RA"; open "$RA"

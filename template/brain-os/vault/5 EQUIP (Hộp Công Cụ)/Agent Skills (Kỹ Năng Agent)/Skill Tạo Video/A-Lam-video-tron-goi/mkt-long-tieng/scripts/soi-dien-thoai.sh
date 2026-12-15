#!/usr/bin/env bash
# Soi video dọc 1080×1920 như trên app Facebook / Instagram điện thoại: phủ vùng bị UI che (đỏ mờ)
# và vùng bị cắt hai mép trên máy màn hình dài (sọc tối), ghép các giây thành một tờ để nhìn.
# Chữ, logo, phụ đề, tên nguồn nằm trong vùng đỏ hoặc sọc tối = lỗi hiển thị (xem SKILL.md luật 9).
# Dùng: bash soi-dien-thoai.sh <video.mp4> <ra.jpg> [giây …]   (mặc định 3 10 20 và giây cuối − 5)
set -euo pipefail
V=$1; RA=$2; shift 2
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
if [ $# -eq 0 ]; then set -- 3 10 20 "$(python3 -c "print(max(1,round($D-5,1)))")"; fi
TMP=$(mktemp -d); i=0; IN=(); L=""
# Vùng (theo khung 1080×1920, đo từ ảnh chụp FB app iPhone 24/11/2026 + mẫu Dario đúng):
#  trên 0–220: thanh trạng thái + nút quay lại / tìm kiếm  · dưới 1540–1920: tên trang, caption, nút
#  phải x 950–1080, y 900–1540: cột thích / bình luận / chia sẻ  · hai mép 0–90 và 990–1080: bị cắt
VF="drawbox=x=0:y=0:w=1080:h=220:color=red@0.35:t=fill,\
drawbox=x=0:y=1540:w=1080:h=380:color=red@0.35:t=fill,\
drawbox=x=950:y=900:w=130:h=640:color=red@0.35:t=fill,\
drawbox=x=0:y=0:w=90:h=1920:color=black@0.55:t=fill,\
drawbox=x=990:y=0:w=90:h=1920:color=black@0.55:t=fill,\
drawbox=x=90:y=220:w=900:h=1320:color=lime@0.9:t=3,scale=360:640"
for t in "$@"; do
  ffmpeg -v error -y -ss "$t" -i "$V" -frames:v 1 -vf "$VF" "$TMP/$i.png"
  IN+=(-i "$TMP/$i.png"); L="$L[$i]"; i=$((i+1))
done
if [ $i -eq 1 ]; then ffmpeg -v error -y -i "$TMP/0.png" "$RA"; else ffmpeg -v error -y "${IN[@]}" -filter_complex "${L}hstack=inputs=$i" "$RA"; fi
rm -rf "$TMP"; echo "$RA · giây: $* · khung xanh = vùng an toàn cho chữ"

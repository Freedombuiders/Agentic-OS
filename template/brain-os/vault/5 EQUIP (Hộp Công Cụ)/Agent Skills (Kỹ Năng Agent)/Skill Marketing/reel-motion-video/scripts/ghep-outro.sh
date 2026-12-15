#!/bin/bash
# Ghép đoạn kết 3 giây (avatar fanpage Tony Hoang + nút Theo dõi + "Để nhận tin tức AI mới nhất", theo Tony Hoang Brand Design System v1.0) vào cuối một video Reel.
# Hoàng dặn 29/10/2026: “luôn nhớ có avatar Tony Hoang ở cuối video và hiệu ứng kêu gọi đăng ký follow để nhận tin tức AI mới nhất. 3s. lưu nó lại lần sau chỉ việc ghép”
#
# Dùng:   ghep-outro.sh <video-chính.mp4> <ra.mp4>
#   - <video-chính.mp4>: bản render của project (vd $NHAP/<tên>-chinh.mp4); xong thì bỏ vào Thùng rác.
#   - <ra.mp4>: bản giao, thường là "$T/$C.mp4" (Drive `Hoang Video/<ngày>/<chủ đề>/<chủ đề>.mp4` — mỗi video một thư mục).
# Hai đoạn hoà vào nhau 0,3 giây (hình và tiếng). Video chính nên đã ở ≈ −16 LUFS; đoạn kết v04 (giọng LucyLab 24oEt…, 29/10/2026) đã chỉnh về −16,1 LUFS; v03 = giọng cũ mhsL3….
# Đoạn kết dựng ở ~/Developer/hyperframes-projects/outro-tony-hoang/ (sửa ở đó, render lại, thay tệp OUTRO).
set -euo pipefail

# Bản đang dùng (đổi số v khi có bản mới; bản cũ giữ nguyên trong cùng thư mục Drive):
OUTRO="${OUTRO:-$HOME/Library/CloudStorage/GoogleDrive-kientruc.ocean@gmail.com/My Drive/Hoang Video/00 Dùng chung/TH_Reel_Outro-Theo-Doi_9x16_v04_20261029.mp4}"
IN="${1:?thiếu video chính}"
OUT="${2:?thiếu tệp ra}"
X=0.3

[ -f "$OUTRO" ] || { echo "không thấy đoạn kết: $OUTRO" >&2; exit 1; }
[ "$IN" != "$OUT" ] || { echo "tệp ra phải khác tệp vào" >&2; exit 1; }

dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
off=$(python3 -I -c "print(round($dur - $X, 3))")
tmp="$(dirname "$OUT")/.ghep-$$.mp4"

ffmpeg -v error -y -i "$IN" -i "$OUTRO" -filter_complex \
  "[0:v]fps=30,scale=1080:1920,format=yuv420p,setsar=1[v0];[1:v]fps=30,scale=1080:1920,format=yuv420p,setsar=1[v1];\
[v0][v1]xfade=transition=fade:duration=$X:offset=$off[v];\
[0:a]aresample=48000,aformat=channel_layouts=stereo[a0];[1:a]aresample=48000,aformat=channel_layouts=stereo[a1];[a0][a1]acrossfade=d=$X[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -crf 21 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$tmp"
mv "$tmp" "$OUT"

new=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT")
loud=$(ffmpeg -nostats -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}')
echo "ghép xong: $OUT · $(printf '%.1f' "$dur") s + 3 s → $(printf '%.1f' "$new") s · $loud LUFS"

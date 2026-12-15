#!/bin/bash
# Ghép đoạn kết 3 giây của bạn (avatar + nút Theo dõi + câu kêu gọi) vào cuối một video Reel. Hai đoạn hoà vào nhau 0,3 giây (hình và tiếng).
#
# Dùng:   ghep-outro.sh <video-chính.mp4> <ra.mp4>
# Đoạn kết: biến OUTRO=<tệp.mp4>, không có thì lấy <skill>/assets/outro.mp4. Chưa có đoạn kết → chép nguyên video chính sang <ra.mp4>.
# Đoạn kết nên 1080 × 1920, ≈ 3 giây, có tiếng, độ to ≈ −16 LUFS. Tự dựng một lần bằng HyperFrames (xem SKILL.md mục Đoạn kết).
set -euo pipefail

OUTRO="${OUTRO:-$(cd "$(dirname "$0")/.." && pwd)/assets/outro.mp4}"
IN="${1:?thiếu video chính}"
OUT="${2:?thiếu tệp ra}"
X=0.3

[ "$IN" != "$OUT" ] || { echo "tệp ra phải khác tệp vào" >&2; exit 1; }
if [ ! -f "$OUTRO" ]; then
  cp "$IN" "$OUT"
  echo "chưa có đoạn kết ($OUTRO) → chép nguyên video chính: $OUT"
  exit 0
fi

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
echo "ghép xong: $OUT · $(printf '%.1f' "$dur") s + đoạn kết → $(printf '%.1f' "$new") s · $loud LUFS"

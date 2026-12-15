#!/usr/bin/env bash
# compose_split_presenter.sh — Ghép layout dọc 9:16 (1080x1920) chia đôi:
#   - Nửa trên (1080x1020): B-roll minh hoạ 3D/lifestyle (video hoặc ảnh Ken Burns nhẹ)
#   - Đường kẻ ngang mảnh 6px màu thương hiệu
#   - Nửa dưới (1080x894): Người dẫn chuyện (talking clip) giữ nguyên âm thanh gốc
#   - Tuỳ chọn huy hiệu thương hiệu góc trên trái (pill đen mờ + chấm màu + chữ)
#
# Cách dùng:
#   scripts/compose_split_presenter.sh --broll broll.mp4 --presenter talk.mp4 --out split.mp4 \
#     [--brand "Dr Maya"] [--accent "#F472B6"]
set -euo pipefail

BROLL=""
PRESENTER=""
OUT=""
BRAND=""
ACCENT="#F472B6"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --broll) BROLL="$2"; shift 2 ;;
    --presenter) PRESENTER="$2"; shift 2 ;;
    --out) OUT="$2"; shift 2 ;;
    --brand) BRAND="$2"; shift 2 ;;
    --accent) ACCENT="$2"; shift 2 ;;
    -h|--help) grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown arg: $1" >&2; exit 1 ;;
  esac
done

[[ -f "$BROLL" && -f "$PRESENTER" && -n "$OUT" ]] || { echo "ERROR: cần --broll, --presenter, --out" >&2; exit 1; }

DUR="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$PRESENTER")"
FPS="$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of csv=p=0 "$PRESENTER")"
case "$FPS" in ""|"0/0"|"N/A") FPS="30" ;; esac

# Phát hiện broll là ảnh tĩnh hay video
IS_IMG=0
case "${BROLL##*.}" in
  png|PNG|jpg|JPG|jpeg|JPEG|webp|WEBP) IS_IMG=1 ;;
esac

mkdir -p "$(dirname "$OUT")"

# Tạo PNG badge thương hiệu bo tròn góc bằng SVG + rsvg-convert (siêu nét, không phụ thuộc PIL/drawtext)
TMP_BADGE=""
trap '[[ -n "$TMP_BADGE" ]] && rm -f "$TMP_BADGE"' EXIT
if [[ -n "$BRAND" ]] && command -v rsvg-convert >/dev/null 2>&1; then
  TMP_BADGE="$(mktemp /tmp/aios-badge-XXXXXX.png)"
  ESC_BRAND="$(printf '%s' "$BRAND" | sed 's/&/\&amp;/g; s/</\&lt;/g; s/>/\&gt;/g')"
  PILL_W=$(( 110 + ${#BRAND} * 21 ))
  cat <<SVG | rsvg-convert -w 1080 -h 1920 -o "$TMP_BADGE"
<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
  <rect x="36" y="44" width="${PILL_W}" height="64" rx="32" fill="rgba(18,18,22,0.72)"/>
  <circle cx="72" cy="76" r="14" fill="${ACCENT}"/>
  <text x="102" y="87" fill="#FFFFFF" font-family="SF Pro Display, -apple-system, Helvetica Neue, Arial, sans-serif" font-size="34" font-weight="700">${ESC_BRAND}</text>
</svg>
SVG
fi

if [[ "$IS_IMG" -eq 1 ]]; then
  FRAMES="$(python3 -c "import math; print(max(1, int(math.ceil(float('$DUR') * 30))))")"
  if [[ -n "$TMP_BADGE" ]]; then
    ffmpeg -y -loglevel error \
      -loop 1 -i "$BROLL" -i "$PRESENTER" -i "$TMP_BADGE" \
      -filter_complex "\
        [0:v]scale=1200:-1,zoompan=z='min(zoom+0.0005,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${FRAMES}:s=1080x1020:fps=30,setsar=1[top];\
        [1:v]scale=1080:894:force_original_aspect_ratio=increase,crop=1080:894:(iw-1080)/2:(ih-894)*0.18,fps=30,setsar=1[bot];\
        color=c=${ACCENT}:s=1080x6:r=30:d=${DUR}[bar];\
        [top][bar][bot]vstack=inputs=3[stk];\
        [stk][2:v]overlay=0:0,format=yuv420p[v]" \
      -map "[v]" -map "1:a?" -t "$DUR" -c:v libx264 -preset veryfast -crf 19 -c:a aac -b:a 192k -ar 48000 "$OUT"
  else
    ffmpeg -y -loglevel error \
      -loop 1 -i "$BROLL" -i "$PRESENTER" \
      -filter_complex "\
        [0:v]scale=1200:-1,zoompan=z='min(zoom+0.0005,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${FRAMES}:s=1080x1020:fps=30,setsar=1[top];\
        [1:v]scale=1080:894:force_original_aspect_ratio=increase,crop=1080:894:(iw-1080)/2:(ih-894)*0.18,fps=30,setsar=1[bot];\
        color=c=${ACCENT}:s=1080x6:r=30:d=${DUR}[bar];\
        [top][bar][bot]vstack=inputs=3,format=yuv420p[v]" \
      -map "[v]" -map "1:a?" -t "$DUR" -c:v libx264 -preset veryfast -crf 19 -c:a aac -b:a 192k -ar 48000 "$OUT"
  fi
else
  if [[ -n "$TMP_BADGE" ]]; then
    ffmpeg -y -loglevel error \
      -stream_loop -1 -i "$BROLL" -i "$PRESENTER" -i "$TMP_BADGE" \
      -filter_complex "\
        [0:v]scale=1080:1020:force_original_aspect_ratio=increase,crop=1080:1020,fps=30,setsar=1[top];\
        [1:v]scale=1080:894:force_original_aspect_ratio=increase,crop=1080:894:(iw-1080)/2:(ih-894)*0.18,fps=30,setsar=1[bot];\
        color=c=${ACCENT}:s=1080x6:r=30:d=${DUR}[bar];\
        [top][bar][bot]vstack=inputs=3[stk];\
        [stk][2:v]overlay=0:0,format=yuv420p[v]" \
      -map "[v]" -map "1:a?" -t "$DUR" -c:v libx264 -preset veryfast -crf 19 -c:a aac -b:a 192k -ar 48000 "$OUT"
  else
    ffmpeg -y -loglevel error \
      -stream_loop -1 -i "$BROLL" -i "$PRESENTER" \
      -filter_complex "\
        [0:v]scale=1080:1020:force_original_aspect_ratio=increase,crop=1080:1020,fps=30,setsar=1[top];\
        [1:v]scale=1080:894:force_original_aspect_ratio=increase,crop=1080:894:(iw-1080)/2:(ih-894)*0.18,fps=30,setsar=1[bot];\
        color=c=${ACCENT}:s=1080x6:r=30:d=${DUR}[bar];\
        [top][bar][bot]vstack=inputs=3,format=yuv420p[v]" \
      -map "[v]" -map "1:a?" -t "$DUR" -c:v libx264 -preset veryfast -crf 19 -c:a aac -b:a 192k -ar 48000 "$OUT"
  fi
fi

echo "$OUT"

#!/bin/bash
# Tải video từ link (Facebook Reel, YouTube, TikTok, Instagram…) thành MP4 H.264 mở được bằng QuickTime, kèm caption gốc.
# Hoàng dặn 29/10/2026: “để lần sau tôi đưa link fb thì nó tự tải đc mp4 về” · “lưu vào skill đi để mkt- trước để lần sau dễ gọi”
#
# Dùng:   tai-video.sh <link> [--1080] [--ten <tên-ngắn>] [--thu-muc <thư mục>] [--caption <tệp>]
#   mặc định    bản H.264 tốt nhất (Reel Facebook: 720p), ≈ 3 giây
#   --1080      bản nét nhất tới 1080p; không phải H.264 (AV1, VP9) thì đổi sang H.264 bằng chip Apple (≈ 10 giây)
#   --ten       thêm tên ngắn sau mã video → <mã>-<tên>.mp4
#   --thu-muc   nơi lưu (mặc định ~/Downloads — video mẫu của Hoàng, không xoá)
#   --caption   lưu caption gốc vào tệp này (mặc định chỉ in ra)
# Không ghi đè: tên đã có thì lưu thành <tên>-2.mp4, <tên>-3.mp4…
set -euo pipefail

LINK="" NET=0 TEN="" DIR="$HOME/Downloads" CAP=""
while [ $# -gt 0 ]; do
  case "$1" in
    --1080) NET=1 ;;
    --ten) TEN="${2:?thiếu tên sau --ten}"; shift ;;
    --thu-muc) DIR="${2:?thiếu thư mục sau --thu-muc}"; shift ;;
    --caption) CAP="${2:?thiếu tệp sau --caption}"; shift ;;
    -h|--help) sed -n '5,11p' "$0"; exit 0 ;;
    -*) echo "Không hiểu tuỳ chọn: $1" >&2; exit 2 ;;
    *) LINK="$1" ;;
  esac
  shift
done
[ -n "$LINK" ] || { sed -n '5,11p' "$0" >&2; exit 2; }
command -v yt-dlp >/dev/null || { echo "Chưa có yt-dlp → brew install yt-dlp" >&2; exit 1; }
mkdir -p "$DIR"

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# H.264 trước để khỏi đổi mã; --1080 thì độ nét trước (tối đa 1080p), cùng độ nét mới ưu tiên H.264
if [ "$NET" = 1 ]; then SORT="res:1080,vcodec:h264,acodec:m4a"; else SORT="vcodec:h264,res,acodec:m4a"; fi

BAT=$(date +%s)
if ! yt-dlp -q --no-warnings --no-simulate -S "$SORT" -f "bv*+ba/b" --merge-output-format mp4 \
    --print-to-file "Kênh: %(uploader)s · %(webpage_url)s" "$TMP/caption.txt" \
    --print-to-file "%(description)s" "$TMP/caption.txt" \
    -o "$TMP/%(id)s.%(ext)s" "$LINK"; then
  echo "Không tải được. Thử: brew upgrade yt-dlp · bài riêng tư/cần đăng nhập → thêm --cookies-from-browser chrome vào lệnh yt-dlp, hoặc nhờ Hoàng tải về máy." >&2
  exit 1
fi
GOC=$(ls "$TMP"/*.mp4 | head -1)
ID=$(basename "$GOC" .mp4)

# Đặt tên, không ghi đè
TEN_RA="$ID${TEN:+-$TEN}"
RA="$DIR/$TEN_RA.mp4"; n=2
while [ -e "$RA" ]; do RA="$DIR/$TEN_RA-$n.mp4"; n=$((n + 1)); done

VC=$(ffprobe -v error -select_streams v:0 -show_entries stream=codec_name -of default=nw=1:nk=1 "$GOC" | head -1)
AC=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of default=nw=1:nk=1 "$GOC" | head -1 || true)
if [ "$VC" = "h264" ] && { [ -z "$AC" ] || [ "$AC" = "aac" ]; }; then
  mv "$GOC" "$RA"
else
  echo "Bản tải về là $VC${AC:+ / $AC} → đổi sang H.264 / AAC…"
  if [ "$AC" = "aac" ]; then AOPT=(-c:a copy); else AOPT=(-c:a aac -b:a 192k); fi
  ffmpeg -v error -y -i "$GOC" -c:v h264_videotoolbox -b:v 8M -maxrate 10M -bufsize 16M -tag:v avc1 \
    "${AOPT[@]}" -movflags +faststart "$RA"
fi
GIAY=$(( $(date +%s) - BAT ))

echo "Tệp: $RA"
echo "     $(du -h "$RA" | cut -f1 | tr -d ' ') · $(ffprobe -v error -show_entries stream=codec_name,width,height:format=duration -of default=nw=1:nk=1 "$RA" | paste -sd ' ' -) · tải $GIAY giây"
if [ -n "$CAP" ]; then
  mkdir -p "$(dirname "$CAP")"; cp "$TMP/caption.txt" "$CAP"; echo "Caption gốc → $CAP"
else
  echo "--- Caption gốc:"; cat "$TMP/caption.txt"
fi

#!/bin/bash
# Tạo dự án hậu kỳ từ một video người nói. Dùng: tao-du-an.sh <video-gốc> <thư-mục-dự-án> [lo-ren|poster]
# Bộ mặc định lo-ren (design system H). poster = design system I (khối cam/navy cắt chéo + chữ khổng lồ).
# Làm: kiểm HDR → chuyển SDR (bắt buộc với video iPhone), tách giọng, chép template/font/logo, ghép bảng khung mỗi giây để dò đoạn cầm điện thoại.
set -e
SRC=$1; P=$2; BO=${3:-lo-ren}
[ -f "$SRC" ] && [ -n "$P" ] || { echo "Dùng: tao-du-an.sh <video-gốc> <thư-mục-dự-án>"; exit 1; }
[ -e "$P" ] && { echo "$P đã tồn tại, không ghi đè"; exit 1; }
K="$(cd "$(dirname "$0")/.." && pwd)"
VAULT="${MINDMIRROR_VAULT:-$HOME/.mindmirror-vault}"   # đổi chỗ vault bằng biến MINDMIRROR_VAULT
for c in ffmpeg ffprobe python3 npx; do command -v $c >/dev/null || { echo "⚠ thiếu $c"; exit 1; }; done
mkdir -p "$P/comp/assets/fonts" "$P/soi"
cp "$K/template/"* "$P/"
[ "$BO" = "poster" ] && cp "$K/bo/poster/template.html" "$K/bo/poster/am-thanh.py" "$P/"
echo "→ bộ: $BO"
cp "$K/assets/fonts/"*.ttf "$P/comp/assets/fonts/"
# logo: ưu tiên vault, không có thì lấy assets/logo*.png trong skill, vẫn không có thì cảnh báo (chép tay vào comp/assets/ trước khi render)
ANH="$VAULT/5. Hộp Công Cụ/anh"
for pair in "logo.png|MindMirror — Logo chính thức — Water & Metal.png" "logo-icon.png|MindMirror — Logo biểu tượng (cắt từ logo chính thức) — Water & Metal.png"; do
  dich=${pair%%|*}; goc=${pair#*|}
  if [ -f "$ANH/$goc" ]; then cp "$ANH/$goc" "$P/comp/assets/$dich"
  elif [ -f "$K/assets/$dich" ]; then cp "$K/assets/$dich" "$P/comp/assets/$dich"
  else echo "⚠ thiếu logo $dich (không thấy vault $VAULT, cũng không có $K/assets/$dich) — chép tay vào $P/comp/assets/ trước khi render"; fi
done

TRC=$(ffprobe -v error -select_streams v:0 -show_entries stream=color_transfer -of default=nw=1:nk=1 "$SRC")
DUR=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$SRC")
if [ "$TRC" = "arib-std-b67" ] || [ "$TRC" = "smpte2084" ]; then
  echo "→ Nguồn là HDR ($TRC): chuyển sang SDR bt709 (tonemap hable)"
  VF="zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,eq=contrast=1.04:saturation=1.06"
else
  echo "→ Nguồn là SDR ($TRC)"
  VF="format=yuv420p"
fi
echo "$VF" > "$P/grade.txt"
ffmpeg -v error -y -i "$SRC" -vf "$VF" -r 30 -c:v libx264 -preset fast -crf 16 -pix_fmt yuv420p \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -an -movflags +faststart "$P/comp/assets/src.mp4"
ffmpeg -v error -y -i "$SRC" -vn -ac 1 -ar 48000 "$P/voice-raw.wav"
python3 -c "import json,sys;json.dump({'total':round(float(sys.argv[1]),3),'nguon':sys.argv[2],'tram':[]},open(sys.argv[3],'w'),ensure_ascii=False,indent=1)" "$DUR" "$SRC" "$P/du-an.json"
# bảng khung mỗi giây (12 cột) để AI nhìn tìm đoạn cầm điện thoại / nhìn xuống đọc
ffmpeg -v error -y -i "$P/comp/assets/src.mp4" -vf "fps=1,scale=180:320,tile=12x3" "$P/soi/giay-%02d.jpg"
echo "ok: $P  (dài ${DUR}s) — xem soi/giay-*.jpg, khung thứ k (tính từ 0) = giây k + 36×(số tờ − 1)"

#!/usr/bin/env bash
# Dựng sẵn tài nguyên cho một project HyperFrames của skill mkt-reel-nhan-vat.
#
#   tai-san.sh <thư-mục-project>                 font + SFX + tiếng bút + hạt giấy → <P>/assets/
#   tai-san.sh noi-nhac <vào.wav> <ra.wav> [vòng] nối một bài nhạc ngắn thành bài dài (hoà âm 1,2 s mỗi chỗ nối)
#
# Font lấy từ project cũ trong $REEL_PROJECTS (mặc định ~/reel-projects) nếu có, không thì tải từ github.com/google/fonts (miễn phí).
# SFX (tiếng hiệu ứng, nguồn Pixabay) lấy từ skill media-use của HyperFrames: npx skills add heygen-com/hyperframes. Không gọi API trả phí nào.
set -euo pipefail

if [[ "${1:-}" == "noi-nhac" ]]; then
  IN="$2"; OUT="$3"; N="${4:-5}"
  args=(); for ((i = 0; i < N; i++)); do args+=(-i "$IN"); done
  f="[0][1]acrossfade=d=1.2:c1=tri:c2=tri[a1]"
  for ((i = 2; i < N; i++)); do f+=";[a$((i - 1))][$i]acrossfade=d=1.2:c1=tri:c2=tri[a$i]"; done
  ffmpeg -v error -y "${args[@]}" -filter_complex "$f" -map "[a$((N - 1))]" "$OUT"
  echo "nhạc: $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") giây → $OUT"
  exit 0
fi

P="${1:?cần thư mục project}"
mkdir -p "$P/assets/fonts" "$P/assets/sfx" "$P/assets/audio"
HF="${REEL_PROJECTS:-$HOME/reel-projects}"   # project cũ để chép font, hạt giấy
GF=https://github.com/google/fonts/raw/main/ofl

# tên tệp trong project | đường dẫn trên google/fonts
FONTS=(
  "BeVietnamPro-Regular.ttf|bevietnampro/BeVietnamPro-Regular.ttf"
  "BeVietnamPro-Medium.ttf|bevietnampro/BeVietnamPro-Medium.ttf"
  "BeVietnamPro-SemiBold.ttf|bevietnampro/BeVietnamPro-SemiBold.ttf"
  "BeVietnamPro-Bold.ttf|bevietnampro/BeVietnamPro-Bold.ttf"
  "BeVietnamPro-ExtraBold.ttf|bevietnampro/BeVietnamPro-ExtraBold.ttf"
  "BeVietnamPro-Black.ttf|bevietnampro/BeVietnamPro-Black.ttf"
  "JetBrainsMono.ttf|jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf"
  "Lora-VF.ttf|lora/Lora%5Bwght%5D.ttf"
  "PatrickHand-Regular.ttf|patrickhand/PatrickHand-Regular.ttf"
  "Itim-Regular.ttf|itim/Itim-Regular.ttf"
)
for e in "${FONTS[@]}"; do
  name="${e%%|*}"; url="$GF/${e#*|}"; dst="$P/assets/fonts/$name"
  [[ -s "$dst" ]] && continue
  old=$(ls "$HF"/*/assets/fonts/"$name" 2>/dev/null | head -1 || true)
  if [[ -n "$old" ]]; then cp "$old" "$dst"; else curl -sfL -o "$dst" "$url" || { echo "LỖI tải font $name"; exit 1; }; fi
done

SFX=$(dirname "$(find -L ~/.claude/skills ~/.agents/skills ~/.codex/skills -path "*media-use*" -name ping.mp3 2>/dev/null | head -1)")
[ -f "$SFX/ping.mp3" ] || echo "⚠ chưa có tiếng hiệu ứng — cài skill HyperFrames: npx skills add heygen-com/hyperframes (rồi chạy lại)"
for s in chime click-soft click impact-bass-1 impact-bass-2 key-press notification ping pop riser sparkle typing whoosh-cinematic whoosh-short whoosh; do
  cp -n "$SFX/$s.mp3" "$P/assets/sfx/" 2>/dev/null || true
done

# tiếng bút: nhiễu hồng lọc 1,7–6,5 kHz, rung 9 Hz cho ra nhịp nét bút
ffmpeg -v error -y -f lavfi -i "anoisesrc=d=1.4:c=pink:r=44100:a=0.5:seed=7" \
  -af "highpass=f=1700,lowpass=f=6500,tremolo=f=9:d=0.75,afade=t=in:d=0.04,afade=t=out:st=1.15:d=0.25,volume=0.8" -ac 1 -b:a 128k "$P/assets/sfx/pen.mp3"
ffmpeg -v error -y -f lavfi -i "anoisesrc=d=0.5:c=pink:r=44100:a=0.5:seed=3" \
  -af "highpass=f=2000,lowpass=f=7000,tremolo=f=14:d=0.7,afade=t=in:d=0.02,afade=t=out:st=0.35:d=0.15,volume=0.8" -ac 1 -b:a 128k "$P/assets/sfx/pen-short.mp3"

# hạt giấy 256×256 (lớp phủ multiply)
if [[ ! -s "$P/assets/grain.png" ]]; then
  old=$(ls "$HF"/*/assets/grain.png 2>/dev/null | head -1 || true)
  if [[ -n "$old" ]]; then cp "$old" "$P/assets/grain.png"
  else ffmpeg -v error -y -f lavfi -i "nullsrc=s=256x256,geq=lum='128+60*(random(1)-0.5)':cb=128:cr=128,format=gray" -frames:v 1 "$P/assets/grain.png"; fi
fi

echo "font: $(ls "$P/assets/fonts" | wc -l | tr -d ' ') tệp · sfx: $(ls "$P/assets/sfx" | wc -l | tr -d ' ') tệp · grain: $(test -s "$P/assets/grain.png" && echo có || echo thiếu)"

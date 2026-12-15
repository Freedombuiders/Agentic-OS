#!/bin/bash
# Một lệnh đổi giọng → dựng lại cả reel (giọng → đặt giờ → phụ đề → render → trộn).
#   scripts/lam-giong.sh                       # giọng máy VieNeu preset "Hải Đăng" (mặc định)
#   scripts/lam-giong.sh --preset "Quốc Tuấn"  # preset VieNeu khác
#   scripts/lam-giong.sh --mau duong/mau.wav   # nhân bản từ một file mẫu
#   scripts/lam-giong.sh --trong               # giọng anh Trọng: lấy file .wav mới nhất trong kol-reel/kol/trong-docon/giong-mau/
#   scripts/lam-giong.sh --giu-giong           # không đọc lại, chỉ dựng lại hình/tiếng (sau khi sửa khung hoặc phụ đề)
#   scripts/lam-giong.sh --giu-giong --ra v4-warp --tieng vi/reel-v3-sang.mp4
#                                              # chỉ dựng lại hình, lấy nguyên tiếng bản trước (giống từng mẫu)
# Ra: vi/reel-<tên-giọng>.mp4 (giọng máy) hoặc vi/reel-trong-docon.mp4. Tất cả là BẢN NHÁP chờ duyệt, không đăng.
set -euo pipefail
P="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$P/../../../.." && pwd)"
VENV="$HOME/.local/vieneu/.venv/bin/python"
PRESET="Hải Đăng"; MAU=""; GIU=0; NHIET=0.6; RA=""; TIENG=""
while [ $# -gt 0 ]; do
  case "$1" in
    --preset) PRESET="$2"; shift 2;;
    --mau) MAU="$2"; shift 2;;
    --trong) MAU="$(ls -t "$REPO"/kol-reel/kol/trong-docon/giong-mau/*.wav 2>/dev/null | head -1)"
             [ -n "$MAU" ] || { echo "Chưa có file .wav trong kol-reel/kol/trong-docon/giong-mau/"; exit 1; }; shift;;
    --giu-giong) GIU=1; shift;;
    --nhiet) NHIET="$2"; shift 2;;
    --ra) RA="$2"; shift 2;;
    --tieng) TIENG="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"; shift 2;;
    *) echo "không hiểu: $1"; exit 1;;
  esac
done
if [ -n "$MAU" ]; then
  case "$MAU" in *"/trong-docon/"*) TEN="trong-docon";; *) TEN="mau-$(basename "${MAU%.*}")";; esac
else
  TEN="$(python3 -I -c 'import sys,unicodedata as u;t=u.normalize("NFD",sys.argv[1].replace("Đ","D").replace("đ","d"));print("-".join("".join(c for c in t if not u.combining(c)).lower().split()))' "$PRESET")"
fi
[ -n "$RA" ] && TEN="$RA"
cd "$P"
DAI="$(ffprobe -v error -show_entries format=duration -of csv=p=0 goc/goc.mp4)"
if [ "$GIU" = 0 ]; then
  echo "== 1/5 đọc lời ($([ -n "$MAU" ] && echo "mẫu $MAU" || echo "preset $PRESET"))"
  if [ -n "$MAU" ]; then "$VENV" -I scripts/tts_doan.py vi/doan.json work/giong --mau "$MAU" --nhiet "$NHIET"
  else "$VENV" -I scripts/tts_doan.py vi/doan.json work/giong --preset "$PRESET" --nhiet "$NHIET"; fi
fi
echo "== 2/5 đặt giọng theo giây câu gốc + mốc phụ đề"; python3 -I scripts/dat_giong.py .
echo "== 3/5 ghép phụ đề vào khung";                  python3 -I scripts/make_comp.py .
echo "== 4/5 render hình";  (cd comp && npx -y hyperframes@0.8.156 render . -c index.html -o ../work/hinh.mp4 --quality looks --fps 30 >/dev/null)
if [ -n "$TIENG" ]; then
  echo "== 5/5 lấy nguyên tiếng từ $TIENG"
  ffmpeg -nostats -loglevel error -y -i work/hinh.mp4 -i "$TIENG" -map 0:v -map 1:a -c copy -movflags +faststart -t "$DAI" "vi/reel-$TEN.mp4"
else
  echo "== 5/5 trộn tiếng";   python3 -I scripts/tron.py . "vi/reel-$TEN.mp4"
fi
echo "Xong: vi/reel-$TEN.mp4 (bản nháp — soi QC rồi chờ chủ duyệt, KHÔNG đăng)"

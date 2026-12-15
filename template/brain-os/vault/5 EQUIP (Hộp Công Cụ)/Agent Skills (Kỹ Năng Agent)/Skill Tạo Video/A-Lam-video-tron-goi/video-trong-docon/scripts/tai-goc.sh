#!/bin/bash
# Tạo dự án video Trọng Docon từ link + tải video gốc + tách lời gốc (whisper) + ảnh xem cảnh.
#   cd ~/Github/freedom_os && ~/.claude/skills/video-trong-docon/scripts/tai-goc.sh <link reel> videos/reel/trong-docon/<YYYY-MM-DD>/<chủ-đề>
# Ra: goc/goc.mp4, goc/goc.info.json, goc/caption-goc.txt, goc/sheet.jpg (16 khung), goc/moc-16.txt,
#     work/goc16.wav, work/goc-words.json (+ .srt). Chép bộ dựng mẫu (mau-build → build/: lam_base.py, lam_comp.py, rec_trang.cjs, tts.py, font, Genbot, logo Freedom).
set -euo pipefail
LINK="$1"; D="$2"; S="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$D"; mkdir -p "$D/goc" "$D/vi" "$D/work" "$D/qc" "$D/build"; cp -Rn "$S/mau-build/." "$D/build/"; cp -n "$S/mau/dang.json" "$D/vi/dang.json"
cd "$D"
yt-dlp -q --no-warnings -f "bv*+ba/b" --merge-output-format mp4 --write-info-json -o "goc/goc.%(ext)s" "$LINK" \
  || { echo "LỖI: không tải được video (bài riêng tư/đã xoá, hoặc Instagram chặn). Thử: yt-dlp --cookies-from-browser chrome \"$LINK\""; exit 1; }
python3 -I -c 'import json;d=json.load(open("goc/goc.info.json"));open("goc/caption-goc.txt","w").write((d.get("description") or "")+"\n\n— "+(d.get("channel") or d.get("uploader") or "")+"\n")'
DAI="$(ffprobe -v error -show_entries format=duration -of csv=p=0 goc/goc.mp4)"
WH="$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 goc/goc.mp4)"
python3 -I -c "import sys;d=float('$DAI');print(','.join(f'{d*(i+.5)/16:.1f}' for i in range(16)))" > goc/moc-16.txt
ffmpeg -nostats -loglevel error -y -i goc/goc.mp4 -vf "fps=16/$DAI,scale=270:-2,tile=4x4" -frames:v 1 goc/sheet.jpg
ffmpeg -nostats -loglevel error -y -i goc/goc.mp4 -ar 16000 -ac 1 work/goc16.wav
~/bin/whisper-cli -m ~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin -f work/goc16.wav -l auto -ojf -osrt -of work/goc-words >/dev/null 2>&1
mv -f work/goc-words.srt goc/goc.srt 2>/dev/null || true
echo "OK $D · ${DAI}s · ${WH} · chủ kênh: $(python3 -I -c 'import json;d=json.load(open("goc/goc.info.json"));print(d.get("channel") or d.get("uploader"))')"
echo "Xem goc/sheet.jpg (cảnh) và goc/goc.srt (lời gốc) rồi viết vi/doan.json, build/voice/lines.json, build/clips.json."

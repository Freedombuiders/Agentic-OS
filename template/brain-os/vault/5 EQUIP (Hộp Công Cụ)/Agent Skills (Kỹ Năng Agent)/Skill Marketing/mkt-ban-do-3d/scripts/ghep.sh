#!/bin/bash
# Khung hình + giọng + nhạc nền → MP4 chính (≈ −16 LUFS) → nối đoạn kết 16:9 (hoà 0,3 s)
# → bản nhẹ "(25MB)" 720p → bản dang.mp4 ≤ 200 MB (1080p 7,5 Mb/s) để tải lên Rocket.
# Dùng: ghep.sh <project> "<thư mục Drive của video>" "<tên video>"
#   NHAC=<wav nhạc nền>  (mặc định bgm.wav của các project vẽ tay) · NHAC_VOL=0.15 · OUTRO=<mp4 16:9>
set -euo pipefail
P="$(cd "${1:?thiếu project}" && pwd)"
T="${2:?thiếu thư mục ra}"
C="${3:?thiếu tên video}"
HF="${HF:-$HOME/Developer/hyperframes-projects}"
NHAC="${NHAC:-$HF/vibe-coding-ve-tay/assets/audio/bgm.wav}"
VOL="${NHAC_VOL:-0.15}"
if [ -d "G:/My Drive" ]; then DRV="G:/My Drive"; else DRV="$(ls -d "$HOME"/Library/CloudStorage/GoogleDrive-*/"My Drive" | head -1)"; fi
OUTRO="${OUTRO:-$DRV/Hoang Video/00 Dùng chung/TH_YouTube_Outro-Theo-Doi_16x9_v01_20261030.mp4}"
END=$(python -X utf8 -I -c "import json;print(json.load(open(r'$P/timeline.json',encoding='utf-8'))['end'])")
FADE=$(python -I -c "print(round($END-2,3))")
mkdir -p "$T"
cd "$P"
[ -f "$T/$C.mp4" ] && { echo "đã có $T/$C.mp4 — đổi tên bản cũ thành \"$C (v1).mp4\" trước"; exit 1; }

ffmpeg -v error -y -i giong/voice.wav -i "$NHAC" -filter_complex \
 "[0]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=$END[v];[1]aresample=48000,aformat=channel_layouts=stereo,atrim=0:$END,volume=$VOL,afade=t=in:d=1,afade=t=out:st=$FADE:d=2[m];[v][m]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000" \
 -t "$END" tieng.wav
ffmpeg -v error -y -framerate 30 -i khung/f%05d.jpg -i tieng.wav -map 0:v -map 1:a -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -shortest chinh.mp4
OFF=$(python -I -c "print(round($(ffprobe -v error -show_entries format=duration -of csv=p=0 chinh.mp4)-0.3,3))")
ffmpeg -v error -y -i chinh.mp4 -i "$OUTRO" -filter_complex \
 "[0:v]fps=30,format=yuv420p,setsar=1[v0];[1:v]fps=30,scale=1920:1080,format=yuv420p,setsar=1[v1];[v0][v1]xfade=transition=fade:duration=0.3:offset=$OFF[v];[0:a]aresample=48000,aformat=channel_layouts=stereo[a0];[1:a]aresample=48000,aformat=channel_layouts=stereo[a1];[a0][a1]acrossfade=d=0.3[a]" \
 -map "[v]" -map "[a]" -c:v libx264 -crf 20 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$T/$C.mp4"
ffmpeg -v error -y -i "$T/$C.mp4" -vf scale=1280:720 -c:v libx264 -b:v 1750k -preset slow -pass 1 -an -f null -
ffmpeg -v error -y -i "$T/$C.mp4" -vf scale=1280:720 -c:v libx264 -b:v 1750k -preset slow -pass 2 -c:a aac -b:a 96k -movflags +faststart "$T/$C (25MB).mp4"
rm -f ffmpeg2pass*
ffmpeg -v error -y -i "$T/$C.mp4" -c:v libx264 -b:v 7500k -maxrate 9000k -bufsize 15000k -preset medium -pix_fmt yuv420p -c:a copy -movflags +faststart dang.mp4
echo "xong: $T/$C.mp4 · $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$T/$C.mp4") giây"
ffmpeg -nostats -i "$T/$C.mp4" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tail -n 2
echo "bản đăng Rocket: $P/dang.mp4 · $(( $(wc -c < dang.mp4) / 1048576 )) MB"

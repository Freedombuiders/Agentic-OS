#!/usr/bin/env bash
# Chuẩn bị một buổi học dài để cắt: tiếng 16 kHz → whisper cả buổi (whisper.cpp, chạy trên máy) → khoảng lặng → bảng lời theo phút
# → tờ khung mỗi 10 phút → cau-hinh.json khởi đầu → nhạc nền mặc định (kho nhạc chung HyperFrames, không tốn phí) → font + SFX.
# Dùng: bash chuan-bi.sh <project> "<tệp quay gốc>"
set -euo pipefail
P="${1:?project}"; SRC="${2:?tệp gốc}"
K="$(cd "$(dirname "$0")/.." && pwd)"; R="$HOME/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video"; [ -d "$R" ] || R="$HOME/.claude/skills/mkt-reel-nhan-vat"   # máy Freedom: không có reel-motion-video, tai-san.sh lấy từ mkt-reel-nhan-vat
mkdir -p "$P/nguon" "$P/khung" "$P/build"
cd "$P/nguon"
[ -s audio16k.wav ] || ffmpeg -v error -y -i "$SRC" -vn -ac 1 -ar 16000 -c:a pcm_s16le audio16k.wav
if [ ! -s transcript.srt ]; then
  # -mc 0: chống lặp câu ảo giác; cả buổi 2,5 giờ ≈ 11 phút trên M5 Pro
  whisper-cli -m ~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin -f audio16k.wav -l vi -t 8 -mc 0 -osrt -of transcript > whisper.log 2>&1
fi
[ -s silence.txt ] || ffmpeg -hide_banner -i audio16k.wav -af "silencedetect=noise=-42dB:d=0.8" -f null - 2>&1 | grep -E "silence_(start|end)" > silence.txt || true   # không có khoảng lặng nào thì grep trả 1, đừng dừng cả script
python3 - "$SRC" <<'PY'
import json, re, subprocess, sys
def ts(s):
    h, m, r = s.split(":"); s, ms = r.split(","); return int(h)*3600+int(m)*60+int(s)+int(ms)/1000
segs = []
for b in open("transcript.srt", encoding="utf-8").read().strip().split("\n\n"):
    L = b.split("\n")
    if len(L) >= 3 and "-->" in L[1]:
        a, c = L[1].split(" --> "); segs.append((ts(a), ts(c), " ".join(L[2:]).strip()))
json.dump(segs, open("segs.json", "w"), ensure_ascii=False)
out, cur, buf = [], None, []
for a, b, t in segs:
    k = int(a // 60)
    if k != cur:
        if buf: out.append(f"[{cur}] " + " ".join(buf))
        cur, buf = k, []
    buf.append(t)
if buf: out.append(f"[{cur}] " + " ".join(buf))
open("tom-tat-phut.txt", "w").write("\n".join(out))
src = sys.argv[1]
info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "format=duration:stream=r_frame_rate,width,height",
                                           "-of", "json", src]))
fps = eval(info["streams"][0]["r_frame_rate"]) if info["streams"] else 30
try:
    C = json.load(open("cau-hinh.json"))
except FileNotFoundError:
    C = {}
C.setdefault("src", src); C.setdefault("fps", round(fps)); C.setdefault("dai_goc", float(info["format"]["duration"]))
C.setdefault("nhac", {"mo": ".media/audio/bgm/bgm_001.wav", "nen": ".media/audio/bgm/bgm_004.wav"})
json.dump(C, open("cau-hinh.json", "w"), ensure_ascii=False, indent=1)
print(f"{len(segs)} đoạn lời · {len(out)} phút · fps {C['fps']} · dài {C['dai_goc']/60:.1f} phút")
PY
cd "$P"
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$SRC")
python3 -c "import sys;d=float(sys.argv[1]);print(' '.join(str(int(t)) for t in range(30,int(d),600)))" "$D" | tr ' ' '\n' | while read t; do
  ffmpeg -v quiet -y -ss "$t" -i "$SRC" -frames:v 1 -vf scale=480:-1 "khung/f_$(printf %05d $t).jpg" </dev/null; done
ffmpeg -v quiet -y -pattern_type glob -i 'khung/f_*.jpg' -vf "tile=4x4:padding=4" -frames:v 1 khung/to-tong.jpg || true
# nhạc mặc định: 001 = trailer 128 BPM (nhấn câu mở / hook) · 002 = product-launch 122 BPM (hook nửa sau) · 004 = explainer nhẹ (lót nền)
for id in 35e403bc2bb3798b 3eff2a9e17b42613 5d6ef3b63d281ba1 d581ba4fb42c125c; do
  npx --yes hyperframes media-use resolve --type bgm --reuse $id --project . >/dev/null 2>&1 || echo "⚠ không lấy được nhạc $id"; done
bash "$R/scripts/tai-san.sh" "$P" >/dev/null 2>&1 || echo "⚠ tai-san.sh lỗi (font/SFX)"
bash "$HOME/Developer/GitHub/tony-brain/.claude/skills/mkt-video-dai-ngang/scripts/tao-sfx.sh" "$P/assets/sfx" >/dev/null 2>&1 || true
ls .media/audio/bgm/ 2>/dev/null; echo "xong chuẩn bị: nguon/tom-tat-phut.txt · khung/to-tong.jpg · nguon/cau-hinh.json"

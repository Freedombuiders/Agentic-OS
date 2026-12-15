#!/bin/bash
# Giọng (.wav) → mốc dạng miệng A–H, X bằng Rhubarb Lip Sync (miễn phí, mã nguồn mở, chạy trên máy).
#   bash nhep-moi.sh <giong.wav> <rhubarb.json>      → {"mouthCues":[{"start","end","value"}…]}
# -r phonetic: nhận âm không cần từ điển tiếng Anh → dùng được cho giọng tiếng Việt. 1 phút giọng ≈ 2–5 giây chạy.
set -euo pipefail
WAV="${1:?thiếu tệp .wav}"; RA="${2:?thiếu tệp ra .json}"
R="${RHUBARB:-$(command -v rhubarb || true)}"
if [ ! -x "$R" ]; then
  echo "Chưa có Rhubarb. Tải bản 1.14.0 cho máy mình (macOS / Windows / Linux) ở" >&2
  echo "  https://github.com/DanielSWolf/rhubarb-lip-sync/releases/tag/v1.14.0" >&2
  echo "giải nén, rồi chạy lại với RHUBARB=<đường tới tệp rhubarb> bash nhep-moi.sh …" >&2
  exit 1
fi
"$R" -r phonetic -f json -o "$RA" "$WAV" >/dev/null 2>&1
python3 -c "import json,sys,collections; c=json.load(open(sys.argv[1]))['mouthCues']; print(len(c),'mốc ·',dict(collections.Counter(x['value'] for x in c)))" "$RA"

#!/usr/bin/env bash
# Tải video demo của các mẫu motion LumReels (143 file, ~120 MB) từ site công khai của LumReels (reels.lumtek.net)
# vào vendor/lumreels/site/dist/media/ — đúng chỗ bộ dựng LumReels và AIOS đọc (đã gitignore).
# Không tải thì Video Studio vẫn phát xem trước thẳng từ reels.lumtek.net (cần mạng).
# Chạy lại an toàn: file đã có thì bỏ qua.  Dùng: npm run studio:demos
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LR="$ROOT/vendor/lumreels"
OUT="$LR/site/dist/media"
mkdir -p "$OUT"
ids=$(node -e 'for (const t of require(process.argv[1])) console.log(t.id)' "$LR/templates/catalog.json")
ok=0; skip=0; fail=0
for id in $ids; do
  f="$OUT/$id.mp4"
  if [ -s "$f" ]; then skip=$((skip + 1)); continue; fi
  if curl -fsSL --retry 2 -m 60 -o "$f.part" "https://reels.lumtek.net/media/$id.mp4"; then
    mv "$f.part" "$f"; ok=$((ok + 1))
  else
    rm -f "$f.part"; fail=$((fail + 1)); echo "  không tải được $id"
  fi
done
echo "Video demo: tải $ok, đã có $skip, lỗi $fail → $OUT"

#!/usr/bin/env bash
# Chép mẫu quy trình Google Flow (77 mẫu + ảnh/video xem trước, ~300 MB) từ Freedom OS trên máy freedom-mac-mini vào
# data/flow-templates/ (gitignore: AI FLOW PRO và kho mẫu là nội dung mua, chỉ dùng nội bộ). Video Studio › Google Flow đọc ở đây.
#   catalog.json         qt01–qt57 AI FLOW PRO          (Freedom OS: assets/workflow-templates/catalog.json)
#   skill-catalog.json   qt58–59, qt74–75, qt77 skill   (assets/workflow-templates/skill-catalog.json)
#   freedom-catalog.json qt76 GENIE1                    (assets/workflow-templates/freedom-catalog.json)
#   kho-catalog.json     qt60–qt73 kho mẫu              (kho-mau/ai-studio-catalog.json)
#   media/<id>/          cover.webp, poster.jpg, preview.mp4, demo.mp4 + media/manifest.json (store/workflow-templates/media)
# Chạy lại an toàn (rsync chỉ chép phần đổi).  Dùng: npm run flow:templates   (đổi máy/thư mục: FREEDOM_HOST, FREEDOM_DIR)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${FREEDOM_HOST:-freedom-mac-mini}"
SRC="${FREEDOM_DIR:-Github/freedom_os}"
OUT="${AIOS_FLOW_TEMPLATES_DIR:-$ROOT/data/flow-templates}"
mkdir -p "$OUT/media"
for f in catalog skill-catalog freedom-catalog; do
  rsync -a "$HOST:$SRC/assets/workflow-templates/$f.json" "$OUT/$f.json"
done
rsync -a "$HOST:$SRC/kho-mau/ai-studio-catalog.json" "$OUT/kho-catalog.json" || echo "  (không có kho-mau/ai-studio-catalog.json, bỏ qua kho mẫu)"
rsync -a --delete "$HOST:$SRC/store/workflow-templates/media/" "$OUT/media/"
n=$(node -e 'let n=0;for(const f of ["catalog","skill-catalog","freedom-catalog","kho-catalog"]){try{const j=require(process.argv[1]+"/"+f+".json");n+=(Array.isArray(j)?j:j.templates).length}catch{}}console.log(n)' "$OUT")
echo "Mẫu Flow: $n mẫu, $(ls "$OUT/media" | grep -c '^qt') thư mục media → $OUT ($(du -sh "$OUT" | cut -f1))"

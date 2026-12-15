#!/usr/bin/env bash
# Chép toàn bộ mẫu quy trình Video Studio (88 mẫu + ảnh/video xem trước + hướng dẫn 6 skill, ~400 MB) từ Freedom OS trên máy
# freedom-mac-mini vào data/flow-templates/ (gitignore: AI FLOW PRO và kho mẫu là nội dung mua, chỉ dùng nội bộ).
# Video Studio › Google Flow đọc ở đây.
#   catalog.json         qt01–qt57 AI FLOW PRO V10.6        (Freedom OS: assets/workflow-templates/catalog.json)
#   skill-catalog.json   qt58–59, qt74–75, qt77–78 skill    (assets/workflow-templates/skill-catalog.json)
#   freedom-catalog.json qt76 GENIE1                        (assets/workflow-templates/freedom-catalog.json)
#   kho-catalog.json     qt60–qt73 VN + qt79–qt88 Bluewind  (kho-mau/ai-studio-catalog.json)
#   media/<id>/          cover.webp, poster.*, preview.mp4, demo.mp4 + media/manifest.json (store/workflow-templates/media)
#   skills/<skill-id>/   SKILL.md + scripts/references của 6 mẫu skill (để bot chạy đúng công thức)
# Chạy lại an toàn (rsync chỉ chép phần đổi).  Dùng: npm run flow:templates   (đổi máy/thư mục: FREEDOM_HOST, FREEDOM_DIR)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
HOST="${FREEDOM_HOST:-freedom-mac-mini}"
SRC="${FREEDOM_DIR:-Github/freedom_os}"
OUT="${AIOS_FLOW_TEMPLATES_DIR:-$ROOT/data/flow-templates}"
mkdir -p "$OUT/media" "$OUT/skills/hyperframes"
for f in catalog skill-catalog freedom-catalog; do
  rsync -a "$HOST:$SRC/assets/workflow-templates/$f.json" "$OUT/$f.json"
done
rsync -a "$HOST:$SRC/kho-mau/ai-studio-catalog.json" "$OUT/kho-catalog.json" || echo "  (không có kho-mau/ai-studio-catalog.json, bỏ qua kho mẫu)"
rsync -a --delete "$HOST:$SRC/store/workflow-templates/media/" "$OUT/media/"

# Hướng dẫn & script của 6 mẫu skill (bỏ file render nặng để giữ nhẹ)
for s in reel-tony reel-genie reel-visual-codes reel-tu-link-trong-docon; do
  rsync -a --delete --exclude='.DS_Store' --exclude='*.mp4' --exclude='*.mov' --exclude='*.wav' \
    "$HOST:$SRC/skills-local/claude/$s/" "$OUT/skills/$s/" 2>/dev/null || echo "  (chưa thấy skill $s, bỏ qua)"
done
rsync -a --delete --exclude='.DS_Store' --exclude='.hyperframes' --exclude='comp/assets' --exclude='*.mp4' --exclude='*.wav' \
  "$HOST:.claude/skills/video-quy-trinh-he-thong/" "$OUT/skills/video-quy-trinh-he-thong/" 2>/dev/null || echo "  (chưa thấy skill video-quy-trinh-he-thong, bỏ qua)"
rsync -a "$HOST:$SRC/skills/video-edit/references/demo-canvas.md" "$OUT/skills/hyperframes/demo-canvas.md" 2>/dev/null || echo "  (chưa thấy demo-canvas.md, bỏ qua)"

n=$(node -e 'let n=0;for(const f of ["catalog","skill-catalog","freedom-catalog","kho-catalog"]){try{const j=require(process.argv[1]+"/"+f+".json");n+=(Array.isArray(j)?j:j.templates).length}catch{}}console.log(n)' "$OUT")
sk=$(find "$OUT/skills" -maxdepth 2 \( -name 'SKILL.md' -o -name 'demo-canvas.md' \) | wc -l | tr -d ' ')
echo "Mẫu Flow: $n mẫu, $(ls "$OUT/media" | grep -c '^qt') thư mục media, $sk hướng dẫn skill → $OUT ($(du -sh "$OUT" | cut -f1))"

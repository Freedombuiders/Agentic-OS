#!/bin/bash
# Tạo project lồng tiếng cho một KOL Freedom OS: $REEL_PROJECTS/lt-<tên>/ với khuôn build/ của skill, font, avatar + thương hiệu KOL, video mẫu.
#   source ~/Github/freedom_os/kol-reel/env.sh
#   KOL=tony-trieu bash khoi-tao.sh <tên-project> <mau.mp4> [caption-goc.txt]
# Sau đó: sửa build/cau-hinh.json, đặt giọng vào nguon/giong/, chạy bash build/dung.sh.
set -euo pipefail
S="$(cd "$(dirname "$0")/.." && pwd)"
: "${KOL_REEL:=$HOME/Github/freedom_os/kol-reel}"; : "${REEL_PROJECTS:=$KOL_REEL/projects}"; : "${K:=$HOME/.claude/skills/mkt-reel-nhan-vat}"
KOL="${KOL:-tony-trieu}"; KD="$KOL_REEL/kol/$KOL"
[ -f "$KD/kol.json" ] || { echo "không thấy KOL $KOL ($KD/kol.json)" >&2; exit 1; }
TEN="lt-${1:?thiếu tên project}"; MAU="${2:?thiếu video mẫu}"; CAP="${3:-}"
P="$REEL_PROJECTS/$TEN"
[ -e "$P" ] && { echo "đã có $P — chọn tên khác hoặc làm tiếp trong đó" >&2; exit 1; }
mkdir -p "$REEL_PROJECTS"
(cd "$REEL_PROJECTS" && npx hyperframes init "$TEN" --example blank --resolution portrait --non-interactive >/dev/null)
mkdir -p "$P/build" "$P/nguon/giong" "$P/assets/img"
cp "$S"/mau-build/{lam-clip.py,dat-giong.py,build.mjs,dung.sh,cau-hinh.json} "$P/build/"
cp "$KD/thuong-hieu.json" "$P/thuong-hieu.json"
# avatar hàng kênh: ảnh avatar.* của KOL nếu có, không thì ảnh chân dung gốc (kol_refs is_primary)
AV="$(ls "$KD"/avatar.* 2>/dev/null | head -1 || true)"; [ -n "$AV" ] || AV="$KD/chan-dung.png"
cp "$AV" "$P/assets/img/avatar.${AV##*.}"
cp "$MAU" "$P/nguon/mau.mp4"
[ -n "$CAP" ] && cp "$CAP" "$P/nguon/caption-goc.txt"
echo "$KOL" > "$P/nguon/kol.txt"
bash "$K/scripts/tai-san.sh" "$P" | tail -1
echo "project: $P (KOL $KOL)"
echo "  build/cau-hinh.json đang là ví dụ video Elon Musk — sửa hết cho video này trước khi chạy build/dung.sh"

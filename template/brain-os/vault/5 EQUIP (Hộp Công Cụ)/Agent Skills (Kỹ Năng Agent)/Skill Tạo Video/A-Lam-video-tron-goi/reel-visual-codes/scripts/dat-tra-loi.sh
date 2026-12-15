#!/bin/zsh
# Cài mẫu tự trả lời + luật riêng bài lên Freedom OS (chỉ sau khi chủ duyệt đăng bài), rồi chấm thử không gửi gì.
#   dat-tra-loi.sh <dự án> [câu thử…]     (mặc định thử: "Prompt" "prompt pls 🙏" "PROMPTS" "hello")
set -euo pipefail
DIR=${1:?dự án}; shift
FOS=${FREEDOM_OS:-$HOME/Github/freedom_os}
PORT=$(grep -E '^DASHBOARD_PORT=' $FOS/.env | cut -d= -f2); TOKEN=$(grep -E '^DASHBOARD_TOKEN=' $FOS/.env | cut -d= -f2)
API="http://localhost:${PORT:-3151}/api/fb/comments"
MAU=$DIR/tra-loi/mau.json; LUAT=$DIR/tra-loi/luat.json
echo "→ mẫu";  curl -sf -X POST "$API/templates?token=$TOKEN" -H 'content-type: application/json' --data @$MAU; echo
echo "→ luật riêng bài"; curl -sf -X PUT "$API/rules?token=$TOKEN" -H 'content-type: application/json' --data @$LUAT; echo
PAGE=$(python3 -c "import json,sys;print(json.load(open('$MAU'))['pageId'])"); POST=$(python3 -c "import json,sys;print(json.load(open('$MAU'))['postId'])")
(( $# )) || set -- "Prompt" "prompt pls 🙏" "PROMPTS" "hello"
for t in "$@"; do
  echo "→ thử: $t"
  curl -sf -X POST "$API/test?token=$TOKEN" -H 'content-type: application/json' \
    --data "$(python3 -c 'import json,sys;print(json.dumps({"pageId":sys.argv[1],"postId":sys.argv[2],"text":sys.argv[3]}))' "$PAGE" "$POST" "$t")" | head -c 400; echo
done

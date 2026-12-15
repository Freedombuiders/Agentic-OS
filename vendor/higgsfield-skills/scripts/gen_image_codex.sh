#!/usr/bin/env bash
# gen_image_codex.sh — Sinh ảnh chuẩn danh tính bằng ChatGPT Codex CLI (features.image_generation=true).
# Chạy trong CODEX_HOME cô lập (chỉ mượn auth.json từ ~/.codex) để không bị nhiễu MCP/skill.
#
# Cách dùng:
#   scripts/gen_image_codex.sh --out out.png --aspect 9:16 [--image ref1.png --image ref2.png] \
#     [--model gpt-6.1-sol] --prompt "Mô tả ảnh..."
set -euo pipefail

OUT=""
ASPECT="9:16"
PROMPT=""
MODEL="${AIOS_CODEX_IMAGE_MODEL:-gpt-6.1-sol}"
IMAGES=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --out) OUT="$2"; shift 2 ;;
    --aspect) ASPECT="$2"; shift 2 ;;
    --prompt) PROMPT="$2"; shift 2 ;;
    --model) MODEL="$2"; shift 2 ;;
    --image|-i) IMAGES+=("$2"); shift 2 ;;
    -h|--help) grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown arg: $1" >&2; exit 1 ;;
  esac
done

[[ -n "$OUT" ]] || { echo "ERROR: --out is required" >&2; exit 1; }
if [[ -z "$PROMPT" && ! -t 0 ]]; then
  PROMPT="$(cat)"
fi
[[ -n "$PROMPT" ]] || { echo "ERROR: --prompt (or stdin) is required" >&2; exit 1; }
command -v codex >/dev/null 2>&1 || { echo "ERROR: codex CLI not found on PATH" >&2; exit 1; }

case "$ASPECT" in
  16:9|3:2|4:3) SHAPE="Horizontal ${ASPECT} frame (1536x1024)." ;;
  9:16) SHAPE="Vertical 9:16 frame (1024x1536)." ;;
  1:1)  SHAPE="Square 1:1 frame (1024x1024)." ;;
  4:5|3:4|2:3) SHAPE="Vertical ${ASPECT} portrait frame (1024x1536)." ;;
  *)    SHAPE="Aspect ratio ${ASPECT}." ;;
esac

OP_HOME="${CODEX_HOME:-$HOME/.codex}"
TMP_HOME="$(mktemp -d)"
trap 'rm -rf "$TMP_HOME"' EXIT
mkdir -p "$TMP_HOME/work"
chmod 700 "$TMP_HOME"

if [[ -f "$OP_HOME/auth.json" ]]; then
  cp "$OP_HOME/auth.json" "$TMP_HOME/auth.json"
  chmod 600 "$TMP_HOME/auth.json"
elif [[ -z "${OPENAI_API_KEY:-}" ]]; then
  echo "ERROR: Chưa đăng nhập Codex (~/.codex/auth.json không tồn tại). Chạy: codex login" >&2
  exit 1
fi

ARGS=(
  exec --skip-git-repo-check -s read-only -m "$MODEL"
  -c features.image_generation=true
  -c features.shell_tool=false
  -c features.apps=false
  -c web_search=disabled
  -c 'mcp_servers={}'
  -c model_reasoning_effort=low
)
for img in "${IMAGES[@]+"${IMAGES[@]}"}"; do
  [[ -f "$img" ]] || { echo "ERROR: reference image not found: $img" >&2; exit 1; }
  ARGS+=(-i "$img")
done

FULL_PROMPT="Use the image generation tool to make ONE image. ${PROMPT} ${SHAPE} Do not ask questions; just generate the image."
ARGS+=(--json -- "$FULL_PROMPT")

LOG="$TMP_HOME/codex.jsonl"
(cd "$TMP_HOME/work" && CODEX_HOME="$TMP_HOME" codex "${ARGS[@]}" >"$LOG" 2>"$TMP_HOME/stderr.log") || true

THREAD_ID="$(python3 -c '
import json, sys
tid = ""
for line in open(sys.argv[1], encoding="utf-8", errors="replace"):
    line = line.strip()
    if not line: continue
    try:
        ev = json.loads(line)
        if ev.get("type") == "thread.started" and ev.get("thread_id"):
            tid = ev["thread_id"]
    except Exception:
        pass
print(tid)
' "$LOG")"

PNG=""
if [[ -n "$THREAD_ID" && -d "$TMP_HOME/generated_images/$THREAD_ID" ]]; then
  PNG="$(ls -t "$TMP_HOME/generated_images/$THREAD_ID"/*.png 2>/dev/null | head -n 1 || true)"
fi
if [[ -z "$PNG" ]]; then
  PNG="$(find "$TMP_HOME/generated_images" -name "*.png" 2>/dev/null | head -n 1 || true)"
fi

if [[ -z "$PNG" || ! -f "$PNG" ]]; then
  echo "ERROR: Codex không tạo ra ảnh." >&2
  tail -n 20 "$LOG" >&2 || true
  cat "$TMP_HOME/stderr.log" >&2 || true
  exit 1
fi

mkdir -p "$(dirname "$OUT")"
cp "$PNG" "$OUT"
echo "$OUT"

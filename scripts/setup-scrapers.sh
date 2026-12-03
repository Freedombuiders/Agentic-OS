#!/usr/bin/env bash
# Cài môi trường Python cho scrapers (Facebook). Chạy lại nhiều lần vẫn an toàn.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VENV="$ROOT/data/scrapers/venv"
PKGS=(selenium-wire==5.1.0 "blinker<1.8" "setuptools<70" packaging "pyopenssl==24.2.1" "cryptography<44" pytz beautifulsoup4 requests pandas instaloader==4.16.1 curl_cffi==0.17.0)
mkdir -p "$ROOT/data/scrapers"
if command -v uv >/dev/null 2>&1; then
  [ -x "$VENV/bin/python" ] || uv venv --python 3.12 "$VENV"
  uv pip install --python "$VENV/bin/python" "${PKGS[@]}"
else
  command -v python3 >/dev/null || { echo "Thiếu python3. Hãy cài Python 3.10+ rồi chạy lại."; exit 1; }
  [ -x "$VENV/bin/python" ] || python3 -m venv "$VENV"
  "$VENV/bin/python" -m pip install -q "${PKGS[@]}"
fi
"$VENV/bin/python" -c "import seleniumwire, pandas, bs4, pytz, requests" 
echo "Đã cài xong môi trường scrapers tại $VENV"

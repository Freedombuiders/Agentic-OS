#!/bin/bash
# Tạo project bản đồ 3D: chép khuôn engine/ vào <project>, cài puppeteer-core.
# Dùng: khoi-tao.sh <thư mục project> [vi-du/<tên mẫu>]
#   có mẫu thì chép luôn canh.json, kich-ban.json, loi-hien.txt, loi-thoai.txt của mẫu (không ghi đè tệp đã có)
set -euo pipefail
K="$(cd "$(dirname "$0")/.." && pwd)"
P="${1:?thiếu thư mục project}"
MAU="${2:-}"
mkdir -p "$P/giong" "$P/khung" "$P/thu"
cp "$K/engine/ban-do.html" "$K/engine/render.mjs" "$K/engine/thu.mjs" "$K/engine/package.json" "$P/"
if [ -n "$MAU" ]; then
  for f in canh.json kich-ban.json loi-hien.txt loi-thoai.txt; do
    [ -f "$K/$MAU/$f" ] && [ ! -f "$P/$f" ] && cp "$K/$MAU/$f" "$P/"
  done
fi
(cd "$P" && npm i --silent --no-audit --no-fund >/dev/null 2>&1)
echo "project sẵn sàng: $P"

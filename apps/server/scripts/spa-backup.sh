#!/bin/zsh
# Sao lưu Postgres của Lenxy SMP, giữ 30 bản mới nhất trong data/backups/. launchd gọi hằng ngày
# (~/Library/LaunchAgents/com.lenxy.spa-backup.plist, xem CLAUDE.md mục "Postgres cho Lenxy SMP").
# URL đọc từ SPA_DATABASE_URL trong .env ở gốc repo, để đổi DB không phải sửa lịch.
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/bin:/bin"
ROOT="${0:A:h:h:h:h}"
URL="$(grep -E '^SPA_DATABASE_URL=' "$ROOT/.env" | tail -1 | cut -d= -f2-)"
if [[ -z "$URL" ]]; then
  echo "$(date '+%F %T') Bỏ qua: .env không có SPA_DATABASE_URL (spa đang chạy SQLite?)"
  exit 0
fi
cd "$ROOT/apps/server"
echo "$(date '+%F %T') Bắt đầu sao lưu"
npm run -s spa:db -- backup "$URL" --keep=30

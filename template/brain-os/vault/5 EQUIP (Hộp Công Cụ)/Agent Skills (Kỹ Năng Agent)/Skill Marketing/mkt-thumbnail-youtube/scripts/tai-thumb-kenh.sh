#!/usr/bin/env bash
# Tải 12 ảnh bìa mới nhất của kênh YouTube đang nối trong Composio (Tony Hoang AI Automation Sharing) → <thư mục>/k0.jpg … k11.jpg
# Chỉ đọc, không đăng. Dùng cho to-so-sanh.py.
set -euo pipefail
OUT=${1:?thư mục ra}
mkdir -p "$OUT"
composio execute YOUTUBE_LIST_CHANNEL_VIDEOS -d '{"mine": true, "maxResults": 12}' > "$OUT/list.json"
python3 -I - "$OUT" <<'PY'
import json, sys, urllib.request
out = sys.argv[1]
d = json.load(open(f"{out}/list.json"))
items = (d.get("data") or d).get("items", [])
for i, it in enumerate(items):
    s = it["snippet"]; t = s["thumbnails"]
    u = (t.get("maxres") or t.get("standard") or t.get("high"))["url"]
    urllib.request.urlretrieve(u, f"{out}/k{i}.jpg")
    print(i, s["publishedAt"][:10], s["title"][:70])
PY

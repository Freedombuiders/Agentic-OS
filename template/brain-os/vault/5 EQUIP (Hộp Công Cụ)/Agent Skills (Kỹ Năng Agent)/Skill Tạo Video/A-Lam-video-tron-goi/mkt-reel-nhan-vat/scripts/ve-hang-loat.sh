#!/bin/bash
# Vẽ hàng loạt dạng miệng / mắt nhắm cho các tư thế bằng ve-anh.py, chạy song song (mặc định 6 lượt một lúc; SONG=4 để đổi).
#   bash ve-hang-loat.sh <thư mục bộ> <thư mục ảnh sửa> <thư mục prompt> < viec.txt
#   viec.txt: mỗi dòng "<tư thế> <dạng>", vd "chi-len mieng-he" → gắn <bộ>/chi-len-goc.png + prompt <thư mục prompt>/mieng-he.md
#   Ra: <thư mục ảnh sửa>/<tư thế>-<dạng>.png — có rồi thì bỏ qua (chạy lại chỉ vẽ phần thiếu). Mỗi lượt ≈ 40–60 giây.
set -euo pipefail
BO="${1:?thiếu thư mục bộ}"; SUA="${2:?thiếu thư mục ảnh sửa}"; PR="${3:?thiếu thư mục prompt}"; SONG="${SONG:-6}"
VE="$(cd "$(dirname "$0")" && pwd)/ve-anh.py"
mkdir -p "$SUA"
mot() {  # $1 tư thế · $2 dạng
  [ -f "$SUA/$1-$2.png" ] && { echo "có rồi: $1-$2"; return 0; }
  uv run -q --with pillow python3 "$VE" --prompt "$PR/$2.md" --ra "$SUA/$1-$2.png" --anh "$BO/$1-goc.png" > "$SUA/.$1-$2.log" 2>&1 \
    && echo "xong: $1-$2" || echo "LỖI: $1-$2 (xem $SUA/.$1-$2.log)"
}
export -f mot; export BO SUA PR VE
echo "bắt đầu $(date +%H:%M:%S)"
grep -v '^\s*$' | xargs -P "$SONG" -L 1 bash -c 'mot "$0" "$1"'
echo "hết $(date +%H:%M:%S)"

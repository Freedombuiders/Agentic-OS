#!/usr/bin/env python3
"""Một prompt (+ ảnh gắn kèm) → một ảnh, vẽ bằng Codex CLI đăng nhập tài khoản ChatGPT (dùng gói ChatGPT, không tốn tiền API).

Chạy:  uv run -q --with pillow python3 ve-anh.py --prompt p.md --ra ra.png --anh a.png [--anh b.png]
Ảnh gắn theo thứ tự Image 1, Image 2… trong prompt. Codex lưu ảnh ở ~/.codex/generated_images/<phiên>/, script lấy ảnh mới nhất về --ra.
Codex chạy trong một thư mục trống: chạy trong thư mục có AGENTS.md thì Codex đọc luật ở đó rồi có khi bỏ việc vẽ.
"""
import argparse
import glob
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from PIL import Image

GEN = Path.home() / ".codex/generated_images"
ap = argparse.ArgumentParser()
ap.add_argument("--prompt", required=True)
ap.add_argument("--ra", required=True)
ap.add_argument("--anh", action="append", default=[], help="ảnh gắn kèm, đúng thứ tự Image 1, 2…")
ap.add_argument("--cho", type=int, default=900, help="số giây chờ tối đa")
a = ap.parse_args()

cwd = Path(tempfile.mkdtemp(prefix="ve-anh-"))
log = cwd.parent / (cwd.name + ".log")
cmd = [os.environ.get("CODEX_BIN") or "codex", "exec",   # CODEX_BIN: chọn bản Codex khác (vd bản trong Freedom OS)
       "--skip-git-repo-check", "-C", str(cwd), "-s", "workspace-write"]
if os.environ.get("CODEX_MODEL"):   # model mặc định của Codex có khi không dùng được với tài khoản ChatGPT (vd Freedom OS dùng gpt-6-luna)
    cmd += ["-m", os.environ["CODEX_MODEL"]]
if a.anh:   # một cờ --image, các ảnh cách nhau dấu phẩy; không có ảnh thì bỏ hẳn cờ (--image "" bị Codex từ chối)
    cmd += ["--image", ",".join(str(Path(p).expanduser().resolve()) for p in a.anh)]
cmd += ["-"]   # prompt đi qua stdin — viết prompt ngay sau --image thì cờ nuốt luôn prompt
proc = subprocess.Popen(cmd, stdin=open(a.prompt, "rb"), stdout=open(log, "wb"), stderr=subprocess.STDOUT)
sid, het = None, time.time() + a.cho
while time.time() < het:
    m = re.search(r"session id:\s*([0-9a-f-]{36})", log.read_text(errors="ignore"))
    sid = m.group(1) if m else sid
    if proc.poll() is not None:
        break
    time.sleep(5)
if proc.poll() is None:
    proc.terminate()
if not sid:
    sys.exit(f"Codex không mở được phiên — xem {log}")
files = sorted(glob.glob(str(GEN / sid / "*.png")), key=os.path.getmtime)
if not files:
    sys.exit(f"Codex không trả ảnh — xem {log}")
Path(a.ra).expanduser().parent.mkdir(parents=True, exist_ok=True)
Image.open(files[-1]).convert("RGB").save(Path(a.ra).expanduser())   # bỏ kênh trong suốt giả
print("lưu", a.ra, "← ", files[-1])

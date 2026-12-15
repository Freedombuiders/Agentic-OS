#!/usr/bin/env python3
"""Một prompt → một ảnh qua Codex image_gen, gắn đúng các ảnh mình chọn (không tự gắn logo Rocket AI).

Dùng (máy không có Pillow → chạy qua uv: `uv run -q --with pillow python3 codex-anh.py …`):
  codex-anh.py --prompt prompt.md --dest "<…>/ten.png" --image mau-style.png [--image anh-khac.png]
  codex-anh.py --prompt sua.md --dest "<…>/ten — A-sua.png" --image "<…>/ten — A.png"     # sửa ảnh (edit)

Codex chạy trong một thư mục trống (--cwd, mặc định thư mục tạm): chạy trong vault thì Codex đọc
AGENTS.md → Me.md → LUAT rồi tắt trước khi vẽ (lần 28/10/2026). Prompt phải tự đủ, và dặn Codex
không chép file — script tự lấy ảnh từ ~/.codex/generated_images/<phiên>/ và bỏ alpha giả.
"""
import argparse, glob, os, sys, tempfile, time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "rocket-infographic/scripts"))
from generate import launch, session_id, GEN  # noqa: E402  (dùng lại cách gọi codex exec của rocket-infographic)

ap = argparse.ArgumentParser()
ap.add_argument("--prompt", required=True)
ap.add_argument("--dest", required=True)
ap.add_argument("--image", action="append", default=[], help="ảnh gắn kèm theo đúng thứ tự Image 1, 2…")
ap.add_argument("--cwd", help="thư mục làm việc trống cho Codex")
ap.add_argument("--timeout", type=int, default=900)
a = ap.parse_args()

cwd = Path(a.cwd or tempfile.mkdtemp(prefix="codex-anh-"))
cwd.mkdir(parents=True, exist_ok=True)
log = Path(tempfile.gettempdir()) / (Path(a.dest).stem + ".codex.log")
proc = launch(Path(a.prompt), [Path(i) for i in a.image], cwd, log)
sid = session_id(log, timeout=120)
print("phiên", sid, "· log", log, flush=True)
if not sid:
    sys.exit("Codex không mở được phiên — xem log")
end = time.time() + a.timeout
while proc.poll() is None and time.time() < end:
    time.sleep(5)
if proc.poll() is None:
    proc.terminate()
files = sorted(glob.glob(str(GEN / sid / "*.png")), key=os.path.getmtime)
if not files:
    sys.exit(f"Codex không trả ảnh — xem {log}")
im = Image.open(files[-1])
print("ảnh", files[-1], im.size, im.mode, flush=True)
Path(a.dest).parent.mkdir(parents=True, exist_ok=True)
im.convert("RGB").save(a.dest)
print("lưu", a.dest)

#!/usr/bin/env python3
"""Tạo infographic qua Codex `image_gen` — chạy nhiều prompt song song, gom ảnh về thư mục ra.

Dùng khi skill chạy trong Claude Code (Claude không tự tạo ảnh được).

Ví dụ:
  generate.py --prompt a.md --prompt b.md --out "<thư mục>" --names A B
  generate.py --prompt a.md --out "<thư mục>" --ref mau.jpg          # chuyển ảnh có bố cục mẫu
  generate.py --edit anh.png --prompt sua.md --out "<thư mục>" --names A-sua

Vì sao gom ảnh từ ~/.codex/generated_images/<session>/: Codex đôi khi mất kết nối
SAU khi đã tạo xong ảnh và không kịp tự chép vào vault — ảnh vẫn nằm ở đó.
"""
import argparse, glob, os, re, shutil, subprocess, sys, tempfile, time
from PIL import Image
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
ASSETS = [SKILL / "assets/logo-white.png", SKILL / "assets/r-mark-white.png", SKILL / "assets/brand-guideline.png"]
GEN = Path.home() / ".codex/generated_images"


def launch(prompt_file: Path, images, cwd: Path, log: Path):
    cmd = ["codex", "exec", "--skip-git-repo-check", "-C", str(cwd), "-s", "workspace-write"]
    cmd += ["--image", ",".join(str(i) for i in images)] if images else []   # không ảnh: `--image ""` bị Codex từ chối
    cmd += ["-"]
    # Một cờ --image với danh sách phẩy + prompt qua stdin: viết `-i a -i b "prompt"` thì cờ nuốt luôn prompt.
    return subprocess.Popen(cmd, stdin=open(prompt_file, "rb"), stdout=open(log, "wb"), stderr=subprocess.STDOUT)


def session_id(log: Path, timeout=0):
    end = time.time() + timeout
    while True:
        m = re.search(r"session id:\s*([0-9a-f-]{36})", log.read_text(errors="ignore")) if log.exists() else None
        if m:
            return m.group(1)
        if time.time() >= end:
            return None
        time.sleep(2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt", action="append", required=True, help="file prompt .md (lặp lại được)")
    ap.add_argument("--out", required=True, help="thư mục lưu ảnh")
    ap.add_argument("--names", nargs="*", help="tên bản cho từng prompt (mặc định A, B, C…)")
    ap.add_argument("--ref", help="ảnh bố cục mẫu (chế độ chuyển ảnh)")
    ap.add_argument("--edit", help="ảnh cần sửa (chế độ edit) — chỉ gắn ảnh này")
    ap.add_argument("--prefix", default="", help="tiền tố tên file, vd '11 — Dependency Map — '")
    ap.add_argument("--cwd", default=os.getcwd(), help="thư mục làm việc cho Codex (gốc vault)")
    ap.add_argument("--timeout", type=int, default=600)
    a = ap.parse_args()

    out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    names = a.names or [chr(65 + i) for i in range(len(a.prompt))]
    # edit: gắn ảnh cần sửa + logo thật để sửa logo không phải tả theo trí nhớ
    images = [Path(a.edit), ASSETS[0]] if a.edit else ASSETS + ([Path(a.ref)] if a.ref else [])
    tmp = Path(tempfile.mkdtemp(prefix="rocket-infographic-"))

    jobs = []
    for pf, name in zip(a.prompt, names):
        log = tmp / f"{name}.log"
        proc = launch(Path(pf), images, Path(a.cwd), log)
        jobs.append({"name": name, "proc": proc, "log": log, "sid": None, "dest": out / f"{a.prefix}{name}.png"})
        time.sleep(2)
    end_sid = time.time() + 120  # chờ session id của mọi job cùng lúc, không tuần tự
    while time.time() < end_sid and any(j["sid"] is None for j in jobs):
        for j in jobs:
            if j["sid"] is None:
                j["sid"] = session_id(j["log"], timeout=0)
        time.sleep(2)
    for j in jobs:
        print(f"[{j['name']}] session {j['sid']}  log {j['log']}", flush=True)

    end = time.time() + a.timeout
    pending = [j for j in jobs if j["sid"]]
    while pending and time.time() < end:
        for j in list(pending):
            files = sorted(glob.glob(str(GEN / j["sid"] / "*.png")), key=os.path.getmtime)
            if files:
                time.sleep(3)  # chờ ghi file xong
                # image_gen trả RGBA với alpha giả (30–99% điểm ảnh bán trong suốt) → trên nền
                # sáng chữ bị bạc trắng. Bỏ alpha, giữ nguyên RGB (không ghép nền).
                Image.open(files[-1]).convert("RGB").save(j["dest"])
                print(f"[{j['name']}] OK → {j['dest']}", flush=True)
                pending.remove(j)
        time.sleep(8)

    for j in jobs:
        if j["proc"].poll() is None:
            j["proc"].terminate()  # ảnh đã có; phần Codex còn lại chỉ là chép file / tổng kết
    failed = [j["name"] for j in jobs if not j["dest"].exists()]
    if failed:
        print("CHƯA CÓ ẢNH:", ", ".join(failed), "— xem log ở", tmp, file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()

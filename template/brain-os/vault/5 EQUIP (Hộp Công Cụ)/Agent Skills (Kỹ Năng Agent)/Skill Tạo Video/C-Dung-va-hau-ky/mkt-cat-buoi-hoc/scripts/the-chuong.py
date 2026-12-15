#!/usr/bin/env python3
"""Thẻ chương (lower-third, nền trong suốt 1920×1080) + mốc chương YouTube.

Dùng: the-chuong.py <project> [giây đoạn mở]    (giây đoạn mở = độ dài hook đặt trước thân, để tính mốc YouTube)
Đọc nguon/cau-hinh.json → chuong: [[giây gốc, "tiêu đề"], …] · nhan_chuong (dòng nhãn nhỏ, mặc định TONY HOANG / AI & GROWTH)
Ra: assets/chuong/cNN.png · nguon/chuong.json (giờ mới trong thân) · nguon/chuong-youtube.txt
"""
import json, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import import_module
moi = import_module("cat-than").moi
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
FONTS = Path.home() / "Developer/GitHub/tony-brain/_ASSETS/Attachments/Brand/Tony Hoang/04-fonts"

HTML = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:BVP;src:url('{f}/BeVietnamPro-Bold.ttf');font-weight:700}}
@font-face{{font-family:BVP;src:url('{f}/BeVietnamPro-ExtraBold.ttf');font-weight:800}}
html,body{{margin:0;width:1920px;height:1080px;background:transparent;overflow:hidden}}
.the{{position:absolute;left:48px;bottom:58px;display:flex;align-items:stretch;border-radius:18px;overflow:hidden;box-shadow:0 14px 40px rgba(10,8,30,.45)}}
.so{{background:#6F00FF;color:#fff;font:800 50px/1 BVP;padding:0 26px;display:flex;align-items:center}}
.chu{{background:rgba(19,22,40,.94);padding:16px 30px 18px 26px}}
.nhan{{font:700 17px/1 BVP;letter-spacing:.16em;color:#C9A7FF;margin-bottom:10px;white-space:nowrap}}
.nhan i{{font-style:normal;color:#8d8fa3;margin:0 .45em}}
.td{{font:700 38px/1.15 BVP;color:#fff;white-space:nowrap}}
</style></head><body><div class="the"><div class="so">{so:02d}</div><div class="chu">
<div class="nhan">{nhan}<i>·</i>CHƯƠNG {so}</div><div class="td">{td}</div></div></div></body></html>"""


def font_dir(P):
    for d in [P / "assets/fonts", FONTS]:
        if (d / "BeVietnamPro-Bold.ttf").exists():
            return d
    sys.exit("không thấy BeVietnamPro-Bold.ttf (chạy tai-san.sh của reel-motion-video)")


def main(P, hook=0.0):
    C = json.loads((P / "nguon/cau-hinh.json").read_text())
    nhan = C.get("nhan_chuong", "TONY HOANG<i>/</i>AI &amp; GROWTH")
    f = font_dir(P).as_uri()
    (P / "assets/chuong").mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp())
    out = []
    for i, (t, td) in enumerate(C["chuong"], 1):
        h = tmp / f"c{i:02d}.html"
        h.write_text(HTML.format(f=f, so=i, td=td, nhan=nhan))
        png = P / f"assets/chuong/c{i:02d}.png"
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1920,1080",
                        "--default-background-color=00000000", f"--screenshot={png}", h.as_uri()], check=True, capture_output=True)
        out.append({"so": i, "goc": t, "moi": round(moi(P, t), 2), "tieu_de": td, "png": str(png.relative_to(P))})
    json.dump(out, open(P / "nguon/chuong.json", "w"), ensure_ascii=False, indent=1)

    def ts(x):
        x = int(x); h, m, s = x // 3600, x % 3600 // 60, x % 60
        return f"{h}:{m:02d}:{s:02d}" if h else f"{m}:{s:02d}"
    yt = ([f"0:00 {C.get('chuong_mo', '60 giây tóm tắt buổi học')}"] if hook else []) + [f"{ts(hook + c['moi'])} {c['tieu_de']}" for c in out]
    (P / "nguon/chuong-youtube.txt").write_text("\n".join(yt) + "\n")
    print("\n".join(yt))


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser().resolve(), float(sys.argv[2]) if len(sys.argv) > 2 else 0.0)

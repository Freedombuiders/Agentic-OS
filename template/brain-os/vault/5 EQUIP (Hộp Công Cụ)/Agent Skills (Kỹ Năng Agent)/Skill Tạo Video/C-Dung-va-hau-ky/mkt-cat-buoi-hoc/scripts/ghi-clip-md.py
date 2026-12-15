#!/usr/bin/env python3
"""Ghi Kịch bản.md cho thư mục video ngắn trên Drive: bảng tiêu đề · dài · câu mở · đoạn gốc · nhạc · có mặt thành viên + caption.
Dùng: ghi-clip-md.py <project> <thư mục video>
Đọc cau-hinh.json (clip[].thanh_vien = ai xuất hiện, để hỏi trước khi đăng) và nguon/clip-ngan.json.
"""
import json, sys
from pathlib import Path

P = Path(sys.argv[1]).expanduser().resolve()
C = json.loads((P / "nguon/cau-hinh.json").read_text())
J = {c["so"]: c for c in json.loads((P / "nguon/clip-ngan.json").read_text())}


def ts(t):
    t = int(round(float(str(t).lstrip("=")))); return f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}" if t >= 3600 else f"{t // 60}:{t % 60:02d}"


L = [f"# {len(J)} video ngắn — {C.get('ten_buoi', P.name)}", "",
     f"Cắt từ `{Path(C['src']).name}`. Khổ 16:9, −16 LUFS. Mỗi video: câu mở → chớp sáng + tiếng vút → nội dung (khoảng lặng > 1 s đã rút) → đoạn kết 3 giây.",
     f"Dựng lại: skill `mkt-cat-buoi-hoc`, project `{P}` (khối `clip` trong `nguon/cau-hinh.json`).", "",
     "| # | Dài | Tiêu đề | Câu mở | Đoạn gốc | Nhạc | Thành viên |", "|---|---|---|---|---|---|---|"]
for c in C["clip"]:
    j = J.get(c["so"])
    if not j: continue
    goc = " + ".join(f"{ts(a)}–{ts(b)}" for a, b in c["noi_dung"])
    L.append(f"| {c['so']:02d} | {ts(j['dai'])} | {c['ten']} | {(c.get('caption') or {}).get('mo', '')[:70]} | {goc} | {j.get('nhac', '')} | {c.get('thanh_vien', '—')} |")
L += ["", "## Caption", ""]
for c in C["clip"]:
    cap = c.get("caption") or {}
    L += [f"### {c['so']:02d} · {c['ten']}", "", "```", cap.get("mo", ""), "", cap.get("than", ""), "", C.get("dang", {}).get("cta", ""),
          "", C.get("dang", {}).get("hashtag", ""), "```", ""]
(Path(sys.argv[2]) / "Kịch bản.md").write_text("\n".join(L))
print("ghi", Path(sys.argv[2]) / "Kịch bản.md")

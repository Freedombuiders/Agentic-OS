#!/usr/bin/env python3
"""KHUÔN — chép vào <project>/build/ rồi sửa khối CAU (câu đắt đã nghe kiểm) và ANH (ảnh màn hình thật).
Đoạn mở 60 giây: chọn câu đắt trong buổi → mốc trên dòng thời gian hook → tiếng (giọng + nhạc + SFX đã trộn)
+ clip webcam (ô PiP nhép môi) + ảnh tĩnh màn hình thật. Ra nguon/hook-tl.json cho build/dung-hook.py.

Dùng: uv run -q --with numpy python3 build/hook.py
"""
import json, subprocess, sys
from pathlib import Path

P = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path.home() / "Developer/GitHub/tony-brain/.claude/skills/mkt-cat-buoi-hoc/scripts"))
from importlib import import_module
nl = import_module("nang-luong")
nl.P = P

SRC = json.loads((P / "nguon/cau-hinh.json").read_text())["src"]
A = P / "assets/hook"
A.mkdir(parents=True, exist_ok=True)

# Câu đắt: id, [(vào, ra) giây gốc …], khoảng nghỉ trước câu (giây hook), ai nói, phụ đề sạch (|| = ngắt cụm)
CAU = [
    ("A", [(2035.25, 2038.95), (2041.6, 2044.6)], 0.60, "tony",
     "Một bạn vừa tốt nghiệp cấp 3 thôi — `18 tuổi`|| xây ra cái app kiếm được|| `1,4 triệu đô` một tháng"),
    ("B", [(2115.22, 2121.08)], 0.40, "tony",
     "Chỉ cần `chụp cái hình` này thôi|| nó bóc hết ra calo, protein"),
    ("C", [(2484.62, 2487.6), (2492.1, 2495.95)], 0.45, "tony",
     "Có AI rồi, lập trình bây giờ `cực kỳ dễ`|| Cái khó bây giờ là làm sao|| đưa nó ra `thị trường`"),
    ("D", [(3274.89, 3278.36)], 0.70, "tony",
     "Không `bán trước` thì làm ra xong…|| `chả ai mua`"),
    ("F", [(4716.3, 4718.3), (4718.75, 4723.48)], 0.50, "tony",
     "`Distribution before development`|| Không có khả năng `phân phối`|| làm app ra… `không ai tải` về đâu"),
    ("G", [(4745.95, 4748.27), (4760.48, 4765.99)], 0.40, "tony",
     "Thay vì làm thẳng ra cái mobile app|| tạo một `landing page`|| bán app chỉ với `99k`, chạy quảng cáo test"),
    ("H", [(6280.9, 6282.82), (6283.15, 6285.83)], 0.40, "tony",
     "Thiết kế hết tất cả các màn hình|| là `gần như xong` cái app rồi"),
    ("L", [(7930.6, 7933.15), (7945.85, 7948.5)], 0.35, "thang",
     "Không nghĩ là nó thiết kế `nhanh như vậy`|| Ra luôn được `cái hình hài` rồi"),
    ("M", [(2450.47, 2455.09)], 0.40, "tony",
     "Phát triển một mobile app để `kiếm tiền`|| gồm `7 bước` như sau"),
]
GIUA = 0.12          # nghỉ giữa hai mảnh của cùng một câu
TIEU_DE = 3.9        # thẻ tựa cuối hook
GAIN_DB = 3.3        # cùng mức tăng với thân video (loudnorm tuyến tính −19,3 → −16 LUFS)
CAM = tuple(json.loads((P / "nguon/cau-hinh.json").read_text()).get("o_webcam", (1650, 72, 256, 146)))   # ô webcam trong bản quay

# ảnh tĩnh màn hình thật (giây gốc)
ANH = {"calai": 2040, "os": 2486, "tratien": 3276, "nguyenly": 4718, "thietke": 6565, "flow": 8145, "thang": 7890}


def sh(*a):
    subprocess.run(a, check=True)


def main():
    tl, t = [], 0.0
    for cid, parts, nghi, ai, chu in CAU:
        t += nghi
        manh = []
        for k, (a, b) in enumerate(parts):
            a2, da = a, nl.bam(a, 0.01)[1]
            b2, db = b, nl.bam(b, 0.01)[1]
            if k:
                t += GIUA
            manh.append({"goc": [a2, b2], "hook": [round(t, 3), round(t + b2 - a2, 3)], "db": [da, db]})
            t += b2 - a2
        tl.append({"id": cid, "ai": ai, "chu": chu, "manh": manh,
                   "vao": manh[0]["hook"][0], "ra": manh[-1]["hook"][1]})
    t_tieu_de = round(t + 0.35, 3)
    tong = round(t_tieu_de + TIEU_DE, 3)

    # 1) giọng: từng mảnh, fade 15 ms, đặt đúng giờ
    inputs, f, labels = [], [], []
    for c in tl:
        for m in c["manh"]:
            a, b = m["goc"]
            n = len(labels)
            inputs += ["-ss", f"{a:.3f}", "-t", f"{b - a:.3f}", "-i", SRC]
            d = b - a
            f.append(f"[{n}:a]aresample=48000,highpass=f=70,volume={GAIN_DB}dB,afade=t=in:d=0.015,"
                     f"afade=t=out:st={d - 0.02:.3f}:d=0.02,adelay={int(m['hook'][0] * 1000)}:all=1[g{n}]")
            labels.append(f"[g{n}]")
    f.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0,apad=whole_dur={tong},atrim=0:{tong}[out]")
    sh("ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(f), "-map", "[out]", "-ac", "2", "-ar", "48000",
       str(A / "giong.wav"))

    # 2) ô webcam (PiP) cho từng câu — cùng giờ gốc với giọng nên môi khớp lời
    x, y, w, h = CAM
    for c in tl:
        for k, m in enumerate(c["manh"]):
            a, b = m["goc"]
            out = A / f"cam-{c['id']}{k}.mp4"
            sh("ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-t", f"{b - a + 0.1:.3f}", "-i", SRC,
               "-vf", f"crop={w}:{h}:{x}:{y},scale={w * 2}:{h * 2}:flags=lanczos,fps=30", "-an",
               "-c:v", "libx264", "-crf", "18", "-preset", "fast", "-pix_fmt", "yuv420p", str(out))
            m["cam"] = str(out.relative_to(P))

    # 3) ảnh tĩnh màn hình thật
    for k, s in ANH.items():
        sh("ffmpeg", "-v", "error", "-y", "-ss", str(s), "-i", SRC, "-frames:v", "1", "-q:v", "2", str(A / f"anh-{k}.jpg"))

    json.dump({"cau": tl, "tieu_de": t_tieu_de, "tong": tong}, open(P / "nguon/hook-tl.json", "w"), ensure_ascii=False, indent=1)
    for c in tl:
        dbs = [d for m in c["manh"] for d in m["db"]]
        print(f"{c['id']} {c['vao']:6.2f}–{c['ra']:6.2f}  dB mốc {dbs}")
    print("tựa", t_tieu_de, "· tổng", tong)


if __name__ == "__main__":
    main()

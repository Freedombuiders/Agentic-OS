#!/usr/bin/env python3
"""Mốc thời gian từ voice.srt: giây bắt đầu của các khối khớp mẫu (vd "^Số ") → dán vào build/shared.mjs.

Dùng:  moc.py voice.srt --mau "^Số " [--sau "^Tóm lại"]
In: T = [...] · T_OUT (khối khớp --sau, nếu có) · giây hết lời · gợi ý TOTAL (hết lời + 2,3 giây cho câu kết).
"""
import argparse, math, re
from pathlib import Path


def blocks(path):
    sec = lambda x: (lambda h, m, s: int(h) * 3600 + int(m) * 60 + float(s.replace(",", ".")))(*x.split(":"))
    out = []
    for b in re.split(r"\n\s*\n", Path(path).read_text(encoding="utf-8").strip()):
        L = b.splitlines()
        if len(L) >= 3 and "-->" in L[1]:
            a, c = [x.strip() for x in L[1].split("-->")]
            out.append((int(L[0]), sec(a), sec(c), " ".join(L[2:])))
    return out


ap = argparse.ArgumentParser()
ap.add_argument("srt")
ap.add_argument("--mau", required=True, help="regex của khối mở mỗi mục, không phân biệt hoa thường")
ap.add_argument("--sau", help="regex của khối mở phần kết (vd '^Tóm lại')")
a = ap.parse_args()

B = blocks(a.srt)
hit = [b for b in B if re.search(a.mau, b[3], re.I)]
for i, s, e, t in hit:
    print(f"khối {i:>3}  {s:7.3f}  {t[:60]}")
print(f"T = [{', '.join(f'{s:.3f}' for _, s, _, _ in hit)}];")
if a.sau:
    out = next((b for b in B if re.search(a.sau, b[3], re.I)), None)
    print(f"T_OUT = {out[1]:.3f};" if out else "T_OUT: không thấy khối khớp --sau")
end = B[-1][2]
print(f"hết lời {end:.3f} giây · gợi ý TOTAL = {math.ceil(end + 2.3)}")

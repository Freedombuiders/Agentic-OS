#!/usr/bin/env python3
"""Ghép phụ đề ô đen vào khung cảnh: mau/khung.html + vi/moc.json → comp/index.html.
  python3 -I make_comp.py <dự-án>
Mỗi cụm phụ đề hiện từ bd tới kt (giây, lấy từ dat_giong.py); `từ` = ô xanh.
"""
import html, json, os, re, sys

P = sys.argv[1]
khung = open(os.path.join(P, "mau/khung.html"), encoding="utf-8").read()
moc = json.load(open(os.path.join(P, "vi/moc.json"), encoding="utf-8"))["doan"]


def o(chu):
    """`TỪ KHOÁ` → <span class=k>; phần còn lại giữ nguyên, có thoát HTML."""
    parts = re.split(r"(`[^`]+`)", chu)
    return "".join(f'<span class="k">{html.escape(p[1:-1])}</span>' if p.startswith("`") else html.escape(p)
                   for p in parts).strip()


dom, js = [], []
for d in moc:
    for j, c in enumerate(d["cum"]):
        cid = f"cum-{d['id']}-{j}"
        dom.append(f'<div id="{cid}" class="cum"><div class="o">{o(c["chu"])}</div></div>')
        js.append(f"tl.fromTo('#{cid}',{{opacity:0,scale:.92}},{{opacity:1,scale:1,duration:.12,ease:'power2.out',"
                  f"immediateRender:false}},{c['bd']});tl.set('#{cid}',{{opacity:0}},{c['kt']});")

out = khung.replace("<!--CUM-->", "\n".join(dom)).replace("//CUM_TL", "\n".join(js))
open(os.path.join(P, "comp/index.html"), "w", encoding="utf-8").write(out)
print(f"comp/index.html: {len(dom)} cụm phụ đề")

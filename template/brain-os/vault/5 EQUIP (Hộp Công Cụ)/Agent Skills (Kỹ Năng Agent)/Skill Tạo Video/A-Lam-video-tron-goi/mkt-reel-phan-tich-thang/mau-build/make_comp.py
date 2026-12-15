#!/usr/bin/env python3
"""vi/moc.json → comp/index.html (Thắng AI phân tích trên reel gốc, Nhịp v09). Cảnh riêng từng video: scripts/canh.py.
  python3 -I make_comp.py <dự-án>
"""
import html, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

P = sys.argv[1]
M = json.load(open(os.path.join(P, "vi/moc.json"), encoding="utf-8"))
TONG, DOAN = M["tong"], M["doan"]
H3 = {x["id"]: x["hien3"] for x in json.load(open(os.path.join(P, "vi/doan.json"), encoding="utf-8"))["doan"] if "hien3" in x}
DOC = {x["id"]: x["doc"] for x in json.load(open(os.path.join(P, "vi/doan.json"), encoding="utf-8"))["doan"]}
ORDER = json.load(open(os.path.join(P, "vi/canh.json"), encoding="utf-8"))["order"]
first = {}
for d in DOAN:
    first.setdefault(d["canh"], d["bd"])
S = {}
for i, c in enumerate(ORDER):
    S[c] = 0.0 if c == "hook" else round(first[c] - 0.2, 2)
SC = {c: (S[c], (S[ORDER[i + 1]] if i + 1 < len(ORDER) else TONG)) for i, c in enumerate(ORDER)}
BD = {d["id"]: d["bd"] for d in DOAN}
CUM = {d["id"]: [c["bd"] for c in d["cum"]] for d in DOAN}


def sc(c, inner, extra=""):
    a, b = SC[c]
    return (f'<div id="s-{c}" class="scene clip" data-start="{a}" data-duration="{round(b - a, 3)}" '
            f'data-track-index="1" {extra}>{inner}</div>')


def o(chu):
    parts = re.split(r"(`[^`]+`)", chu)
    return "".join(f'<span class="k">{html.escape(p[1:-1])}</span>' if p.startswith("`") else html.escape(p)
                   for p in parts).strip()


def ba_chu(d):
    """Phụ đề hiện tối đa 3 chữ/lần (đúng mẹo số 1). Cụm `nhấn` giữ nguyên; "CHỮ|n" = n chữ lời đọc."""
    units = []
    for c in d["cum"]:
        chu = c["chu"]
        if "|" in chu:
            t, n = chu.rsplit("|", 1)
            units.append((t, int(n)))
            continue
        for p in re.split(r"(`[^`]+`[^\s`]*)", chu):
            if p.startswith("`"):
                units.append((p, len(p.replace("`", "").split())))
            else:
                units += [(w, 1) for w in p.split()]
    # cắt theo câu (dấu . ! ?), mỗi câu chia thành cụm 3 chữ, phần dư thành cụm 2 (không để cụm 1 chữ)
    het = {i for i, w in enumerate(DOC[d["id"]].split()) if w[-1] in ".!?"}
    ve, cur, k = [], [], 0
    for t, m in units:
        cur.append((t, m, k)); k += m
        if k - 1 in het:
            ve.append(cur); cur = []
    if cur:
        ve.append(cur)
    out = []
    for v in ve:
        tong = sum(m for _, m, _ in v)
        so = -(-tong // 3)
        while True:
            co, g, n = [], [], 0
            con = so
            for t, m, i in v:
                muc = -(-(tong - sum(x[1] for c in co for x in c)) // con) if con else 3
                if g and (n + m > 3 or n >= muc):
                    co.append(g); g, n = [], 0; con -= 1
                g.append((t, m, i)); n += m
            co.append(g)
            if all(sum(x[1] for x in c) <= 3 for c in co):
                break
            so += 1
        out += [(" ".join(x[0] for x in c), c[0][2]) for c in co]
    if d["id"] in H3:  # nhóm tay cho câu khó chia
        out, k = [], 0
        for c in H3[d["id"]]:
            out.append((c, k)); k += len(c.replace("`", "").split())
    tu = d["tu"]
    res = [{"chu": c, "bd": tu[i]} for c, i in out]
    for j, c in enumerate(res):
        c["kt"] = res[j + 1]["bd"] if j + 1 < len(res) else d["cum"][-1]["kt"]
    return res


cum_dom, cum_js = [], []
for d in DOAN:
    for j, c in enumerate(ba_chu(d)):
        cid = f"c{d['id']}-{j}"
        cum_dom.append(f'<div id="{cid}" class="cum"><div class="o">{o(c["chu"])}</div></div>')
        cum_js.append(f"tl.fromTo('#{cid}',{{opacity:0,scale:.92}},{{opacity:1,scale:1,duration:.12,ease:'power2.out',"
                      f"immediateRender:false}},{c['bd']});tl.set('#{cid}',{{opacity:0}},{c['kt']});")

import canh as r1_scenes
r1_scenes.sc, r1_scenes.P, r1_scenes.DOAN, r1_scenes.TONG = sc, P, DOAN, TONG
SCENES, SCENE_JS, GB = r1_scenes.build()

T = json.dumps({k: [round(v[0], 3), round(v[1], 3)] for k, v in SC.items()})
HTML = open(os.path.join(P, "scripts/khung.html"), encoding="utf-8").read()
CREDIT = json.load(open(os.path.join(P, "vi/canh.json"), encoding="utf-8")).get("credit", "")
out = (HTML.replace("{{TONG}}", str(TONG)).replace("{{CREDIT}}", html.escape(CREDIT)).replace("<!--SCENES-->", SCENES)
       .replace("<!--CUM-->", "\n".join(cum_dom)).replace("//CUM_TL", "\n".join(cum_js))
       .replace("//SCENE_JS", SCENE_JS).replace("/*GB*/", GB).replace("/*SC*/", T).replace("/*BD*/", json.dumps(BD)).replace("/*CW*/", json.dumps(CUM)))
open(os.path.join(P, "comp/index.html"), "w", encoding="utf-8").write(out)
print("cảnh", T)
print("cụm phụ đề", len(cum_dom))

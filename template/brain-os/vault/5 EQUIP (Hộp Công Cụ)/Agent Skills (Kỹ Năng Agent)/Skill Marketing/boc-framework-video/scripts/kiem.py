#!/usr/bin/env python3
"""Bước 8 — kiểm đầu ra trước khi báo Hoàng.

Dùng:  python3 -I kiem.py <spec.json> [--vault .] [--chup <thư mục nháp>] [--ten-vault tony-brain]

Kiểm: tệp có đủ · mọi [[link]] / ![[ảnh]] trong FN và .md trỏ đúng một tệp · canvas hợp lệ
(id không trùng, mũi tên trỏ đúng ô, tệp nhúng tồn tại, ô chữ không chồng nhau, không ô nào tràn khung).
--chup: mở canvas và .md trong Obsidian (Obsidian CLI), chụp từng hàng framework → PHẢI mở xem từng ảnh.
"""
import argparse, json, os, re, subprocess, sys, time

ap = argparse.ArgumentParser()
ap.add_argument("spec")
ap.add_argument("--vault", default=os.getcwd())
ap.add_argument("--chup")
ap.add_argument("--ten-vault")
A = ap.parse_args()
VAULT = os.path.abspath(A.vault)
S = json.load(open(A.spec, encoding="utf-8"))
loi = []

# Chỉ mục tên tệp trong vault (bỏ thùng rác, git, cấu hình)
idx = {}
for root, dirs, files in os.walk(VAULT):
    dirs[:] = [d for d in dirs if d not in (".trash", ".git", ".obsidian", "node_modules")]
    for f in files:
        idx.setdefault(f, []).append(os.path.join(root, f))


def tim(name):
    name = name.split("#")[0].strip().rstrip("\\")
    base = os.path.basename(name)
    hits = idx.get(base, []) + idx.get(base + ".md", [])
    if "/" in name:
        hits = [h for h in hits if h.endswith(name) or h.endswith(name + ".md")]
    return hits


md_path = os.path.join(VAULT, S["dau_ra"] + ".md")
cv_path = os.path.join(VAULT, S["dau_ra"] + ".canvas")
for p in (os.path.join(VAULT, S["fn"]), md_path, cv_path) + ((os.path.join(VAULT, S["video"]),) if S.get("video") else ()):
    if not os.path.exists(p):
        loi.append(f"thiếu tệp: {p}")

for p in (os.path.join(VAULT, S["fn"]), md_path):
    if not os.path.exists(p):
        continue
    for link in sorted(set(re.findall(r"\[\[([^\]|\\]+)", open(p, encoding="utf-8").read()))):
        n = len(tim(link))
        if n != 1:
            loi.append(f"{os.path.basename(p)}: [[{link}]] → {n} tệp")

if os.path.exists(cv_path):
    d = json.load(open(cv_path, encoding="utf-8"))
    ids = [n["id"] for n in d["nodes"]] + [e["id"] for e in d["edges"]]
    if len(ids) != len(set(ids)):
        loi.append("canvas: trùng id")
    idset = {n["id"] for n in d["nodes"]}
    loi += [f"canvas: mũi tên {e['id']} trỏ ô không có" for e in d["edges"] if e["fromNode"] not in idset or e["toNode"] not in idset]
    loi += [f"canvas: thiếu tệp {n['file']}" for n in d["nodes"] if n["type"] == "file" and not os.path.exists(os.path.join(VAULT, n["file"]))]
    N = [n for n in d["nodes"] if n["type"] != "group"]
    Gs = [n for n in d["nodes"] if n["type"] == "group"]
    fw = [g for g in Gs if g["label"].startswith(("#", "Kết"))]

    def ov(a, b):
        return a["x"] < b["x"] + b["width"] and b["x"] < a["x"] + a["width"] and a["y"] < b["y"] + b["height"] and b["y"] < a["y"] + a["height"]

    def inside(n, g):
        return n["x"] >= g["x"] and n["y"] >= g["y"] and n["x"] + n["width"] <= g["x"] + g["width"] and n["y"] + n["height"] <= g["y"] + g["height"]

    for i, a in enumerate(N):
        for b in N[i + 1:]:
            if ov(a, b):
                loi.append(f"canvas: ô chồng nhau — {str(a.get('text', a.get('file')))[:30]!r} × {str(b.get('text', b.get('file')))[:30]!r}")
        for g in fw:
            if ov(a, g) and not inside(a, g):
                loi.append(f"canvas: ô tràn khung {g['label'][:30]!r} — {str(a.get('text', a.get('file')))[:30]!r}")

print("KIỂM:", "OK" if not loi else f"{len(loi)} lỗi")
for x in loi:
    print("  -", x)

if A.chup and os.path.exists(cv_path):
    os.makedirs(A.chup, exist_ok=True)
    vname = A.ten_vault or os.path.basename(VAULT)

    def ob(*args):
        return subprocess.run(["obsidian", f"vault={vname}", *args], capture_output=True, text=True).stdout

    def shot(path):
        ob("dev:screenshot", f"path={path}")
        for _ in range(10):          # ảnh được ghi trễ vài giây
            if os.path.exists(path):
                return path
            time.sleep(1)
        return None

    rel_cv = os.path.relpath(cv_path, VAULT)
    ob("open", f"path={rel_cv}")
    time.sleep(4)                    # chờ canvas nạp xong rồi mới zoom
    d = json.load(open(cv_path, encoding="utf-8"))
    fw = sorted([g for g in d["nodes"] if g["type"] == "group" and g["label"].startswith(("#", "Kết"))], key=lambda g: (g["y"], g["x"]))
    rows = {}
    for g in fw:
        rows.setdefault(g["y"], []).append(g)
    out = []
    for i, (yy, gs) in enumerate(sorted(rows.items()), 1):
        x0 = min(g["x"] for g in gs) - 20
        x1 = max(g["x"] + g["width"] for g in gs) + 20
        y1 = max(g["y"] + g["height"] for g in gs) + 20
        # mỗi ảnh tối đa 2 khung để chữ còn đọc được
        step = 2
        for j in range(0, len(gs), step):
            part = gs[j:j + step]
            bx0, bx1 = part[0]["x"] - 20, part[-1]["x"] + part[-1]["width"] + 20
            ob("eval", f"code=app.workspace.activeLeaf.view.canvas.zoomToBbox({{minX:{bx0},minY:{yy - 60},maxX:{bx1},maxY:{y1}}}); 'ok'")
            time.sleep(3)
            p = shot(os.path.join(os.path.abspath(A.chup), f"hang{i}-{j // step + 1}.png"))
            if p:
                out.append(p)
    rel_md = os.path.relpath(md_path, VAULT)
    ob("open", f"path={rel_md}")
    time.sleep(3)
    ob("eval", "code=(()=>{const l=app.workspace.activeLeaf; l.setViewState({type:'markdown',state:{file:l.view.file.path,mode:'preview'}}); return 'ok'})()")
    time.sleep(3)
    p = shot(os.path.join(os.path.abspath(A.chup), "md.png"))
    if p:
        out.append(p)
    ob("open", f"path={rel_cv}")
    print("Ảnh chụp (mở xem từng ảnh):")
    for p in out:
        print("  ", p)

sys.exit(1 if loi else 0)

#!/usr/bin/env python3
"""Bước 7 — từ một file spec JSON, dựng cả hai bản:
  <dau_ra>.md      bản đọc / copy-paste — bảng 2 cột: ảnh trái, chữ phải
  <dau_ra>.canvas  bản đồ trực quan — mỗi framework một khung: ảnh · sơ đồ vẽ lại · giải thích

Dùng:  python3 -I dung-ban-do.py <spec.json> [--vault .] [--ghi-de]
Khuôn spec: references/khuon-spec.md · ví dụ đầy đủ: references/vi-du-hormozi.json
"""
import argparse, hashlib, json, math, os, re, subprocess, sys, unicodedata

ap = argparse.ArgumentParser()
ap.add_argument("spec")
ap.add_argument("--vault", default=os.getcwd())
ap.add_argument("--ghi-de", action="store_true", help="cho phép ghi đè .md / .canvas đã có")
A = ap.parse_args()
VAULT = os.path.abspath(A.vault)
S = json.load(open(A.spec, encoding="utf-8"))

MAU_NHOM = ["5", "2", "6", "3"]          # màu preset của canvas cho từng nhóm (cấp)
DO, VANG = "1", "3"                      # đỏ = cần chú ý · vàng = kết quả
G_W, GAP, PAD, TOP, IMG_W = 940, 90, 30, 40, 300
RIGHT_X = PAD + IMG_W + 30
RIGHT_W = G_W - RIGHT_X - PAD
SPINE_W, LV_PAD = 420, 40
COL0 = LV_PAD + SPINE_W + GAP
MD_IMG_W = 240

nodes, edges = [], []


# ---------------- tiện ích ----------------
def nid(key):
    return hashlib.sha1(key.encode()).hexdigest()[:16]


def est_h(text, w):
    """Ước lượng chiều cao ô chữ — đã chỉnh theo Obsidian thật (ước thiếu thì chữ bị cắt)."""
    h = 44
    for line in text.split("\n"):
        if not line.strip():
            h += 20
            continue
        s = re.sub(r"[*_`>#]", "", line)
        # đo từ ảnh chụp Obsidian: ô rộng 163 chỉ vừa ~11 ký tự/dòng (lề ~48px, ~9.6px/ký tự)
        cpl = max(6, int((w - (90 if line.startswith(">") else 48)) / 9.6))
        lh = 46 if line.startswith("# ") else 36 if line.startswith("## ") else 26
        if line.startswith("#"):    # tiêu đề chữ to hơn → ít ký tự mỗi dòng (ô tóm tắt nhóm bị cắt khi tiêu đề xuống 2 dòng)
            cpl = max(6, int(cpl * (0.5 if line.startswith("# ") else 0.65)))
        # xuống dòng theo từng từ — ô hẹp mà đếm ký tự thuần thì ước thiếu
        n, cur = 1, 0
        for word in s.split():
            L = len(word) + sum(1 for ch in word if ord(ch) > 0x2000)   # emoji rộng gấp đôi
            if cur and cur + 1 + L > cpl:
                n, cur = n + 1, 0
            cur = cur + (1 if cur else 0) + L
            while cur > cpl:
                n, cur = n + 1, cur - cpl
        h += n * lh
    return int(math.ceil(h / 10) * 10)


def T(key, x, y, w, t, color=None, h=0):
    n = {"id": nid(key), "type": "text", "x": int(x), "y": int(y), "width": int(w),
         "height": int(max(h, est_h(t, w))), "text": t}
    if color:
        n["color"] = color
    nodes.append(n)
    return n


def F(key, x, y, w, h, path):
    n = {"id": nid(key), "type": "file", "x": int(x), "y": int(y), "width": int(w), "height": int(h), "file": path}
    nodes.append(n)
    return n


def G(key, x, y, w, h, label, color=None):
    n = {"id": nid(key), "type": "group", "x": int(x), "y": int(y), "width": int(w), "height": int(h), "label": label}
    if color:
        n["color"] = color
    nodes.append(n)
    return n


def E(a, b, fs, ts, label=None, color=None):
    e = {"id": nid(f"e:{a['id']}:{b['id']}:{fs}:{ts}"), "fromNode": a["id"], "fromSide": fs,
         "toNode": b["id"], "toSide": ts, "toEnd": "arrow"}
    if label:
        e["label"] = label
    if color:
        e["color"] = color
    edges.append(e)


def bottom(n):
    return n["y"] + n["height"]


def img_size(name, width):
    path = os.path.join(VAULT, S["thu_muc_anh"], name)
    if not os.path.exists(path):
        sys.exit(f"Thiếu ảnh: {path}")
    try:
        from PIL import Image
        w, h = Image.open(path).size
    except ImportError:
        out = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", path], capture_output=True, text=True).stdout
        w, h = (int(v) for v in re.findall(r"pixel\w+: (\d+)", out))
    return width, int(round(width * h / w))


def slug(s):
    s = unicodedata.normalize("NFD", s.replace("đ", "d").replace("Đ", "D"))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def color_of(i, d, c):
    return DO if i in d.get("do", []) else VANG if i in d.get("vang", []) else c


def text_of(x):
    return x if isinstance(x, str) else x["text"]


def mau_cua(x, c):
    if isinstance(x, str):
        return c
    return {"do": DO, "vang": VANG, "cap": c, None: None}.get(x.get("mau", "cap"), c)


# ---------------- sơ đồ vẽ lại (canvas) ----------------
# Mỗi hàm vẽ tại (x, y) rộng W, trả về (chiều cao, {chỉ số ô: node}).

def dau_ket(k, x, y, W, c, d):
    top = T(f"{k}:dau", x, y, W, text_of(d["dau"]), mau_cua(d["dau"], c)) if d.get("dau") else None
    return top, (bottom(top) - y + 40 if top else 0)


def ket(k, x, y, W, d, last_nodes, side="bottom"):
    if not d.get("ket_qua"):
        return None
    n = T(f"{k}:ket", x, y, W, d["ket_qua"], VANG)
    for ln in last_nodes:
        E(ln, n, side, "top", d.get("nhan_ket"))
    return n


def ve_danh_sach(k, x, y, W, c, d, items, noi=False):
    top, dy = dau_ket(k, x, y, W, c, d)
    side = d.get("nhan_ben")
    lw = 160 if side else 0
    ix, iw = x + (lw + 20 if side else 0), W - (lw + 20 if side else 0) - (120 if d.get("lap") else 0)
    cur, ns = y + dy, []
    for i, t in enumerate(items):
        n = T(f"{k}:{i}", ix, cur, iw, t, color_of(i, d, c))
        ns.append(n)
        cur = bottom(n) + (40 if noi else 16)
    if top and d.get("noi_dau", True) and ns:
        E(top, ns[0], "bottom", "top")
    if noi:
        for a, b in zip(ns, ns[1:]):
            E(a, b, "bottom", "top")
        if d.get("lap") and len(ns) > 1:
            E(ns[-1], ns[0], "right", "right", "lặp lại")
    for j, sl in enumerate(side or []):
        y0, y1 = ns[sl["tu"]]["y"], bottom(ns[sl["den"]])
        T(f"{k}:ben{j}", x, y0, lw, sl["text"], None, h=y1 - y0)
    end = cur - (40 if noi else 16)
    kn = ket(k, x, end + 40, W, d, ns[-1:] if ns else [])
    end = bottom(kn) if kn else end
    return end - y, dict(enumerate(ns))


def ve_hang(k, x, y, W, c, d, items, noi=False):
    """Các ô cạnh nhau trên một hàng (≤ 4 ô). noi=True: nối mũi tên trái → phải."""
    top, dy = dau_ket(k, x, y, W, c, d)
    n_ = len(items)
    w = (W - 20 * (n_ - 1)) // n_
    h = max(est_h(t, w) for t in items)
    ns = [T(f"{k}:{i}", x + i * (w + 20), y + dy, w, t, color_of(i, d, c), h=h) for i, t in enumerate(items)]
    if top and d.get("noi_dau", True):
        for n in ([ns[0]] if noi else ns):
            E(top, n, "bottom", "top")
    if noi:
        for a, b in zip(ns, ns[1:]):
            E(a, b, "right", "left")
        if d.get("lap") and n_ > 1:
            E(ns[-1], ns[0], "bottom", "bottom", "lặp lại")
    end = y + dy + h + (60 if noi and d.get("lap") else 0)
    kn = ket(k, x, end + 40, W, d, ns[-1:] if noi else ns)
    return (bottom(kn) if kn else end) - y, dict(enumerate(ns))


def ve_luoi(k, x, y, W, c, d, items):
    top, dy = dau_ket(k, x, y, W, c, d)
    cols = d.get("cot_so", 2)
    inner = 20 if d.get("nhan_nhom") else 0
    gx, gy = x, y + dy
    w = (W - 2 * inner - 20 * (cols - 1)) // cols
    cur, ns = gy + inner, []
    for r in range(0, len(items), cols):
        row = items[r:r + cols]
        h = max(est_h(t, w) for t in row)
        for j, t in enumerate(row):
            ns.append(T(f"{k}:{r + j}", gx + inner + j * (w + 20), cur, w, t, color_of(r + j, d, c), h=h))
        cur += h + 20
    end = cur - 20 + inner
    target = ns[0] if ns else None
    if d.get("nhan_nhom"):
        grp = G(f"{k}:nhom", gx, gy, W, end - gy, d["nhan_nhom"])
        nodes.remove(grp)
        nodes.insert(nodes.index(ns[0]), grp)   # khung nhóm nằm dưới các ô
        target = grp
    if top and target and d.get("noi_dau", True):
        E(top, target, "bottom", "top")
    if d.get("ket_qua"):
        kn = T(f"{k}:ket", x, end + 40, W, d["ket_qua"], VANG)
        if target is not None and d.get("nhan_nhom"):
            E(target, kn, "bottom", "top", d.get("nhan_ket"))
        end = bottom(kn)
    return end - y, dict(enumerate(ns))


def ve_vong(k, x, y, W, c, d, items):
    if len(items) != 4:
        return ve_danh_sach(k, x, y, W, c, dict(d, lap=True), items, noi=True)
    w = 230
    h = max(est_h(t, w) for t in items)
    pos = [((W - w) // 2, 0), (W - w, h + 50), ((W - w) // 2, 2 * h + 100), (0, h + 50)]
    ns = [T(f"{k}:{i}", x + px, y + py, w, t, color_of(i, d, c), h=h) for i, (t, (px, py)) in enumerate(zip(items, pos))]
    E(ns[0], ns[1], "right", "top")
    E(ns[1], ns[2], "bottom", "right")
    E(ns[2], ns[3], "left", "bottom")
    E(ns[3], ns[0], "top", "left", "lặp lại")
    return 3 * h + 100, dict(enumerate(ns))


def ve_tam(k, x, y, W, c, d, items):
    cw = 240
    ch = max(est_h(t, cw) for t in items[:4])
    gw = 250
    gh = est_h(d["giua"], gw)
    cy = y + ch + 30
    by = cy + gh + 30
    center = T(f"{k}:giua", x + (W - gw) // 2, cy, gw, d["giua"], None, h=gh)
    pos = [(0, y, "top", "bottom"), (W - cw, y, "top", "bottom"), (0, by, "bottom", "top"), (W - cw, by, "bottom", "top")]
    ns = {}
    for i, (t, (px, py, fs, ts)) in enumerate(zip(items[:4], pos)):
        ns[i] = T(f"{k}:{i}", x + px, py, cw, t, color_of(i, d, c), h=ch)
        E(center, ns[i], fs, ts)
    return by + ch - y, ns


def ve_ma_tran(k, x, y, W, c, d, items):
    lw = 130
    cw = (W - lw - 40) // 2
    cx = [x + lw + 20, x + lw + 40 + cw]
    hh = max(est_h(t, cw) for t in d["cot"])
    for j, t in enumerate(d["cot"]):
        T(f"{k}:cot{j}", cx[j], y, cw, t, None, h=hh)
    cur, ns = y + hh + 20, {}
    for r in range(2):
        cells = items[r * 2:r * 2 + 2]
        h = max([est_h(d["hang"][r], lw)] + [est_h(t, cw) for t in cells])
        T(f"{k}:hang{r}", x, cur, lw, d["hang"][r], None, h=h)
        for j, t in enumerate(cells):
            ns[r * 2 + j] = T(f"{k}:{r * 2 + j}", cx[j], cur, cw, t, color_of(r * 2 + j, d, c), h=h)
        cur += h + 20
    return cur - 20 - y, ns


def ve(k, x, y, W, c, f):
    d = f.get("so_do", {"kieu": "danh-sach"})
    items = d.get("o") or f["cau_truc"]["muc"]
    kieu = d.get("kieu", "danh-sach")
    if kieu == "danh-sach":
        return ve_danh_sach(k, x, y, W, c, d, items)
    if kieu == "chuoi":
        return (ve_hang if d.get("huong") == "ngang" else ve_danh_sach)(k, x, y, W, c, d, items, noi=True)
    if kieu == "hang-ngang":
        return ve_hang(k, x, y, W, c, d, items)
    if kieu == "luoi":
        return ve_luoi(k, x, y, W, c, d, items)
    if kieu == "vong":
        return ve_vong(k, x, y, W, c, d, items)
    if kieu == "tam":
        return ve_tam(k, x, y, W, c, d, items)
    if kieu == "ma-tran":
        return ve_ma_tran(k, x, y, W, c, d, items)
    sys.exit(f"Kiểu sơ đồ lạ: {kieu}")


# ---------------- chữ giải thích ----------------
def tu_kiem_lines(f):
    tk = f.get("tu_kiem")
    if not tk:
        return []
    if isinstance(tk, str):
        return [f"✅ **Tự kiểm:** {tk}"]
    return ["✅ **Tự kiểm:**"] + [f"☐ {x}" for x in tk]


def giai_thich_canvas(f):
    out = [f"*Tên gốc: {f['ten_goc']} · {f['vi_tri']} · `{f['thoi_diem']}`*", "",
           f"🎯 **Dùng để:** {f['dung_de']}", f"⏱️ **Dùng khi:** {f['dung_khi']}", ""]
    tk = tu_kiem_lines(f)
    if tk:
        out += tk + [""]
    out += [f"📤 **Đầu ra:** {f['dau_ra']}", "", "💬 **Lời gốc**", f"> \"{f['loi_goc']}\""]
    if f.get("ghi_chu_loi_goc"):
        out += ["", f"*{f['ghi_chu_loi_goc']}*"]
    return "\n".join(out)


def o_md(f):
    ct = f["cau_truc"]
    out = [f"**#{f['so']} · {f['ten']}**", f"*Tên gốc: {f['ten_goc']} · {f['vi_tri']} · {f['thoi_diem']}*", "",
           f"🎯 **Dùng để:** {f['dung_de']}", f"⏱️ **Dùng khi:** {f['dung_khi']}", "",
           f"🧩 **{ct['tieu_de']}:**"] + ct["muc"] + ([ct["ghi_chu"]] if ct.get("ghi_chu") else [])
    tk = tu_kiem_lines(f)
    if tk:
        out += [""] + tk
    q = f"💬 *\"{f['loi_goc']}\"*" + (f" — {f['ghi_chu_loi_goc']}" if f.get("ghi_chu_loi_goc") else "")
    out += ["", f"📤 **Đầu ra:** {f['dau_ra']}", "", q]
    return cell(out)


def cell(lines):
    return "<br>".join(l.replace("|", "\\|").replace("\n", "<br>") for l in lines)


def anh_md(names):
    return "<br>".join(f"![[{n}\\|{MD_IMG_W}]]" for n in names)


# ---------------- dựng canvas ----------------
ALL = [f for g in S["nhom"] for f in g["framework"]]
DV = S.get("don_vi", "framework")   # đơn vị đếm: "framework" (mặc định) hoặc "bước" khi cả video là MỘT framework
N = len(ALL)
base = os.path.basename(S["dau_ra"])
fn_name = os.path.splitext(os.path.basename(S["fn"]))[0]


def fw_metrics(f):
    n0, e0 = len(nodes), len(edges)
    hd, _ = ve("probe", 0, 0, RIGHT_W, "5", f)
    del nodes[n0:], edges[e0:]
    he = est_h(giai_thich_canvas(f), RIGHT_W)
    ih = sum(img_size(a, IMG_W)[1] for a in f["anh"]) + 30 * (len(f["anh"]) - 1)
    return TOP + max(ih, hd + 40 + he) + PAD, hd


def place_fw(f, gx, gy, gh, hd, c):
    k = f"fw{f['so']}"
    g = G(k, gx, gy, G_W, gh, f"#{f['so']} · {f['ten']}")
    yy = gy + TOP
    for i, a in enumerate(f["anh"]):
        iw, ih = img_size(a, IMG_W)
        F(f"{k}:img{i}", gx + PAD, yy, iw, ih, f"{S['thu_muc_anh']}/{a}")
        yy += ih + 30
    _, special = ve(k, gx + RIGHT_X, gy + TOP, RIGHT_W, c, f)
    T(f"{k}:ex", gx + RIGHT_X, gy + TOP + hd + 40, RIGHT_W, giai_thich_canvas(f))
    return g, special


tong = S["tong"]
title = T("title", 0, 0, 1040,
          f"# {S['tac_gia']} — {S['ten']}\n\n"
          f"**{tong['ten']}** — {N} {DV}, xếp **đúng thứ tự** trong video ({S['do_dai']}). "
          f"Mỗi {DV} mang tên theo **công dụng**; tên gốc của tác giả ghi ngay dưới.\n\n"
          f"- Đọc từ trái sang phải, từ trên xuống\n"
          f"- Mỗi khung: 📸 ảnh chụp video · 🧩 sơ đồ vẽ lại · 🎯 dùng để · ✅ tự kiểm · 💬 lời gốc\n"
          f"- 🟨 ô vàng = kết quả · 🟥 ô đỏ = điểm cần chú ý\n\n"
          f"**Tác giả:** {S.get('tac_gia_link', S['tac_gia'])} — framework là của tác giả, không phải của Hoàng\n"
          f"**AI bóc:** {S['ngay']} · **Hoàng chưa duyệt**\n\n"
          f"📄 Bản đọc để copy-paste: [[{base}]]")
hx = 1120
for ti, ta in enumerate([tong["anh"]] if isinstance(tong.get("anh"), str) else tong.get("anh") or []):
    w_, h_ = img_size(ta, 300)       # "anh" có thể là một danh sách (vd các ảnh AI vẽ lại cả framework)
    F(f"tong:anh{ti}", hx, 0, w_, h_, f"{S['thu_muc_anh']}/{ta}")
    hx += w_ + 80
if S.get("video"):
    F("video", hx, 0, 300, 534, S["video"])
    hx += 380
F("fn", hx, 0, 640, 534, S["fn"])

y = max(title["height"], 534) + 140
per_row = S.get("moi_hang", 4)
prev_spine, level_groups, rows = None, [], []
for gi, nh in enumerate(S["nhom"]):
    c = MAU_NHOM[gi % len(MAU_NHOM)]
    fws = nh["framework"]
    chunks = [fws[i:i + per_row] for i in range(0, len(fws), per_row)]
    lv_top, ry, spine, max_right = y, y + 60, None, 0
    for ri, chunk in enumerate(chunks):
        met = {f["so"]: fw_metrics(f) for f in chunk}
        rh = max(m[0] for m in met.values())
        if ri == 0:
            spine = T(f"spine{gi}", LV_PAD, ry, SPINE_W, f"## {nh['nhan']}\n{nh['tom_tat']}", c,
                      h=max(300, est_h(f"## {nh['nhan']}\n{nh['tom_tat']}", SPINE_W) + 30))
        first, row = None, []
        for ci, f in enumerate(chunk):
            gx = COL0 + ci * (G_W + GAP)
            g, special = place_fw(f, gx, ry, rh, met[f["so"]][1], c)
            f["_g"], f["_s"] = g, special
            row.append(f)
            first = first or g
            max_right = max(max_right, gx + G_W)
        E(spine, first, "right" if ri == 0 else "bottom", "left")
        rows.append(row)
        is_last_row = gi == len(S["nhom"]) - 1 and ri == len(chunks) - 1
        if is_last_row and S.get("ket"):
            kt = S["ket"]
            gx = COL0 + len(chunk) * (G_W + GAP)
            cw, ch = img_size(kt["anh"], 280)
            body = (f"💬 **Lời gốc** · `{kt['thoi_diem']}`\n> \"{kt['loi_goc']}\"\n\n"
                    f"🧭 **AI nhận xét**\n{kt['nhan_xet']}")
            ex_h = est_h(body, 440)
            kg = G("ket", gx, ry, PAD + cw + 30 + 440 + PAD, max(rh, TOP + max(ch, ex_h) + PAD), f"Kết · {kt['ten']}")
            F("ket:img", gx + PAD, ry + TOP, cw, ch, f"{S['thu_muc_anh']}/{kt['anh']}")
            T("ket:ex", gx + PAD + cw + 30, ry + TOP, 440, body)
            E(chunk[-1]["_g"], kg, "right", "left")
            max_right = max(max_right, gx + kg["width"])
        ry += rh + GAP
    lv_h = ry - GAP + LV_PAD - lv_top
    lg = G(f"lv{gi}", 0, lv_top, max_right + LV_PAD, lv_h, nh["nhan"], c)
    nodes.remove(lg)
    nodes.insert(0, lg)
    level_groups.append(lg)
    if prev_spine:
        E(prev_spine, spine, "bottom", "top", "tiếp theo")
    prev_spine = spine
    y = lv_top + lv_h + 160

for row in rows:
    for a, b in zip(row, row[1:]):
        link = a.get("so_do", {}).get("noi_sang_sau")
        if link:
            E(a["_s"][link["o"]], b["_g"], "right", "left", link.get("nhan"), DO)
        else:
            E(a["_g"], b["_g"], "right", "left")
E(title, level_groups[0], "bottom", "top", "bắt đầu")

ids = [n["id"] for n in nodes] + [e["id"] for e in edges]
assert len(ids) == len(set(ids)), "trùng id — hai ô có cùng khoá"
idset = {n["id"] for n in nodes}
assert all(e["fromNode"] in idset and e["toNode"] in idset for e in edges), "cạnh trỏ tới ô không có"

# ---------------- dựng .md ----------------
# Thuộc tính đầu file: mặc định là bản đọc đi kèm FN; khi Hoàng đưa lên tầng 50 thì spec có "frontmatter"
# (YAML của note Framework) và .md này chính là note Framework — y hệt bản đọc, không dùng khuôn v2 của plugin.
fm_lines = S["frontmatter"].strip().split("\n") if S.get("frontmatter") else [
    f"up: \"[[{S.get('up', fn_name)}]]\"",
    f"author: \"{S.get('tac_gia_link', S['tac_gia'])}\"",
    f"created: {S['ngay']}",
    f"tags: [{slug(S['tac_gia'])}, framework-tac-gia]",
]
md = [
    "---", *fm_lines, "---", "",
    f"# {S['tac_gia']} — {S['ten']} · {N} {DV}", "",
    f"> **Tác giả:** {S['tac_gia']} — {S.get('loai', 'Video')} *\"{S['video_goc']}\"* ({S['do_dai']}). "
    f"Framework là của tác giả; AI đóng gói theo **đúng thứ tự trong video** ngày {S['ngay']}.",
    f"> Mỗi {DV}: 🎯 Dùng để · ⏱️ Dùng khi · 🧩 Cấu trúc · ✅ Tự kiểm · 📤 Đầu ra · 💬 Lời gốc. "
    "Phần *Tự kiểm* do AI soạn từ chính các tiêu chí của tác giả.",
    f"> 🗺️ Bản đồ trực quan: [[{base}.canvas]]", "",
    f"## {tong['ten']}", "", "| Ảnh | Nội dung |", "|:-:|---|",
    f"| {anh_md([tong['anh']] if isinstance(tong.get('anh'), str) else tong.get('anh') or [])} | "
    f"{cell([f'🎯 **Dùng để:** ' + tong['dung_de'], ''] + tong['noi_dung'].split(chr(10)))} |", "",
]
for nh in S["nhom"]:
    md += [f"## {nh['ten']}", "", f"| Ảnh | {DV.capitalize()} |", "|:-:|---|"]
    md += [f"| {anh_md(f['anh'])} | {o_md(f)} |" for f in nh["framework"]]
    md.append("")
if S.get("ket"):
    kt = S["ket"]
    md += [f"## Kết · {kt['ten']}", "", "| Ảnh | Nội dung |", "|:-:|---|",
           f"| {anh_md([kt['anh']])} | " + cell([f"**{kt['tieu_de']}**", f"*{kt['thoi_diem']}*", "",
                                                 f"💬 *\"{kt['loi_goc']}\"*", "", f"🧭 **AI nhận xét:** {kt['nhan_xet']}"]) + " |", ""]

out_md = os.path.join(VAULT, S["dau_ra"] + ".md")
out_cv = os.path.join(VAULT, S["dau_ra"] + ".canvas")
for p in (out_md, out_cv):
    if os.path.exists(p) and not A.ghi_de:
        sys.exit(f"Đã có {p} — xem lại rồi chạy với --ghi-de nếu chắc chắn thay.")
os.makedirs(os.path.dirname(out_md), exist_ok=True)   # dau_ra trỏ thư mục Framework mới (tầng 50)
open(out_md, "w", encoding="utf-8").write("\n".join(md))
json.dump({"nodes": nodes, "edges": edges}, open(out_cv, "w", encoding="utf-8"), ensure_ascii=False, indent="\t")
print(f"OK · {N} {DV} · canvas {len(nodes)} ô / {len(edges)} mũi tên\n  {out_md}\n  {out_cv}")

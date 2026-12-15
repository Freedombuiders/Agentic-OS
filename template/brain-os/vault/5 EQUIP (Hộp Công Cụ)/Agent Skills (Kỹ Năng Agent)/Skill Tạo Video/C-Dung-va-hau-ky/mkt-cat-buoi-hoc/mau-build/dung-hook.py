#!/usr/bin/env python3
"""KHUÔN — chép vào <project>/build/; nội dung nằm ở các khối LOI (phụ đề = lời thật), S (mốc cảnh), K (từ khoá),
SFX và phần HTML cảnh (mỗi cảnh một <div class="clip sc">). Mẫu đang là buổi 12/11/2026 "Xây app mobile kiếm tiền".
Dựng index.html (HyperFrames) cho đoạn mở ~61 giây + tiếng trộn sẵn (giọng · nhạc · SFX).
Đọc nguon/hook-tl.json (build/hook.py). Học nhịp từ video mẫu The Coming Wave #51: cắt 1–3 giây, đồ hoạ số to,
tiêu đề đập, nhạc dồn, kết bằng lời hứa + thẻ tựa. Màu brand Tony Hoang (navy · tím #6F00FF · đỏ chỉ cho nguy hiểm).

Dùng: uv run -q --with numpy python3 build/dung-hook.py
"""
import json, re, subprocess, sys, html
from pathlib import Path
import numpy as np

P = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(Path.home() / "Developer/GitHub/tony-brain/.claude/skills/mkt-cat-buoi-hoc/scripts"))
from importlib import import_module
nl = import_module("nang-luong")
nl.P = P

TL = json.load(open(P / "nguon/hook-tl.json"))
CAU = {c["id"]: c for c in TL["cau"]}
TONG = TL["tong"]
T_TUA = TL["tieu_de"]

# ───────── phụ đề = lời nói thật (chữ trong {} là có nói nhưng không hiện; `…` = từ khoá; || = ngắt cụm; ## = sang mảnh sau)
LOI = {
    "A": "{chỉ là} Một {cái} bạn vừa mới tốt nghiệp cấp 3 thôi, `18 tuổi` {này} ## xây ra cái app kiếm được || `1,4 triệu đô` trên một tháng",
    "B": "Chỉ cần `chụp cái hình` này thôi || và nó bóc hết toàn bộ ra được || những cái `calo, protein`",
    "C": "{tại vì} Chúng ta có AI rồi nhé || nên {việc} lập trình {này} bây giờ đang `cực kỳ dễ` luôn ## Và cái khó bây giờ ấy là làm sao || để mà đưa nó ra `thị trường`",
    "D": "Nếu không `bán trước` thì làm ra xong || {vô cùng là} `chẳng ai mua`",
    "F": "`Distribution before development` ## Nếu mà chúng ta không có khả năng `phân phối` || thì chúng ta làm cái app ra || khả năng là `không có ai tải` về đâu",
    "G": "{có nghĩa là} Thay vì chúng ta làm thẳng ra cái mobile app ## bằng cách tạo ra một cái `landing page` || bán cái app đặt tên này chỉ với `99k` || chạy quảng cáo test luôn đấy",
    "H": "Chúng ta thiết kế hết tất cả các cái màn hình nhé ## nghĩa là chúng ta đã `gần như xong` cái app rồi",
    "L": "Không nghĩ là nó thiết kế là `nhanh như vậy` ## Nhanh luôn, ra luôn được `cái hình hài` rồi",
    "M": "{thì} Làm sao chúng ta có thể phát triển được cái mobile app || và đi `kiếm tiền` || thì chúng ta sẽ bao gồm `7 bước` như sau",
}
NANG = {"1,4": 3, "18": 2, "99k": 3, "AI": 2, "mobile": 2, "landing": 2, "Distribution": 4, "before": 2,
        "development": 4, "protein": 2, "calo": 2, "app": 1, "test": 1, "page": 1}


def tach(cid):
    """→ danh sách mảnh, mỗi mảnh: [(chữ, ẩn, khoá, đầu_cụm, trọng số)]"""
    out = []
    for manh in LOI[cid].split("##"):
        toks, khoa, an, dau = [], False, False, True
        for raw in re.findall(r"\|\||\{|\}|`|[^\s{}`|]+", manh):
            if raw == "||": dau = True; continue
            if raw == "{": an = True; continue
            if raw == "}": an = False; continue
            if raw == "`": khoa = not khoa; continue
            base = raw.strip(",.…?!—")
            w = NANG.get(base, NANG.get(base.lower(), 1)) if base else 0
            if raw == "—": w = 0
            toks.append([raw, an, khoa, dau and not an, w])
            if not an: dau = False
        out.append(toks)
    return out


def gio(cid):
    """Chia giờ cho từng chữ theo vùng có tiếng thật trong mảnh (năng lượng > đỉnh − 28 dB)."""
    c = CAU[cid]
    res = []
    for toks, m in zip(tach(cid), c["manh"]):
        g0, g1 = m["goc"]
        h0 = m["hook"][0]
        db, hop = nl.env(g0, g1)
        db = np.convolve(db, np.ones(5) / 5, mode="same")
        voiced = db > (np.percentile(db, 95) - 28)
        cum = np.cumsum(voiced) * hop
        tot = cum[-1] if len(cum) else (g1 - g0)
        W = sum(t[4] for t in toks) or 1
        acc = 0.0
        for t in toks:
            want = acc / W * tot
            i = int(np.searchsorted(cum, want))
            res.append((round(h0 + min(i, len(cum) - 1) * hop, 3), t))
            acc += t[4]
    return res


def luc(cid, chu, lan=1):
    """giờ (hook) của chữ đầu tiên khớp `chu` (lần thứ `lan`)."""
    k = 0
    for g, t in gio(cid):
        if t[0].strip(",.…?!").lower().startswith(chu.lower()):
            k += 1
            if k == lan:
                return g
    raise SystemExit(f"không thấy '{chu}' trong {cid}")


V = lambda cid: CAU[cid]["vao"]
R = lambda cid: CAU[cid]["ra"]
M = lambda cid, k: CAU[cid]["manh"][k]["hook"]

# ───────── mốc cảnh
S = {}
S["founder"] = (0.0, M("A", 1)[0] - 0.05)
S["calai"] = (S["founder"][1], V("B") - 0.2)
S["mon"] = (S["calai"][1], V("C") - 0.15)
S["code"] = (S["mon"][1], M("C", 1)[0] - 0.06)
S["thitruong"] = (S["code"][1], R("C") + 0.12)
S["codon"] = (S["thitruong"][1], V("F") - 0.2)
S["dist"] = (S["codon"][1], M("F", 1)[0])
S["nguyenly"] = (S["dist"][1], luc("F", "không", 2) - 0.25)
S["taive"] = (S["nguyenly"][1], V("G") - 0.15)
S["mobile"] = (S["taive"][1], M("G", 1)[0])
S["landing"] = (S["mobile"][1], V("H") - 0.15)
S["thietke"] = (S["landing"][1], M("H", 1)[0])
S["flow"] = (S["thietke"][1], V("L") - 0.12)
S["thang"] = (S["flow"][1], V("M") - 0.15)
S["bay"] = (S["thang"][1], T_TUA)
S["tua"] = (T_TUA, TONG)

K = {  # mốc từ khoá
    "18": luc("A", "18"), "trieu": luc("A", "1,4"), "thang": luc("A", "tháng"),
    "chup": luc("B", "chụp"), "boc": luc("B", "bóc"), "calo": luc("B", "calo"), "protein": luc("B", "protein"),
    "cuc": luc("C", "cực"), "kho": luc("C", "khó"), "thi": luc("C", "thị"),
    "chang": luc("D", "chẳng"), "bantruoc": luc("D", "bán"),
    "dis": luc("F", "Distribution"), "bef": luc("F", "before"), "dev": luc("F", "development"),
    "phanphoi": luc("F", "phân"), "khongai": luc("F", "không", 2),
    "mobile": luc("G", "mobile"), "landing": luc("G", "landing"), "99k": luc("G", "99k"), "qc": luc("G", "quảng"),
    "ganxong": luc("H", "gần"), "nhanh": luc("L", "nhanh"), "hinhhai": luc("L", "hình"),
    "kiemtien": luc("M", "kiếm"), "7buoc": luc("M", "7"),
}

# ───────── tiếng: nhạc + SFX + giọng → assets/hook/mix.wav
BGM1 = P / ".media/audio/bgm/bgm_001.wav"   # cinematic tech trailer 128 BPM (26 s)
BGM2 = P / ".media/audio/bgm/bgm_002.wav"   # product-launch 122 BPM (122 s)
FX = P / "assets/sfx"
T_CAT_NHAC = R("C") + 0.08       # xước đĩa, nhạc tắt
T_VAO_NHAC2 = S["dist"][0]       # bùm, nhạc 2 vào
SFX = [  # (giây, tệp, âm lượng)
    (0.00, "bum", 0.6), (0.00, "whoosh-cinematic", 0.35),
    (K["18"] - 0.04, "impact-bass-1", 0.55),
    (S["calai"][0] - 0.12, "whoosh-short", 0.45), (K["trieu"] - 0.03, "impact-bass-2", 0.5), (K["trieu"] + 0.1, "tien-xu", 0.35),
    (S["mon"][0] - 0.1, "whoosh", 0.4), (K["chup"] + 0.05, "click", 0.6), (K["boc"], "pop", 0.3), (K["calo"], "pop", 0.35), (K["protein"], "pop", 0.35),
    (S["code"][0] - 0.1, "whoosh-short", 0.45), (S["code"][0] + 0.1, "typing", 0.22), (K["cuc"] - 0.03, "sparkle", 0.4), (K["cuc"] - 0.03, "impact-bass-1", 0.35),
    (S["thitruong"][0] - 0.15, "whoosh-cinematic", 0.3), (K["thi"] - 0.03, "impact-bass-2", 0.5),
    (T_CAT_NHAC, "xuoc-dia", 0.6), (T_CAT_NHAC + 0.45, "tim-dap", 0.5), (T_CAT_NHAC + 1.25, "tim-dap", 0.4),
    (K["chang"] - 0.03, "impact-bass-1", 0.45), (K["chang"] - 0.03, "nhieu", 0.35),
    (T_VAO_NHAC2 - 2.6, "riser", 0.22),
    (T_VAO_NHAC2, "bum", 0.65), (T_VAO_NHAC2, "whoosh-cinematic", 0.3),
    (K["bef"] - 0.03, "impact-bass-1", 0.3), (K["dev"] - 0.03, "impact-bass-2", 0.4),
    (S["nguyenly"][0] - 0.1, "whoosh-short", 0.4), (K["phanphoi"], "ping", 0.3),
    (S["taive"][0] - 0.05, "whoosh-short", 0.4), (K["khongai"] + 0.3, "nhieu", 0.3), (K["khongai"] + 0.3, "impact-bass-1", 0.4),
    (S["mobile"][0] - 0.1, "whoosh", 0.4), (S["landing"][0] - 0.1, "whoosh-short", 0.45), (K["landing"], "pop", 0.35),
    (K["99k"] - 0.03, "impact-bass-2", 0.45), (K["99k"] + 0.05, "tien-xu", 0.4), (K["qc"], "pop", 0.3), (K["qc"] + 0.35, "pop", 0.3),
    (S["thietke"][0] - 0.1, "whoosh", 0.4), (S["flow"][0] - 0.1, "whoosh-short", 0.4), (K["ganxong"], "sparkle", 0.4),
    (S["thang"][0] - 0.1, "whoosh", 0.4), (K["nhanh"] - 0.03, "impact-bass-1", 0.4),
    (S["bay"][0] - 0.1, "whoosh-cinematic", 0.3), (K["kiemtien"], "impact-bass-1", 0.35),
] + [(K["7buoc"] + 0.12 + i * 0.16, "click-soft", 0.45) for i in range(7)] + [
    (T_TUA - 0.05, "impact-bass-2", 0.6), (T_TUA - 0.05, "bum", 0.5), (T_TUA + 0.35, "chime", 0.35),
]


def tron_tieng():
    A = P / "assets/hook"
    ins = ["-i", str(A / "giong.wav"), "-i", str(BGM1), "-i", str(BGM2)]
    f = ["[0:a]aformat=channel_layouts=stereo,asplit=2[v][key]",
         # nhạc 1: 0 → xước đĩa
         f"[1:a]atrim=0:{T_CAT_NHAC + 0.05:.3f},afade=t=in:d=0.4,afade=t=out:st={T_CAT_NHAC - 0.02:.3f}:d=0.07,volume=0.42[m1]",
         # nhạc 2: từ giây 14 của bài, vào đúng cú bùm
         f"[2:a]atrim=14:{14 + TONG - T_VAO_NHAC2:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.05,"
         f"afade=t=out:st={TONG - T_VAO_NHAC2 - 1.6:.3f}:d=1.6,volume=0.40,adelay={int(T_VAO_NHAC2 * 1000)}:all=1[m2]",
         "[m1][m2]amix=inputs=2:normalize=0[m]",
         "[m][key]sidechaincompress=threshold=0.025:ratio=7:attack=15:release=320:makeup=1[md]"]
    labs = ["[v]", "[md]"]
    for i, (t, ten, vol) in enumerate(SFX):
        ins += ["-i", str(FX / f"{ten}.mp3")]
        n = 3 + i
        f.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,volume={vol},adelay={int(max(t, 0) * 1000)}:all=1[s{i}]")
        labs.append(f"[s{i}]")
    f.append(f"{''.join(labs)}amix=inputs={len(labs)}:normalize=0,atrim=0:{TONG},apad=whole_dur={TONG}[pre]")
    pre = A / "mix-pre.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", ";".join(f), "-map", "[pre]", "-ar", "48000", str(pre)], check=True)
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(pre), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    j = json.loads("{" + r.rsplit("{", 1)[1].split("}")[0] + "}")
    ln = (f"loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:"
          f"measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(pre), "-af", ln + ",aresample=48000", "-ar", "48000", str(A / "mix.wav")], check=True)
    print("tiếng: vào", j["input_i"], "LUFS → −16")


# ───────── HTML
def e(s): return html.escape(s, quote=False)


def phu_de():
    """Cụm phụ đề: div .cap với từng chữ .w (khoá .k gộp liền)."""
    caps, js = [], []
    n = 0
    for cid in CAU:
        items = gio(cid)
        ends = [m["hook"][1] for m in CAU[cid]["manh"]]
        # nhóm thành cụm
        cum, cur = [], None
        for g, t in items:
            if t[1]:
                continue
            if t[3] or cur is None:
                cur = []; cum.append(cur)
            cur.append((g, t))
        for ci, words in enumerate(cum):
            a = words[0][0] - 0.08
            if ci + 1 < len(cum):
                b = cum[ci + 1][0][0] - 0.08
            else:
                b = CAU[cid]["ra"] + 0.25
            # không vắt qua cuối mảnh quá xa
            inner, gs, ks = [], [], []
            j = 0
            while j < len(words):
                g, t = words[j]
                if t[2]:
                    grp = []
                    while j < len(words) and words[j][1][2]:
                        grp.append(words[j]); j += 1
                    inner.append('<span class="kh" id="c%dk%d">%s</span>' % (n, len(ks), " ".join(
                        '<span class="w" id="c%dw%d">%s</span>' % (n, len(gs) + q, e(x[1][0])) for q, x in enumerate(grp))))
                    ks.append(grp[0][0])
                    gs += [x[0] for x in grp]
                else:
                    inner.append('<span class="w" id="c%dw%d">%s</span>' % (n, len(gs), e(t[0])))
                    gs.append(g); j += 1
            caps.append('<div class="cap" id="c%d"><div class="hop">%s</div></div>' % (n, " ".join(inner)))
            js.append([round(a, 3), round(b, 3), [round(x, 3) for x in gs], [round(x, 3) for x in ks]])
            n += 1
    return "\n".join(caps), json.dumps(js)


def build():
    caps_html, caps_js = phu_de()
    s = {k: (round(a, 3), round(b, 3)) for k, (a, b) in S.items()}
    k = {a: round(b, 3) for a, b in K.items()}
    piP = []
    for cid, c in CAU.items():
        for q, m in enumerate(c["manh"]):
            a, b = m["hook"]
            piP.append((cid, q, a, b, m["cam"], c["ai"]))
    vids = "\n".join(
        f'<video id="cam{cid}{q}" class="camv" src="{src}" muted playsinline data-start="{a:.3f}" data-duration="{b - a + 0.05:.3f}" data-track-index="{20 + i}"></video>'
        for i, (cid, q, a, b, src, ai) in enumerate(piP))
    pip_windows = json.dumps([[CAU[c]["vao"], CAU[c]["ra"], CAU[c]["ai"]] for c in CAU])

    def g(name, extra=""):  # khung cảnh: div clip theo mốc
        a, b = s[name]
        return f'<div class="clip sc" id="sc-{name}" data-start="{a:.3f}" data-duration="{b - a:.3f}" data-track-index="{2 + list(s).index(name)}" {extra}>'

    grok = lambda name, src, dur: (f'<video id="gv-{name}" src="{src}" muted playsinline data-start="{s[name][0]:.3f}" '
                                   f'data-duration="{min(dur, s[name][1] - s[name][0]):.3f}" data-track-index="{40 + list(s).index(name)}" class="gv"></video>')

    steps = ["Thị trường", "Cơ hội", "Kiểm chứng", "Thiết kế", "Xây app", "Ra mắt &amp; bán", "Tăng trưởng"]
    code_lines = ["const app = createApp('cal-tracker')", "app.camera.onSnap(analyzeMeal)", "await ai.vision(photo, 'calo, protein')",
                  "screens.push(Home, Diary, Progress)", "deploy({ ios: true, android: true })", "// xong trong một buổi chiều"]

    doc = f"""<!doctype html>
<html lang="vi" data-resolution="landscape">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, height=1080" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<!-- SINH BỞI build/dung-hook.py — sửa trong build/, đừng sửa tay. -->
<style>
@font-face {{ font-family:'BVP'; src:url('assets/fonts/BeVietnamPro-SemiBold.ttf'); font-weight:600; }}
@font-face {{ font-family:'BVP'; src:url('assets/fonts/BeVietnamPro-Bold.ttf'); font-weight:700; }}
@font-face {{ font-family:'BVP'; src:url('assets/fonts/BeVietnamPro-ExtraBold.ttf'); font-weight:800; }}
@font-face {{ font-family:'BVP'; src:url('assets/fonts/BeVietnamPro-Black.ttf'); font-weight:900; }}
@font-face {{ font-family:'JBM'; src:url('assets/fonts/JetBrainsMono.ttf'); }}
* {{ margin:0; padding:0; box-sizing:border-box; }}
html, body {{ width:1920px; height:1080px; overflow:hidden; background:#0B0D1A; }}
#root {{ position:relative; width:1920px; height:1080px; overflow:hidden; background:#0B0D1A; font-family:'BVP',sans-serif; color:#fff; }}
#cam {{ position:absolute; inset:0; width:1920px; height:1080px; transform-origin:50% 50%; }}
.sc {{ width:1920px; height:1080px; overflow:hidden; background:#0B0D1A; }}
.sc.trong {{ background:transparent; }}
.gv {{ position:absolute; inset:0; width:1920px; height:1080px; object-fit:cover; }}
.kb {{ position:absolute; inset:0; width:1920px; height:1080px; transform-origin:50% 50%; }}
.kb img {{ position:absolute; inset:0; width:1920px; height:1080px; }}
.toi {{ position:absolute; inset:0; background:linear-gradient(180deg, rgba(11,13,26,.10) 0%, rgba(11,13,26,.0) 40%, rgba(11,13,26,.55) 100%); }}
.navy {{ background:radial-gradient(ellipse at 50% 40%, #1E2347 0%, #131628 55%, #0B0D1A 100%); }}
.luoi-nen {{ position:absolute; inset:0; opacity:.22; background-image:linear-gradient(rgba(201,167,255,.18) 1px, transparent 1px), linear-gradient(90deg, rgba(201,167,255,.18) 1px, transparent 1px); background-size:64px 64px; }}
/* chữ đập */
.slam {{ position:absolute; z-index:30; opacity:0; white-space:nowrap; }}
.slam span {{ display:inline-block; font:900 120px/1 'BVP'; padding:18px 34px 24px; border-radius:18px; box-shadow:0 18px 48px rgba(5,4,20,.45); }}
.t-tim {{ background:#6F00FF; color:#fff; }} .t-trang {{ background:#fff; color:#131628; }} .t-do {{ background:#D7263D; color:#fff; }} .t-navy {{ background:rgba(19,22,40,.92); color:#fff; }}
.nho {{ font:800 34px/1 'BVP'; letter-spacing:.14em; color:#C9A7FF; }}
/* PiP */
#pip {{ position:absolute; right:40px; top:34px; width:340px; height:194px; border-radius:16px; overflow:hidden; z-index:26; opacity:0;
  box-shadow:0 14px 40px rgba(5,4,20,.55); border:3px solid rgba(255,255,255,.9); background:#131628; }}
#pip video {{ position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }}
#pipten {{ position:absolute; right:52px; top:212px; z-index:27; opacity:0; font:700 28px/1 'BVP'; background:#6F00FF; color:#fff; padding:8px 14px; border-radius:8px; }}
/* nhãn brand */
#nhan {{ position:absolute; left:44px; top:40px; z-index:29; font:700 24px/1 'BVP'; letter-spacing:.14em; color:#fff; background:rgba(19,22,40,.72); padding:10px 16px; border-radius:10px; }}
#nhan i {{ font-style:normal; margin:0 .45em; color:#C9A7FF; }} #nhan b {{ color:#C9A7FF; font-weight:700; }}
/* phụ đề */
#phude {{ position:absolute; left:0; right:0; bottom:70px; height:160px; z-index:28; pointer-events:none; }}
.cap {{ position:absolute; left:0; right:0; bottom:0; text-align:center; opacity:0; }}
.hop {{ display:inline-block; max-width:1560px; padding:12px 26px 16px; border-radius:16px; background:rgba(19,22,40,.88); font:700 48px/1.3 'BVP'; color:rgba(255,255,255,.42); }}
.w {{ display:inline-block; }}
.kh {{ display:inline-block; background:#6F00FF; border-radius:8px; padding:0 .16em .04em; }}
.flash {{ position:absolute; inset:0; z-index:40; opacity:0; pointer-events:none; }}
#trang {{ background:#fff; }} #do {{ background:#D7263D; }}
#vig {{ position:absolute; inset:0; z-index:25; opacity:0; pointer-events:none; background:radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(6,4,16,.9) 100%); }}
#den {{ position:absolute; inset:0; z-index:45; background:#000; opacity:0; }}
/* cảnh đồ hoạ */
.so-to {{ position:absolute; font:900 210px/1 'BVP'; letter-spacing:-.02em; color:#fff; text-shadow:0 10px 40px rgba(5,4,20,.6); }}
.chip {{ position:absolute; font:800 40px/1 'BVP'; padding:16px 26px; border-radius:14px; opacity:0; white-space:nowrap; }}
.code {{ position:absolute; left:250px; top:190px; width:1000px; height:560px; border-radius:22px; background:#0F1122; border:2px solid #2B2F57; box-shadow:0 30px 80px rgba(0,0,0,.5); overflow:hidden; }}
.code .bar {{ height:54px; background:#1A1D38; display:flex; align-items:center; gap:12px; padding-left:22px; }}
.code .bar i {{ width:16px; height:16px; border-radius:50%; background:#3A3F70; display:block; }}
.code .ln {{ font:400 30px/1.7 'JBM'; color:#C9A7FF; padding-left:36px; white-space:nowrap; overflow:hidden; width:0; }}
.code .ln b {{ color:#fff; font-weight:400; }}
.bia {{ position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); }}
.ring {{ position:absolute; border:6px solid #6F00FF; border-radius:22px; box-shadow:0 0 0 9999px rgba(11,13,26,.55); opacity:0; }}
.dt {{ position:absolute; left:170px; top:170px; width:560px; height:740px; border-radius:72px; background:#0F1122; border:10px solid #2B2F57; overflow:hidden; box-shadow:0 30px 80px rgba(0,0,0,.55); }}
.lp {{ position:absolute; right:110px; top:270px; width:880px; height:620px; border-radius:24px; background:#fff; color:#131628; box-shadow:0 30px 80px rgba(0,0,0,.55); overflow:hidden; opacity:0; }}
.lp .top {{ height:56px; background:#EFEFEE; display:flex; align-items:center; gap:10px; padding-left:20px; }}
.lp .top i {{ width:14px; height:14px; border-radius:50%; background:#D9DCE5; display:block; }}
.lp h3 {{ font:800 54px/1.12 'BVP'; padding:44px 56px 0; }}
.lp p {{ font:600 28px/1.4 'BVP'; color:#5B6070; padding:18px 56px 0; }}
.lp .nut {{ position:absolute; left:56px; bottom:60px; font:900 52px/1 'BVP'; background:#6F00FF; color:#fff; padding:24px 40px; border-radius:16px; }}
.buoc {{ position:absolute; display:flex; align-items:center; gap:18px; font:800 40px/1 'BVP'; opacity:0; }}
.buoc b {{ display:inline-flex; width:74px; height:74px; border-radius:16px; background:#6F00FF; align-items:center; justify-content:center; font:900 34px/1 'BVP'; }}
.buoc span {{ background:rgba(255,255,255,.08); border:2px solid rgba(201,167,255,.35); padding:18px 26px; border-radius:16px; }}
.scan {{ position:absolute; width:120px; height:120px; border-color:#fff; border-style:solid; opacity:0; }}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="{TONG:.3f}" data-width="1920" data-height="1080">
<div id="cam">

{grok("founder", "assets/grok/clip/g2-founder.mp4", 6.0)}
{g("founder", 'class="clip sc trong"')}<div class="toi"></div>
  <div class="chip t-tim" id="mo" style="left:44px; top:118px; font-size:38px">CASE THẬT · CAL AI</div>
  <div class="slam" id="s18" style="right:150px; top:330px;"><div class="nho" style="text-align:right;margin-bottom:16px">FOUNDER</div><span class="t-tim" style="font-size:150px">18 TUỔI</span></div>
</div>

{g("calai")}<div class="kb" id="kb-calai"><img src="assets/hook/anh-calai.jpg"></div><div class="toi"></div>
  <div class="slam" id="strieu" style="left:50%; top:380px; transform:translateX(-50%); text-align:center;">
    <span class="t-navy" style="font-size:160px; padding:22px 44px 30px;">$<span id="dem" style="padding:0;box-shadow:none;background:none;font-size:160px;">0</span></span>
    <div style="margin-top:18px"><span class="t-tim" style="font-size:56px;padding:12px 26px 16px">MỖI THÁNG · 18 TUỔI</span></div></div>
</div>

{grok("mon", "assets/grok/clip/g1-chup-mon.mp4", 6.0)}
{g("mon", 'class="clip sc trong"')}<div class="toi"></div>
  <div class="chip t-navy" id="ch1" style="left:180px; top:300px;">Calo</div>
  <div class="chip t-navy" id="ch2" style="left:180px; top:410px;">Protein</div>
  <div class="chip t-navy" id="ch3" style="right:180px; top:300px;">Carb</div>
  <div class="chip t-navy" id="ch4" style="right:180px; top:410px;">Chất béo</div>
  <div class="chip t-tim" id="ch5" style="left:50%; top:150px; transform:translateX(-50%); font-size:46px">CHỤP 1 TẤM → AI ĐẾM CALO</div>
</div>

{g("code", 'class="clip sc navy"')}<div class="luoi-nen"></div>
  <div class="code" id="codebox"><div class="bar"><i></i><i></i><i></i></div>
    {"".join(f'<div class="ln" id="ln{i}">{e(l)}</div>' for i, l in enumerate(code_lines))}</div>
  <div class="slam" id="sde" style="left:1110px; top:330px;"><div class="nho" style="margin-bottom:18px">CÓ AI RỒI · LẬP TRÌNH</div><span class="t-tim" style="font-size:108px">CỰC KỲ DỄ</span></div>
</div>

{g("thitruong")}<div class="kb" id="kb-os"><img src="assets/hook/anh-os.jpg" style="filter:blur(6px) brightness(.45)"></div>
  <div class="slam" id="skho" style="left:50%; top:250px; transform:translateX(-50%); text-align:center"><span class="t-trang" style="font-size:64px;padding:14px 30px 20px">CÁI KHÓ BÂY GIỜ LÀ</span></div>
  <div class="slam" id="stt" style="left:50%; top:420px; transform:translateX(-50%); text-align:center"><span class="t-tim" style="font-size:150px">ĐƯA RA THỊ TRƯỜNG</span></div>
  <svg id="tam" class="bia" width="560" height="560" viewBox="0 0 560 560" style="opacity:0; top:560px">
    <circle cx="280" cy="280" r="200" fill="none" stroke="#C9A7FF" stroke-width="6" stroke-dasharray="40 24"/>
    <circle cx="280" cy="280" r="110" fill="none" stroke="#fff" stroke-width="6"/>
    <line x1="280" y1="40" x2="280" y2="150" stroke="#fff" stroke-width="6"/><line x1="280" y1="410" x2="280" y2="520" stroke="#fff" stroke-width="6"/>
    <line x1="40" y1="280" x2="150" y2="280" stroke="#fff" stroke-width="6"/><line x1="410" y1="280" x2="520" y2="280" stroke="#fff" stroke-width="6"/>
    <circle cx="280" cy="280" r="16" fill="#6F00FF"/></svg>
</div>

{grok("codon", "assets/grok/clip/g3-chua-ai-mua.mp4", 6.0)}
{g("codon", 'class="clip sc trong"')}<div class="toi"></div>
  <div class="slam" id="sban" style="left:120px; top:200px;"><span class="t-navy" style="font-size:64px;padding:14px 30px 20px">KHÔNG BÁN TRƯỚC →</span></div>
  <div class="slam" id="schang" style="left:120px; top:380px;"><span class="t-do" style="font-size:140px">CHẲNG AI MUA</span></div>
</div>

{g("dist", 'class="clip sc navy"')}<div class="luoi-nen"></div>
  <div class="slam" id="sd1" style="left:50%; top:250px; transform:translateX(-50%)"><span class="t-trang" style="font-size:140px">DISTRIBUTION</span></div>
  <div class="slam" id="sd2" style="left:50%; top:470px; transform:translateX(-50%)"><span class="t-tim" style="font-size:70px;padding:14px 30px 20px">BEFORE</span></div>
  <div class="slam" id="sd3" style="left:50%; top:610px; transform:translateX(-50%)"><span class="t-navy" style="font-size:110px;color:#C6C8D2">DEVELOPMENT</span></div>
  <div class="slam" id="sd4" style="left:50%; top:150px; transform:translateX(-50%)"><div class="nho">PHÂN PHỐI TRƯỚC · PHÁT TRIỂN SAU</div></div>
</div>

{g("nguyenly")}<div class="kb" id="kb-nl"><img src="assets/hook/anh-nguyenly.jpg"><div class="ring" id="ring6" style="left:440px; top:662px; width:380px; height:92px; border-width:4px; border-radius:14px;"></div></div>
</div>

{g("taive", 'class="clip sc navy"')}<div class="luoi-nen"></div>
  <div class="dt" style="left:680px; top:120px; width:560px; height:760px;">
    <div style="position:absolute;left:60px;top:110px;width:140px;height:140px;border-radius:34px;background:linear-gradient(135deg,#6F00FF,#3B1A9C)"></div>
    <div style="position:absolute;left:230px;top:118px;font:800 40px/1.15 'BVP';color:#fff">App của bạn</div>
    <div style="position:absolute;left:230px;top:178px;font:600 26px/1.2 'BVP';color:#C6C8D2">Đã lên App Store</div>
    <div style="position:absolute;left:60px;top:330px;font:700 30px/1 'BVP';color:#C6C8D2">LƯỢT TẢI</div>
    <div id="tai0" style="position:absolute;left:60px;top:380px;font:900 230px/1 'BVP';color:#fff">0</div>
    <div style="position:absolute;left:60px;top:640px;width:440px;height:16px;border-radius:8px;background:#2B2F57"></div>
  </div>
  <div class="slam" id="skhongai" style="left:1265px; top:430px;"><span class="t-do" style="font-size:64px;padding:14px 30px 20px">KHÔNG AI TẢI VỀ</span></div>
</div>

{g("mobile", 'class="clip sc navy"')}<div class="luoi-nen"></div>
  <div class="dt" id="dt2" style="left:680px; top:120px; width:560px; height:760px;">
    <div style="position:absolute;left:40px;top:80px;right:40px;bottom:40px;display:grid;grid-template-columns:repeat(3,1fr);gap:36px;align-content:start">
      {"".join('<div style="height:120px;border-radius:30px;background:rgba(201,167,255,%.2f)"></div>' % (0.15 + 0.06 * (i % 4)) for i in range(12))}</div>
  </div>
  <svg id="gach" width="760" height="900" viewBox="0 0 760 900" style="position:absolute;left:580px;top:60px;opacity:0">
    <line x1="60" y1="60" x2="700" y2="840" stroke="#D7263D" stroke-width="26" stroke-linecap="round"/></svg>
  <div class="slam" id="smob" style="left:1255px; top:440px;"><span class="t-navy" style="font-size:50px;padding:12px 24px 16px">ĐỪNG LÀM APP NGAY</span></div>
</div>

{g("landing", 'class="clip sc navy"')}<div class="luoi-nen"></div>
  <div class="lp" id="lp"><div class="top"><i></i><i></i><i></i></div>
    <h3>App đặt tên con<br>theo thần số học</h3><p>Đăng ký trước — nhận app ngay khi ra mắt</p>
    <div class="nut" id="nut99">ĐĂNG KÝ · 99K</div></div>
  <div class="chip t-tim" id="lp1" style="left:170px; top:260px;">Landing page</div>
  <div class="chip t-trang" id="lp2" style="left:170px; top:380px;">Chạy quảng cáo</div>
  <div class="chip t-trang" id="lp3" style="left:170px; top:500px;">Test nhu cầu thật</div>
  <div class="slam" id="s99" style="left:170px; top:640px;"><div class="nho" style="margin-bottom:14px">CHƯA CẦN CODE</div><span class="t-tim" style="font-size:96px">BÁN TRƯỚC</span></div>
</div>

{g("thietke")}<div class="kb" id="kb-tk"><img src="assets/hook/anh-thietke.jpg"></div><div class="toi"></div>
  <div class="chip t-tim" id="tk1" style="left:44px; top:118px; font-size:40px">Thiết kế bằng ChatGPT — trong buổi học</div>
</div>

{g("flow")}<div class="kb" id="kb-flow"><img src="assets/hook/anh-flow.jpg"></div><div class="toi"></div>
  <div class="slam" id="sxong" style="left:90px; top:600px;"><span class="t-tim" style="font-size:96px">GẦN NHƯ XONG APP</span></div>
</div>

{g("thang")}<div class="kb" id="kb-thang"><img src="assets/hook/anh-thang.jpg"></div><div class="toi"></div>
  <div class="slam" id="snhanh" style="left:90px; top:560px;"><span class="t-trang" style="font-size:110px">NHANH NHƯ VẬY?!</span></div>
</div>

{g("bay", 'class="clip sc navy"')}<div class="kb" id="kb-bay"><img src="assets/hook/anh-os.jpg" style="filter:blur(8px) brightness(.3)"></div><div class="luoi-nen"></div>
  <div class="slam" id="sbay" style="left:50%; top:236px; transform:translateX(-50%); text-align:center"><div class="nho" style="margin-bottom:18px">TỪ Ý TƯỞNG TỚI DOANH THU</div><span class="t-tim" style="font-size:84px">7 BƯỚC RA MỘT APP KIẾM TIỀN</span></div>
  {"".join(f'<div class="buoc" id="b{i}" style="left:{120 + i * 420 if i < 4 else 330 + (i - 4) * 420}px; top:{500 if i < 4 else 650}px"><b>{i + 1:02d}</b><span>{st}</span></div>' for i, st in enumerate(steps))}
</div>

{g("tua", 'class="clip sc navy"')}<div class="luoi-nen"></div>
  <div class="bia" style="text-align:center; width:1700px">
    <div class="nho" id="tua0" style="opacity:0; margin-bottom:34px">FREEDOM BUILDER · WEEKLY SUPPORT · 12/11/2026</div>
    <div id="tua1" style="opacity:0; font:900 112px/1.05 'BVP'; letter-spacing:-.01em; white-space:nowrap">XÂY APP MOBILE KIẾM TIỀN</div>
    <div id="tua2" style="opacity:0; margin-top:34px"><span style="display:inline-block;background:#6F00FF;border-radius:14px;padding:14px 32px 20px;font:800 60px/1.1 'BVP'">Chọn thị trường trước — code sau</span></div>
    <div id="tua3" style="opacity:0; margin-top:46px; font:700 30px/1 'BVP'; letter-spacing:.16em; color:#C9A7FF">TONY HOANG · AI &amp; GROWTH</div>
  </div>
</div>

</div>
<div id="vig"></div>
<div id="pip">{vids}</div>
<div id="pipten">Tony Hoang</div>
<div id="nhan">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>
<div id="phude">
{caps_html}
</div>
<div class="flash" id="trang"></div><div class="flash" id="do"></div><div id="den"></div>
<audio id="mix" src="assets/hook/mix.wav" data-start="0" data-duration="{TONG:.3f}" data-track-index="90" data-volume="1"></audio>
</div>
<script>
window.__timelines = window.__timelines || {{}};
const tl = gsap.timeline({{ paused: true }});
const S = {json.dumps(s)};
const K = {json.dumps(k)};
const ft = (sel, from, to, at) => tl.fromTo(sel, from, Object.assign({{ immediateRender: false }}, to), at);
function slam(sel, at, out) {{
  ft(sel, {{ opacity: 0, scale: 1.6 }}, {{ opacity: 1, scale: 1, duration: 0.16, ease: "power3.out" }}, at);
  if (out) tl.to(sel, {{ opacity: 0, duration: 0.15 }}, out);
}}
function rung(at, dai, luc) {{
  const n = Math.round(dai / 0.04);
  for (let i = 0; i < n; i++) tl.to("#cam", {{ x: Math.sin(i * 12.9898) * luc, y: Math.cos(i * 78.233) * luc, duration: 0.04, ease: "none" }}, at + i * 0.04);
  tl.to("#cam", {{ x: 0, y: 0, duration: 0.06 }}, at + dai);
}}
function chop(sel, at, m) {{ ft(sel, {{ opacity: m }}, {{ opacity: 0, duration: 0.28, ease: "power2.out" }}, at); }}
function dam(at, sc) {{ tl.to("#cam", {{ scale: sc, duration: 0.12, ease: "power3.out" }}, at); tl.to("#cam", {{ scale: 1, duration: 0.5, ease: "power2.inOut" }}, at + 0.35); }}
function pop(sel, at) {{ ft(sel, {{ opacity: 0, y: 30, scale: 0.85 }}, {{ opacity: 1, y: 0, scale: 1, duration: 0.22, ease: "back.out(2)" }}, at); }}
const kb = (sel, a, b, from, to) => ft(sel, from, Object.assign({{ duration: b - a, ease: "sine.inOut" }}, to), a);

// — mở màn
chop("#den", 0, 1); chop("#trang", 0.05, 0.6);
tl.fromTo("#gv-founder", {{ scale: 1.0 }}, {{ scale: 1.12, duration: S.founder[1], ease: "none" }}, 0);
pop("#mo", 0.3); slam("#s18", K["18"] - 0.03); rung(K["18"], 0.22, 7);
// — Cal AI thật + đếm tiền
kb("#kb-calai", S.calai[0], S.calai[1], {{ scale: 1.55, x: -40, y: 260 }}, {{ scale: 1.9, x: -380, y: 380 }});
chop("#trang", S.calai[0], 0.45);
const dem = {{ v: 0 }};
tl.to(dem, {{ v: 1400000, duration: 0.9, ease: "power2.out", onUpdate: () => {{ const el = document.getElementById("dem"); if (el) el.textContent = Math.round(dem.v).toLocaleString("vi-VN"); }} }}, K.trieu);
slam("#strieu", K.trieu - 0.05); dam(K.trieu, 1.06);
// — chụp món
tl.fromTo("#gv-mon", {{ scale: 1.06 }}, {{ scale: 1.16, duration: S.mon[1] - S.mon[0], ease: "none" }}, S.mon[0]);
pop("#ch5", S.mon[0] + 0.25); chop("#trang", K.chup + 0.05, 0.75);
pop("#ch1", K.boc); pop("#ch3", K.boc + 0.35); pop("#ch2", K.protein - 0.3); pop("#ch4", K.protein);
// — lập trình dễ
pop("#codebox", S.code[0]);
[0,1,2,3,4,5].forEach(i => ft("#ln" + i, {{ width: 0 }}, {{ width: 940, duration: 0.38, ease: "none" }}, S.code[0] + 0.15 + i * 0.36));
slam("#sde", K.cuc - 0.05); rung(K.cuc, 0.18, 5);
// — thị trường
kb("#kb-os", S.thitruong[0], S.thitruong[1], {{ scale: 1.15 }}, {{ scale: 1.3 }});
pop("#skho", S.thitruong[0] + 0.1);
ft("#tam", {{ opacity: 0, scale: 2.2, rotation: -40 }}, {{ opacity: 0.9, scale: 1, rotation: 0, duration: 0.5, ease: "power3.out" }}, K.thi - 0.45);
slam("#stt", K.thi - 0.04); dam(K.thi, 1.07);
// — chẳng ai mua (nhạc tắt)
tl.fromTo("#gv-codon", {{ scale: 1.0, filter: "saturate(.75)" }}, {{ scale: 1.1, filter: "saturate(.5)", duration: S.codon[1] - S.codon[0], ease: "none" }}, S.codon[0]);
tl.to("#vig", {{ opacity: 0.85, duration: 0.5 }}, S.codon[0]); tl.to("#vig", {{ opacity: 0, duration: 0.3 }}, S.codon[1] - 0.1);
pop("#sban", K.bantruoc - 0.1);
slam("#schang", K.chang - 0.04); chop("#do", K.chang, 0.35); rung(K.chang, 0.3, 9);
// — distribution
chop("#trang", S.dist[0], 0.9); rung(S.dist[0], 0.25, 10);
slam("#sd1", K.dis - 0.02); slam("#sd2", K.bef - 0.04); slam("#sd3", K.dev - 0.04); pop("#sd4", K.dev + 0.35);
// — 7 nguyên lý thật, khoanh mục 6
kb("#kb-nl", S.nguyenly[0], S.nguyenly[1], {{ scale: 1.3, x: 380, y: -170 }}, {{ scale: 1.6, x: 520, y: -330 }});
ft("#ring6", {{ opacity: 0, scale: 1.3 }}, {{ opacity: 1, scale: 1, duration: 0.3, ease: "power3.out" }}, K.phanphoi - 0.1);
// — 0 lượt tải
pop(".dt", S.taive[0]);
slam("#skhongai", K.khongai + 0.25); rung(K.khongai + 0.3, 0.3, 8);
tl.fromTo("#tai0", {{ color: "#ffffff" }}, {{ color: "#D7263D", duration: 0.1, immediateRender: false }}, K.khongai + 0.3);
// — đừng làm app ngay → landing page
pop("#dt2", S.mobile[0]);
ft("#gach", {{ opacity: 0, scaleY: 0 }}, {{ opacity: 1, scaleY: 1, duration: 0.25, ease: "power3.out", transformOrigin: "50% 0%" }}, S.mobile[1] - 0.7);
pop("#smob", S.mobile[1] - 0.6);
ft("#lp", {{ opacity: 0, x: 200 }}, {{ opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }}, S.landing[0]);
pop("#lp1", K.landing); slam("#nut99", K["99k"] - 0.04); dam(K["99k"], 1.05);
pop("#lp2", K.qc); pop("#lp3", K.qc + 0.35); slam("#s99", K.qc + 0.9);
// — thiết kế thật
kb("#kb-tk", S.thietke[0], S.thietke[1], {{ scale: 1.25, x: 0, y: 40 }}, {{ scale: 1.45, x: -60, y: 40 }});
pop("#tk1", S.thietke[0] + 0.2);
kb("#kb-flow", S.flow[0], S.flow[1], {{ scale: 1.35, x: -220, y: 150 }}, {{ scale: 1.5, x: -420, y: 170 }});
slam("#sxong", K.ganxong - 0.04);
// — thầy Thắng
kb("#kb-thang", S.thang[0], S.thang[1], {{ scale: 1.4, x: -160, y: 60 }}, {{ scale: 1.6, x: -300, y: 40 }});
slam("#snhanh", K.nhanh - 0.04); rung(K.nhanh, 0.18, 5);
// — 7 bước
kb("#kb-bay", S.bay[0], S.bay[1], {{ scale: 1.1 }}, {{ scale: 1.2 }});
slam("#sbay", K.kiemtien - 0.3);
[0,1,2,3,4,5,6].forEach(i => pop("#b" + i, K["7buoc"] + 0.12 + i * 0.16));
// — tựa
chop("#trang", S.tua[0], 0.9); rung(S.tua[0], 0.25, 10);
ft("#tua1", {{ opacity: 0, scale: 1.4 }}, {{ opacity: 1, scale: 1, duration: 0.25, ease: "power3.out" }}, S.tua[0]);
pop("#tua0", S.tua[0] + 0.35); pop("#tua2", S.tua[0] + 0.55); pop("#tua3", S.tua[0] + 0.85);
tl.to("#den", {{ opacity: 1, duration: 0.35 }}, {TONG - 0.36:.3f});
tl.to("#nhan", {{ opacity: 0, duration: 0.2 }}, S.tua[0]);

// — PiP webcam (ô nhép môi)
const PIP = {pip_windows};
PIP.forEach(([a, b, ai]) => {{
  ft("#pip", {{ opacity: 0, scale: 0.9 }}, {{ opacity: 1, scale: 1, duration: 0.16 }}, a - 0.05);
  tl.to("#pip", {{ opacity: 0, duration: 0.12 }}, b + 0.02);
  tl.set("#pipten", {{ textContent: ai === "thang" ? "Thầy Thắng" : "Tony Hoang" }}, a - 0.06);
  ft("#pipten", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.16 }}, a - 0.05);
  tl.to("#pipten", {{ opacity: 0, duration: 0.12 }}, b + 0.02);
}});

// — phụ đề chạy chữ
const CUM = {caps_js};
CUM.forEach(([a, b, gio, khoa], n) => {{
  tl.set("#c" + n, {{ opacity: 1 }}, a); tl.set("#c" + n, {{ opacity: 0 }}, b);
  gio.forEach((g, j) => tl.set("#c" + n + "w" + j, {{ color: "#ffffff" }}, g));
  khoa.forEach((g, j) => ft("#c" + n + "k" + j, {{ scale: 1 }}, {{ scale: 1.12, duration: 0.09, yoyo: true, repeat: 1, ease: "power2.out" }}, g));
}});
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
"""
    (P / "index.html").write_text(doc)
    for f, src in [("hyperframes.json", "hyperframes.json"), ("package.json", "package.json"), ("meta.json", "meta.json")]:
        if not (P / f).exists():
            (P / f).write_text((Path.home() / "Developer/hyperframes-projects/7-nhan-vien-ai-chu-dn" / src).read_text())
    print("cảnh:", {a: b for a, b in s.items()})
    print("khoá:", k)


if __name__ == "__main__":
    tron_tieng()
    build()

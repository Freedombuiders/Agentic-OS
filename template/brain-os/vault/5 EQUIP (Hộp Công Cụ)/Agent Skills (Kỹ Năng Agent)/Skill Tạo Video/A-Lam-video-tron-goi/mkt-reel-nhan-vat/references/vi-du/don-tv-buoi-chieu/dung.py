"""KHUÔN — Reel danh sách N mục có nhân vật Tony Hoang dẫn (skill mkt-reel-nhan-vat).
Giọng + Rhubarb + bộ nhân vật → nhép môi theo âm, chớp mắt, tư thế theo câu, nét cảm xúc + cảnh mở · N mục · kêu gọi → index.html.

Chép vào <project>/build/dung.py, chỉ sửa khối NỘI DUNG bên dưới, rồi:
    uv run -q --with numpy python3 build/dung.py            # ghi <project>/index.html
    uv run -q --with numpy python3 build/dung.py /tmp/x.html # ghi ra chỗ khác (để so)
Không sửa tay index.html. Bố cục và hiệu ứng: references/khung-danh-sach.md.
Lần đầu dùng: video "9 repo GitHub thay phần mềm trả phí" v2 (29/10/2026).
"""
import json, math, re, wave
from pathlib import Path

P = Path(__file__).resolve().parents[1]
VAO, DUOI = 0.30, 1.00
KH, NX = 1.1676 * 0.88, 860         # nhân vật đứng đè góc phải dưới khung trình duyệt (như video mẫu)

# ===== NỘI DUNG — sửa phần này cho mỗi video =====
# Kiểu "ke-chuyen" = kể một chuyện thật theo chương (không có danh sách mục). Lần đầu: "Claude Code dọn TV trong một buổi chiều" (29/10/2026).
# Mỗi câu lời một dòng CHUYEN: hien (phụ đề: ` = ô tím, | = ngắt cụm) · tu (tư thế, nét) · tieu (chữ to trên cùng: ` = khối tím, | = xuống dòng) ·
# canh (khung trên sân khấu — câu liền nhau cùng canh thì giữ khung) · viec (việc xảy ra trong khung lúc đọc câu, bảng VIEC trong khuôn) ·
# chuong (mở chương mới: nhãn, tên ngắn trên thanh chương) · cham (True = chấm tím chuyển cảnh trước câu này) · ds (đánh dấu ô k của danh sách DS).
KIEU = "ke-chuyen"
NGAY_CHUP = "29/10/2026"   # ngày chụp ảnh trang
# Người thật trong chuyện — ghi công suốt video, không nhận là chuyện của Tony
NGUOI = dict(ten="Mihir Gupta", tay="@0900mihir", chu="M", ngay="18/10/2026",
             trich=["Mine had gotten unbearably slow, so I tried it.", "One afternoon with Claude Code: 25 bloat apps disabled…"],
             dich="TV của mình chậm tới mức không chịu nổi, nên mình thử.")
CONG = "theo Mihir Gupta · @0900mihir"
# Ảnh minh hoạ màn hình TV (Codex vẽ, prompt ở nguon/prompt/) — bỏ dòng này thì khuôn tự vẽ màn bằng HTML
MAN_ANH = dict(truoc="assets/demo/man-truoc.jpg", sau="assets/demo/man-sau.jpg")
# Khung: tv (TV vẽ minh hoạ, có máy tính, đồng hồ, bộ đếm, thước bộ nhớ…) · bai (thẻ trích bài đăng) · anh (ảnh thật) · web (ảnh chụp trang) · an (3 thẻ + ảnh bằng chứng)
CANH = dict(
    tv1=dict(loai="tv", gio=("13:00", "17:00"), man_anh=MAN_ANH),
    tv2=dict(loai="tv", man_anh=MAN_ANH, nhan="TCL Google TV · 2 GB", may="Tìm TV trong Wi-Fi, kết nối, rồi dọn", xong="Đã tìm thấy TV · kết nối ADB",
             noi="ADB qua Wi-Fi · ĐÃ NỐI", dem="ĐÃ TẮT", dau="KHÔNG GỠ", do="Bộ nhớ màn hình chính"),
    tv3=dict(loai="tv", tag="TV NHÀ BẠN", toast="Bạn đã là nhà phát triển!", menu=[
        dict(tieu="Cài đặt", dong=["Mạng và Internet", "Tài khoản", "Ứng dụng", "Hệ thống", "Màn hình và âm thanh"], chon=3),
        dict(tieu="Giới thiệu", duong="Cài đặt › Hệ thống", dong=["Tên thiết bị", "Cập nhật hệ thống", "Bản dựng (Build)", "Pháp lý"], chon=2),
        dict(tieu="Nhà phát triển", duong="Tùy chọn cho nhà phát triển", dong=["Luôn bật màn hình", "Gỡ lỗi USB", "Tỷ lệ hình động"], chon=1, bat=1)]),
    bai=dict(loai="bai"),
    anh=dict(loai="anh", anh="assets/demo/d1.jpg", nguon="Ảnh thật: README tv-home · Mihir Gupta", soi="88% 52%"),
    web=dict(loai="web", url="github.com/mihirgupta0900/tv-home", anh="assets/web/r1.jpg", sao="664"),
    an=dict(loai="an", url="github.com/mihirgupta0900/tv-home",   # ảnh bằng chứng cắt từ README (ô khoanh: % x0, y0, x1, y1)
            bang=[("assets/web/p1.jpg", [(6, 45, 99, 74)]), ("assets/web/p2.jpg", [(36, 8, 84, 40), (16, 50, 72, 76)])],
            the=[("tat", "Chỉ tắt,|không gỡ"), ("luu", "Sao lưu|trước"), ("lui", "Tệp|khôi phục")]),
)
DS = ["Bấm Bản dựng 7 lần", "Bật Gỡ lỗi USB", "Claude Code · chung Wi-Fi"]
CHUYEN = [
    dict(hien="TV nhà bạn chậm rì, | lại toàn `quảng cáo`?", tu=("buon", "buon"), tieu="TV chậm rì,|toàn `quảng cáo`?", canh="tv1", viec="truoc",
         chuong=("TRƯỚC → SAU", None)),
    dict(hien="Một buổi chiều với `Claude Code`, | chiếc TV này nhẹ hẳn.", tu=("an-mung", "lap-lanh"), tieu="`1 buổi chiều`|với Claude Code", canh="tv1", viec="sau"),
    dict(hien="Đây là chuyện thật | của `Mihir Gupta`, | một kỹ sư phần mềm.", tu=("gioi-thieu", None), tieu="Chuyện thật|của `Mihir Gupta`", canh="bai", viec="hien",
         chuong=("CHUYỆN THẬT", "Chuyện")),
    dict(hien="Chiếc TV TCL 2 GB của anh | chậm tới mức | không chịu nổi.", tu=("nhun-vai", "buon"), tieu="TCL · 2 GB|`chậm không chịu nổi`", canh="tv2", viec="cham"),
    dict(hien="Anh đưa `Claude Code` | một câu lệnh: | tìm TV trong mạng Wi-Fi, | kết nối, rồi dọn.", tu=("chi-len", None), tieu="`1 câu lệnh`|cho Claude Code",
         canh="tv2", viec="ket-noi"),
    dict(hien="Nó tắt `25 ứng dụng rác`, | không gỡ cái nào.", tu=("soc", "soc"), tieu="Tắt `25 ứng dụng`|không gỡ cái nào", canh="tv2", viec="tat:25"),
    dict(hien="Rồi thay màn hình chính | đang chiếm `192 MB` bộ nhớ, | bằng bản mới chỉ `83 MB`.", tu=("an-mung", "lap-lanh"), tieu="Màn hình chính|`192 → 83 MB`",
         canh="tv2", viec="do:192:83"),
    dict(hien="Thanh ứng dụng gọn gàng, | hình nền thiên nhiên tự đổi.", tu=("like", None), tieu="Gọn gàng,|`hình nền tự đổi`", canh="anh", viec="hien"),
    dict(hien="Muốn làm cho `TV nhà bạn`?", tu=("dieu-khien-tv", "hoi"), tieu="Muốn làm cho|`TV nhà bạn`?", canh="tv3", viec="menu0",
         chuong=("CÁCH LÀM", "Cách làm")),
    dict(hien="Vào Cài đặt, Hệ thống, | Giới thiệu, | bấm `Bản dựng` 7 lần.", tu=("dieu-khien-tv", None), tieu="Bấm `Bản dựng`|7 lần", canh="tv3", viec="ban-dung:7",
         ds=0),
    dict(hien="Bật `Gỡ lỗi USB` | trong mục nhà phát triển.", tu=("like", None), tieu="Bật `Gỡ lỗi USB`", canh="tv3", viec="go-loi", ds=1),
    dict(hien="Tải bộ mã của anh về, | mở `Claude Code` trong đó, | máy tính chung Wi-Fi với TV.", tu=("chi-len", None), tieu="Mở `Claude Code`|chung Wi-Fi với TV",
         canh="web", viec="hien", ds=2),
    dict(hien="Vì sao `dám thử`?", tu=("nhun-vai", "hoi"), tieu="Vì sao|`dám thử`?", canh="an", viec="khien", chuong=("VÌ SAO DÁM THỬ", "An toàn"), cham=True),
    dict(hien="Ứng dụng chỉ bị tắt, | không bị gỡ, | nên `bật lại được`.", tu=("gioi-thieu", None), tieu="Chỉ tắt,|`không gỡ`", canh="an", viec="the:0"),
    dict(hien="Câu lệnh còn bắt | `sao lưu trước`, | và đưa bạn tệp khôi phục.", tu=("like", None), tieu="`Sao lưu trước`,|có tệp khôi phục", canh="an", viec="the:1:2"),
]
# Lời kêu gọi: chữ khoá bình luận · câu gửi (+ khối tím) · tin nhắn riêng gửi gì · nút câu cuối
CTA = dict(tu="TV", gui="gửi bạn ", gui_hl="câu lệnh + đủ link", luu="Lưu lại",
           dm=["Câu lệnh gốc của Mihir · PROMPT.md", "Bộ mã tv-home trên GitHub", "Cách bật chế độ nhà phát triển"])
HIEN_CTA = ["Bình luận `TV`, | mình gửi bạn câu lệnh | và đủ link.", "`Lưu lại` để cuối tuần | làm thử nhé!"]
TU_CTA = [("an-mung", "lap-lanh"), ("like", None)]
MAU = {"github.svg": "#131628", "x.svg": "#000000"}
# ===== NỘI DUNG (hết) — phần dưới đây là khuôn, thường không sửa =====

if KIEU == "ke-chuyen":   # kể chuyện: không có danh sách mục — câu lấy từ CHUYEN (khối kiểu ke-chuyen ở cuối khuôn)
    ITEMS, MO_TA, B_TU, MO_DAU = [], [], [], {}
    HIEN_MO, TU_MO = [c["hien"] for c in CHUYEN], [c["tu"] for c in CHUYEN]
N = len(ITEMS)
assert len(MO_TA) == len(B_TU) == N
HIEN = HIEN_MO[:]
for k, it in enumerate(ITEMS):
    HIEN += [f"{'Và s' if k == N - 1 else 'S'}ố {k + 1}: `{it['ten']}`.", MO_TA[k]]
HIEN += HIEN_CTA
TU = TU_MO[:]
for k in range(N):
    TU += [("chi-len", None), B_TU[k]]
TU += TU_CTA

# ---------- Mốc ----------
def giay(s):
    h, m, sec = s.replace(",", ".").split(":"); return int(h) * 3600 + int(m) * 60 + float(sec)
CAU = [(giay(a) + VAO, giay(b) + VAO) for a, b in re.findall(r"(\S+) --> (\S+)", (P / "assets/audio/voice.srt").read_text())]
assert len(CAU) == len(HIEN) == len(TU) == len(HIEN_MO) + len(HIEN_CTA) + 2 * N, (len(CAU), len(HIEN), len(TU), len(HIEN_MO) + len(HIEN_CTA) + 2 * N)
w = wave.open(str(P / "assets/audio/voice.wav")); dai = w.getnframes() / w.getframerate()
TONG = round(CAU[-1][1] + DUOI, 2)
DOI = [0] + [round(a - 0.12, 3) for a, _ in CAU[1:]]
IT0 = [DOI[2 + 2 * k] for k in range(N)]
CTA0 = DOI[len(HIEN_MO) + 2 * N]

# ---------- Nhép môi theo Rhubarb ----------
MAP = {"A": "dong", "X": "dong", "B": "rang", "C": "he", "D": "mo", "E": "tron", "F": "chu", "G": "rang-moi", "H": "luoi"}
DU_PHONG = {"rang": "he", "chu": "tron", "rang-moi": "he", "luoi": "he"}
MIENG = []
for c in json.loads((P / "nguon/rhubarb.json").read_text())["mouthCues"]:
    s = MAP[c["value"]]
    if not MIENG or MIENG[-1][1] != s:
        MIENG.append([round(VAO + c["start"], 3), s])
MIENG.append([round(VAO + dai, 3), "dong"])
print(f"giọng {dai:.2f} s · {len(MIENG)} lần đổi miệng (Rhubarb)")

vung = json.loads((P / "assets/nhan-vat/vung.json").read_text())
cat = json.loads((P / "assets/nhan-vat/cat.json").read_text())
CHOP, t = [], 1.2
while t < TONG - 0.5:
    if all(abs(t - d) > 0.2 for d in DOI):
        CHOP.append(round(t, 3))
    t += 3.3 + (len(CHOP) % 3) * 0.35

# ---------- Nhân vật ----------
DAT = {}
def nv_html():
    out = []
    for tt in dict.fromkeys(x[0] for x in TU):
        s = KH / cat[tt]
        mx, my = vung["_neo"][tt]
        left, top = NX - s * mx, 1920 - s * 1024
        DAT[tt] = dict(s=s, mx=left + s * mx, my=top + s * my)
        co = {k[len(tt) + 1:]: h for k, h in vung.items() if not k.startswith("_") and k.startswith(tt + "-")}
        lop = [f'<img class="than" src="assets/nhan-vat/{tt}.png" />']
        for st, (x0, y0, x1, y1) in co.items():
            if st.startswith("mat"):
                cls = "e"
            else:
                ten = st[len("mieng-"):]
                bu = [x for x, f in DU_PHONG.items() if f == ten and f"mieng-{x}" not in co]
                cls = "m " + " ".join(f"m-{x}" for x in [ten] + bu)
            lop.append(f'<img class="{cls}" src="assets/nhan-vat/{tt}-{st}.png" style="left:{x0}px;top:{y0}px;width:{x1-x0}px;height:{y1-y0}px" />')
        out.append(f'<div class="tt" id="tt-{tt}" style="left:{left:.1f}px;top:{top:.1f}px;width:{1024*s:.1f}px;height:{1024*s:.1f}px">'
                   f'<div class="sc" style="transform:scale({s:.4f})">{"".join(lop)}</div></div>')
    return "\n        ".join(out)

SAO = "M0 -26 C4 -6 6 -4 26 0 C6 4 4 6 0 26 C-4 6 -6 4 -26 0 C-6 -4 -4 -6 0 -26 Z"
def net_html(i, loai, tt):
    if not loai:
        return ""
    d = DAT[tt]; X, Y, k = d["mx"], d["my"], d["s"] / 0.6
    hx, hy = X, Y - 120 * k
    p = []
    if loai == "soc":
        for g in range(-165, -10, 22):
            a = math.radians(g); r0, r1 = 175 * k, 215 * k
            p.append(f'<path d="M{hx+r0*math.cos(a):.0f} {hy+r0*math.sin(a):.0f} L{hx+r1*math.cos(a):.0f} {hy+r1*math.sin(a):.0f}" />')
    elif loai == "buon":
        p.append(f'<path class="giot" d="M{hx+150*k:.0f} {hy-80*k:.0f} q-18 26 0 36 q18 -10 0 -36 Z" />')
        for dx in (-50, 0, 50):
            p.append(f'<path d="M{hx+dx*k:.0f} {hy-245*k:.0f} l0 34" stroke-dasharray="8 9" />')
    elif loai == "lap-lanh":
        for dx, dy, sc in ((-230, -150, 1.1), (215, -190, 0.9), (-150, -290, 0.7), (250, -40, 0.75)):
            p.append(f'<path class="sao" transform="translate({hx+dx*k:.0f} {hy+dy*k:.0f}) scale({sc*k:.2f})" d="{SAO}" />')
    elif loai == "hoi":
        for dx, dy, rot in ((-260, -40, -14), (235, -150, 12)):
            x = min(hx + dx * k, 1000)   # dấu ? không lòi ra mép phải (nhún vai: đầu lệch phải)
            p.append(f'<text x="{x:.0f}" y="{hy+dy*k:.0f}" transform="rotate({rot} {x:.0f} {hy+dy*k:.0f})">?</text>')
    return f'<svg class="net" id="net{i}" viewBox="0 0 1080 1920">{"".join(p)}</svg>'

def logo(f, cls="lg"):
    if f.endswith(".svg") and f in MAU:
        s = (P / "assets/logos" / f).read_text()
        return re.sub(r"<title>.*?</title>", "", s).replace("<svg ", f'<svg class="{cls}" style="fill:{MAU[f]}" ', 1)
    return f'<img class="{cls}" src="assets/logos/{f}" />'

def cum_html():
    out, js = [], []
    for ci, ((a, b), cau) in enumerate(zip(CAU, HIEN)):
        cums = [c.strip() for c in cau.split("|")]
        tong = sum(len(c.replace("`", "")) for c in cums)
        t = a
        for k, c in enumerate(cums):
            d = (b - a) * len(c.replace("`", "")) / tong
            spans = ""
            for x in re.findall(r"`[^`]+`|[^\s`]+", c):
                if re.fullmatch(r"[.,!?:;]+", x):
                    spans = spans.rstrip() + f'<span class="w">{x}</span> '
                else:
                    spans += f'<span class="cw">{x[1:-1]}</span> ' if x.startswith("`") else f'<span class="w">{x}</span> '
            out.append(f'<div class="cap" id="c{ci}-{k}"><div class="ci">{spans.strip()}</div></div>')
            js.append([f"#c{ci}-{k}", round(t, 3), round(t + d, 3)])
            t += d
    return "\n      ".join(out), js

# cỡ chữ tiêu đề: to nhất 128 px, co lại cho vừa 880 px (Be Vietnam Pro 800 ≈ 0,6 em mỗi ký tự)
def co_chu(ten, max_px=128, rong=880):
    return min(max_px, int(rong / (0.6 * len(ten))))

# ---------- Cảnh ----------
CC = KIEU == "cong-cu"
LOI = MO_DAU.get("loi", [])
assert KIEU in ("thay-the", "cong-cu", "ke-chuyen") and (not CC or len(LOI) == 6), "KIEU sai hoặc cong-cu thiếu MO_DAU['loi'] (6 nhãn)"

def canh_mo():
    M = MO_DAU
    if CC:   # 6 ô ví dụ làm dở (mỗi ô một kiểu vẽ v0–v5) + nhãn tối, rồi hàng N logo công cụ
        o = "".join(f'<div class="app" style="left:{(k%3)*220}px;top:{(k//3)*220}px"><div class="loi v{k}"><i></i><i></i><i></i></div><span class="gia">{t}</span><i class="x"></i></div>'
                    for k, t in enumerate(LOI))
        so_o = len(LOI)
        hang = '<div class="hang">' + "".join(f'<div class="mini h">{logo(it["lm"])}</div>' for it in ITEMS) + '</div>'
    else:
        o = "".join(f'<div class="app" style="left:{(k%3)*220}px;top:{(k//3)*220}px">{logo(it["lc"])}<span class="gia">/tháng</span><i class="x"></i></div>'
                    for k, it in enumerate(ITEMS))
        so_o, hang = N, ""
    r2 = f' style="font-size:{M["r2_px"]}px"' if "r2_px" in M else ""
    return (f'<div class="canh" id="k-mo">'
            f'<div class="t1"><div class="a">{M["t1a"]}</div><div class="b"><span class="hl"><i></i><b>{M["t1b"]}</b></span></div></div>'
            f'<div class="t2"><div class="r1"><span class="hl so9"><i></i><b>{M["so"]}</b></span>{logo(M.get("logo", "github.svg"), "gh")}</div>'
            f'<div class="r2"{r2}>{M["r2"]}</div><div class="r3"><span class="hl"><i></i><b>{M["r3_hl"]}</b></span>{M["r3"]}</div></div>'
            f'<div class="luoi" style="height:{-(-so_o // 3) * 220 - 40}px">{o}</div>{hang}</div>')

def canh_muc(k, it):
    px = co_chu(it["ten"])
    url = it.get("url") or f'github.com/{it["repo"]}'
    sao = f'<div class="sao">★ {it["sao"]} sao</div>' if it.get("sao") else ""
    gh = logo("github.svg", "gh") if it.get("repo") else ""
    bam = ('''
          <div class="star">+1 SAO</div>
          <svg class="cur" viewBox="0 0 80 80"><path d="M14 6 L14 62 L28 49 L38 72 L48 67 L38 45 L58 45 Z" /></svg>''' if it.get("sao") else "")
    if CC:
        o = f'''<div class="o moi giua">{logo(it["lm"])}<div class="tem">{it["tem"]}</div></div>
        <svg class="lap" viewBox="0 0 1080 700"><path transform="translate(300 420) scale(.7)" d="{SAO}" /><path transform="translate(935 600) scale(.9)" d="{SAO}" /></svg>'''
        ten, dong = f'ten giua" style="font-size:{px}px', f'<div class="dong giua">{it["dong"]}</div>'
    else:
        o = f'''<div class="o cu"><div class="lgw">{logo(it["lc"])}</div><div class="ten-cu">{it["cu"]}</div><div class="huy">ĐÃ HUỶ</div></div>
        <svg class="mui" viewBox="0 0 160 40"><path d="M6 20 L146 20 M126 6 L148 20 L126 34" /></svg>
        <div class="o moi">{logo(it["lm"])}<div class="tem">{it["tem"]}</div></div>
        <svg class="lap" viewBox="0 0 1080 700"><path transform="translate(915 575) scale(.9)" d="{SAO}" /><path transform="translate(478 412) scale(.55)" d="{SAO}" /></svg>'''
        ten, dong = f'ten" style="font-size:{px}px', f'<div class="dong">thay <s>{it["cu"]}</s> · {it["dong"]}</div>'
    return f'''<div class="canh muc" id="k-m{k}">
        <div class="so">#{k+1:02d}</div>{sao}
        <div class="nhan">{gh}<span>{it["nhan"]}</span></div>
        {o}
        <div class="{ten}"><span class="khoi"></span><b>{it["ten"]}</b></div>
        {dong}
        <div class="the web"><div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">{url}</span></div>
          <div class="khung"><img class="anh" src="assets/web/r{k+1}.jpg" /></div>{bam}
          <div class="nguon">Ảnh chụp {url.split("/")[0]} · {NGAY_CHUP}</div></div>
        <div class="the demo"><img src="assets/demo/d{k+1}.jpg" /><span class="nh">Ảnh: {it["demo"]}</span></div>
      </div>'''

def canh_cta():
    le = N % 3   # hàng cuối thiếu ô → dời vào giữa
    luoi = "".join(f'<div class="mini" style="left:{(k%3)*190 + ((3-le)*95 if le and k >= N - le else 0)}px;top:{(k//3)*150}px">{logo(it["lm"])}</div>'
                   for k, it in enumerate(ITEMS))
    px = min(190, int(640 / (0.65 * len(CTA["tu"]))))   # chữ khoá dài (vd SKILLS) tự co để khối không tràn quá x 900
    co = f' style="font-size:{px}px"' if px < 190 else ""
    return f'''<div class="canh" id="k-cta"><h2>Bình luận</h2>
        <div class="o-bl"><span class="av"></span><span class="go"></span><span class="gui">Gửi</span></div>
        <div class="repo"{co}>{CTA["tu"]}</div><div class="luu">{CTA["luu"]}</div>
        <div class="gui9">{CTA["gui"]}<span class="hl"><i></i><b>{CTA["gui_hl"]}</b></span></div><div class="mini9">{luoi}</div></div>'''

# ---------- Phần riêng của từng kiểu (kiểu thay-the giữ nguyên như bản đầu) ----------
CSS_CC = """
      /* kiểu cong-cu: ô logo to ở giữa, tên + dòng mô tả căn giữa */
      .o.moi.giua { left:405px; top:358px; width:270px; height:270px; }
      .ten.giua { left:50%; transform:translateX(-50%); }
      .dong.giua { left:0; width:1080px; text-align:center; }
      /* cảnh mở: 6 ô ví dụ làm dở, vẽ bằng khối (không chữ) */
      .loi { position:absolute; inset:16px; border-radius:22px; overflow:hidden; background:#F4F4F8; }
      .loi i { position:absolute; display:block; border-radius:8px; }
      .loi.v0 { background:linear-gradient(135deg,#8A5CFF,#3FA2FF); }
      .loi.v0 i:nth-child(1) { left:16px; top:22px; width:96px; height:14px; background:#fff; }
      .loi.v0 i:nth-child(2) { left:16px; top:46px; width:66px; height:14px; background:rgba(255,255,255,.75); }
      .loi.v0 i:nth-child(3) { left:16px; top:86px; width:70px; height:28px; border-radius:14px; background:#fff; }
      .loi.v1 i { left:16px; height:14px; background:#B9BDC9; }
      .loi.v1 i:nth-child(1) { top:24px; width:100px; height:22px; background:#8D92A3; }
      .loi.v1 i:nth-child(2) { top:62px; width:104px; } .loi.v1 i:nth-child(3) { top:86px; width:80px; }
      .loi.v2 i { border:4px solid #B9BDC9; border-radius:16px; }
      .loi.v2 i:nth-child(1) { inset:12px; } .loi.v2 i:nth-child(2) { inset:30px; } .loi.v2 i:nth-child(3) { inset:48px; }
      .loi.v3 i { top:22px; width:30px; height:30px; background:linear-gradient(135deg,#8A5CFF,#3FA2FF); box-shadow:0 46px 0 -8px #B9BDC9; }
      .loi.v3 i:nth-child(1) { left:12px; } .loi.v3 i:nth-child(2) { left:53px; } .loi.v3 i:nth-child(3) { left:94px; }
      .loi.v4 i:nth-child(1) { left:20px; top:22px; width:90px; height:14px; background:#B9BDC9; }
      .loi.v4 i:nth-child(2) { left:18px; top:54px; width:100px; height:30px; border-radius:15px; background:linear-gradient(90deg,#8A5CFF,#3FA2FF); }
      .loi.v4 i:nth-child(3) { left:18px; top:92px; width:100px; height:30px; border-radius:15px; border:4px solid #B9BDC9; }
      .loi.v5 { background:#8F7BFF; } .loi.v5 i { left:16px; height:14px; background:#C9C6D9; }
      .loi.v5 i:nth-child(1) { top:28px; width:96px; } .loi.v5 i:nth-child(2) { top:54px; width:104px; } .loi.v5 i:nth-child(3) { top:80px; width:70px; }
      #k-mo .luoi { top:790px; transform:scale(1.18); }   /* 6 ô = 2 hàng → hạ + phóng lưới cho phần dưới không trống (GSAP thu về 0,78) */
      .web .nguon { right:auto; left:24px; }   /* nhân vật đè góc phải → ghi nguồn ảnh sang trái */
      .hang { position:absolute; left:0; top:1250px; width:1080px; display:flex; justify-content:center; gap:16px; }
      .mini.h { position:relative; width:106px; height:106px; border-width:5px; border-radius:26px; box-shadow:5px 5px 0 var(--ink); }""" if CC else ""
JS_O = ('''tl.fromTo(m + " .o.moi", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, a + 0.15);
        tl.fromTo(m + " .tem", { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.2, ease: "back.out(2)" }, a + 0.5);
        tl.fromTo(m + " .lap path", { opacity: 0, scale: 0, transformOrigin: "50% 50%" }, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(3)", stagger: 0.1 }, a + 0.55);''' if CC else
        '''pop(m + " .o.cu", a + 0.12, 0.7);
        tl.fromTo(m + " .mui path", { strokeDasharray: 200, strokeDashoffset: 200 }, { strokeDashoffset: 0, duration: 0.25, ease: "power2.out" }, a + 0.32);
        tl.fromTo(m + " .o.moi", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" }, a + 0.45);
        tl.fromTo(m + " .tem", { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.2, ease: "back.out(2)" }, a + 0.8);
        tl.fromTo(m + " .lap path", { opacity: 0, scale: 0, transformOrigin: "50% 50%" }, { opacity: 1, scale: 1, duration: 0.25, ease: "back.out(3)", stagger: 0.1 }, a + 0.85);''')
JS_CHOT = ('''// chốt mục: ô logo nảy nhẹ
        tl.to(m + " .o.moi", { scale: 1.07, duration: 0.12, yoyo: true, repeat: 1, ease: "power2.out" }, b + 0.9);''' if CC else
           '''// phần mềm cũ bị huỷ: băng đỏ chéo + logo mờ
        tl.fromTo(m + " .huy", { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.18, ease: "power3.in" }, b + 0.9);
        tl.to(m + " .o.cu .lgw", { opacity: 0.3, duration: 0.15 }, b + 0.95);
        tl.to(m + " .o.cu", { x: -6, duration: 0.05, yoyo: true, repeat: 3 }, b + 1.08);''')
THIEU_SAO = not all(it.get("sao") for it in ITEMS)
JS_SAO = (("if (document.querySelector(m + \" .star\")) {", "}") if THIEU_SAO else ("", ""))
JS_MO_CC = ('''
      document.querySelectorAll("#k-mo .hang .mini").forEach((e, k) => pop(e, DOI[1] + 1.7 + k * 0.06, 0.5));''' if CC else "")

nv = nv_html()
nets = "\n      ".join(net_html(i, x[1], x[0]) for i, x in enumerate(TU))
caps, CAP = cum_html()
dots = "".join(f'<i style="left:{c*90}px;top:{r*90}px"></i>' for r in range(22) for c in range(12))
vien = "".join('<i></i>' for _ in range(N))
VIEN_W = min(58, int((900 - 12 * (N - 1)) / max(N, 1)))

# ---------- Kiểu ke-chuyen — kể một chuyện thật theo chương (thêm 29/10/2026, "Claude Code dọn TV trong một buổi chiều") ----------
# Bố cục: chữ to (tieu, y 372) · nhãn chương + ghi công (y 290) · sân khấu y 690–1250 (TV minh hoạ / thẻ bài đăng / ảnh thật / ảnh trang / 3 thẻ)
# · danh sách DS (y 1272) · phụ đề 1420 · thanh chương 1664 · nhân vật góc phải dưới. Việc trong khung: bảng VIEC trong JS bên dưới.
def html_ke_chuyen():
    I = list(range(len(CHUYEN)))
    Z = [DOI[i + 1] if i + 1 < len(DOI) else TONG for i in I]
    KCV = [dict(i=i, canh=c["canh"], viec=c.get("viec", "hien"), a=DOI[i], s=CAU[i][0], b=CAU[i][1], z=Z[i], ds=c.get("ds")) for i, c in enumerate(CHUYEN)]
    CANHS = []
    for i, c in enumerate(CHUYEN):
        if CANHS and CANHS[-1]["id"] == c["canh"]:
            CANHS[-1]["z"] = Z[i]
        else:
            CANHS.append(dict(id=c["canh"], a=DOI[i], z=Z[i]))
    CHUONG = []
    for i, c in enumerate(CHUYEN):
        if "chuong" in c:
            if CHUONG: CHUONG[-1]["z"] = DOI[i]
            CHUONG.append(dict(ten=c["chuong"][0], ngan=c["chuong"][1], a=DOI[i], z=CTA0))
    DSI = [i for i, c in enumerate(CHUYEN) if "ds" in c]
    DSX = dict(a=DOI[DSI[0]], z=Z[DSI[-1]]) if DSI else None
    CHAM = [DOI[i] for i, c in enumerate(CHUYEN) if c.get("cham")] + [CTA0]

    def tieu(i, s):
        dong = s.split("|"); dai = max(len(d.replace("`", "")) for d in dong)
        px = min(104, int(860 / (0.6 * dai)))
        hlx = lambda d: re.sub(r"`([^`]+)`", r'<span class="hl"><i></i><b>\1</b></span>', d)
        return f'<div class="tieu" id="t{i}" style="font-size:{px}px">' + "".join(f"<div>{hlx(d)}</div>" for d in dong) + "</div>"

    def viecs(id):
        return [c.get("viec", "hien").split(":")[0] for c in CHUYEN if c["canh"] == id]

    MAU_O = ["#E5484D", "#2A7DE1", "#0F9D58", "#F5A524", "#8E4EC6", "#12A594", "#D6409F", "#3E63DD", "#F76B15", "#46A758"]
    DAN = '<span class="dan d1">QUẢNG CÁO</span><span class="dan d2">QUẢNG CÁO</span><span class="dan d3">QUẢNG CÁO</span>'
    def man_truoc(f=None):   # f = ảnh minh hoạ màn hình (Codex) thay khối vẽ HTML
        if f:
            return f'<div class="man truoc"><img class="ma" src="{f}" />{DAN}</div>'
        h1 = "".join(f'<i style="background:linear-gradient(135deg,{MAU_O[k]},{MAU_O[k + 3]})"></i>' for k in range(5))
        h2 = "".join(f'<i style="background:{MAU_O[k]}"></i>' for k in range(9))
        return ('<div class="man truoc"><div class="nav"><i class="av"></i><b class="on">Trang chủ</b><b>Phim</b><b>Chương trình</b><b>Ứng dụng</b>'
                '<span class="gio">13:00</span></div><div class="hero"><span class="qc">ĐƯỢC TÀI TRỢ</span><div class="ht">Phim mới<br>xem ngay</div><i class="nut"></i></div>'
                f'<div class="h1">{h1}</div><div class="h2">{h2}</div>{DAN}</div>')
    DH = '<div class="dh"><span>CHÀO BUỔI CHIỀU</span><b>17:00</b></div>'
    def man_sau(f=None):
        if f:
            return f'<div class="man sau"><img class="ma" src="{f}" />{DH}</div>'
        return MAN_SAU
    MAN_SAU = ('<div class="man sau"><svg class="nui" viewBox="0 0 936 532" preserveAspectRatio="none">'
               '<polygon points="0,330 150,196 262,282 404,118 566,300 704,172 936,318 936,532 0,532" fill="#5B6E8F" />'
               '<polygon points="404,118 446,170 424,162 404,192 384,160 362,174" fill="#FFFFFF" /><polygon points="704,172 738,206 704,214 676,198" fill="#FFFFFF" />'
               '<polygon points="0,404 196,306 382,384 566,292 764,372 936,330 936,532 0,532" fill="#2F3D5C" />'
               '<rect x="0" y="436" width="936" height="96" fill="#7FA6C8" /></svg>'
               f'{DH}<div class="dock"><i></i><i></i><i></i><i></i><i></i></div></div>')
    GEAR = ('<svg class="gear" viewBox="0 0 100 100">' + "".join(f'<rect x="43" y="4" width="14" height="20" rx="4" transform="rotate({g} 50 50)" />' for g in range(0, 360, 45))
            + '<circle cx="50" cy="50" r="27" /><circle class="lo" cx="50" cy="50" r="11" /></svg>')
    def man_menu(k, m):
        rows = "".join(f'<div class="r{" on" if j == m["chon"] else ""}">{t}{"<i class=sw><b></b></i>" if m.get("bat") == j else ""}</div>' for j, t in enumerate(m["dong"]))
        du = f'<div class="du">{m["duong"]}</div>' if m.get("duong") else ""
        return f'<div class="man menu m{k}">{GEAR}<div class="mt">{m["tieu"]}</div>{du}<div class="rs">{rows}</div></div>'

    def canh_tv(id, c):
        v = viecs(id)
        am = c.get("man_anh", {})
        man = man_truoc(am.get("truoc")) + man_sau(am.get("sau")) + "".join(man_menu(k, m) for k, m in enumerate(c.get("menu", [])))
        trong, ngoai = "", ""
        if "cham" in v:
            trong += '<div class="xoay"><svg class="spin" viewBox="0 0 60 60"><path d="M30 6 A24 24 0 1 1 6 30" /></svg><b>Không phản hồi</b></div>'
            ngoai += f'<div class="nh-tv">{c["nhan"]}</div>'
        if "tat" in v:
            so = int(next(x for x in (cc.get("viec", "") for cc in CHUYEN if cc["canh"] == id) if x.startswith("tat")).split(":")[1])
            trong += '<div class="phu"></div><div class="l25">' + "".join(f'<i style="background:{MAU_O[k % 10]}"></i>' for k in range(so)) + "</div>"
            trong += f'<div class="dau">{c["dau"]}</div>'
            ngoai += f'<div class="the dem"><span>{c["dem"]}</span><b>0</b></div>'
        if "do" in v:
            ngoai += f'<div class="the do"><span>{c["do"]}</span><b>0 MB</b><div class="ray"><i></i></div><div class="giam"></div></div>'
        if "ket-noi" in v:
            ngoai += (f'<div class="lap"><div class="mh2"><div class="kc-h">{logo("claude-code-color.svg", "kl")}<b>Claude Code</b></div>'
                      f'<div class="kc-p">&gt; <span class="go"></span></div><div class="kc-ok">✓ {c["xong"]}</div></div><i class="de"></i></div>'
                      '<svg class="day" viewBox="0 0 1080 1920"><path d="M420 1140 Q470 1030 600 1000" /></svg>'
                      f'<div class="noi">{c["noi"]}</div>')
        if "sau" in v and c.get("gio"):
            g0, g1 = c["gio"]
            ngoai += (f'<div class="the gio"><svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="24" /><path d="M30 16 L30 30 L40 36" /></svg>'
                      f'<div class="cua"><div class="cot"><b>{g0}</b><b>{g1}</b></div></div></div>')
        if "ban-dung" in v:
            trong += f'<div class="toast">{c["toast"]}</div>'
            ngoai += '<div class="bam"><b>1</b></div>'
        return (f'<div class="canh kc" id="k-{id}"><div class="tv"><div class="tv-n"><span class="tag">{c.get("tag", "TRƯỚC")}</span><span class="mhoa">{"Ảnh" if am else "Hình"} minh hoạ</span></div>'
                f'<div class="vo"><div class="mw">{man}{trong}</div></div><i class="chan"></i></div>{ngoai}</div>')

    def canh_bai(id, c):
        n = NGUOI
        q2 = re.sub(r"^(One afternoon)", r'<span class="hl"><i></i><b>\1</b></span>', n["trich"][1])
        return (f'<div class="canh kc" id="k-{id}"><div class="the bai"><div class="bh"><span class="av">{n["chu"]}</span><div><div class="ten">{n["ten"]}</div>'
                f'<div class="tay">{n["tay"]} · {n["ngay"]}</div></div>{logo("x.svg", "xl")}</div>'
                f'<div class="q1">“{n["trich"][0]}”</div><div class="dich">{n["dich"]}</div><div class="q2">“{q2}”</div>'
                f'<div class="ch">Trích nguyên văn bài đăng trên X · {n["ngay"]}</div></div></div>')

    def canh_anh(id, c):
        return (f'<div class="canh kc" id="k-{id}"><div class="the anh"><img src="{c["anh"]}" style="transform-origin:{c.get("soi", "50% 50%")}" />'
                f'<span class="nh">{c["nguon"]}</span></div></div>')

    def thanh(url):
        return f'<div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">{url}</span></div>'

    def canh_web(id, c):
        sao = f'<div class="star">★ {c["sao"]} sao</div>' if c.get("sao") else ""
        return (f'<div class="canh kc" id="k-{id}"><div class="the web kweb">{thanh(c["url"])}<div class="khung"><img class="anh" src="{c["anh"]}" /></div>{sao}'
                f'<div class="nguon">Ảnh chụp {c["url"].split("/")[0]} · {NGAY_CHUP}</div></div></div>')

    ICON = dict(tat='<rect x="8" y="30" width="84" height="40" rx="20" /><circle cx="30" cy="50" r="11" />',
                luu='<path d="M18 44 L18 84 L82 84 L82 44" /><path d="M50 12 L50 62 M32 46 L50 64 L68 46" />',
                lui='<path d="M30 30 A28 28 0 1 1 22 66" /><path d="M14 18 L30 32 L44 18" />')
    def canh_an(id, c):
        bang = "".join(f'<div class="bg b{k}"><img src="{f}" />' + "".join(f'<i class="vk" style="left:{x0}%;top:{y0}%;width:{x1-x0}%;height:{y1-y0}%"></i>' for x0, y0, x1, y1 in o)
                       + "</div>" for k, (f, o) in enumerate(c["bang"]))
        the = "".join(f'<div class="the tc c{k}"><svg viewBox="0 0 100 100">{ICON[ic]}</svg><b>{t.replace("|", "<br>")}</b></div>' for k, (ic, t) in enumerate(c["the"]))
        return (f'<div class="canh kc" id="k-{id}"><svg class="khien" viewBox="0 0 200 230"><path d="M100 10 L184 42 L184 112 C184 166 146 202 100 220 C54 202 16 166 16 112 L16 42 Z" />'
                f'<path class="v" d="M62 116 L90 144 L142 88" /></svg>'
                f'<div class="the web kweb bang">{thanh(c["url"])}<div class="khung">{bang}</div></div>{the}</div>')

    def canh_cta_kc():
        dm = "".join(f'<div class="dr"><span>{k + 1}</span><b>{t}</b></div>' for k, t in enumerate(CTA["dm"]))
        px = min(190, int(640 / (0.65 * len(CTA["tu"]))))
        co = f' style="font-size:{px}px"' if px < 190 else ""
        return (f'<div class="canh" id="k-cta"><h2>Bình luận</h2>'
                f'<div class="o-bl"><span class="av"></span><span class="go"></span><span class="gui">Gửi</span></div>'
                f'<div class="repo"{co}>{CTA["tu"]}</div><div class="luu">{CTA["luu"]}</div>'
                f'<div class="gui9">{CTA["gui"]}<span class="hl"><i></i><b>{CTA["gui_hl"]}</b></span></div>'
                f'<div class="the dm"><div class="dmh"><span class="av">T</span><b>Tin nhắn riêng</b><i>từ Tony Hoang</i></div>{dm}</div></div>')

    LAM = dict(tv=canh_tv, bai=canh_bai, anh=canh_anh, web=canh_web, an=canh_an)
    canhs = "\n      ".join(LAM[CANH[x["id"]]["loai"]](x["id"], CANH[x["id"]]) for x in CANHS)
    tieus = "\n      ".join(tieu(i, c["tieu"]) for i, c in enumerate(CHUYEN))
    cps = "".join(f'<div class="cp" id="cp{j}">{c["ten"]}</div>' for j, c in enumerate(CHUONG))
    kv = "".join(f'<i id="kv{j}">{c["ngan"]}</i>' for j, c in enumerate(CHUONG) if c["ngan"])
    ds = ("<div class=\"the\" id=\"ds\">" + "".join(f'<div class="dsr"><span class="o"><svg viewBox="0 0 40 40"><path d="M9 21 L17 29 L32 12" /></svg></span>{t}</div>' for t in DS)
          + "</div>") if DS else ""

    # tiếng động: (tệp, giây, dài, âm lượng)
    SFX = [("pop.mp3", x["a"] + 0.05, 0.4, 0.22) for x in CANHS]
    SFX += [("whoosh-short.mp3", c["a"] - 0.3, 0.6, 0.28) for c in CHUONG[1:]] + [("whoosh-short.mp3", CTA0 - 0.35, 0.6, 0.3)]
    SFX += [("sparkle.mp3", CTA0 + 0.5, 1.0, 0.22), ("typing.mp3", CTA0 + 0.1, 0.6, 0.3)]
    for x in KCV:
        ten, *so = x["viec"].split(":")
        if ten == "sau": SFX.append(("sparkle.mp3", x["s"] + 0.3, 1.0, 0.22))
        if ten == "ket-noi": SFX.append(("typing.mp3", x["s"] + 0.4, 1.6, 0.26))
        if ten == "tat": SFX += [("impact-bass-1.mp3", x["b"] - 0.35, 0.6, 0.18)]
        if ten == "do": SFX += [("impact-bass-1.mp3", x["b"] - 0.3, 0.6, 0.16), ("sparkle.mp3", x["b"] - 0.3, 1.0, 0.18)]
        if ten == "ban-dung":
            n = int(so[0]); SFX += [("click-soft.mp3", x["s"] + 0.9 + k * (x["b"] - x["s"] - 1.4) / (n - 1), 0.3, 0.3) for k in range(n)] + [("ping.mp3", x["b"] - 0.25, 0.8, 0.22)]
        if ten == "go-loi": SFX.append(("click.mp3", x["s"] + 0.8, 0.3, 0.3))
        if ten in ("the", "khien"): SFX.append(("pop.mp3", x["s"] + 0.3, 0.4, 0.2))
        if x["ds"] is not None: SFX.append(("ping.mp3", x["b"] - 0.2, 0.8, 0.16))
    am = "".join(f'<audio id="fx{k}" class="clip" src="assets/sfx/{f}" data-start="{t:.3f}" data-duration="{d}" data-track-index="{100 + k}" data-volume="{v}"></audio>'
                 for k, (f, t, d, v) in enumerate(SFX))

    DATA = dict(T=TONG, MIENG=MIENG, DOI=DOI, CHOP=CHOP, CAU=CAU, TT=[x[0] for x in TU], NET=[x[1] for x in TU], CAP=CAP, KC=KCV, CANHS=CANHS,
                CHUONG=CHUONG, DSX=DSX, CHAM=CHAM, CTA0=CTA0, TU_KHOA=CTA["tu"], MAY={k: c.get("may", "") for k, c in CANH.items()})
    js = JS_KC
    for k, v in DATA.items():
        js = js.replace(f"__{k}__", json.dumps(v, ensure_ascii=False))
    return (HTML_KC.replace("__TONG__", str(TONG)).replace("__CSS__", CSS_KC.replace("__NX__", str(NX)))
            .replace("__THAN__", f"""<div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>
      <div id="cong">{logo("x.svg", "xl")}<span>{CONG}</span></div>
      {cps}
      {tieus}
      {canhs}
      {ds}
      {canh_cta_kc()}
      <div id="kv">{kv}</div>
      <div id="cham">{dots}</div>
      {nets}
      {caps}
      <div id="nv"><div class="in">
        {nv}
      </div></div>
      <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="{VAO}" data-duration="{dai:.3f}" data-track-index="70" data-volume="1"></audio>
      <audio id="bgm" class="clip" src="assets/audio/bgm.wav" data-start="0" data-duration="{TONG}" data-track-index="60" data-volume="0.12"></audio>
      {am}""").replace("__JS__", js))

HTML_KC = """<!doctype html>
<html lang="vi" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <!-- SINH BỞI build/dung.py (kiểu ke-chuyen) — sửa trong build/, đừng sửa tay. -->
    <style>__CSS__
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="__TONG__" data-width="1080" data-height="1920">
      __THAN__
    </div>
    <script>__JS__
    </script>
  </body>
</html>
"""

CSS_KC = """
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-SemiBold.ttf'); font-weight: 600; }
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-Bold.ttf'); font-weight: 700; }
      @font-face { font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-ExtraBold.ttf'); font-weight: 800; }
      @font-face { font-family: 'JBM'; src: url('assets/fonts/JetBrainsMono.ttf'); }
      :root { --brand:#6F00FF; --brand-soft:#F1E8FF; --ink:#131628; --paper:#FFFFFF; --surface:#EFEFEE; --muted:#5B6070; --border:#D9DCE5; --error:#B42318; }
      * { margin:0; padding:0; box-sizing:border-box; }
      html, body { width:1080px; height:1920px; overflow:hidden; background:var(--surface); }
      #root { position:relative; width:1080px; height:1920px; overflow:hidden; font-family:'BVP',sans-serif; color:var(--ink);
        background:var(--surface) radial-gradient(circle, rgba(19,22,40,.12) 2px, transparent 2.4px) 0 0/40px 40px; }
      .net { position:absolute; left:0; top:0; width:1080px; height:1920px; overflow:visible; }
      .net path { fill:none; stroke:var(--ink); stroke-width:6; stroke-linecap:round; stroke-linejoin:round; }
      .net .giot { fill:var(--paper); stroke-width:5; } .net .sao { fill:var(--brand); stroke:none; }
      .net text { font:800 92px/1 'BVP'; fill:var(--ink); } .net { opacity:0; z-index:6; }
      .th-mark { position:absolute; left:90px; top:228px; font:700 28px/1 'BVP'; letter-spacing:.14em; color:var(--ink); white-space:nowrap; z-index:3; }
      .th-mark i { font-style:normal; margin:0 .45em; color:var(--brand); } .th-mark b { font-weight:700; color:var(--brand); }
      .hl { position:relative; display:inline-block; padding:0 .14em .04em; color:#fff; }
      .hl i { position:absolute; inset:0; background:var(--brand); border-radius:.08em; transform-origin:0 50%; z-index:0; }
      .hl b { position:relative; z-index:1; font-weight:800; }
      .canh { position:absolute; left:0; top:0; width:1080px; height:1700px; opacity:0; }
      .lg { display:block; width:64%; height:64%; object-fit:contain; }
      .the { background:var(--paper); border:7px solid var(--ink); border-radius:30px; box-shadow:14px 14px 0 var(--ink); }
      /* nhãn chương · ghi công · chữ to */
      .cp { position:absolute; left:90px; top:286px; padding:6px 22px 8px; border-radius:16px; background:var(--ink); color:#fff; font:800 34px/1.05 'BVP'; opacity:0; z-index:3; }
      #cong { position:absolute; right:60px; top:292px; display:flex; align-items:center; gap:10px; padding:9px 20px; border:5px solid var(--ink); border-radius:40px;
        background:var(--paper); font:700 25px/1 'BVP'; box-shadow:5px 5px 0 var(--ink); opacity:0; z-index:3; }
      #cong .xl { width:26px; height:26px; }
      .tieu { position:absolute; left:90px; top:372px; width:930px; font-weight:800; line-height:1.1; letter-spacing:-.035em; white-space:nowrap; opacity:0; }
      /* TV vẽ minh hoạ — màn 936 × 532 */
      .tv { position:absolute; left:60px; top:790px; width:960px; height:556px; }
      .tv .vo { position:absolute; inset:0; padding:12px; border-radius:26px; background:var(--ink); box-shadow:14px 14px 0 rgba(19,22,40,.25); }
      .tv .mw { position:relative; width:936px; height:532px; border-radius:12px; overflow:hidden; background:#0E1022; }
      .tv .chan { position:absolute; left:400px; top:556px; width:160px; height:22px; border-radius:0 0 10px 10px; background:var(--ink); }
      .tv .tv-n { position:absolute; left:0; top:-50px; display:flex; align-items:center; gap:14px; }
      .tv .tag { padding:7px 16px; border-radius:10px; background:var(--ink); color:#fff; font:800 24px/1 'BVP'; letter-spacing:.06em; }
      .tv .mhoa { font:600 20px/1 'BVP'; color:var(--muted); }
      .man { position:absolute; inset:0; } .man.sau, .man.menu { opacity:0; }
      .man .ma { position:absolute; left:0; top:0; width:936px; height:532px; object-fit:cover; }
      .truoc .nav { position:absolute; left:24px; top:20px; right:24px; height:40px; display:flex; align-items:center; gap:10px; }
      .truoc .nav .av { display:block; width:34px; height:34px; border-radius:50%; background:#3E8E63; }
      .truoc .nav b { padding:7px 14px; border-radius:18px; font:600 18px/1 'BVP'; color:#C6C8D2; }
      .truoc .nav b.on { background:#fff; color:var(--ink); }
      .truoc .nav .gio { margin-left:auto; font:600 20px/1 'BVP'; color:#fff; }
      .truoc .hero { position:absolute; left:24px; top:76px; width:888px; height:214px; border-radius:16px; overflow:hidden;
        background:linear-gradient(105deg,#1B1E3A 0%,#3B2A63 50%,#7B3F5E 100%); }
      .hero .qc { position:absolute; left:24px; top:22px; padding:6px 12px; border-radius:8px; background:#fff; color:var(--ink); font:800 16px/1 'BVP'; letter-spacing:.06em; }
      .hero .ht { position:absolute; left:24px; top:62px; font:800 44px/1.05 'BVP'; color:#fff; }
      .hero .nut { position:absolute; left:24px; top:166px; display:block; width:150px; height:30px; border-radius:15px; background:rgba(255,255,255,.9); }
      .truoc .h1 { position:absolute; left:24px; top:310px; display:flex; gap:14px; } .truoc .h1 i { display:block; width:166px; height:96px; border-radius:12px; }
      .truoc .h2 { position:absolute; left:24px; top:428px; display:flex; gap:22px; } .truoc .h2 i { display:block; width:76px; height:76px; border-radius:50%; }
      .dan { position:absolute; padding:7px 14px; border-radius:10px; background:var(--error); color:#fff; font:800 22px/1 'BVP'; letter-spacing:.04em; border:3px solid #fff; opacity:0; }
      .dan.d1 { left:610px; top:104px; transform:rotate(8deg); } .dan.d2 { left:330px; top:296px; transform:rotate(-6deg); } .dan.d3 { left:690px; top:404px; transform:rotate(5deg); }
      .sau { background:linear-gradient(#8DB4DE,#DDE8F3 62%); } .sau .nui { position:absolute; inset:0; width:936px; height:532px; }
      .sau .dh { position:absolute; left:34px; top:30px; color:#fff; } .sau .dh span { display:block; font:700 15px/1 'BVP'; letter-spacing:.2em; }
      .sau .dh b { display:block; margin-top:8px; font:600 76px/1 'BVP'; letter-spacing:-.02em; }
      .sau .dock { position:absolute; left:121px; bottom:30px; display:flex; gap:16px; padding:14px; border-radius:24px; background:rgba(255,255,255,.24); }
      .sau .dock i { position:relative; display:block; width:126px; height:72px; border-radius:14px; background:#fff; }
      .sau .dock i::after { content:''; position:absolute; left:47px; top:20px; width:32px; height:32px; border-radius:9px; background:#131628; }
      .sau .dock i:nth-child(1) { outline:5px solid #fff; outline-offset:4px; }
      .sau .dock i:nth-child(2)::after { background:#E5484D; } .sau .dock i:nth-child(3)::after { background:#2A7DE1; }
      .sau .dock i:nth-child(4)::after { background:#6F00FF; } .sau .dock i:nth-child(5)::after { background:#0F9D58; }
      .menu { background:#14172B; }
      .menu .gear { position:absolute; left:80px; top:130px; width:130px; height:130px; } .menu .gear rect, .menu .gear circle { fill:#C6C8D2; } .menu .gear .lo { fill:#14172B; }
      .menu .mt { position:absolute; left:20px; top:292px; width:290px; text-align:center; font:700 32px/1.2 'BVP'; color:#fff; }
      .menu .du { position:absolute; left:20px; top:340px; width:290px; text-align:center; font:600 18px/1.3 'BVP'; color:#C6C8D2; }
      .menu .rs { position:absolute; left:330px; top:64px; width:576px; }
      .menu .r { position:relative; height:66px; margin-bottom:10px; padding:0 22px; border-radius:14px; display:flex; align-items:center; font:600 25px/1 'BVP'; color:#C6C8D2; }
      .menu .r.on { background:#fff; color:var(--ink); }
      .sw { position:relative; display:block; margin-left:auto; width:72px; height:38px; border-radius:19px; background:#8A8FA3; }
      .sw b { position:absolute; left:4px; top:4px; width:30px; height:30px; border-radius:50%; background:#fff; }
      .xoay { position:absolute; left:248px; top:180px; width:440px; height:150px; border-radius:18px; background:rgba(255,255,255,.96); display:flex; align-items:center;
        justify-content:center; gap:22px; opacity:0; } .xoay b { font:800 34px/1 'BVP'; color:var(--ink); }
      .spin { width:62px; height:62px; } .spin path { fill:none; stroke:var(--brand); stroke-width:8; stroke-linecap:round; }
      .phu { position:absolute; inset:0; background:rgba(14,16,34,.86); opacity:0; }
      .l25 { position:absolute; left:278px; top:72px; width:380px; display:flex; flex-wrap:wrap; gap:14px; }
      .l25 i { display:block; width:64px; height:64px; border-radius:16px; opacity:0; }
      .dau { position:absolute; left:262px; top:196px; padding:8px 30px 12px; border:9px solid var(--brand); border-radius:18px; background:rgba(255,255,255,.94); color:var(--brand);
        font:800 76px/1 'BVP'; letter-spacing:.04em; transform:rotate(-10deg); opacity:0; }
      .nh-tv { position:absolute; right:60px; top:728px; padding:8px 18px; border:5px solid var(--ink); border-radius:30px; background:var(--paper); font:800 26px/1 'BVP'; box-shadow:5px 5px 0 var(--ink); opacity:0; }
      .the.dem { position:absolute; right:60px; top:640px; width:280px; padding:14px 0 6px; text-align:center; opacity:0; }
      .the.dem span { display:block; font:800 24px/1 'BVP'; letter-spacing:.08em; color:var(--muted); } .the.dem b { display:block; font:800 116px/1 'BVP'; color:var(--brand); letter-spacing:-.03em; }
      .the.do { position:absolute; right:60px; top:628px; width:460px; padding:16px 26px 22px; opacity:0; }
      .the.do span { display:block; font:700 22px/1 'BVP'; color:var(--muted); } .the.do b { display:block; margin-top:6px; font:800 84px/1 'BVP'; letter-spacing:-.03em; }
      .the.do .ray { margin-top:12px; height:24px; border-radius:12px; background:#E7E8EE; overflow:hidden; }
      .the.do .ray i { display:block; width:100%; height:100%; border-radius:12px; background:var(--error); transform-origin:0 50%; }
      .giam { position:absolute; right:-24px; top:-30px; padding:8px 16px; border-radius:14px; background:var(--brand); color:#fff; font:800 40px/1 'BVP';
        border:4px solid var(--ink); box-shadow:5px 5px 0 var(--ink); transform:rotate(8deg); opacity:0; }
      .lap { position:absolute; left:24px; top:1100px; width:440px; opacity:0; z-index:2; }
      .lap .mh2 { width:440px; height:266px; padding:16px 20px; border:9px solid var(--ink); border-radius:18px; background:#0E1022; }
      .lap .de { display:block; width:500px; height:24px; margin-left:-30px; border-radius:0 0 18px 18px; background:var(--ink); }
      .kc-h { display:flex; align-items:center; gap:10px; font:700 22px/1 'BVP'; color:#C9A7FF; } .kc-h .kl { width:30px; height:30px; }
      .kc-p { margin-top:18px; font:600 23px/1.45 'JBM'; color:#fff; white-space:normal; } .kc-ok { margin-top:12px; font:700 22px/1 'BVP'; color:#C9A7FF; opacity:0; }
      .day { position:absolute; left:0; top:0; width:1080px; height:1920px; opacity:0; z-index:2; }
      .day path { fill:none; stroke:var(--brand); stroke-width:7; stroke-linecap:round; stroke-dasharray:4 16; }
      .noi { position:absolute; left:500px; top:966px; padding:10px 20px; border-radius:16px; background:var(--brand); color:#fff; font:800 26px/1 'BVP';
        border:4px solid var(--ink); box-shadow:5px 5px 0 var(--ink); opacity:0; z-index:2; }
      .the.gio { position:absolute; right:60px; top:684px; display:flex; align-items:center; gap:16px; padding:12px 24px; opacity:0; }
      .the.gio svg { width:58px; height:58px; } .the.gio svg * { fill:none; stroke:var(--ink); stroke-width:6; stroke-linecap:round; }
      .the.gio .cua { height:66px; overflow:hidden; } .the.gio .cot b { display:block; height:66px; font:800 60px/66px 'BVP'; letter-spacing:-.02em; }
      .the.gio .cot b:nth-child(2) { color:var(--brand); }
      .bam { position:absolute; left:870px; top:830px; width:120px; height:120px; border-radius:50%; background:var(--brand); border:6px solid var(--ink);
        box-shadow:6px 6px 0 var(--ink); display:flex; align-items:center; justify-content:center; opacity:0; z-index:2; }
      .bam b { font:800 70px/1 'BVP'; color:#fff; }
      .toast { position:absolute; left:248px; top:440px; width:440px; padding:14px 0; border-radius:28px; background:rgba(255,255,255,.96); text-align:center;
        font:800 26px/1 'BVP'; color:var(--ink); opacity:0; }
      /* thẻ trích bài đăng */
      .the.bai { position:absolute; left:90px; top:770px; width:900px; padding:32px 34px; }
      .bai .bh { display:flex; align-items:center; gap:22px; }
      .bai .av { width:96px; height:96px; border-radius:50%; background:var(--brand-soft); border:5px solid var(--brand); display:flex; align-items:center; justify-content:center;
        font:800 48px/1 'BVP'; color:var(--brand); flex:none; }
      .bai .ten { font:800 46px/1.1 'BVP'; } .bai .tay { margin-top:6px; font:600 26px/1.2 'BVP'; color:var(--muted); }
      .bai .xl { width:46px; height:46px; margin-left:auto; align-self:flex-start; }
      .bai .q1 { margin-top:26px; font:700 40px/1.28 'BVP'; } .bai .dich { margin-top:10px; font:600 29px/1.35 'BVP'; color:var(--muted); }
      .bai .q2 { margin-top:22px; font:700 33px/1.32 'BVP'; } .bai .ch { margin-top:20px; font:600 20px/1.3 'BVP'; color:var(--muted); }
      /* ảnh thật */
      .the.anh { position:absolute; left:60px; top:790px; width:960px; height:546px; overflow:hidden; }
      .the.anh img { position:absolute; left:0; top:0; width:946px; height:532px; }
      .the.anh .nh, .kweb .nguon { position:absolute; left:14px; bottom:12px; padding:4px 12px; border-radius:8px; background:rgba(19,22,40,.86); color:#fff; font:600 20px/1.3 'BVP'; }
      /* ảnh chụp trang */
      .web { position:absolute; left:60px; overflow:hidden; }
      .web .bar { height:62px; border-bottom:6px solid var(--ink); display:flex; align-items:center; gap:10px; padding:0 24px; }
      .web .dot { width:20px; height:20px; border-radius:50%; border:4px solid var(--ink); }
      .web .url { flex:1; margin-left:12px; padding:5px 20px; border-radius:20px; background:var(--surface); font:600 26px/1.2 'JBM'; color:var(--ink); white-space:nowrap; overflow:hidden; }
      .web .khung { position:absolute; left:0; right:0; top:62px; bottom:0; overflow:hidden; }
      .web .anh { position:absolute; left:0; top:0; width:946px; }
      .kweb { top:780px; width:960px; height:576px; }
      .star { position:absolute; right:24px; top:80px; padding:8px 18px; border-radius:14px; background:var(--brand); color:#fff; font:800 30px/1.1 'BVP'; transform:rotate(6deg);
        border:4px solid var(--ink); box-shadow:5px 5px 0 var(--ink); opacity:0; }
      /* an toàn: khiên · ảnh bằng chứng · 3 thẻ */
      .khien { position:absolute; left:400px; top:840px; width:280px; height:322px; opacity:0; }
      .khien path { fill:var(--brand); stroke:var(--ink); stroke-width:9; stroke-linejoin:round; } .khien .v { fill:none; stroke:#fff; stroke-width:16; stroke-linecap:round; }
      .kweb.bang { height:280px; opacity:0; } .bang .bg { position:absolute; left:0; top:40px; width:946px; opacity:0; } .bang .bg img { display:block; width:946px; }
      .vk { position:absolute; border:5px solid var(--brand); border-radius:8px; background:rgba(111,0,255,.08); transform-origin:0 50%; transform:scaleX(0); }
      .tc { position:absolute; top:1100px; width:300px; height:236px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:14px; text-align:center; opacity:0; }
      .tc.c0 { left:60px; } .tc.c1 { left:390px; } .tc.c2 { left:720px; }
      .tc svg { width:84px; height:84px; } .tc svg * { fill:none; stroke:var(--ink); stroke-width:8; stroke-linecap:round; stroke-linejoin:round; }
      .tc b { font:800 34px/1.15 'BVP'; }
      /* danh sách việc */
      #ds { position:absolute; right:60px; top:612px; width:470px; padding:12px 22px; opacity:0; z-index:2; }
      .dsr { display:flex; align-items:center; gap:14px; height:40px; font:700 25px/1 'BVP'; white-space:nowrap; }
      .dsr .o { width:30px; height:30px; border:4px solid var(--ink); border-radius:8px; flex:none; display:flex; }
      .dsr .o svg { width:100%; height:100%; } .dsr .o path { fill:none; stroke:#fff; stroke-width:6; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:40; stroke-dashoffset:40; }
      /* thanh chương */
      #kv { position:absolute; left:90px; top:1664px; display:flex; gap:10px; opacity:0; z-index:3; }
      #kv i { font-style:normal; padding:8px 16px; border:4px solid var(--ink); border-radius:18px; background:var(--paper); font:800 22px/1 'BVP'; }
      /* CTA */
      #k-cta h2 { position:absolute; left:90px; top:280px; font:800 120px/1 'BVP'; letter-spacing:-.035em; }
      .o-bl { position:absolute; left:60px; top:430px; width:960px; height:116px; border:7px solid var(--ink); border-radius:60px; background:var(--paper);
        box-shadow:10px 10px 0 var(--ink); display:flex; align-items:center; padding:0 24px; gap:20px; }
      .o-bl .av { width:64px; height:64px; border-radius:50%; background:var(--brand-soft); border:5px solid var(--brand); flex:none; }
      .o-bl .go { flex:1; font:800 54px/1 'BVP'; letter-spacing:.06em; }
      .o-bl .gui { padding:12px 30px; border-radius:30px; background:var(--brand); color:#fff; font:800 36px/1 'BVP'; }
      .repo { position:absolute; left:150px; top:590px; padding:14px 64px 26px; border-radius:32px; background:var(--brand); color:#fff; font:800 190px/1 'BVP'; letter-spacing:.02em;
        border:7px solid var(--ink); transform:rotate(-4deg); box-shadow:16px 16px 0 var(--ink); opacity:0; }
      .luu { position:absolute; left:250px; top:620px; padding:0 70px; height:150px; border:7px solid var(--ink); border-radius:30px; background:var(--paper);
        font:800 90px/136px 'BVP'; box-shadow:14px 14px 0 var(--ink); opacity:0; }
      .gui9 { position:absolute; left:60px; top:850px; width:960px; text-align:center; font:800 60px/1.2 'BVP'; letter-spacing:-.02em; opacity:0; }
      .the.dm { position:absolute; left:90px; top:960px; width:900px; padding:26px 30px 30px; opacity:0; }
      .dmh { display:flex; align-items:center; gap:14px; } .dmh .av { width:52px; height:52px; border-radius:50%; background:var(--brand); color:#fff; display:flex;
        align-items:center; justify-content:center; font:800 28px/1 'BVP'; } .dmh b { font:800 32px/1 'BVP'; } .dmh i { font-style:normal; font:600 24px/1 'BVP'; color:var(--muted); }
      .dr { display:flex; align-items:center; gap:18px; margin-top:18px; opacity:0; }
      .dr span { width:54px; height:54px; border-radius:14px; background:var(--brand-soft); border:4px solid var(--brand); color:var(--brand); display:flex; align-items:center;
        justify-content:center; font:800 30px/1 'BVP'; flex:none; } .dr b { font:700 32px/1.2 'BVP'; }
      /* chấm tím */
      #cham { position:absolute; inset:0; z-index:4; pointer-events:none; }
      #cham i { position:absolute; width:90px; height:90px; border-radius:50%; background:var(--brand); transform:scale(0); }
      /* phụ đề gọn */
      .cap { position:absolute; left:90px; width:810px; top:1420px; text-align:center; opacity:0; z-index:8; }
      .ci { display:inline-block; padding:9px 20px; border-radius:14px; background:rgba(19,22,40,.9); font:700 40px/1.3 'BVP'; color:rgba(255,255,255,.42); }
      .ci .cw { padding:0 .14em; border-radius:4px; background:var(--brand); color:#fff; }
      /* nhân vật */
      #nv { position:absolute; left:0; top:0; width:1080px; height:1920px; z-index:5; }
      #nv .in { position:absolute; inset:0; transform-origin:__NX__px 1920px; }
      .tt { position:absolute; opacity:0; transform-origin:50% 100%; }
      .sc { position:absolute; left:0; top:0; width:1024px; height:1024px; transform-origin:0 0; }
      .sc img { position:absolute; display:block; } .sc .than { left:0; top:0; width:1024px; height:1024px; }
      .sc .m, .sc .e { opacity:0; }"""

JS_KC = r"""
      const tl = gsap.timeline({ paused: true });
      const T = __T__, R = 0.25;
      const MIENG = __MIENG__, DOI = __DOI__, CHOP = __CHOP__, CAU = __CAU__, TT = __TT__, NET = __NET__, CAP = __CAP__;
      const KC = __KC__, CANHS = __CANHS__, CHUONG = __CHUONG__, DSX = __DSX__, CHAM = __CHAM__, CTA0 = __CTA0__, MAY = __MAY__;
      const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
      const up = (sel, t, d) => tl.fromTo(sel, { opacity: 0, y: d || 24 }, { opacity: 1, y: 0, duration: R, ease: "power2.out" }, t);
      const pop = (sel, t, s) => tl.fromTo(sel, { opacity: 0, scale: s || 0.6 }, { opacity: 1, scale: 1, duration: 0.22, ease: "back.out(2.2)" }, t);
      const hl = (sel, t) => { tl.fromTo(sel, { scaleX: 0 }, { scaleX: 1, duration: R, ease: "power2.out" }, t);
        tl.fromTo(sel.replace(/ i$/, " b"), { opacity: 0 }, { opacity: 1, duration: 0.15 }, t + 0.08); };
      const vao = (sel, a, b) => { tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.2 }, a); if (b !== null) tl.to(sel, { opacity: 0, duration: 0.18 }, b - 0.18); };
      const go = (el, chu, a, b) => chu.split("").forEach((ch, i) => tl.set(el, { textContent: chu.slice(0, i + 1) }, a + (b - a) * i / chu.length));

      // ===== nhân vật =====
      tl.to("#nv .in", { y: -6, duration: 1.3, ease: "sine.inOut", yoyo: true, repeat: Math.ceil(T / 1.3) }, 0);
      tl.to("#nv .in", { rotation: 0.8, duration: 1.9, ease: "sine.inOut", yoyo: true, repeat: Math.ceil(T / 1.9) }, 0);
      TT.forEach((tt, i) => {
        const t = DOI[i];
        if (i > 0 && TT[i - 1] === tt) return;
        if (i > 0) tl.set("#tt-" + TT[i - 1], { opacity: 0 }, t);
        tl.set("#tt-" + tt, { opacity: 1 }, t);
        tl.fromTo("#tt-" + tt, { scale: i ? 0.96 : 0.9, y: i ? 12 : 60 }, { scale: 1, y: 0, duration: i ? 0.16 : 0.3, ease: "back.out(2)" }, t);
      });
      tl.set(".m-dong", { opacity: 1 }, 0);
      let cu = "dong";
      MIENG.forEach(([t, s]) => { if (s === cu) return; tl.set(".m-" + cu, { opacity: 0 }, t); tl.set(".m-" + s, { opacity: 1 }, t); cu = s; });
      CHOP.forEach(t => { tl.set(".e", { opacity: 1 }, t); tl.set(".e", { opacity: 0 }, t + 0.1); });
      NET.forEach((k, i) => {
        if (!k) return;
        const sel = "#net" + i, a = DOI[i] + 0.08, b = i + 1 < DOI.length ? DOI[i + 1] : T;
        tl.set(sel, { opacity: 1 }, a);
        tl.fromTo(sel + " > *", { opacity: 0, scale: 0.6, transformOrigin: "50% 50%" }, { opacity: 1, scale: 1, duration: 0.22, ease: "back.out(2.2)", stagger: 0.05 }, a);
        if (k === "buon") tl.fromTo(sel + " .giot", { y: -10 }, { y: 26, duration: 1.2, ease: "power1.in" }, a + 0.2);
        if (k === "lap-lanh") tl.to(sel + " .sao", { rotation: 25, duration: 1.2, ease: "sine.inOut", transformOrigin: "50% 50%" }, a + 0.2);
        tl.to(sel, { opacity: 0, duration: 0.15 }, b - 0.15);
      });
      // ===== phụ đề =====
      CAP.forEach(([sel, a, b], i) => {
        tl.set(sel, { opacity: 1 }, a);
        const ws = $$(sel + " .w");
        ws.forEach((w, k) => tl.set(w, { color: "#fff" }, a + (b - a) * k / ws.length));
        tl.set(sel, { opacity: 0 }, i < CAP.length - 1 ? CAP[i + 1][1] : T);
      });
      // ===== chấm tím chuyển cảnh =====
      const G = { grid: [22, 12], from: "end", amount: 0.3 };
      CHAM.forEach(t => {
        tl.fromTo("#cham i", { scale: 0 }, { scale: 1.45, duration: 0.2, ease: "power1.out", stagger: G, immediateRender: false }, t - 0.42);
        tl.to("#cham i", { scale: 0, duration: 0.2, ease: "power1.in", stagger: G }, t + 0.08);
      });
      // ===== khung chung: ghi công · nhãn chương · thanh chương · chữ to · khung sân khấu =====
      vao("#cong", 0.1, CTA0); vao("#kv", 0.1, CTA0);
      CHUONG.forEach((c, j) => {
        tl.fromTo("#cp" + j, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.22, ease: "power2.out" }, c.a + 0.02);
        tl.to("#cp" + j, { opacity: 0, duration: 0.15 }, c.z - 0.15);
        if (c.ngan) tl.set("#kv" + j, { backgroundColor: "#6F00FF", color: "#fff" }, c.a);
      });
      KC.forEach(k => {
        const t = "#t" + k.i;
        tl.fromTo(t, { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: R, ease: "power2.out" }, k.a + 0.02);
        $$(t + " .hl").forEach((e, n) => { tl.fromTo(e.querySelector("i"), { scaleX: 0 }, { scaleX: 1, duration: R, ease: "power2.out" }, k.a + 0.15 + n * 0.25);
          tl.fromTo(e.querySelector("b"), { opacity: 0 }, { opacity: 1, duration: 0.15 }, k.a + 0.23 + n * 0.25); });
        tl.to(t, { opacity: 0, duration: 0.15 }, k.z - 0.15);
      });
      CANHS.forEach(c => {
        tl.fromTo("#k-" + c.id, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.3, ease: "back.out(1.4)" }, c.a);
        tl.to("#k-" + c.id, { opacity: 0, duration: 0.18 }, c.z - 0.18);
      });
      if (DSX) {
        vao("#ds", DSX.a, DSX.z);
        KC.forEach(k => { if (k.ds === null) return;
          const o = "#ds .dsr:nth-child(" + (k.ds + 1) + ") .o";
          tl.to(o, { backgroundColor: "#6F00FF", borderColor: "#131628", duration: 0.12 }, k.b - 0.25);
          tl.to(o + " path", { strokeDashoffset: 0, duration: 0.2, ease: "power2.out" }, k.b - 0.2); });
      }
      // ===== việc trong khung (mỗi câu một việc) =====
      const doiMan = (p, cls, t) => { tl.set(p + " .man", { opacity: 0 }, t); tl.set(p + " .man." + cls, { opacity: 1, clipPath: "inset(0 0% 0 0)" }, t); };
      const VIEC = {
        truoc(p, k) {
          $$(p + " .dan").forEach((e, n) => tl.fromTo(e, { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.18, ease: "power3.in" }, k.s + 0.45 + n * 0.22));
        },
        sau(p, k) {
          const w = k.s + 0.3;
          tl.set(p + " .man.sau", { opacity: 1 }, w);
          tl.fromTo(p + " .man.sau", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.55, ease: "power2.inOut", immediateRender: false }, w);
          tl.to(p + " .dan", { opacity: 0, duration: 0.15 }, w);
          tl.set(p + " .tag", { textContent: "SAU", backgroundColor: "#6F00FF" }, w + 0.3);
          pop(p + " .the.gio", k.a + 0.1, 0.7);
          tl.to(p + " .the.gio .cot", { y: -66, duration: 0.4, ease: "back.out(1.6)" }, w + 0.35);
        },
        cham(p, k) {
          doiMan(p, "truoc", k.a);
          pop(p + " .nh-tv", k.a + 0.2, 0.7);
          pop(p + " .xoay", k.s + 0.6, 0.7);
          tl.to(p + " .spin", { rotation: 360 * 4, duration: k.z - k.s, ease: "none", transformOrigin: "50% 50%" }, k.s + 0.6);
        },
        "ket-noi"(p, k) {
          tl.to(p + " .xoay", { opacity: 0, duration: 0.15 }, k.a);
          tl.to(p + " .nh-tv", { opacity: 0, duration: 0.15 }, k.a);
          tl.fromTo(p + " .lap", { opacity: 0, x: -500 }, { opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }, k.a + 0.05);
          go($(p + " .lap .go"), MAY[k.canh], k.s + 0.4, k.b - 1.0);
          tl.fromTo(p + " .day", { opacity: 0 }, { opacity: 1, duration: 0.2 }, k.b - 0.95);
          tl.to(p + " .day path", { strokeDashoffset: -120, duration: k.z - k.b + 0.95, ease: "none" }, k.b - 0.95);
          tl.to(p + " .kc-ok", { opacity: 1, duration: 0.15 }, k.b - 0.55);
          pop(p + " .noi", k.b - 0.45, 0.6);
        },
        tat(p, k, [n]) {
          n = +n;
          [".lap", ".day", ".noi"].forEach(s => tl.to(p + " " + s, { opacity: 0, duration: 0.15 }, k.a));
          tl.to(p + " .phu", { opacity: 1, duration: 0.2 }, k.a + 0.02);
          tl.fromTo(p + " .l25 i", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.18, ease: "back.out(2)", stagger: 0.012 }, k.a + 0.05);
          pop(p + " .the.dem", k.a + 0.1, 0.7);
          const t0 = k.s + 0.3, t1 = k.b - 0.6, b = $(p + " .the.dem b");
          $$(p + " .l25 i").forEach((e, i) => {
            const t = t0 + (t1 - t0) * i / (n - 1);
            tl.to(e, { backgroundColor: "#3A3D52", opacity: 0.5, scale: 0.86, duration: 0.1 }, t);
            tl.set(b, { textContent: String(i + 1) }, t);
          });
          tl.fromTo(p + " .dau", { opacity: 0, scale: 1.9 }, { opacity: 1, scale: 1, duration: 0.18, ease: "power3.in" }, k.b - 0.35);
        },
        do(p, k, [a, b]) {
          a = +a; b = +b;
          [".phu", ".l25", ".dau", ".the.dem"].forEach(s => tl.to(p + " " + s, { opacity: 0, duration: 0.15 }, k.a));
          const w = k.s + 0.2;
          tl.set(p + " .man.sau", { opacity: 1 }, w);
          tl.fromTo(p + " .man.sau", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.55, ease: "power2.inOut", immediateRender: false }, w);
          tl.set(p + " .tag", { textContent: "SAU", backgroundColor: "#6F00FF" }, w + 0.3);
          const so = $(p + " .the.do b");
          tl.set(so, { textContent: a + " MB" }, k.a);
          pop(p + " .the.do", k.a + 0.1, 0.7);
          const t = k.b - 1.0;
          for (let i = 1; i <= 8; i++) tl.set(so, { textContent: Math.round(a + (b - a) * i / 8) + " MB" }, t + i * 0.05);
          tl.to(p + " .the.do .ray i", { scaleX: b / a, backgroundColor: "#6F00FF", duration: 0.45, ease: "power2.inOut" }, t);
          tl.set(p + " .giam", { textContent: "−" + Math.round((a - b) / a * 100) + "%" }, k.a);
          tl.fromTo(p + " .giam", { opacity: 0, scale: 1.8 }, { opacity: 1, scale: 1, duration: 0.2, ease: "back.out(2)" }, k.b - 0.3);
        },
        hien(p, k) {
          if ($(p + " .bai")) { up(p + " .bai .q1", k.s + 0.3, 16); up(p + " .bai .dich", k.s + 0.6, 12); up(p + " .bai .q2", k.s + 1.1, 12); hl(p + " .bai .q2 .hl i", k.s + 1.3); }
          if ($(p + " .the.anh")) tl.fromTo(p + " .the.anh img", { scale: 1 }, { scale: 1.7, duration: 1.4, ease: "power2.inOut" }, k.s + 0.6);
          if ($(p + " .kweb .anh")) tl.fromTo(p + " .kweb .anh", { y: 0 }, { y: -80, duration: k.z - k.a - 0.6, ease: "sine.inOut" }, k.a + 0.5);
          if ($(p + " .star")) pop(p + " .star", k.s + 0.6, 1.5);
        },
        menu0(p, k) {
          doiMan(p, "m0", k.a);
          tl.to(p + " .m0 .r.on", { scale: 1.04, duration: 0.2, yoyo: true, repeat: 3, ease: "sine.inOut" }, k.s + 0.2);
        },
        "ban-dung"(p, k, [n]) {
          n = +n; doiMan(p, "m1", k.a);
          const b = $(p + " .bam b"), t0 = k.s + 0.9, t1 = k.b - 0.5;
          for (let i = 0; i < n; i++) {
            const t = t0 + (t1 - t0) * i / (n - 1);
            tl.set(b, { textContent: String(i + 1) }, t);
            tl.set(p + " .bam", { opacity: 1 }, t);
            tl.fromTo(p + " .bam", { scale: 1.35 }, { scale: 1, duration: 0.14, ease: "power2.out", immediateRender: false }, t);
            tl.fromTo(p + " .m1 .r.on", { backgroundColor: "#C9A7FF" }, { backgroundColor: "#FFFFFF", duration: 0.16, immediateRender: false }, t);
          }
          tl.fromTo(p + " .toast", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.2, ease: "power2.out" }, k.b - 0.25);
          tl.to(p + " .bam", { opacity: 0, duration: 0.15 }, k.z - 0.15);
        },
        "go-loi"(p, k) {
          doiMan(p, "m2", k.a);
          tl.to(p + " .toast", { opacity: 0, duration: 0.1 }, k.a);
          tl.to(p + " .m2 .sw b", { x: 34, duration: 0.18, ease: "power2.out" }, k.s + 0.8);
          tl.to(p + " .m2 .sw", { backgroundColor: "#6F00FF", duration: 0.18 }, k.s + 0.8);
        },
        khien(p, k) {
          tl.fromTo(p + " .khien", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)", transformOrigin: "50% 50%" }, k.a + 0.05);
          tl.fromTo(p + " .khien .v", { strokeDasharray: 120, strokeDashoffset: 120 }, { strokeDashoffset: 0, duration: 0.3, ease: "power2.out" }, k.s + 0.25);
        },
        the(p, k, ts) {
          tl.to(p + " .khien", { opacity: 0, scale: 0.6, duration: 0.2, transformOrigin: "50% 50%" }, k.a);
          const bg = ts[0] === "0" ? 0 : 1;
          if (bg === 0) up(p + " .bang", k.a + 0.05, 30);
          tl.set(p + " .bang .bg", { opacity: 0 }, k.a); tl.set(p + " .bang .b" + bg, { opacity: 1 }, k.a);
          $$(p + " .bang .b" + bg + " .vk").forEach((e, n) => tl.to(e, { scaleX: 1, duration: 0.3, ease: "power2.out" }, k.s + 0.5 + n * 0.35));
          ts.forEach((c, n) => {
            pop(p + " .tc.c" + c, k.s + 0.2 + n * 0.7, 0.6);
            tl.to(p + " .tc.c" + c, { borderColor: "#6F00FF", backgroundColor: "#F1E8FF", duration: 0.15 }, k.s + 0.3 + n * 0.7);
          });
        },
      };
      KC.forEach(k => { const [ten, ...ts] = k.viec.split(":"); VIEC[ten]("#k-" + k.canh, k, ts); });
      // ===== CTA =====
      vao("#k-cta", CTA0, null);
      up("#k-cta h2", CTA0 + 0.05, 30); up("#k-cta .o-bl", CTA0 + 0.15, 20);
      go($("#k-cta .go"), __TU_KHOA__, CTA0 + 0.35, CTA0 + 0.35 + 0.12 * __TU_KHOA__.length);
      tl.to("#k-cta .gui", { scale: 0.92, duration: 0.07, yoyo: true, repeat: 1 }, CTA0 + 0.95);
      tl.fromTo("#k-cta .repo", { opacity: 0, scale: 1.7, rotation: -12 }, { opacity: 1, scale: 1, rotation: -4, duration: 0.3, ease: "back.out(2)" }, CTA0 + 1.05);
      up("#k-cta .gui9", CTA0 + 1.3, 16); hl("#k-cta .gui9 .hl i", CTA0 + 1.45);
      up("#k-cta .dm", CTA0 + 1.5, 30);
      $$("#k-cta .dr").forEach((e, n) => up(e, CTA0 + 1.75 + n * 0.18, 14));
      const CUOI = DOI[DOI.length - 1];
      tl.to("#k-cta .repo", { opacity: 0, y: -20, duration: 0.18 }, CUOI - 0.1);
      pop("#k-cta .luu", CUOI + 0.05, 0.7);
      window.__timelines["main"] = tl;
      tl.seek(0);"""

html = html_ke_chuyen() if KIEU == "ke-chuyen" else f"""<!doctype html>
<html lang="vi" data-resolution="portrait">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <!-- SINH BỞI build/dung.py — sửa trong build/, đừng sửa tay. "9 repo GitHub thay phần mềm trả phí" v2 (29/10/2026). -->
    <style>
      @font-face {{ font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-SemiBold.ttf'); font-weight: 600; }}
      @font-face {{ font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-Bold.ttf'); font-weight: 700; }}
      @font-face {{ font-family: 'BVP'; src: url('assets/fonts/BeVietnamPro-ExtraBold.ttf'); font-weight: 800; }}
      @font-face {{ font-family: 'JBM'; src: url('assets/fonts/JetBrainsMono.ttf'); }}
      :root {{ --brand:#6F00FF; --brand-soft:#F1E8FF; --ink:#131628; --paper:#FFFFFF; --surface:#EFEFEE; --muted:#5B6070; --border:#D9DCE5; --error:#B42318; }}
      * {{ margin:0; padding:0; box-sizing:border-box; }}
      html, body {{ width:1080px; height:1920px; overflow:hidden; background:var(--surface); }}
      #root {{ position:relative; width:1080px; height:1920px; overflow:hidden; font-family:'BVP',sans-serif; color:var(--ink);
        background:var(--surface) radial-gradient(circle, rgba(19,22,40,.12) 2px, transparent 2.4px) 0 0/40px 40px; }}
      .doo, .net {{ position:absolute; left:0; top:0; width:1080px; height:1920px; overflow:visible; }}
      .doo *, .net path {{ fill:none; stroke:var(--ink); stroke-width:6; stroke-linecap:round; stroke-linejoin:round; }}
      .net .giot {{ fill:var(--paper); stroke-width:5; }} .net .sao {{ fill:var(--brand); stroke:none; }}
      .net text {{ font:800 92px/1 'BVP'; fill:var(--ink); }} .net {{ opacity:0; z-index:6; }}
      .th-mark {{ position:absolute; left:90px; top:228px; font:700 28px/1 'BVP'; letter-spacing:.14em; color:var(--ink); white-space:nowrap; z-index:3; }}
      .th-mark i {{ font-style:normal; margin:0 .45em; color:var(--brand); }} .th-mark b {{ font-weight:700; color:var(--brand); }}
      /* khối tím đặc chữ trắng (thay khối vàng của gốc) */
      .hl {{ position:relative; display:inline-block; padding:0 .14em .04em; color:#fff; }}
      .hl i {{ position:absolute; inset:0; background:var(--brand); border-radius:.08em; transform-origin:0 50%; z-index:0; }}
      .hl b {{ position:relative; z-index:1; font-weight:800; }}
      .canh {{ position:absolute; left:0; top:0; width:1080px; height:1700px; opacity:0; }}
      .lg {{ display:block; width:64%; height:64%; object-fit:contain; }}
      .the {{ background:var(--paper); border:7px solid var(--ink); border-radius:30px; box-shadow:14px 14px 0 var(--ink); }}
      /* mở */
      #k-mo .t1, #k-mo .t2 {{ position:absolute; left:90px; top:280px; letter-spacing:-.035em; white-space:nowrap; }}
      #k-mo .t1 .a {{ font:800 150px/1 'BVP'; }} #k-mo .t1 .b {{ margin-top:14px; font:800 130px/1.05 'BVP'; }}
      #k-mo .t2 {{ opacity:0; }}
      #k-mo .t2 .r1 {{ display:flex; align-items:center; gap:30px; font:800 230px/1 'BVP'; }}
      #k-mo .t2 .gh {{ width:170px; height:170px; fill:var(--ink); }}
      #k-mo .t2 .r2 {{ margin-top:6px; font:800 128px/1.05 'BVP'; }}
      #k-mo .t2 .r3 {{ margin-top:14px; font:800 64px/1.2 'BVP'; }}
      #k-mo .luoi {{ position:absolute; left:230px; top:720px; width:620px; height:520px; transform-origin:50% 50%; }}
      .app {{ position:absolute; width:180px; height:180px; border:6px solid var(--ink); border-radius:36px; background:var(--paper);
        box-shadow:8px 8px 0 var(--ink); display:flex; align-items:center; justify-content:center; }}
      .gia {{ position:absolute; right:-26px; top:-20px; padding:5px 12px; border-radius:11px; background:var(--ink); color:#fff; font:700 24px/1.1 'BVP'; transform:rotate(8deg); }}
      .app .x {{ position:absolute; inset:-8px; opacity:0; }}
      .app .x::before, .app .x::after {{ content:''; position:absolute; left:50%; top:50%; width:150%; height:15px; margin:-7px 0 0 -75%; border-radius:8px; background:var(--error); transform:rotate(45deg); }}
      .app .x::after {{ transform:rotate(-45deg); }}
      /* mục */
      .muc .so {{ position:absolute; left:90px; top:286px; padding:6px 22px 8px; border-radius:16px; background:var(--ink); color:#fff; font:800 54px/1.05 'BVP'; }}
      .muc .sao {{ position:absolute; left:290px; top:298px; padding:8px 18px; border-radius:14px; background:var(--brand); color:#fff; font:800 32px/1.1 'BVP'; box-shadow:5px 5px 0 var(--ink); }}
      .muc .nhan {{ position:absolute; right:60px; top:292px; display:flex; align-items:center; gap:12px; padding:10px 24px; border:5px solid var(--ink); border-radius:40px; background:var(--paper); font:800 30px/1 'BVP'; letter-spacing:.05em; box-shadow:5px 5px 0 var(--ink); }}
      .muc .nhan .gh {{ width:36px; height:36px; fill:var(--ink); }}
      .o {{ position:absolute; display:flex; align-items:center; justify-content:center; background:var(--paper); }}
      .o.cu {{ left:100px; top:388px; width:210px; height:210px; border:7px solid var(--ink); border-radius:48px; box-shadow:10px 10px 0 var(--ink); }}
      .o.cu .lgw {{ width:100%; height:100%; display:flex; align-items:center; justify-content:center; }}
      .o.moi {{ left:520px; top:368px; width:250px; height:250px; border:11px solid var(--brand); border-radius:58px; box-shadow:12px 12px 0 var(--ink); }}
      .ten-cu {{ position:absolute; top:218px; left:-40px; right:-40px; text-align:center; font:700 28px/1 'BVP'; color:var(--muted); }}
      .huy {{ position:absolute; left:-46px; top:72px; width:300px; padding:10px 0 12px; text-align:center; background:var(--error); color:#fff;
        font:800 46px/1 'BVP'; letter-spacing:.06em; transform:rotate(-18deg); box-shadow:6px 6px 0 var(--ink); opacity:0; }}
      .tem {{ position:absolute; right:-150px; top:-2px; padding:10px 20px; border-radius:16px; background:var(--brand); color:#fff; font:800 34px/1.1 'BVP';
        white-space:nowrap; transform:rotate(9deg); border:4px solid var(--ink); box-shadow:6px 6px 0 var(--ink); }}
      .mui {{ position:absolute; left:338px; top:476px; width:160px; height:40px; }}
      .mui path {{ fill:none; stroke:var(--ink); stroke-width:9; stroke-linecap:round; stroke-linejoin:round; }}
      .lap {{ position:absolute; left:0; top:0; width:1080px; height:700px; }} .lap path {{ fill:var(--brand); }}
      .ten {{ position:absolute; left:84px; top:668px; font-weight:800; line-height:1.08; letter-spacing:-.035em; white-space:nowrap; color:#fff; padding:2px 22px 10px; }}
      .ten .khoi {{ position:absolute; inset:0; background:var(--brand); border-radius:18px; box-shadow:10px 10px 0 var(--ink); transform-origin:0 50%; }}
      .ten b {{ position:relative; font-weight:800; }}
      .dong {{ position:absolute; left:90px; top:826px; font:700 40px/1.2 'BVP'; color:var(--ink); white-space:nowrap; }}
      .dong s {{ color:var(--error); text-decoration-thickness:5px; }}
      .web {{ position:absolute; left:60px; top:896px; width:960px; height:744px; overflow:hidden; }}
      .web .bar {{ height:62px; border-bottom:6px solid var(--ink); display:flex; align-items:center; gap:10px; padding:0 24px; }}
      .web .dot {{ width:20px; height:20px; border-radius:50%; border:4px solid var(--ink); }}
      .web .url {{ flex:1; margin-left:12px; padding:5px 20px; border-radius:20px; background:var(--surface); font:600 26px/1.2 'JBM'; color:var(--ink); white-space:nowrap; overflow:hidden; }}
      .web .khung {{ position:absolute; left:0; right:0; top:62px; bottom:0; overflow:hidden; }}
      .web .anh {{ position:absolute; left:0; top:0; width:946px; }}
      .star {{ position:absolute; right:24px; top:78px; padding:8px 18px; border-radius:14px; background:var(--brand); color:#fff; font:800 30px/1.1 'BVP'; transform:rotate(6deg);
        border:4px solid var(--ink); box-shadow:5px 5px 0 var(--ink); opacity:0; }}
      .cur {{ position:absolute; left:0; top:0; width:60px; height:60px; opacity:0; }}
      .cur path {{ fill:#fff; stroke:var(--ink); stroke-width:5; stroke-linejoin:round; }}
      .nguon {{ position:absolute; right:24px; bottom:0; font:600 19px/1.4 'BVP'; color:var(--muted); background:rgba(255,255,255,.9); padding:0 8px; }}
      .demo {{ position:absolute; left:150px; top:1040px; width:760px; height:356px; overflow:hidden; opacity:0; border-radius:24px; transform:rotate(-2deg); }}
      .demo img {{ position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 0; }}
      .demo .nh {{ position:absolute; left:12px; bottom:10px; padding:3px 10px; border-radius:8px; background:rgba(19,22,40,.85); color:#fff; font:600 19px/1.3 'BVP'; }}
      #vien {{ position:absolute; left:90px; top:1664px; display:flex; gap:12px; opacity:0; z-index:3; }}
      #vien i {{ display:block; width:{VIEN_W}px; height:20px; border-radius:10px; border:4px solid var(--ink); background:var(--paper); }}
      /* CTA */
      #k-cta h2 {{ position:absolute; left:90px; top:280px; font:800 120px/1 'BVP'; letter-spacing:-.035em; }}
      .o-bl {{ position:absolute; left:60px; top:430px; width:960px; height:116px; border:7px solid var(--ink); border-radius:60px; background:var(--paper);
        box-shadow:10px 10px 0 var(--ink); display:flex; align-items:center; padding:0 24px; gap:20px; }}
      .o-bl .av {{ width:64px; height:64px; border-radius:50%; background:var(--brand-soft); border:5px solid var(--brand); flex:none; }}
      .o-bl .go {{ flex:1; font:800 54px/1 'BVP'; letter-spacing:.06em; }}
      .o-bl .gui {{ padding:12px 30px; border-radius:30px; background:var(--brand); color:#fff; font:800 36px/1 'BVP'; }}
      .repo {{ position:absolute; left:150px; top:590px; padding:14px 64px 26px; border-radius:32px; background:var(--brand); color:#fff; font:800 190px/1 'BVP'; letter-spacing:.02em;
        border:7px solid var(--ink); transform:rotate(-4deg); box-shadow:16px 16px 0 var(--ink); opacity:0; }}
      .luu {{ position:absolute; left:250px; top:620px; padding:0 70px; height:150px; border:7px solid var(--ink); border-radius:30px; background:var(--paper);
        font:800 90px/136px 'BVP'; box-shadow:14px 14px 0 var(--ink); opacity:0; }}
      .gui9 {{ position:absolute; left:60px; top:850px; width:960px; text-align:center; font:800 60px/1.2 'BVP'; letter-spacing:-.02em; opacity:0; }}
      .mini9 {{ position:absolute; left:270px; top:940px; width:540px; height:460px; }}
      .mini {{ position:absolute; width:150px; height:136px; border:6px solid var(--ink); border-radius:28px; background:var(--paper); box-shadow:6px 6px 0 var(--ink);
        display:flex; align-items:center; justify-content:center; opacity:0; }}
      /* chấm tím */
      #cham {{ position:absolute; inset:0; z-index:4; pointer-events:none; }}
      #cham i {{ position:absolute; width:90px; height:90px; border-radius:50%; background:var(--brand); transform:scale(0); }}
      /* phụ đề gọn */
      .cap {{ position:absolute; left:90px; width:810px; top:1420px; text-align:center; opacity:0; z-index:8; }}
      .ci {{ display:inline-block; padding:9px 20px; border-radius:14px; background:rgba(19,22,40,.9); font:700 40px/1.3 'BVP'; color:rgba(255,255,255,.42); }}
      .ci .cw {{ padding:0 .14em; border-radius:4px; background:var(--brand); color:#fff; }}
      /* nhân vật */
      #nv {{ position:absolute; left:0; top:0; width:1080px; height:1920px; z-index:5; }}
      #nv .in {{ position:absolute; inset:0; transform-origin:{NX}px 1920px; }}
      .tt {{ position:absolute; opacity:0; transform-origin:50% 100%; }}
      .sc {{ position:absolute; left:0; top:0; width:1024px; height:1024px; transform-origin:0 0; }}
      .sc img {{ position:absolute; display:block; }} .sc .than {{ left:0; top:0; width:1024px; height:1024px; }}
      .sc .m, .sc .e {{ opacity:0; }}{CSS_CC}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{TONG}" data-width="1080" data-height="1920">
      <svg class="doo" viewBox="0 0 1080 1920">
        <path d="M44 1230 l22 22 M66 1230 l-22 22" /><circle cx="1036" cy="250" r="22" stroke-dasharray="8 10" />
      </svg>
      <div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>
      {canh_mo()}
      {"".join(canh_muc(k, it) for k, it in enumerate(ITEMS))}
      {canh_cta()}
      <div id="vien">{vien}</div>
      <div id="cham">{dots}</div>
      {nets}
      {caps}
      <div id="nv"><div class="in">
        {nv}
      </div></div>
      <audio id="voice" class="clip" src="assets/audio/voice.wav" data-start="{VAO}" data-duration="{dai:.3f}" data-track-index="70" data-volume="1"></audio>
      <audio id="bgm" class="clip" src="assets/audio/bgm.wav" data-start="0" data-duration="{TONG}" data-track-index="60" data-volume="0.12"></audio>
      {"".join(f'<audio id="p{k}" class="clip" src="assets/sfx/pop.mp3" data-start="{t:.3f}" data-duration="0.4" data-track-index="{71+k}" data-volume="0.22"></audio>' for k, t in enumerate(IT0))}
      {"".join(f'<audio id="s{k}" class="clip" src="assets/sfx/impact-bass-1.mp3" data-start="{DOI[3+2*k]+0.9:.3f}" data-duration="0.6" data-track-index="{110+k}" data-volume="0.16"></audio>' for k in range(N))}
      <audio id="w1" class="clip" src="assets/sfx/whoosh-short.mp3" data-start="{IT0[0]-0.35:.3f}" data-duration="0.6" data-track-index="91" data-volume="0.3"></audio>
      <audio id="w2" class="clip" src="assets/sfx/whoosh-short.mp3" data-start="{CTA0-0.35:.3f}" data-duration="0.6" data-track-index="92" data-volume="0.3"></audio>
      <audio id="sp1" class="clip" src="assets/sfx/sparkle.mp3" data-start="{DOI[1]+0.1:.3f}" data-duration="1.0" data-track-index="93" data-volume="0.22"></audio>
      <audio id="sp2" class="clip" src="assets/sfx/sparkle.mp3" data-start="{CTA0+0.5:.3f}" data-duration="1.0" data-track-index="94" data-volume="0.22"></audio>
      <audio id="ty" class="clip" src="assets/sfx/typing.mp3" data-start="{CTA0+0.1:.3f}" data-duration="0.6" data-track-index="95" data-volume="0.3"></audio>
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      const T = {TONG}, R = 0.25;
      const MIENG = {json.dumps(MIENG)}, DOI = {json.dumps(DOI)}, CHOP = {json.dumps(CHOP)}, CAU = {json.dumps(CAU)};
      const TT = {json.dumps([x[0] for x in TU])}, NET = {json.dumps([x[1] for x in TU])}, IT0 = {json.dumps(IT0)}, CTA0 = {CTA0};
      const CAP = {json.dumps(CAP)};
      const up = (sel, t, d) => tl.fromTo(sel, {{ opacity: 0, y: d || 24 }}, {{ opacity: 1, y: 0, duration: R, ease: "power2.out" }}, t);
      const pop = (sel, t, s) => tl.fromTo(sel, {{ opacity: 0, scale: s || 0.6 }}, {{ opacity: 1, scale: 1, duration: 0.22, ease: "back.out(2.2)" }}, t);
      const hl = (sel, t) => {{ tl.fromTo(sel, {{ scaleX: 0 }}, {{ scaleX: 1, duration: R, ease: "power2.out" }}, t);
        tl.fromTo(sel.replace(/ i$/, " b"), {{ opacity: 0 }}, {{ opacity: 1, duration: 0.15 }}, t + 0.08); }};
      const vao = (sel, a, b) => {{ tl.fromTo(sel, {{ opacity: 0 }}, {{ opacity: 1, duration: 0.2 }}, a); if (b !== null) tl.to(sel, {{ opacity: 0, duration: 0.18 }}, b - 0.18); }};

      // ===== nhân vật =====
      tl.to("#nv .in", {{ y: -6, duration: 1.3, ease: "sine.inOut", yoyo: true, repeat: Math.ceil(T / 1.3) }}, 0);
      tl.to("#nv .in", {{ rotation: 0.8, duration: 1.9, ease: "sine.inOut", yoyo: true, repeat: Math.ceil(T / 1.9) }}, 0);
      TT.forEach((tt, i) => {{
        const t = DOI[i];
        if (i > 0 && TT[i - 1] === tt) return;
        if (i > 0) tl.set("#tt-" + TT[i - 1], {{ opacity: 0 }}, t);
        tl.set("#tt-" + tt, {{ opacity: 1 }}, t);
        tl.fromTo("#tt-" + tt, {{ scale: i ? 0.96 : 0.9, y: i ? 12 : 60 }}, {{ scale: 1, y: 0, duration: i ? 0.16 : 0.3, ease: "back.out(2)" }}, t);
      }});
      tl.set(".m-dong", {{ opacity: 1 }}, 0);
      let cu = "dong";
      MIENG.forEach(([t, s]) => {{ if (s === cu) return; tl.set(".m-" + cu, {{ opacity: 0 }}, t); tl.set(".m-" + s, {{ opacity: 1 }}, t); cu = s; }});
      CHOP.forEach(t => {{ tl.set(".e", {{ opacity: 1 }}, t); tl.set(".e", {{ opacity: 0 }}, t + 0.1); }});
      NET.forEach((k, i) => {{
        if (!k) return;
        const sel = "#net" + i, a = DOI[i] + 0.08, b = i + 1 < DOI.length ? DOI[i + 1] : T;
        tl.set(sel, {{ opacity: 1 }}, a);
        tl.fromTo(sel + " > *", {{ opacity: 0, scale: 0.6, transformOrigin: "50% 50%" }}, {{ opacity: 1, scale: 1, duration: 0.22, ease: "back.out(2.2)", stagger: 0.05 }}, a);
        if (k === "buon") tl.fromTo(sel + " .giot", {{ y: -10 }}, {{ y: 26, duration: 1.2, ease: "power1.in" }}, a + 0.2);
        if (k === "lap-lanh") tl.to(sel + " .sao", {{ rotation: 25, duration: 1.2, ease: "sine.inOut", transformOrigin: "50% 50%" }}, a + 0.2);
        tl.to(sel, {{ opacity: 0, duration: 0.15 }}, b - 0.15);
      }});
      // ===== phụ đề =====
      CAP.forEach(([sel, a, b], i) => {{
        tl.set(sel, {{ opacity: 1 }}, a);
        const ws = document.querySelectorAll(sel + " .w");
        ws.forEach((w, k) => tl.set(w, {{ color: "#fff" }}, a + (b - a) * k / ws.length));
        tl.set(sel, {{ opacity: 0 }}, i < CAP.length - 1 ? CAP[i + 1][1] : T);
      }});
      // ===== mở: chữ to trước, lưới nhỏ dưới =====
      vao("#k-mo", 0, IT0[0]);
      up("#k-mo .t1 .a", 0.05, 30); up("#k-mo .t1 .b", 0.3, 30); hl("#k-mo .t1 .hl i", 0.45);
      document.querySelectorAll("#k-mo .app").forEach((e, k) => pop(e, 0.55 + k * 0.06, 0.7));
      document.querySelectorAll("#k-mo .gia").forEach((e, k) => pop(e, 1.0 + k * 0.07, 0));
      tl.to("#k-mo .t1", {{ opacity: 0, y: -24, duration: 0.18 }}, DOI[1]);
      tl.set("#k-mo .t2", {{ opacity: 1 }}, DOI[1] + 0.05);
      pop("#k-mo .t2 .r1", DOI[1] + 0.05, 1.5); hl("#k-mo .t2 .so9 i", DOI[1] + 0.05);
      up("#k-mo .t2 .r2", DOI[1] + 0.3, 30); up("#k-mo .t2 .r3", DOI[1] + 1.4, 20); hl("#k-mo .t2 .r3 .hl i", DOI[1] + 1.5);
      tl.to("#k-mo .luoi", {{ y: 70, scale: 0.78, duration: 0.3, ease: "power2.inOut" }}, DOI[1] + 0.1);
      document.querySelectorAll("#k-mo .x").forEach((e, k) => pop(e, DOI[1] + 0.9 + k * 0.1, 1.6));{JS_MO_CC}
      // ===== chấm tím =====
      const G = {{ grid: [22, 12], from: "end", amount: 0.3 }};
      [IT0[0], CTA0].forEach(t => {{
        tl.fromTo("#cham i", {{ scale: 0 }}, {{ scale: 1.45, duration: 0.2, ease: "power1.out", stagger: G, immediateRender: false }}, t - 0.42);
        tl.to("#cham i", {{ scale: 0, duration: 0.2, ease: "power1.in", stagger: G }}, t + 0.08);
      }});
      // ===== 9 mục =====
      tl.set("#vien", {{ opacity: 1 }}, IT0[0]); tl.set("#vien", {{ opacity: 0 }}, CTA0);
      IT0.forEach((a, k) => {{
        const m = "#k-m" + k, b = DOI[3 + 2 * k], z = k < {N - 1} ? IT0[k + 1] : CTA0;
        vao(m, a, z);
        tl.set("#vien i:nth-child(" + (k + 1) + ")", {{ backgroundColor: "#6F00FF", borderColor: "#131628" }}, a);
        pop(m + " .so", a + 0.05); {JS_SAO[0]}pop(m + " .sao", a + 0.25); {JS_SAO[1]}up(m + " .nhan", a + 0.12, 16);
        {JS_O}
        tl.fromTo(m + " .ten .khoi", {{ scaleX: 0 }}, {{ scaleX: 1, duration: 0.28, ease: "power2.out" }}, a + 0.28);
        tl.fromTo(m + " .ten b", {{ opacity: 0, x: -20 }}, {{ opacity: 1, x: 0, duration: 0.2 }}, a + 0.4);
        up(m + " .dong", b - 0.05, 14);
        tl.fromTo(m + " .web", {{ opacity: 0, y: 40 }}, {{ opacity: 1, y: 0, duration: 0.3, ease: "back.out(1.4)" }}, a + 0.55);
        tl.fromTo(m + " .anh", {{ y: 0 }}, {{ y: -120, duration: z - a - 1.2, ease: "sine.inOut" }}, a + 1.0);
        // con trỏ bấm sao
        {JS_SAO[0]}tl.fromTo(m + " .cur", {{ opacity: 0, x: 560, y: 300 }}, {{ opacity: 1, x: 840, y: 92, duration: 0.45, ease: "power3.out" }}, a + 0.95);
        tl.to(m + " .cur", {{ scale: 0.85, duration: 0.07, yoyo: true, repeat: 1, transformOrigin: "20% 10%" }}, a + 1.45);
        pop(m + " .star", a + 1.5, 1.5);
        tl.to(m + " .cur", {{ opacity: 0, duration: 0.2 }}, a + 1.95);{JS_SAO[1]}
        // ảnh sản phẩm thật nổi lên khi đọc câu mô tả
        tl.fromTo(m + " .demo", {{ opacity: 0, y: 60, scale: 0.9 }}, {{ opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "back.out(1.6)" }}, b + 0.25);
        {JS_CHOT}
      }});
      // ===== CTA =====
      vao("#k-cta", CTA0, null);
      up("#k-cta h2", CTA0 + 0.05, 30); up("#k-cta .o-bl", CTA0 + 0.15, 20);
      const go = document.querySelector("#k-cta .go"); const TU_KHOA = {json.dumps(CTA["tu"])}; TU_KHOA.split("").forEach((ch, i) => tl.set(go, {{ textContent: TU_KHOA.slice(0, i + 1) }}, CTA0 + 0.35 + i * 0.12));
      tl.to("#k-cta .gui", {{ scale: 0.92, duration: 0.07, yoyo: true, repeat: 1 }}, CTA0 + 0.95);
      tl.fromTo("#k-cta .repo", {{ opacity: 0, scale: 1.7, rotation: -12 }}, {{ opacity: 1, scale: 1, rotation: -4, duration: 0.3, ease: "back.out(2)" }}, CTA0 + 1.05);
      up("#k-cta .gui9", CTA0 + 1.3, 16); hl("#k-cta .gui9 .hl i", CTA0 + 1.45);
      document.querySelectorAll("#k-cta .mini").forEach((e, k) => pop(e, CTA0 + 1.5 + k * 0.06, 0.5));
      const CUOI = DOI[DOI.length - 1];
      tl.to("#k-cta .repo", {{ opacity: 0, y: -20, duration: 0.18 }}, CUOI - 0.1);
      pop("#k-cta .luu", CUOI + 0.05, 0.7);
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""

def thuong_hieu(html):
    """Đổi màu, tên mặc định của khuôn (thương hiệu Tony Hoang) sang <project>/thuong-hieu.json. Không có tệp → giữ nguyên."""
    import json, re
    f = P / "thuong-hieu.json"
    if not f.exists():
        return html
    th = json.loads(f.read_text(encoding="utf-8"))
    doi = [("#6F00FF", "mau_chinh"), ("#F1E8FF", "mau_chinh_nhat"), ("#C9A7FF", "mau_chinh_sang"), ("#8A5CFF", "mau_chinh_vua"),
           ("#E4DCFA", "mau_chinh_nhat"), ("#131628", "mau_dam")]
    for cu, khoa in doi:
        moi = th.get(khoa)
        if not moi:
            continue
        html = re.sub(re.escape(cu), moi, html, flags=re.I)
        r0, g0, b0 = (int(cu[i:i + 2], 16) for i in (1, 3, 5))
        r1, g1, b1 = (int(moi[i:i + 2], 16) for i in (1, 3, 5))
        html = re.sub(rf"rgba\(\s*{r0}\s*,\s*{g0}\s*,\s*{b0}\s*,", f"rgba({r1},{g1},{b1},", html)
    if th.get("ten"):
        html = html.replace("từ Tony Hoang", "từ " + th["ten"]).replace('<span class="av">T</span>', f'<span class="av">{th["ten"][:1]}</span>')
    if th.get("nhan"):   # nhãn góc trên "TÊN / CHỦ ĐỀ"
        import html as h
        ten, _, phu = th["nhan"].partition("/")
        html = html.replace('<div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>',
                            f'<div class="th-mark">{h.escape(ten.strip())}<i>/</i><b>{h.escape(phu.strip())}</b></div>')
    return html


import sys
RA = Path(sys.argv[1]) if len(sys.argv) > 1 else P / "index.html"
RA.write_text(thuong_hieu(html))
print("ghi", RA.name, "· dài", TONG, "giây · mục bắt đầu", IT0, "· CTA", CTA0)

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
# Kiểu video: "thay-the" = A thay B (ô phần mềm cũ → mũi tên → ô repo mới, băng "ĐÃ HUỶ"; cảnh mở: lưới phần mềm trả phí "/tháng")
#             "cong-cu"  = N công cụ cho một việc (không có phần mềm cũ: ô logo to ở giữa; cảnh mở: lưới ví dụ làm dở MO_DAU["loi"] bị gạch
#                          rồi hàng N logo công cụ). Lần đầu: "7 skill chống AI slop khi làm web" (29/10/2026).
#             "thiet-bi" = MỘT công cụ điều khiển một thiết bị, N điểm (điện thoại vẽ HTML đứng suốt video + thẻ ảnh thật bên phải + terminal
#                          góc trái dưới + hàng chip N điểm trên đầu). Dữ liệu riêng: MAN · BEN · TERM bên dưới. Lần đầu: "Artemis" (29/10/2026).
KIEU = "thiet-bi"
NGAY_CHUP = "29/10/2026"   # ngày chụp ảnh trang, hiện ở góc khung trình duyệt
# ---------- Artemis — google/artemis (kiểm bằng gh api 29/10/2026 23:26: 15.625 sao, Apache-2.0, có MCP server, mặc định cần khoá API Gemini) ----------
# Kiểu thiet-bi, mỗi điểm: ten (khối tím) · chip (nhãn ngắn trên hàng chip) · goi (phụ đề câu gọi tên, ` = ô tím) · tem (dán ở góc điện thoại) · dong.
ITEMS = [
    dict(ten="Bạn nói, nó bấm", chip="Nói là bấm", goi="Một: `bạn nói, nó bấm`.", tem="MÁY THẬT HOẶC MÁY ẢO",
         dong="mở ứng dụng · bấm từng màn · đổi cài đặt"),
    dict(ten="Có sẵn MCP", chip="MCP", goi="Hai: có sẵn `MCP`.", tem="CÀI 1 LỆNH", dong="cắm vào Claude Code, Codex, Cursor…"),
    dict(ten="99%", chip="99%", goi="Ba: `99%`.", tem="REPO TỰ CÔNG BỐ", dong="bài thử AndroidWorld của Google Research"),
    dict(ten="Một lưu ý nhỏ", chip="Lưu ý", goi="Bốn: `một lưu ý nhỏ`.", tem="CẦN KHOÁ API", dong="mã miễn phí · mô hình thì không"),
]
# Màu tô logo một màu (simple-icons) — thêm khi dùng logo mới; màu quá sáng trên nền trắng → đen (luật thư viện logo)
MAU = {"github.svg": "#131628", "android.svg": "#3DDC84", "cursor.svg": "#000000", "windsurf.svg": "#0B100F", "mcp.svg": "#131628"}

# Kiểu thiet-bi — chữ to cảnh mở: câu 1 (logo1 + t1a, dòng nhỏ t1c, khối tím t1b) · câu 2 (logo2 + t2a, khối tím t2b + logo3, chip t2c)
MO_DAU = dict(logo1="claude-code-color.svg", t1a="Claude Code", t1c="giờ dùng được", t1b="điện thoại thật",
              logo2="google-color.svg", t2a="Google mở mã nguồn", t2b="Artemis", logo3="artemis.svg", t2c=["★ 15.625 sao", "Apache-2.0"])
# Lời kêu gọi: chữ khoá bình luận · câu gửi (+ khối tím) · nút câu cuối · tin (kiểu thiet-bi: thẻ tin nhắn riêng thay lưới logo)
CTA = dict(tu="PHONE", gui="mình gửi bạn ", gui_hl="link + cách cài", luu="Lưu lại",
           tin=["github.com/google/artemis", "git clone rồi chạy ./start.sh", "Cần: điện thoại Android hoặc máy ảo"])
# Phụ đề hiện (khớp từng đoạn lời): ` = ô tím · | = ngắt cụm. Lời đọc (loi-thoai.txt) phải có đúng 2 + 2N + 2 đoạn theo thứ tự này.
HIEN_MO = ["Claude Code giờ dùng được | `điện thoại thật` rồi.",
           "Google mở mã nguồn `Artemis`, | hơn 15 nghìn sao trên GitHub."]
MO_TA = ["Gõ một câu, nó tự mở ứng dụng, | bấm qua từng màn hình | và đổi cài đặt | trên máy Android.",
         "Cắm thẳng vào Claude Code, | Codex, Cursor | và nhiều công cụ khác.",
         "Theo số liệu tự công bố, | nó làm xong hơn 99% việc | trong bộ bài thử của Google.",
         "Mã miễn phí, nhưng bạn cần | `khoá API` của một mô hình, | mặc định là Gemini."]
HIEN_CTA = ["Bình luận `PHONE`, | mình gửi bạn link GitHub | và cách cài.", "`Lưu lại` để thử ngay nhé!"]
# Tư thế + nét cảm xúc từng câu. Tư thế: gioi-thieu · chi-len · like (8 dạng miệng) · vay-chao · buon · soc · an-mung · nhun-vai (4 dạng).
# Nét: None · "buon" · "soc" · "lap-lanh" · "hoi". Câu tên mục luôn "chi-len"; câu mô tả lấy theo B_TU.
# Tư thế cầm điện thoại (thêm 29/10/2026, 4 dạng): cam-dien-thoai · dien-thoai-wow · dien-thoai-like · gio-ngon (giơ một ngón: "lưu ý").
TU_MO = [("cam-dien-thoai", "soc"), ("an-mung", "lap-lanh")]

B_TU = [("dien-thoai-wow", "lap-lanh"), ("like", None), ("gio-ngon", None), ("nhun-vai", "hoi")]
TU_CTA = [("dien-thoai-like", "lap-lanh"), ("like", None)]

# Kiểu thiet-bi — mỗi đoạn lời từ câu mở 1 tới câu mô tả mục N (2 + 2N đoạn) một màn / một thẻ / một dòng terminal; hai đoạn liền nhau
# giống hệt nhau = giữ nguyên, không hiện lại. Màn điện thoại (vẽ HTML, góc màn ghi "Minh hoạ"; video thật ghi nguồn):
#   ("nha",) màn chính · ("ds", tiêu đề, [dòng], dòng bấm, (tiêu đề trong, số to, % thanh, chữ nhỏ)) danh sách → bấm → màn trong ·
#   ("video", tệp, nhãn nguồn, giây) · ("thong-bao", logo, tên app, chữ) · ("viec", tiêu đề, [việc]) tích dần · ("khoa", dòng 1, dòng 2)
# Ảnh thiết bị trông thật (tuỳ chọn): Codex vẽ máy có màn hình xanh #00FF00 → skill mkt-reel-nhan-vat scripts/cat-thiet-bi.py → <ảnh>.png + <ảnh>.json (ô màn hình).
# Có tệp thì màn HTML đặt vào ô màn hình của ảnh, không có thì khuôn vẽ khung HTML phẳng. Lần đầu: Artemis (tác giả 29/10/2026 23:31: “nếu cần giao
# codex tạo ảnh minh hoạ đặt vào”).
MAY = dict(dien_thoai="assets/thiet-bi/dien-thoai.png", laptop="assets/thiet-bi/laptop.png")
TB_VIEC = ("viec", "Việc đã giao", ["Mở Google Maps", "Lập lộ trình nhiều điểm", "Tính tổng thời gian", "Mở YouTube, phát nhạc"])
TB_BAO = ("thong-bao", "artemis.svg", "Artemis", "Artemis test helper is running")
TB_KHOA = ("khoa", "Cần khoá API", "GEMINI_API_KEY")
MAN = [("nha",), ("nha",),
       ("ds", "Cài đặt", ["Mạng và Internet", "Thiết bị kết nối", "Ứng dụng", "Pin", "Màn hình", "Âm thanh"], 3, ("Pin", "82%", 82, "Còn khoảng 1 ngày")),
       ("video", "assets/demo/man1.mp4", "Demo thật · README · tua ×3", 4.33),
       TB_BAO, TB_BAO, TB_VIEC, TB_VIEC, TB_KHOA, TB_KHOA]
# Thẻ bên phải (x 500–1010): ("noi", logo trên, tên, logo dưới, tên) · ("web", ảnh, url, [khoanh x y w h]) · ("anh", ảnh, nhãn, [khoanh]) ·
#   ("logo", tiêu đề, [(logo, tên)], ghi chú) · ("rong", ảnh, nhãn, [khoanh]) thẻ rộng đè lên điện thoại · ("ma", tên tệp, [dòng], nhãn)
#   khoanh = khung tím quanh chỗ cần nhìn, toạ độ px trong ảnh đã thu về khung thẻ.
TB_LOGO = ("logo", "Cài MCP bằng 1 lệnh cho", [("claude-code-color.svg", "Claude Code"), ("codex-color.svg", "Codex"), ("cursor.svg", "Cursor"),
           ("google-antigravity-color.svg", "Antigravity"), ("windsurf.svg", "Windsurf")], "+ VS Code, Cline, OpenClaw")
TB_RONG = ("rong", "assets/demo/d3.jpg", "Bảng điểm trong README · số do repo tự công bố", [(4, 88, 1411, 48)], "99,1%", "AndroidWorld · 116 bài thử\nsố do repo tự công bố")
TB_MA = ("ma", ".env.example", ["# LLM Providers (Configure at least one)", "GEMINI_API_KEY=", "GOOGLE_API_KEY=", "OPENAI_API_KEY=",
         "ANTHROPIC_API_KEY="], "Ảnh: tệp .env.example · github.com/google/artemis")
TB_LOG = ("anh", "assets/demo/d1.jpg", "Nhật ký bấm thật · ảnh README Artemis", [(2, 128, 296, 50), (2, 367, 296, 50)])
BEN = [("noi", "claude-code-color.svg", "Claude Code", "android.svg", "Điện thoại Android"),
       ("web", "assets/web/r0.jpg", "github.com/google/artemis", [(290, 25, 160, 46), (178, 396, 152, 36)]),
       TB_LOG, TB_LOG, TB_LOGO, TB_LOGO, TB_RONG, TB_RONG, TB_MA, TB_MA]
# Terminal góc trái dưới (minh hoạ cách dùng; lệnh lấy từ README): (nhãn thanh, [dòng gõ dần])
TB_CAI = ("Terminal", ["$ uv run artemis mcp --install all"])
TB_ENV = ("Terminal", ["$ cp .env.example .env", "GEMINI_API_KEY=…"])
TERM = [("Claude Code", ["> Dùng điện thoại Android giúp mình"]), ("Claude Code", ["> Dùng điện thoại Android giúp mình"]),
        ("Claude Code", ["> Mở Cài đặt, tìm Pin, báo mức pin", "● artemis · mobile_run_task"]),
        ("Claude Code", ["> Mở Cài đặt, tìm Pin, báo mức pin", "● artemis · mobile_run_task"]),
        TB_CAI, TB_CAI, ("README", ["AndroidWorld · 116 bài thử", "Artemis 99,1% (repo tự công bố)"]),
        ("README", ["AndroidWorld · 116 bài thử", "Artemis 99,1% (repo tự công bố)"]), TB_ENV, TB_ENV]
# ===== NỘI DUNG (hết) — phần dưới đây là khuôn, thường không sửa =====

N = len(ITEMS)
assert len(MO_TA) == len(B_TU) == N
HIEN = HIEN_MO[:]
for k, it in enumerate(ITEMS):
    HIEN += [it.get("goi") or f"{'Và s' if k == N - 1 else 'S'}ố {k + 1}: `{it['ten']}`.", MO_TA[k]]
HIEN += HIEN_CTA
TU = TU_MO[:]
for k in range(N):
    TU += [("chi-len", None), B_TU[k]]
TU += TU_CTA

# ---------- Mốc ----------
def giay(s):
    h, m, sec = s.replace(",", ".").split(":"); return int(h) * 3600 + int(m) * 60 + float(sec)
CAU = [(giay(a) + VAO, giay(b) + VAO) for a, b in re.findall(r"(\S+) --> (\S+)", (P / "assets/audio/voice.srt").read_text())]
assert len(CAU) == len(HIEN) == len(TU) == 4 + 2 * N, (len(CAU), len(HIEN), len(TU), 4 + 2 * N)
w = wave.open(str(P / "assets/audio/voice.wav")); dai = w.getnframes() / w.getframerate()
TONG = round(CAU[-1][1] + DUOI, 2)
DOI = [0] + [round(a - 0.12, 3) for a, _ in CAU[1:]]
IT0 = [DOI[2 + 2 * k] for k in range(N)]
CTA0 = DOI[2 + 2 * N]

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
TB = KIEU == "thiet-bi"
LOI = MO_DAU.get("loi", [])
assert KIEU in ("thay-the", "cong-cu", "thiet-bi") and (not CC or len(LOI) == 6), "KIEU sai hoặc cong-cu thiếu MO_DAU['loi'] (6 nhãn)"
assert not TB or len(MAN) == len(BEN) == len(TERM) == 2 + 2 * N, "thiet-bi: MAN, BEN, TERM phải có đúng 2 + 2N phần tử"

def canh_mo():
    M = MO_DAU
    if TB:
        return canh_mo_tb()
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
    if TB:
        return canh_muc_tb(k, it)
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
    if TB:   # một công cụ: thẻ tin nhắn riêng (link + cách cài) thay lưới logo
        cuoi = ('<div class="tn"><div class="tn-h"><span class="av"></span><b>Tin nhắn riêng</b>' + logo(MO_DAU["logo3"], "lgt") + '</div>'
                + "".join(f'<div class="tn-d">{x}</div>' for x in CTA["tin"]) + '</div>')
    else:
        luoi = "".join(f'<div class="mini" style="left:{(k%3)*190 + ((3-le)*95 if le and k >= N - le else 0)}px;top:{(k//3)*150}px">{logo(it["lm"])}</div>'
                       for k, it in enumerate(ITEMS))
        cuoi = f'<div class="mini9">{luoi}</div>'
    px = min(190, int(640 / (0.65 * len(CTA["tu"]))))   # chữ khoá dài (vd SKILLS) tự co để khối không tràn quá x 900
    co = f' style="font-size:{px}px"' if px < 190 else ""
    return f'''<div class="canh" id="k-cta"><h2>Bình luận</h2>
        <div class="o-bl"><span class="av"></span><span class="go"></span><span class="gui">Gửi</span></div>
        <div class="repo"{co}>{CTA["tu"]}</div><div class="luu">{CTA["luu"]}</div>
        <div class="gui9">{CTA["gui"]}<span class="hl"><i></i><b>{CTA["gui_hl"]}</b></span></div>{cuoi}</div>'''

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
vien = "".join(f'<i>{k + 1} · {it["chip"]}</i>' for k, it in enumerate(ITEMS)) if TB else "".join('<i></i>' for _ in range(N))
VIEN_W = min(58, int((900 - 12 * (N - 1)) / N))

# ---------- Kiểu thiet-bi: một công cụ điều khiển một thiết bị (điện thoại vẽ HTML + thẻ ảnh thật + terminal) ----------
def canh_mo_tb():
    M = MO_DAU
    chip = "".join(f'<span class="chip">{x}</span>' for x in M["t2c"])
    return (f'<div class="canh tb" id="k-mo">'
            f'<div class="t1"><div class="a">{logo(M["logo1"], "lgx")}<span>{M["t1a"]}</span></div><div class="c">{M["t1c"]}</div>'
            f'<div class="b" style="font-size:{co_chu(M["t1b"], 110, 860)}px"><span class="hl"><i></i><b>{M["t1b"]}</b></span></div></div>'
            f'<div class="t2"><div class="a">{logo(M["logo2"], "lgx")}<span>{M["t2a"]}</span></div>'
            f'<div class="b"><span class="hl"><i></i><b>{M["t2b"]}</b></span>{logo(M["logo3"], "lgx")}</div><div class="c">{chip}</div></div></div>')

def canh_muc_tb(k, it):
    return (f'<div class="canh muc tb" id="k-m{k}">'
            f'<div class="ten" style="font-size:{co_chu(it["ten"], 104, 880)}px"><span class="khoi"></span><b>{it["ten"]}</b></div>'
            f'<div class="dong">{it["dong"]}</div><div class="tem">{it["tem"]}</div></div>')

def lop(ds):   # đoạn lời liền nhau giống hệt nhau → một lớp [đoạn đầu, đoạn cuối, nội dung]
    out = []
    for i, x in enumerate(ds):
        if out and out[-1][2] == x:
            out[-1][1] = i
        else:
            out.append([i, i, x])
    return out

SB = '<div class="sb"><b>08:30</b><span class="sb-r"><i></i><i></i><i></i><em></em></span></div>'   # thanh trạng thái (minh hoạ)
MHOA = '<span class="mhoa">Minh hoạ</span>'
TICK = '<svg viewBox="0 0 24 24"><path d="M5 12.5 L10 17 L19 7" /></svg>'
CHIA = '<svg class="chia" viewBox="0 0 120 120"><circle cx="38" cy="60" r="24" /><path d="M62 60 L108 60 M92 60 L92 80 M104 60 L104 74" /></svg>'
DOTS = '<span class="dot"></span><span class="dot"></span><span class="dot"></span>'

def khoanh(ds):   # khung tím quanh chỗ cần nhìn trong ảnh
    return "".join(f'<span class="kh" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"></span>' for x, y, w, h in ds)

def man_html(j, m, a, b):   # màn điện thoại → (html, js, sfx)
    k, sel = m[0], f"#mh{j}"
    js = sfx = ""
    if k == "nha":
        h = (f'{SB}<div class="gio">08:30</div><div class="ngay">Thứ Năm, 29 tháng 10</div>'
             f'<div class="app4">{"<i></i>" * 8}</div><div class="dock">{"<i></i>" * 4}</div>{MHOA}')
        js = f'document.querySelectorAll("{sel} .app4 i, {sel} .dock i").forEach((e, k) => pop(e, {a + 0.25:.3f} + k * 0.04, 0.5));'
    elif k == "ds":
        _, tde, dong, bam, (t2, so, pt, nho) = m
        hang = "".join(f'<div class="h"><i></i><span>{x}</span></div>' for x in dong)
        h = (f'{SB}<div class="tde">{tde}</div><div class="hang">{hang}</div><span class="gon" style="top:{150 + 74 * bam + 37}px"></span>'
             f'<div class="ct"><div class="tde">‹ {t2}</div><div class="so-to">{so}</div><div class="thanh"><i style="width:{pt}%"></i></div>'
             f'<div class="ct-nho">{nho}</div></div>{MHOA}')
        js = (f'tl.fromTo("{sel} .h", {{ opacity: 0, x: 30 }}, {{ opacity: 1, x: 0, duration: 0.2, stagger: 0.05 }}, {a + 0.1:.3f});\n'
              f'      tl.set("{sel} .h:nth-child({bam + 1})", {{ backgroundColor: "#F1E8FF" }}, {a + 0.55:.3f});\n'
              f'      tl.fromTo("{sel} .gon", {{ opacity: 0.8, scale: 0.2 }}, {{ opacity: 0, scale: 1.6, duration: 0.45, ease: "power2.out" }}, {a + 0.55:.3f});\n'
              f'      tl.set("{sel} .hang, {sel} > .tde", {{ opacity: 0 }}, {a + 0.8:.3f}); tl.set("{sel} .ct", {{ opacity: 1 }}, {a + 0.8:.3f});\n'
              f'      tl.fromTo("{sel} .ct > *", {{ x: 40 }}, {{ x: 0, duration: 0.25, ease: "power2.out" }}, {a + 0.8:.3f});\n'
              f'      tl.fromTo("{sel} .thanh i", {{ scaleX: 0 }}, {{ scaleX: 1, duration: 0.5, ease: "power2.out" }}, {a + 1.05:.3f});')
        sfx = f'<audio id="bam{j}" class="clip" src="assets/sfx/click-soft.mp3" data-start="{a + 0.55:.3f}" data-duration="0.4" data-track-index="{140 + j}" data-volume="0.35"></audio>'
    elif k == "video":   # quay màn hình thật (README…) — không có thanh trạng thái vẽ thêm
        _, src, nhan, dai = m
        h = (f'<video id="vd{j}" class="clip" src="{src}" muted playsinline data-start="{max(0, a - 0.12):.3f}" data-duration="{min(dai, b - a + 0.12):.3f}" '
             f'data-track-index="{130 + j}"></video><span class="mhoa that">{nhan}</span>')
    elif k == "thong-bao":
        _, lg, ten, chu = m
        h = (f'{SB}<div class="gio">08:31</div><div class="bao">{logo(lg, "lgb")}<div><b>{ten}</b><span>{chu}</span></div></div>'
             f'<div class="app4 mo">{"<i></i>" * 8}</div>{MHOA}')
        js = f'tl.fromTo("{sel} .bao", {{ opacity: 0, y: -140 }}, {{ opacity: 1, y: 0, duration: 0.35, ease: "back.out(1.6)" }}, {a + 0.3:.3f});'
        sfx = f'<audio id="bao{j}" class="clip" src="assets/sfx/notification.mp3" data-start="{a + 0.3:.3f}" data-duration="0.8" data-track-index="{140 + j}" data-volume="0.25"></audio>'
    elif k == "viec":
        _, tde, viec = m
        h = f'{SB}<div class="tde">{tde}</div><div class="ds-v">' + "".join(f'<div class="v"><i class="o">{TICK}</i><span>{x}</span></div>' for x in viec) + f'</div>{MHOA}'
        buoc = min(0.6, (b - a - 1.0) / len(viec))
        js = "\n      ".join(f'tl.set("{sel} .v:nth-child({q + 1}) .o", {{ backgroundColor: "#6F00FF", borderColor: "#6F00FF" }}, {a + 0.4 + q * buoc:.3f}); '
                             f'pop("{sel} .v:nth-child({q + 1}) svg", {a + 0.4 + q * buoc:.3f}, 0.3);' for q in range(len(viec)))
    elif k == "khoa":
        _, d1, d2 = m
        h = f'{SB}{CHIA}<div class="k1">{d1}</div><div class="k2">{d2}</div>{MHOA}'
        js = f'tl.fromTo("{sel} .chia", {{ rotation: -14 }}, {{ rotation: 14, duration: 0.14, yoyo: true, repeat: 3, ease: "sine.inOut", transformOrigin: "50% 50%" }}, {a + 0.4:.3f});'
    return f'<div class="mh {k}" id="mh{j}">{h}</div>', js, sfx

def ben_html(j, m, a, b):   # thẻ bên phải → (html, js, sfx)
    k, sel = m[0], f"#bn{j}"
    js, sfx, kh = f'tl.fromTo("{sel}", {{ y: {-40 if k == "rong" else 40} }}, {{ y: 0, duration: 0.3, ease: "back.out(1.4)" }}, {a:.3f});', "", []
    if k == "noi":
        _, l1, t1, l2, t2 = m
        h = (f'<div class="o1">{logo(l1)}</div><div class="n1">{t1}</div>'
             f'<svg class="mt" viewBox="0 0 60 130"><path d="M30 6 L30 118 M14 100 L30 122 L46 100" /></svg>'
             f'<div class="o2">{logo(l2)}</div><div class="n2">{t2}</div>')
        js = (f'pop("{sel} .o1", {a + 0.15:.3f}); up("{sel} .n1", {a + 0.3:.3f}, 14);\n'
              f'      tl.fromTo("{sel} .mt path", {{ strokeDasharray: 200, strokeDashoffset: 200 }}, {{ strokeDashoffset: 0, duration: 0.4, ease: "power2.out" }}, {a + 0.45:.3f});\n'
              f'      pop("{sel} .o2", {a + 0.8:.3f}); up("{sel} .n2", {a + 0.95:.3f}, 14);')
        cls = "ben noi"
    elif k == "web":
        _, src, url, kh = m
        h = (f'<div class="bar">{DOTS}<span class="url">{url}</span></div>'
             f'<div class="khung"><img class="anh" src="{src}" />{khoanh(kh)}</div><div class="nguon">Ảnh chụp {url.split("/")[0]} · {NGAY_CHUP}</div>')
        cls = "ben the web"
    elif k in ("anh", "rong"):
        _, src, nhan, kh, *so = m
        anh = f'<img src="{src}" />{khoanh(kh)}'
        h = f'<div class="khung">{f"<div class=pan>{anh}</div>" if k == "rong" else anh}</div><div class="cap2">{nhan}</div>'
        cls = f"ben the {k}"
        if k == "rong":   # ảnh rộng phóng 1,5 lần rồi lia từ trái (tên) sang phải (số); điện thoại thu về góc, chỗ trống hiện số to
            h, cls = f'<div class="the rong-the">{h}</div><div class="so-rong"><b>{so[0]}</b><span>{so[1]}</span></div>', "ben rong"
            js += (f'\n      tl.fromTo("{sel} .pan", {{ x: 0 }}, {{ x: -473, duration: 2.6, ease: "sine.inOut" }}, {a + 0.6:.3f});'
                   f'\n      tl.to("#dt", {{ scale: 0.56, duration: 0.35, ease: "power2.inOut", transformOrigin: "0% 100%" }}, {a - 0.12:.3f});'
                   f'\n      tl.to("#dt", {{ scale: 1, duration: 0.35, ease: "power2.inOut" }}, {b - 0.05:.3f});'
                   f'\n      pop("{sel} .so-rong b", {a + 0.5:.3f}, 0.6); up("{sel} .so-rong span", {a + 0.7:.3f}, 14);')
            sfx = f'<audio id="ping{j}" class="clip" src="assets/sfx/ping.mp3" data-start="{a + 0.7:.3f}" data-duration="0.8" data-track-index="{150 + j}" data-volume="0.2"></audio>'
    elif k == "logo":
        _, tde, ds, ghi = m
        h = f'<div class="tde2">{tde}</div>' + "".join(f'<div class="o3">{logo(f)}<span>{t}</span></div>' for f, t in ds) + f'<div class="ghi2">{ghi}</div>'
        js += f'\n      document.querySelectorAll("{sel} .o3").forEach((e, k) => pop(e, {a + 0.2:.3f} + k * 0.09, 0.5));'
        cls = "ben the logo"
    elif k == "ma":
        _, ten, dong, nhan = m
        h = (f'<div class="bar">{DOTS}<span class="url">{ten}</span></div>'
             + "".join(f'<div class="ml{" cm" if x.startswith("#") else ""}">{x}</div>' for x in dong) + f'<div class="cap2">{nhan}</div>')
        js += f'\n      tl.fromTo("{sel} .ml", {{ opacity: 0, x: -16 }}, {{ opacity: 1, x: 0, duration: 0.18, stagger: 0.12 }}, {a + 0.25:.3f});'
        cls = "ben the ma"
    if kh:
        js += f'\n      tl.fromTo("{sel} .kh", {{ opacity: 0, scale: 1.25 }}, {{ opacity: 1, scale: 1, duration: 0.25, ease: "back.out(2)", stagger: 0.35 }}, {a + 0.7:.3f});'
    return f'<div class="{cls}" id="bn{j}">{h}</div>', js, sfx

def term_html(j, m, a, b):   # một màn terminal: nhãn + dòng gõ dần → (html, js, sfx)
    nhan, dong = m
    sel, t, js = f"#tl{j}", a + 0.25, []
    for q, x in enumerate(dong):
        js.append(f'goChu({json.dumps(sel + f" .td:nth-child({q + 2})")}, {json.dumps(x, ensure_ascii=False)}, {t:.3f});')
        t += len(x) * 0.03 + 0.15
    sfx = (f'<audio id="go{j}" class="clip" src="assets/sfx/typing.mp3" data-start="{a + 0.25:.3f}" data-duration="{min(1.2, t - a - 0.25):.3f}" '
           f'data-track-index="{160 + j}" data-volume="0.22"></audio>')
    return f'<div class="tl" id="tl{j}"><div class="tlbl">{nhan}</div>' + '<div class="td"></div>' * len(dong) + '</div>', "\n      ".join(js), sfx

def anh_may(f, cao=None, rong=None, mau=(332, 732)):
    """Ảnh máy thật + ô màn hình → (style khung, style màn, thẻ ảnh); màn HTML thiết kế ở cỡ `mau` rồi co đều vào ô màn hình."""
    if not f or not (P / f).exists():
        return "", "", ""
    j = json.loads((P / f).with_suffix(".json").read_text())
    k = cao / j["h"] if cao else rong / j["w"]
    x, y, w, h = (v * k for v in j["man"])
    s = w / mau[0]
    return (f' class="that" style="width:{j["w"] * k:.0f}px;height:{j["h"] * k:.0f}px"',
            f' style="left:{x:.1f}px;top:{y:.1f}px;width:{mau[0]}px;height:{h / s:.1f}px;transform:scale({s:.4f});border-radius:{j["bo"] * k / s:.0f}px"',
            f'<img class="vo" src="{f}" />')

def san_html():   # điện thoại + thẻ bên + terminal, mỗi lớp hiện từ đoạn đầu tới hết đoạn cuối của nó
    phan, js, sfx = {}, [], []
    for nhom, ham, ds in (("man", man_html, MAN), ("ben", ben_html, BEN), ("term", term_html, TERM)):
        phan[nhom] = []
        for i0, i1, x in lop(ds):
            a, b = (0.1 if i0 == 0 else DOI[i0]), DOI[i1 + 1]
            h, j, s = ham(i0, x, a, b)
            phan[nhom].append(h); sfx.append(s)
            ma = {"man": "mh", "ben": "bn", "term": "tl"}[nhom]
            vao_lop = "vao" if nhom == "term" else "lop"   # terminal nền tối: mờ ra mờ vào được; màn / thẻ: đè lên nhau
            js.append(f'{vao_lop}("#{ma}{i0}", {a:.3f}, {b:.3f});' + (f"\n      {j}" if j else ""))
    dt, tm = anh_may(MAY.get("dien_thoai"), cao=760), anh_may(MAY.get("laptop"), rong=600, mau=(560, 300))
    html = f'''
      <div id="san">
        <div id="dt"{dt[0]}><div class="dt-man"{dt[1]}>{"".join(phan["man"])}</div>{dt[2] or '<span class="cam"></span>'}</div>
        {"".join(phan["ben"])}
        <div id="tm"{tm[0]}><div class="tm-man"{tm[1]}><div class="tbar">{DOTS}</div><em class="tmh">minh hoạ</em>{"".join(phan["term"])}</div>{tm[2]}</div>
      </div>'''
    return html, "\n      ".join(js), "".join(x for x in sfx if x)

SAN, JS_SAN, SFX_TB = san_html() if TB else ("", "", "")
JS_MO_TB = f"""// ===== mở (thiết bị): chữ to, điện thoại + terminal có từ đầu =====
      vao("#k-mo", 0, IT0[0]);
      up("#k-mo .t1 .a", 0.05, 30); up("#k-mo .t1 .c", 0.3, 20); hl("#k-mo .t1 .hl i", 0.5);
      tl.to("#k-mo .t1", {{ opacity: 0, y: -24, duration: 0.18 }}, DOI[1]);
      tl.set("#k-mo .t2", {{ opacity: 1 }}, DOI[1] + 0.05);
      up("#k-mo .t2 .a", DOI[1] + 0.05, 24); hl("#k-mo .t2 .hl i", DOI[1] + 0.25); pop("#k-mo .t2 .b .lgx", DOI[1] + 0.5, 0.4);
      document.querySelectorAll("#k-mo .t2 .chip").forEach((e, k) => pop(e, DOI[1] + 1.2 + k * 0.2, 0.6));
      // sân khấu: mỗi lớp (màn · thẻ · terminal) bật / tắt theo đoạn lời
      const goChu = (sel, s, t) => {{ const e = document.querySelector(sel); s.split("").forEach((c, i) => tl.set(e, {{ textContent: s.slice(0, i + 1) }}, t + i * 0.03)); }};
      const lop = (sel, a, b) => {{ tl.fromTo(sel, {{ opacity: 0 }}, {{ opacity: 1, duration: 0.2 }}, Math.max(0, a - 0.12)); if (b < CTA0 - 0.01) tl.set(sel, {{ opacity: 0 }}, b + 0.1); }};
      vao("#san", 0, CTA0);
      tl.fromTo("#dt", {{ y: 120, rotation: 4 }}, {{ y: 0, rotation: 0, duration: 0.4, ease: "back.out(1.4)" }}, 0.05);
      tl.fromTo("#tm", {{ y: 60 }}, {{ y: 0, duration: 0.3, ease: "back.out(1.4)" }}, 0.3);
      {JS_SAN}""" if TB else ""
JS_MUC_TB = f"""// ===== {N} điểm (thiết bị): hàng chip trên đầu, tên trong khối tím, tem dán góc điện thoại =====
      tl.set("#vien", {{ opacity: 1 }}, IT0[0]); tl.set("#vien", {{ opacity: 0 }}, CTA0);
      IT0.forEach((a, k) => {{
        const m = "#k-m" + k, b = DOI[3 + 2 * k], z = k < {N - 1} ? IT0[k + 1] : CTA0;
        vao(m, a, z);
        tl.set("#vien i:nth-child(" + (k + 1) + ")", {{ backgroundColor: "#6F00FF", color: "#fff" }}, a);
        if (k) tl.set("#vien i:nth-child(" + k + ")", {{ backgroundColor: "#131628", color: "#fff" }}, a);
        tl.fromTo(m + " .ten .khoi", {{ scaleX: 0 }}, {{ scaleX: 1, duration: 0.28, ease: "power2.out" }}, a + 0.1);
        tl.fromTo(m + " .ten b", {{ opacity: 0, x: -20 }}, {{ opacity: 1, x: 0, duration: 0.2 }}, a + 0.22);
        tl.fromTo(m + " .tem", {{ opacity: 0, scale: 1.8 }}, {{ opacity: 1, scale: 1, duration: 0.2, ease: "back.out(2)" }}, a + 0.5);
        up(m + " .dong", b - 0.05, 14);
      }});
      // kêu gọi: thẻ tin nhắn riêng
      up("#k-cta .tn", CTA0 + 0.5, 30);
      tl.fromTo("#k-cta .tn-d", {{ opacity: 0, x: -20 }}, {{ opacity: 1, x: 0, duration: 0.2, stagger: 0.15 }}, CTA0 + 0.7);""" if TB else ""
CSS_TB = """
      /* ===== kiểu thiet-bi ===== */
      .canh { z-index:2; }
      #k-mo.tb .t1 .a, #k-mo.tb .t2 .a { display:flex; align-items:center; gap:22px; font:800 104px/1.05 'BVP'; }
      #k-mo.tb .t2 .a { font:800 64px/1.1 'BVP'; letter-spacing:-.02em; }
      #k-mo.tb .t1 .c { margin-top:14px; font:700 60px/1.1 'BVP'; letter-spacing:-.02em; }
      #k-mo.tb .t1 .b { margin-top:12px; font-weight:800; line-height:1.1; }
      #k-mo.tb .t2 .b { margin-top:14px; display:flex; align-items:center; gap:26px; font:800 150px/1.02 'BVP'; }
      #k-mo.tb .t2 .c { margin-top:22px; display:flex; gap:16px; }
      .lgx { display:block; width:96px; height:96px; object-fit:contain; }
      #k-mo.tb .t2 .a .lgx { width:64px; height:64px; } #k-mo.tb .t2 .b .lgx { width:140px; height:140px; }
      .chip { padding:8px 20px 10px; border-radius:16px; font:800 36px/1.1 'BVP'; border:5px solid var(--ink); background:var(--paper); box-shadow:5px 5px 0 var(--ink); }
      .chip:first-child { background:var(--brand); color:#fff; }
      .muc.tb .ten { left:84px; top:362px; }
      .muc.tb .dong { left:90px; top:494px; }
      .muc.tb .tem { right:auto; left:120px; top:566px; font-size:28px; transform:rotate(-5deg); }
      #vien { top:286px; }
      #vien i { width:auto; height:auto; padding:7px 18px 9px; border-radius:30px; font:800 26px/1.1 'BVP'; font-style:normal; color:var(--ink); white-space:nowrap; }
      /* điện thoại (vẽ HTML, minh hoạ) */
      #san { position:absolute; left:0; top:0; width:1080px; height:1920px; z-index:1; opacity:0; }
      #dt { position:absolute; left:100px; top:612px; width:360px; height:760px; border-radius:58px; background:var(--ink); box-shadow:14px 14px 0 rgba(19,22,40,.22); }
      #dt .cam { position:absolute; left:172px; top:28px; width:16px; height:16px; border-radius:50%; background:var(--ink); z-index:3; }
      .dt-man { position:absolute; left:14px; top:14px; right:14px; bottom:14px; border-radius:46px; overflow:hidden; background:#F7F7FA; }
      #dt.that, #tm.that { background:none; box-shadow:none; border-radius:0; overflow:visible; filter:drop-shadow(12px 14px 0 rgba(19,22,40,.16)); }
      #dt.that .dt-man, #tm.that .tm-man { right:auto; bottom:auto; transform-origin:0 0; }
      .vo { position:absolute; left:0; top:0; width:100%; height:100%; z-index:3; pointer-events:none; }
      .mh { position:absolute; left:0; top:0; width:100%; height:100%; opacity:0; background:#F7F7FA; overflow:hidden; }
      .sb { position:absolute; left:0; right:0; top:0; height:58px; display:flex; align-items:center; justify-content:space-between; padding:0 32px; font:700 20px/1 'BVP'; color:var(--ink); }
      .sb-r { display:flex; align-items:flex-end; gap:3px; } .sb-r i { display:block; width:5px; border-radius:2px; background:var(--ink); }
      .sb-r i:nth-child(1) { height:8px; } .sb-r i:nth-child(2) { height:12px; } .sb-r i:nth-child(3) { height:16px; }
      .sb-r em { display:block; width:30px; height:15px; margin-left:8px; border:3px solid var(--ink); border-radius:4px; background:linear-gradient(90deg, var(--ink) 70%, transparent 70%); }
      .mhoa { position:absolute; left:50%; bottom:20px; transform:translateX(-50%); padding:4px 14px; border-radius:12px; background:rgba(19,22,40,.82); color:#fff; font:600 18px/1.3 'BVP'; white-space:nowrap; z-index:2; }
      .mhoa.that { background:var(--brand); }
      .nha, .thong-bao { background:linear-gradient(170deg, #E9DDFF 0%, #F7F7FA 62%); }
      .nha .gio { position:absolute; left:0; right:0; top:96px; text-align:center; font:800 84px/1 'BVP'; letter-spacing:-.03em; color:var(--ink); }
      .nha .ngay { position:absolute; left:0; right:0; top:194px; text-align:center; font:600 22px/1 'BVP'; color:var(--muted); }
      .app4 { position:absolute; left:34px; right:34px; top:430px; display:grid; grid-template-columns:repeat(4, 1fr); gap:24px 18px; }
      .app4 i, .dock i { display:block; height:58px; border-radius:18px; background:#D6CCF2; }
      .app4 i:nth-child(3n+1) { background:#BFA9F7; } .app4 i:nth-child(4n+2) { background:#C3C6D2; }
      .app4.mo { top:470px; opacity:.5; }
      .dock { position:absolute; left:30px; right:30px; bottom:70px; display:grid; grid-template-columns:repeat(4, 1fr); gap:18px; padding:12px; border-radius:26px; background:rgba(255,255,255,.75); }
      .dock i { background:#9E8AE0; }
      .ds .tde, .viec .tde, .ct .tde { position:absolute; left:28px; top:70px; font:800 38px/1.1 'BVP'; color:var(--ink); }
      .ds .hang { position:absolute; left:12px; right:12px; top:150px; }
      .ds .h { display:flex; align-items:center; gap:14px; height:74px; padding:0 14px; border-radius:16px; font:600 24px/1.1 'BVP'; color:var(--ink); }
      .ds .h i { display:block; width:34px; height:34px; border-radius:50%; background:#E4DCFA; flex:none; }
      .gon { position:absolute; left:110px; width:120px; height:120px; margin-top:-60px; border-radius:50%; background:rgba(111,0,255,.35); opacity:0; }
      .ct { position:absolute; left:0; top:58px; width:100%; bottom:0; background:#F7F7FA; opacity:0; }
      .ct .tde { top:12px; }
      .ct .so-to { position:absolute; left:0; right:0; top:142px; text-align:center; font:800 112px/1 'BVP'; letter-spacing:-.03em; color:var(--ink); }
      .ct .thanh { position:absolute; left:40px; right:40px; top:284px; height:30px; border-radius:15px; background:#E4DCFA; overflow:hidden; }
      .ct .thanh i { display:block; height:100%; border-radius:15px; background:var(--brand); transform-origin:0 50%; }
      .ct .ct-nho { position:absolute; left:0; right:0; top:340px; text-align:center; font:600 24px/1.2 'BVP'; color:var(--muted); }
      .mh video { position:absolute; left:0; top:0; width:100%; height:100%; object-fit:cover; }
      .thong-bao .gio { position:absolute; left:28px; top:70px; font:800 52px/1 'BVP'; color:var(--ink); }
      .bao { position:absolute; left:14px; right:14px; top:148px; display:flex; gap:12px; align-items:center; padding:14px; border-radius:22px; background:#fff; border:4px solid var(--ink); box-shadow:5px 5px 0 var(--ink); }
      .bao .lgb { display:block; width:52px; height:52px; flex:none; }
      .bao b { display:block; font:800 22px/1.2 'BVP'; color:var(--ink); } .bao span { display:block; font:600 19px/1.25 'BVP'; color:var(--muted); }
      .viec .ds-v { position:absolute; left:16px; right:16px; top:146px; display:flex; flex-direction:column; gap:14px; }
      .viec .v { display:flex; align-items:center; gap:12px; padding:14px 12px; border-radius:18px; background:#fff; border:3px solid var(--border); font:700 22px/1.2 'BVP'; color:var(--ink); }
      .viec .o { display:flex; align-items:center; justify-content:center; width:40px; height:40px; border-radius:50%; border:4px solid var(--border); flex:none; }
      .viec .o svg { width:26px; height:26px; opacity:0; } .viec .o path { fill:none; stroke:#fff; stroke-width:3.5; stroke-linecap:round; stroke-linejoin:round; }
      .khoa .chia { position:absolute; left:91px; top:190px; width:150px; height:150px; }
      .khoa .chia circle, .khoa .chia path { fill:none; stroke:var(--brand); stroke-width:9; stroke-linecap:round; }
      .khoa .k1 { position:absolute; left:0; right:0; top:384px; text-align:center; font:800 36px/1.2 'BVP'; color:var(--ink); }
      .khoa .k2 { position:absolute; left:16px; right:16px; top:444px; text-align:center; font:600 21px/1.3 'JBM'; color:var(--brand); }
      /* thẻ bên phải (ảnh thật) */
      .ben { position:absolute; left:500px; top:612px; width:510px; opacity:0; }
      .ben.noi { height:700px; }
      .ben.noi .o1, .ben.noi .o2 { position:absolute; left:155px; width:200px; height:200px; border:7px solid var(--ink); border-radius:46px; background:var(--paper);
        box-shadow:10px 10px 0 var(--ink); display:flex; align-items:center; justify-content:center; }
      .ben.noi .o1 { top:10px; } .ben.noi .o2 { top:420px; border-color:var(--brand); }
      .ben.noi .n1, .ben.noi .n2 { position:absolute; left:0; width:510px; text-align:center; font:800 32px/1.2 'BVP'; color:var(--ink); }
      .ben.noi .n1 { top:232px; } .ben.noi .n2 { top:642px; }
      .ben.noi .mt { position:absolute; left:225px; top:282px; width:60px; height:130px; }
      .ben.noi .mt path { fill:none; stroke:var(--brand); stroke-width:7; stroke-linecap:round; stroke-linejoin:round; }
      .ben.web { left:500px; top:612px; width:510px; height:760px; }
      .ben.web .anh { width:496px; }
      .ben.anh .khung, .rong-the .khung { position:relative; overflow:hidden; border-radius:22px 22px 0 0; }
      .rong-the .pan { position:relative; width:1419px; }
      .ben.anh .khung img { display:block; width:100%; } .rong-the .pan img { display:block; width:1419px; }
      .kh { position:absolute; border:5px solid var(--brand); border-radius:12px; opacity:0; }
      .cap2 { padding:10px 18px 12px; font:600 21px/1.3 'BVP'; color:var(--muted); }
      .ben.rong { left:0; top:0; width:1080px; height:1400px; }
      .rong-the { position:absolute; left:60px; top:612px; width:960px; }
      .so-rong { position:absolute; left:380px; top:1010px; width:620px; }
      .so-rong b { display:block; font:800 170px/1 'BVP'; letter-spacing:-.04em; color:var(--brand); }
      .so-rong span { display:block; margin-top:12px; font:700 30px/1.3 'BVP'; color:var(--muted); white-space:pre-line; }
      .ben.logo { padding:24px 22px 22px; }
      .tde2 { font:800 32px/1.2 'BVP'; color:var(--ink); margin-bottom:16px; }
      .o3 { display:flex; align-items:center; gap:16px; height:88px; margin-bottom:14px; padding:0 18px; border:5px solid var(--ink); border-radius:24px; background:var(--paper);
        box-shadow:5px 5px 0 var(--ink); font:800 30px/1.1 'BVP'; color:var(--ink); }
      .o3 .lg { width:54px; height:54px; flex:none; }
      .ghi2 { margin-top:6px; font:700 26px/1.3 'BVP'; color:var(--muted); }
      .ben.ma { background:var(--ink); }
      .ben.ma .bar, #tm .tbar { height:56px; display:flex; align-items:center; gap:9px; padding:0 20px; border-bottom:3px solid #2A2E48; }
      .ben.ma .dot, #tm .dot { width:16px; height:16px; border-radius:50%; border:3px solid #C6C8D2; }
      .ben.ma .url { margin-left:10px; font:600 22px/1.2 'JBM'; color:#C6C8D2; }
      .ml { padding:6px 24px; font:600 23px/1.4 'JBM'; color:#fff; } .ml.cm { color:#C6C8D2; }
      .ml:nth-child(3) { color:#C9A7FF; }
      .ben.ma .cap2 { color:#C6C8D2; }
      /* terminal góc trái dưới (minh hoạ) */
      #tm { position:absolute; left:60px; top:1500px; width:560px; height:300px; border-radius:26px; background:var(--ink); box-shadow:12px 12px 0 rgba(19,22,40,.22); overflow:hidden; }
      .tm-man { position:absolute; left:0; top:0; width:100%; height:100%; overflow:hidden; background:var(--ink); }
      #tm.that { left:40px; top:1478px; }
      #tm .tmh { position:absolute; left:24px; bottom:14px; font:600 19px/1 'BVP'; font-style:normal; color:#C6C8D2; }
      .tl { position:absolute; left:0; top:0; width:100%; height:100%; padding-top:70px; opacity:0; }
      .tlbl { position:absolute; left:92px; top:15px; font:700 22px/1.2 'BVP'; color:#fff; }
      .td { padding:4px 24px; min-height:42px; font:600 24px/1.4 'JBM'; color:#fff; white-space:pre-wrap; }
      .td:nth-child(3) { color:#C9A7FF; }
      /* kêu gọi: thẻ tin nhắn riêng */
      .tn { position:absolute; left:90px; top:960px; width:810px; padding:24px 28px 28px; border:7px solid var(--ink); border-radius:34px; background:var(--paper); box-shadow:14px 14px 0 var(--ink); opacity:0; }
      .tn-h { display:flex; align-items:center; gap:16px; font:800 40px/1.2 'BVP'; color:var(--ink); }
      .tn-h .av { width:58px; height:58px; border-radius:50%; background:var(--brand-soft); border:5px solid var(--brand); }
      .tn-h .lgt { display:block; width:64px; height:64px; margin-left:auto; }
      .tn-d { margin-top:16px; padding:12px 20px; border-radius:18px; background:var(--surface); font:700 32px/1.3 'BVP'; color:var(--ink); }
      .tn-h + .tn-d { background:var(--brand); color:#fff; font:600 30px/1.3 'JBM'; }""" if TB else ""

# Khối JS cảnh mở + N mục của hai kiểu danh sách (giữ nguyên từng ký tự); kiểu thiet-bi dùng JS_MO_TB / JS_MUC_TB
JS_MO = JS_MO_TB if TB else f"""// ===== mở: chữ to trước, lưới nhỏ dưới =====
      vao("#k-mo", 0, IT0[0]);
      up("#k-mo .t1 .a", 0.05, 30); up("#k-mo .t1 .b", 0.3, 30); hl("#k-mo .t1 .hl i", 0.45);
      document.querySelectorAll("#k-mo .app").forEach((e, k) => pop(e, 0.55 + k * 0.06, 0.7));
      document.querySelectorAll("#k-mo .gia").forEach((e, k) => pop(e, 1.0 + k * 0.07, 0));
      tl.to("#k-mo .t1", {{ opacity: 0, y: -24, duration: 0.18 }}, DOI[1]);
      tl.set("#k-mo .t2", {{ opacity: 1 }}, DOI[1] + 0.05);
      pop("#k-mo .t2 .r1", DOI[1] + 0.05, 1.5); hl("#k-mo .t2 .so9 i", DOI[1] + 0.05);
      up("#k-mo .t2 .r2", DOI[1] + 0.3, 30); up("#k-mo .t2 .r3", DOI[1] + 1.4, 20); hl("#k-mo .t2 .r3 .hl i", DOI[1] + 1.5);
      tl.to("#k-mo .luoi", {{ y: 70, scale: 0.78, duration: 0.3, ease: "power2.inOut" }}, DOI[1] + 0.1);
      document.querySelectorAll("#k-mo .x").forEach((e, k) => pop(e, DOI[1] + 0.9 + k * 0.1, 1.6));{JS_MO_CC}"""
JS_MUC = JS_MUC_TB if TB else f"""// ===== 9 mục =====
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
      }});"""

html = f"""<!doctype html>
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
      .sc .m, .sc .e {{ opacity:0; }}{CSS_CC}{CSS_TB}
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
      {canh_cta()}{SAN}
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
      <audio id="ty" class="clip" src="assets/sfx/typing.mp3" data-start="{CTA0+0.1:.3f}" data-duration="0.6" data-track-index="95" data-volume="0.3"></audio>{SFX_TB}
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
      {JS_MO}
      // ===== chấm tím =====
      const G = {{ grid: [22, 12], from: "end", amount: 0.3 }};
      [IT0[0], CTA0].forEach(t => {{
        tl.fromTo("#cham i", {{ scale: 0 }}, {{ scale: 1.45, duration: 0.2, ease: "power1.out", stagger: G, immediateRender: false }}, t - 0.42);
        tl.to("#cham i", {{ scale: 0, duration: 0.2, ease: "power1.in", stagger: G }}, t + 0.08);
      }});
      {JS_MUC}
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

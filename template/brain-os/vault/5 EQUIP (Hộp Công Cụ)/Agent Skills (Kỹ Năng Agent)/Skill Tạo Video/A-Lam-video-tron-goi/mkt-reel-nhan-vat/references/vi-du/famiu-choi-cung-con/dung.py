"""KHUÔN — Reel danh sách N mục có nhân vật Tony Hoang dẫn (skill mkt-reel-nhan-vat).
Giọng + Rhubarb + bộ nhân vật → nhép môi theo âm, chớp mắt, tư thế theo câu, nét cảm xúc + cảnh mở · N mục · kêu gọi → index.html.

Chép vào <project>/build/dung.py, chỉ sửa khối NỘI DUNG bên dưới, rồi:
    uv run -q --with numpy python3 build/dung.py            # ghi <project>/index.html
    uv run -q --with numpy python3 build/dung.py /tmp/x.html # ghi ra chỗ khác (để so)
Không sửa tay index.html. Bố cục và hiệu ứng: references/khung-danh-sach.md.
Lần đầu dùng: video "9 repo GitHub thay phần mềm trả phí" v2 (29/10/2026).
Kiểu "buoc" (N bước trên một TV): video "Dọn màn hình TV Android bằng Claude Code — 3 bước" (30/10/2026).
"""
import json, math, re, wave
from pathlib import Path

P = Path(__file__).resolve().parents[1]
VAO, DUOI = 0.30, 1.00
KH, NX = 1.1676 * 0.88, 860         # nhân vật đứng đè góc phải dưới khung trình duyệt (như video mẫu)

# ===== NỘI DUNG — sửa phần này cho mỗi video =====
# Kiểu "ke-chuyen" + 5 khung mới (thêm 30/10/2026, video "Famiu — chơi cùng con thay vì giành điện thoại"):
#   dt (điện thoại hiện ảnh app thật, mỗi câu một màn: man · soi = vùng phóng to bên phải (% màn) · cham = chạm (% màn) · ghi = nhãn dưới thẻ phóng)
#   doi (hàng 1–4 thẻ: ảnh + chữ; viec lat:i:j · nhan:i · gach:i · dem:i:N · rung) · gio (thanh 8 ô giờ: gio-dem · gio-hoi · gio-2 · gio-6)
#   tin (thẻ tin nhắn nhóm) · hinh (ảnh cắt + ô che "?" + khung tím: hinh · che · mo). Nhiều việc một câu: "lat:0+gach:0".
KIEU = "ke-chuyen"
NGAY_CHUP = "28/10/2026"   # ngày chụp ảnh app (bộ ảnh cửa hàng, tài khoản demo)
NGUOI = {}
CONG = "App Famiu · Tony tự làm"
CONG_LOGO = "famiu.png"
MAN = {k: f"assets/app/{f}.jpg" for k, f in dict(hom_nay="01-hom-nay", duyet="02-duyet", phan_thuong="03-con-phan-thuong", uoc_mo="04-uoc-mo-con",
       thanh_tich="05-thanh-tich", bao_cao="06-bao-cao", an_mung="07-an-mung", chao="08-chao").items()}
MAN_TL = 2124 / 976   # cao / rộng của ảnh màn hình đã cắt
MAN_NHAN = "Ảnh chụp app thật · dữ liệu demo"
A = "assets/app/"
CANH = dict(
    mo=dict(loai="doi", the=[(A + "icon-gamepad.webp", "Mê game", ""), (A + "icon-books.webp", "Lười đọc sách", ""), (A + "icon-bell.webp", "Nhắc mãi|không nghe", "")]),
    gianh=dict(loai="doi", the=[(A + "icon-lock.webp", "Giành điện thoại", "tịch thu · khoá máy")]),
    dtA=dict(loai="dt"),
    gioA=dict(loai="gio", dn="<b>vibe coding</b> = trò chuyện để AI viết phần mềm"),
    nha=dict(loai="doi", the=[(A + "icon-home.webp", "Nhà Tony", ""), (A + "icon-homework.webp", "Quên mang|bài tập về", ""), (A + "icon-gamepad.webp", "Chơi game|quá giờ", "")]),
    nhac=dict(loai="doi", the=[(A + "icon-bell.webp", "Nhắc lần", "")], dem=True),
    nhon=dict(loai="doi", the=[(A + "icon-bell.webp", "Nhắc nhiều", "→ con nhờn"), (A + "mood-buc_minh.webp", "Mắng nhiều", "→ con giấu")]),
    vong=dict(loai="doi", mui=True, the=[(A + "icon-clipboard.webp", "Nhiệm vụ", ""), (A + "icon-check.webp", "Bố mẹ|xác nhận", ""),
                                         (A + "icon-star.webp", "Cộng XP", ""), (A + "icon-gift.webp", "Đổi|thưởng", "")]),
    dtB=dict(loai="dt"),
    game=dict(loai="doi", the=[(A + "icon-gamepad.webp", "Game", "con mê"), (A + "icon-lock.webp", "Chặn?", "")]),
    dtC=dict(loai="dt"),
    lam=dict(loai="doi", mui=True, the=[(A + "icon-gamepad.webp", "Người|chơi game", ""), (A + "skill-lap_trinh.webp", "Người|làm game", "")]),
    bm=dict(loai="doi", the=[(A + "icon-family.webp", "Bố mẹ", "cũng có phần")]),
    tin=dict(loai="tin", ten="Nhóm phụ huynh dùng thử", tin=["Kết hợp app với việc bố mẹ chơi và học cùng con.", "Nhưng bố mẹ `lười`."],
             ghi="Tóm lược góp ý trong tài liệu sản phẩm Famiu · đã ẩn tên"),
    hinh=dict(loai="hinh", anh=A + "bo-me-cung-co-viec.png", rong=720, cao=255, nhan="Ảnh chụp app Famiu (iPad)",
              che=[(57, 62, 64.5, 75), (19.5, 75, 53.5, 88)]),
    canha=dict(loai="doi", mui=True, the=[(A + "icon-bell.webp", "Con nhắc|bố mẹ", ""), (A + "icon-family.webp", "Cả nhà|cùng tốt lên", "")]),
    khen=dict(loai="doi", the=[(A + "icon-heart.webp", "Lời khen bất ngờ", "việc tốt ngoài danh sách")]),
    dtD=dict(loai="dt"),
    meo=dict(loai="doi", the=[(A + "icon-alarm.webp", "Báo trước 5 phút", "để con kịp lưu game|và dừng đúng giờ")], ghi="Gợi ý đồng hành trong app Famiu"),
    gioB=dict(loai="gio", tk=["assets/app/tk1.jpg", "assets/app/tk2.jpg", "assets/app/tk3.jpg", "assets/app/tk4.jpg", "assets/app/tk5.jpg"],
              tk_nhan="Bộ thiết kế + tài liệu · 27/10/2026"),
    vai=dict(loai="doi", the=[(A + "icon-ai.webp", "AI", "viết code"), (A + "icon-heart.webp", "Tony", "hiểu con cần gì")]),
    cho=dict(loai="doi", the=[(A + "icon-family.webp", "Cho con", ""), (A + "icon-chart.webp", "Cho công ty", "")]),
    dtE=dict(loai="dt"),
)
DS = ["Nhiệm vụ", "Bố mẹ xác nhận", "Cộng XP · lên cấp", "Đổi thưởng"]
CHUYEN = [
    # ---- mở: hook 3 bước + vùng khoá
    dict(hien="Con anh chị mê game, | lười đọc sách, | `nhắc mãi không nghe`?", tu=("buon", "buon"), tieu="Mê game, lười đọc,|`nhắc mãi không nghe`?",
         canh="mo", viec="lat:0:1:2"),
    dict(hien="Nhưng `khoan`.", tu=("soc", "soc"), tieu="Nhưng `khoan`.", canh="mo", viec="rung"),
    dict(hien="Đừng `giành điện thoại` | với con.", tu=("gio-ngon", None), tieu="Đừng `giành điện thoại`|với con", canh="gianh", viec="lat:0+gach:0"),
    dict(hien="Hãy biến việc tốt | thành `trò chơi`, | và bố mẹ | `chơi cùng con`.", tu=("cam-dien-thoai", "lap-lanh"), tieu="Biến việc tốt|thành `trò chơi`",
         canh="dtA", viec="man", man="hom_nay", soi=(4, 8.4, 95.9, 21.2)),
    dict(hien="Tony đã làm hẳn | một app như vậy | cho con trai mình. | Tên là `Famiu`.", tu=("gioi-thieu", None), tieu="Tony tự làm|app `Famiu`",
         canh="dtA", viec="man", man="chao", soi=(8, 7, 92, 28)),
    dict(hien="Tony không thuê | lập trình viên. | Tony làm trong khoảng | `8 tiếng`, bằng `vibe coding`, | tức là trò chuyện | để AI viết phần mềm.",
         tu=("like", None), tieu="`8 tiếng`,|bằng vibe coding", canh="gioA", viec="gio-dem"),
    dict(hien="Cuối video, | Tony kể 8 tiếng đó | `chia ra sao`.", tu=("nhun-vai", "hoi"), tieu="8 tiếng|chia `ra sao`?", canh="gioA", viec="gio-hoi"),
    # ---- chương 1: nhà Tony
    dict(hien="Chuyện bắt đầu | ngay trong `nhà Tony`.", tu=("gioi-thieu", None), tieu="Chuyện trong|`nhà Tony`", canh="nha", viec="lat:0",
         chuong=("CHUYỆN NHÀ TONY", "Nhà"), cham=True),
    dict(hien="Con trai Tony hay quên | mang bài tập về, | chơi game `quá giờ`.", tu=("buon", "buon"), tieu="Quên bài tập,|`game quá giờ`", canh="nha", viec="lat:1:2"),
    dict(hien="Bố mẹ `nhắc đi nhắc lại`.", tu=("nhun-vai", "buon"), tieu="Nhắc `đi nhắc lại`", canh="nhac", viec="lat:0+dem:0:5"),
    dict(hien="Nhắc nhiều thì con `nhờn`. | Mắng nhiều thì con `giấu`.", tu=("buon", "buon"), tieu="Con `nhờn`,|con `giấu`", canh="nhon", viec="lat:0:1"),
    # ---- chương 2: luật của game
    dict(hien="Vì vậy, Famiu mượn đúng | `luật` mà game dùng | để giữ chân con.", tu=("chi-len", "lap-lanh"), tieu="Mượn `luật của game`", canh="vong",
         viec="lat:0:1:2:3", chuong=("LUẬT CỦA GAME", "Luật"), cham=True),
    dict(hien="Mỗi ngày, con có | vài `nhiệm vụ nhỏ`: | làm bài tập, | đọc sách 20 phút, | dừng chơi game đúng giờ.", tu=("chi-xuong", None),
         tieu="Nhiệm vụ nhỏ|`mỗi ngày`", canh="dtB", viec="man", man="hom_nay", soi=(4, 52.1, 95.9, 78.4), ds=0),
    dict(hien="Làm xong, con bấm báo. | Bố mẹ xác nhận | chỉ `một chạm`.", tu=("like", None), tieu="Bố mẹ xác nhận|`một chạm`", canh="dtB", viec="man",
         man="duyet", soi=(8.1, 38.4, 91.8, 62.1), cham=(49.9, 58.7), ds=1),
    dict(hien="Bố mẹ bấm rồi, | con mới được cộng `XP`, | tức là điểm kinh nghiệm, | y như trong game.", tu=("an-mung", "lap-lanh"),
         tieu="Cộng `XP`|như trong game", canh="dtB", viec="man", man="an_mung", soi=(5.1, 57.7, 94.7, 78.6), ghi="XP = điểm kinh nghiệm"),
    dict(hien="Cày đủ XP thì lên cấp, | nhận huy hiệu: | `Chăm học`, `Đúng giờ`, | `Trung thực`.", tu=("gioi-thieu", None), tieu="Lên cấp,|nhận `huy hiệu`",
         canh="dtB", viec="man", man="thanh_tich", soi=(4, 74.7, 95.9, 98), ds=2),
    dict(hien="Rồi đổi phần thưởng | `cả nhà cùng đặt`: | một ly sinh tố, | một buổi đi ăn kem.", tu=("an-mung", "lap-lanh"), tieu="Đổi `phần thưởng`|cả nhà cùng đặt",
         canh="dtB", viec="man", man="phan_thuong", soi=(4, 52.6, 95.9, 84), ds=3),
    dict(hien="Con không đua | với anh chị em. | Con đua với | `chính mình hôm qua`.", tu=("like", None), tieu="Đua với|`chính mình hôm qua`", canh="dtB",
         viec="man", man="bao_cao", soi=(4, 42.7, 48.2, 57.7)),
    # ---- chương 3: còn game?
    dict(hien="Anh chị đoán xem: | app có `chặn game` không?", tu=("nhun-vai", "hoi"), tieu="App có|`chặn game` không?", canh="game", viec="lat:0:1",
         chuong=("CÒN GAME THÌ SAO?", "Game"), cham=True),
    dict(hien="`Không`.", tu=("like", None), tieu="`Không.`", canh="game", viec="gach:1+nhan:0"),
    dict(hien="Con mê game, | thì Famiu biến game | thành `ước mơ`: | tự làm một trò chơi điện tử.", tu=("dien-thoai-wow", "lap-lanh"), tieu="Biến game|thành `ước mơ`",
         canh="dtC", viec="man", man="uoc_mo", soi=(4, 8.4, 95.9, 34.7)),
    dict(hien="Ước mơ chia thành | `từng chặng nhỏ`. | Học cách di chuyển nhân vật, | cộng 20 XP. | Bố mẹ xác nhận từng bước.", tu=("chi-xuong", None),
         tieu="Từng `chặng nhỏ`", canh="dtC", viec="man", man="duyet", soi=(4, 34.4, 95.9, 55.6)),
    dict(hien="Từ người chơi game, | con thành | `người làm game`.", tu=("an-mung", "lap-lanh"), tieu="Chơi game →|`làm game`", canh="lam", viec="lat:0:1+nhan:1"),
    # ---- chương 4: bố mẹ cũng có nhiệm vụ
    dict(hien="Nhưng phần Tony thích nhất | lại `không dành cho con`.", tu=("gio-ngon", None), tieu="Phần Tony thích nhất|`không dành cho con`", canh="bm",
         viec="lat:0", chuong=("BỐ MẸ CŨNG CHƠI", "Bố mẹ"), cham=True),
    dict(hien="Trong nhóm phụ huynh dùng thử, | có người nói thẳng: | bố mẹ `lười`.", tu=("nhun-vai", None), tieu="“Bố mẹ `lười`”", canh="tin", viec="tin"),
    dict(hien="Vì vậy, bố mẹ cũng có | `nhiệm vụ`: | mỗi tuần vài buổi đọc sách, | chơi cùng con.", tu=("gioi-thieu", None), tieu="Bố mẹ cũng có|`nhiệm vụ`",
         canh="hinh", viec="hinh"),
    dict(hien="Anh chị đoán | ai là người `xác nhận`?", tu=("nhun-vai", "hoi"), tieu="Ai `xác nhận`?", canh="hinh", viec="che"),
    dict(hien="`Chính là con`.", tu=("soc", "soc"), tieu="`Chính là con`", canh="hinh", viec="mo"),
    dict(hien="Con nhắc bố mẹ. | Cả nhà `cùng tốt lên`, | không chỉ con | bị theo dõi.", tu=("an-mung", "lap-lanh"), tieu="Cả nhà|`cùng tốt lên`", canh="canha",
         viec="lat:0:1+nhan:1"),
    dict(hien="Thấy con tự làm | một việc tốt ngoài danh sách? | Bố mẹ gửi một | `lời khen bất ngờ`.", tu=("like", None), tieu="Lời khen|`bất ngờ`", canh="khen",
         viec="lat:0+nhan:0"),
    dict(hien="Cuối tuần, | bố mẹ mở `báo cáo`: | con tiến bộ ở đâu, | cần giúp chỗ nào.", tu=("chi-xuong", None), tieu="Báo cáo|`cuối tuần`", canh="dtD",
         viec="man", man="bao_cao", soi=(4, 42.7, 95.9, 76)),
    dict(hien="App còn gợi ý | cách đồng hành. | Ví dụ: đặt đồng hồ | `báo trước 5 phút`, | để con kịp lưu game | và dừng đúng giờ.", tu=("gio-ngon", None),
         tieu="Báo trước|`5 phút`", canh="meo", viec="lat:0+nhan:0"),
    # ---- chương 5: 8 tiếng
    dict(hien="Giờ tới `8 tiếng` | Tony hứa đầu video.", tu=("chi-len", "hoi"), tieu="`8 tiếng`|chia ra sao?", canh="gioB", viec="gio-hoi",
         chuong=("8 TIẾNG", "8h"), cham=True),
    dict(hien="Khoảng `2 tiếng`, | Tony ngồi bàn ý tưởng với AI, | rồi duyệt từng phần nó làm.", tu=("gioi-thieu", None), tieu="`2 tiếng`:|bàn ý tưởng, duyệt",
         canh="gioB", viec="gio-2"),
    dict(hien="`6 tiếng` còn lại? | Tony chỉ ngồi | `chờ AI viết`.", tu=("nhun-vai", None), tieu="`6 tiếng`:|chờ AI viết", canh="gioB", viec="gio-6"),
    dict(hien="AI lo phần viết code. | Tony lo phần khó nhất: | `hiểu con mình cần gì`.", tu=("like", None), tieu="Tony lo|`hiểu con cần gì`", canh="vai",
         viec="lat:0:1+nhan:1"),
    dict(hien="Anh chị không cần | biết lập trình. | Chỉ cần biết rõ | mình muốn giải chuyện gì, | cho con, hay `cho công ty`.", tu=("gioi-thieu", None),
         tieu="Không cần|`biết lập trình`", canh="cho", viec="lat:0:1"),
    # ---- kết
    dict(hien="Đừng giành điện thoại với con. | Hãy `chơi cùng con`.", tu=("an-mung", "lap-lanh"), tieu="Đừng giành điện thoại.|`Chơi cùng con`.", canh="dtE",
         viec="man", man="chao", soi=(4, 54.6, 95.9, 82)),
    dict(hien="Anh chị muốn tự làm | `một app như vậy`?", tu=("cam-dien-thoai", "hoi"), tieu="Tự làm|`một app như vậy`?", canh="dtE", viec="man", man="chao"),
]
# Lời kêu gọi: chữ khoá bình luận · câu gửi (+ khối tím) · tin nhắn riêng gửi gì · luu=None: không có câu cuối "lưu lại" (chữ khoá giữ tới hết)
CTA = dict(tu="APP", gui="Tony gửi anh chị ", gui_hl="quy trình học vibe coding", luu=None, dm=["Quy trình học vibe coding"])
HIEN_CTA = ["Bình luận `APP`, | Tony gửi anh chị | quy trình học | `vibe coding`."]
TU_CTA = [("dien-thoai-like", "lap-lanh")]
MAU = {}
CSS_THEM = """
      #ds { top:640px; }
      #kv i { padding:7px 13px; font-size:21px; }   /* 5 chương: thanh ngắn lại, không chui dưới nhân vật */
      .dt .nh { font-size:21px; }
      .gui9 { top:850px; } .the.dm { top:1010px; }"""
# ===== NỘI DUNG (hết) — phần dưới đây là khuôn, thường không sửa =====

if KIEU == "ke-chuyen":   # kể chuyện: không có danh sách mục — câu lấy từ CHUYEN (khối kiểu ke-chuyen ở cuối khuôn)
    ITEMS, MO_TA, B_TU, MO_DAU = [], [], [], {}
    HIEN_MO, TU_MO = [c["hien"] for c in CHUYEN], [c["tu"] for c in CHUYEN]
N = len(ITEMS)
tuy = lambda ten, mac: globals().get(ten, mac)   # biến tuỳ chọn trong khối NỘI DUNG (kiểu buoc)
TV, CHOT, HIEN_CHOT, TU_CHOT = tuy("TV", {}), tuy("CHOT", []), tuy("HIEN_CHOT", []), tuy("TU_CHOT", [])
A_TU = tuy("A_TU", [("chi-len", None)] * N)   # tư thế câu tên mục (mặc định chỉ lên)
NC = len(HIEN_CHOT)   # câu chốt giữa mục cuối và CTA (kiểu buoc)
assert len(MO_TA) == len(B_TU) == len(A_TU) == N and len(TU_CHOT) == len(CHOT) == NC
HIEN = HIEN_MO[:]
for k, it in enumerate(ITEMS):
    HIEN += [it.get("goi") or f"{'Và s' if k == N - 1 else 'S'}ố {k + 1}: `{it['ten']}`.", MO_TA[k]]
HIEN += HIEN_CHOT + HIEN_CTA
TU = TU_MO[:]
for k in range(N):
    TU += [A_TU[k], B_TU[k]]
TU += TU_CHOT + TU_CTA

# ---------- Mốc ----------
def giay(s):
    h, m, sec = s.replace(",", ".").split(":"); return int(h) * 3600 + int(m) * 60 + float(sec)
CAU = [(giay(a) + VAO, giay(b) + VAO) for a, b in re.findall(r"(\S+) --> (\S+)", (P / "assets/audio/voice.srt").read_text())]
assert len(CAU) == len(HIEN) == len(TU) == len(HIEN_MO) + len(HIEN_CTA) + 2 * N + NC, (len(CAU), len(HIEN), len(TU), len(HIEN_MO) + len(HIEN_CTA) + 2 * N + NC)
w = wave.open(str(P / "assets/audio/voice.wav")); dai = w.getnframes() / w.getframerate()
TONG = round(CAU[-1][1] + DUOI, 2)
DOI = [0] + [round(a - 0.12, 3) for a, _ in CAU[1:]]
IT0 = [DOI[2 + 2 * k] for k in range(N)]
HET = DOI[len(HIEN_MO) + 2 * N]          # hết các mục = đầu câu chốt (không có chốt thì = CTA0)
CTA0 = DOI[len(HIEN_MO) + 2 * N + NC]
T_DAU = [DOI[3 + 2 * k] + 0.9 for k in range(N)]   # tiếng "bụp" lúc chốt mục (kiểu buoc: lúc đóng tem — js_buoc ghi đè)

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
BUOC = KIEU == "buoc"
LOI = MO_DAU.get("loi", [])
assert KIEU in ("thay-the", "cong-cu", "thiet-bi", "ke-chuyen", "buoc") and (not CC or len(LOI) == 6), "KIEU sai hoặc cong-cu thiếu MO_DAU['loi'] (6 nhãn)"
assert not TB or len(MAN) == len(BEN) == len(TERM) == 2 + 2 * N, "thiet-bi: MAN, BEN, TERM phải có đúng 2 + 2N phần tử"

def canh_mo():
    M = MO_DAU
    if TB:
        return canh_mo_tb()
    if BUOC:
        return canh_mo_buoc()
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
    if BUOC:   # kiểu buoc: chữ từng bước nằm trên sân khấu chung (SAN)
        return ""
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
    elif BUOC:   # kiểu buoc: danh sách tài nguyên gửi kèm (CTA["tai"]) thay cho lưới logo
        cuoi = '<div class="mini9">' + "".join(f'<div class="mini tai-o" style="top:{k*92}px"><b>✓</b>{x}</div>' for k, x in enumerate(CTA["tai"])) + '</div>'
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
VIEN_W = min(58, int((900 - 12 * (N - 1)) / max(N, 1)))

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

# ---------- Kiểu buoc: N bước làm trên một TV (thêm 29/10/2026, "Dọn màn hình TV Android bằng Claude Code — 3 bước") ----------
# Màn hình TV là MINH HOẠ vẽ bằng khối (không chép hình video mẫu); ảnh thật = ảnh chụp trang (assets/web/<tệp>) trong thẻ trích + laptop.
def canh_mo_buoc():
    M = MO_DAU
    tich = "".join(f'<div><b>✓</b>{x}</div>' for x in TV.get("tich", []))
    xau = "".join(f'<div><b>✕</b>{x}</div>' for x in TV.get("xau", []))
    return (f'<div class="canh" id="k-mo">'
            f'<div class="t1"><div class="a">{M["t1a"]}</div><div class="b"><span class="hl"><i></i><b>{M["t1b"]}</b></span></div></div>'
            f'<div class="t2"><div class="r1"><span class="hl so9"><i></i><b>{M["so"]}</b></span><span>{M["r1"]}</span>{logo(M["logo"], "gh")}</div>'
            f'<div class="r2">{M["r2"]}</div></div><div class="tich xau">{xau}</div><div class="tich tot">{tich}</div></div>')

def anh_tv(id_, cls, ten, phu):   # ảnh minh hoạ trông thật (Codex vẽ, không chữ) + chữ đè bằng HTML (Codex hay viết sai chữ)
    return f'<div class="mh {cls} anh" id="{id_}"><img class="nen" src="assets/{ten}" />{phu}</div>'

def hom_roi():   # màn hình chính "trước": ô tài trợ, nhiều hàng (minh hoạ)
    if TV.get("anh_truoc"):
        return anh_tv("mh-truoc", "roi", TV["anh_truoc"], TV.get("phu_truoc", ""))
    o5 = "".join(f'<i class="o5" style="left:{34 + j*176}px;background:{c}">{"<b>Ad</b>" if j in (1, 3) else ""}</i>'
                 for j, c in enumerate(["#46507A", "#7A4660", "#2F6B6B", "#6B5A3A", "#55407A"]))
    ap = "".join(f'<i class="ap" style="left:{34 + j*88}px;background:{c}"></i>'
                 for j, c in enumerate(["#C9402F", "#D8D8DE", "#2B5FB8", "#7F3FBF", "#2E9E8F", "#3A3D4A", "#B8342C", "#3E7BD6", "#8C2F7A", "#C23B3B"]))
    return ('<div class="mh roi" id="mh-truoc"><div class="hero"><b>Big Movie Night</b><span>Sponsored</span></div>'
            '<div class="top"><i class="av"></i><span class="on">Home</span><span>Movies</span><span>Shows</span><span>Apps</span><em>13:26</em></div>'
            f'{o5}{ap}</div>')

def hom_gon():   # màn hình chính "sau": ảnh nền núi hồ + đồng hồ + dock (minh hoạ)
    if TV.get("anh_sau"):
        return anh_tv("mh-sau", "gon", TV["anh_sau"], TV.get("phu_sau", '<div class="gio"><small>GOOD AFTERNOON</small><b>13:56</b></div>'))
    dock = "".join(f'<i style="background:{c}"></i>' for c in ["#20232F", "#F4F4F6", "#2C6BE0", "#E8E8EC", "#1E88E5"])
    return ('<div class="mh gon" id="mh-sau"><div class="troi"></div><div class="nui n1"></div><div class="nui n2"></div><div class="ho"></div>'
            '<div class="gio"><small>GOOD AFTERNOON</small><b>13:56</b></div><div class="nut3"><span>Inputs</span><span>Wi-Fi</span><span>Settings</span></div>'
            f'<div class="dock">{dock}</div></div>')

def man_menu(k, m):   # menu Cài đặt: dòng chọn · bấm N lần (dem) · công tắc (gat) · thông báo (bao)
    hang = "".join(f'<div class="hg"><i class="ic"></i><span>{x}</span>{"<i class=gat><i></i></i>" if m.get("gat") == j else ""}</div>'
                   for j, x in enumerate(m["muc"]))
    dem = f'<div class="dem" style="top:{124 + 64 * m.get("chon", 0)}px"><b>×1</b></div>' if m.get("bam") else ""
    bao = f'<div class="bao">{m["bao"]}</div>' if m.get("bao") else ""
    mo = f'<img class="nen" src="assets/{TV["anh_truoc"]}" />' if TV.get("anh_truoc") else ""   # menu mở đè lên màn hình chính "trước"
    return (f'<div class="mh menu" id="mh-m{k}"><div class="mo">{mo}</div><div class="pn"><small>{m["duong"]}</small><h4>{m["tieu"]}</h4>'
            f'<div class="ds"><div class="chon"></div>{hang}</div>{dem}</div>{bao}</div>')

def san_buoc():   # sân khấu: hàng chip bước · TV · chữ từng bước / câu chốt · tem · thẻ trích · laptop · Wi-Fi · giấy ghi công · hộp hỗ trợ
    chips = "".join(f'<div class="chip" id="chip{k}"><b class="so">{k+1}</b><b class="xong">✓</b><span>{it["chip"]}</span></div>' for k, it in enumerate(ITEMS))
    man = (hom_roi() + hom_gon() + "".join(man_menu(k, it["man"]) for k, it in enumerate(ITEMS) if it.get("man"))
           + '<div class="mh cho" id="mh-cho"><i class="quay"></i></div>'
           + "".join(f'<div class="hoi" id="hoi{k}"><b>{it["hoi"]}</b><small>The computer’s RSA key fingerprint is:</small><code>•• : •• : •• : •• : ••</code>'
                     '<div class="nut"><span>Cancel</span><span class="ok">Allow</span></div></div>' for k, it in enumerate(ITEMS) if it.get("hoi")))
    co = f'<div class="co truoc">{TV["co_truoc"]}</div><div class="co sau">{TV["co_sau"]}</div>' if TV.get("co_truoc") else ""
    tv = (f'<div class="tv"><div class="vo"><div class="man">{man}</div></div><div class="chan"></div>'
          f'<div class="nhan-tv truoc">TRƯỚC</div><div class="nhan-tv sau">SAU</div>{co}</div>')
    chu = "".join(f'<div class="bchu" id="{id_}"><div class="ten" style="font-size:{co_chu(x["ten"], 92)}px"><span class="khoi"></span><b>{x["ten"]}</b></div>'
                  f'<div class="dong">{x["dong"]}</div></div>' for id_, x in [(f"b{k}", it) for k, it in enumerate(ITEMS)] + [(f"c{j}", c) for j, c in enumerate(CHOT)])
    dau = "".join(f'<div class="dau" id="dau{k}">{it["dau"]}</div>' for k, it in enumerate(ITEMS) if it.get("dau"))
    dau += "".join(f'<div class="dau dai" id="cd{j}">{c["dau"]}</div>' for j, c in enumerate(CHOT) if c.get("dau"))
    the = "".join(f'<div class="trich" id="the{k}"><div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">{it["the"]["url"]}</span></div>'
                  f'<img src="assets/web/{it["the"]["anh"]}" /><div class="ng">Ảnh chụp {it["the"]["url"].split("/")[0]} · {NGAY_CHUP}</div></div>'
                  for k, it in enumerate(ITEMS) if it.get("the"))
    may = next((it["may"] for it in ITEMS if it.get("may")), None)
    laptop = wifi = ""
    if may:
        thoat = lambda x: x.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")   # dòng lệnh có <gói> — không để trình duyệt nuốt thành thẻ
        tls = "".join(f'<div class="tl">{thoat(x)}</div>' for x in may["lenh"])
        trs = "".join(f'<div class="tr">{thoat(x)}</div>' for c in CHOT for x in c.get("ma", []))
        laptop = (f'<div id="may"><div class="vo-may"><div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="url">{may["url"]}</span></div>'
                  f'<div class="mat"><img class="trang" src="assets/web/{may["web"]}" /><div class="term"><div class="dt">{logo("claude-code-color.svg", "lgt")}claude · ~/{may["url"].split("/")[-1]}</div>'
                  f'<img class="pr" src="assets/web/{may["pr"]}" /><div class="tls">{tls}</div><div class="trs">{trs}</div></div></div></div><div class="de-may"></div>'
                  f'<div class="ng">Ảnh chụp {may["url"].split("/")[0]} · {NGAY_CHUP} · terminal: minh hoạ</div></div>')
        wifi = ('<svg id="wifi" viewBox="0 0 200 170"><path class="song" d="M62 64 Q100 34 138 64" /><path class="song" d="M40 44 Q100 -2 160 44" />'
                '<path d="M72 98 L64 72 M128 98 L136 72" /><rect x="36" y="98" width="128" height="46" rx="12" /><circle class="den" cx="70" cy="121" r="6" />'
                '<circle class="den" cx="94" cy="121" r="6" /></svg><div id="wifi-chu">cùng Wi-Fi</div>')
    ghi = "".join(f'<div id="ghi">{it["ghi"]}</div>' for it in ITEMS if it.get("ghi"))
    hop = ""
    for j, c in enumerate(CHOT):   # hộp loại TV: dùng được (logo + ✓) / không dùng được (✕)
        if c.get("hop"):
            ok = "".join('<span class="co-ok">' + logo(f, "lgh") + f'{t}<b>✓</b></span>' for t, f in c["hop"])
            no = "".join(f'<span class="co-no">{t}<b>✕</b></span>' for t in c["khong"])
            hop += f'<div class="hop" id="hop{j}"><div class="h1">{ok}</div><div class="h2">{no}</div><div class="ng">{c.get("nguon", "")}</div></div>'
    return f'<div id="san"><div class="chips">{chips}</div>{tv}{chu}{dau}{the}{laptop}{wifi}{ghi}{hop}<div class="minh">{TV.get("ghi", "Màn hình TV: minh hoạ")}</div></div>'

def js_buoc():
    """JS cảnh mở + các bước + câu chốt; trả (JS_MO, JS_MUC, SFX thêm [(tệp, giây, dài, âm lượng)], giây đóng tem từng bước)."""
    S = round(DOI[1] + TV.get("doi", 0.5) * (IT0[0] - DOI[1]), 3)    # giây TV đổi "trước" → "sau" ở câu mở 2
    sfx, dau = [("chime", S, 1.2, 0.2)], []
    mo = f"""// ===== mở (kiểu buoc): chữ to trên, TV trước → sau =====
      vao("#k-mo", 0, IT0[0]);
      up("#k-mo .t1 .a", 0.05, 30); up("#k-mo .t1 .b", 0.3, 30); hl("#k-mo .t1 .hl i", 0.45);
      tl.set("#san", {{ opacity: 0 }}, CTA0);
      tl.fromTo("#san .tv", {{ y: 50, scale: 0.94 }}, {{ y: 0, scale: 1, duration: 0.32, ease: "back.out(1.6)" }}, 0.08);
      const MH = (cu, moi, t) => {{ if (cu) tl.set("#mh-" + cu, {{ opacity: 0 }}, t); tl.set("#mh-" + moi, {{ opacity: 1 }}, t); }};
      const nay = t => tl.fromTo("#san .vo", {{ scale: 1 }}, {{ scale: 1.025, duration: 0.1, yoyo: true, repeat: 1, immediateRender: false }}, t);
      MH(null, "truoc", 0);
      pop(".nhan-tv.truoc", 0.45, 0.6); pop(".co.truoc", 0.7, 0.6); up("#san .minh", 0.9, 10);
      document.querySelectorAll("#k-mo .xau div").forEach((e, k) => up(e, 0.8 + k * 0.22, 16)); tl.to("#k-mo .xau", {{ opacity: 0, duration: 0.15 }}, DOI[1]);
      tl.to("#k-mo .t1", {{ opacity: 0, y: -24, duration: 0.18 }}, DOI[1]);
      tl.set("#k-mo .t2", {{ opacity: 1 }}, DOI[1] + 0.05);
      pop("#k-mo .t2 .r1", DOI[1] + 0.05, 1.5); hl("#k-mo .t2 .so9 i", DOI[1] + 0.05); up("#k-mo .t2 .r2", DOI[1] + 0.3, 30);
      MH("truoc", "sau", {S}); nay({S}); tl.to(".nhan-tv.truoc, .co.truoc", {{ opacity: 0, duration: 0.12 }}, {S});
      pop(".nhan-tv.sau", {S + 0.1:.3f}, 0.6); pop(".co.sau", {S + 0.3:.3f}, 0.6);
      document.querySelectorAll("#k-mo .tot div").forEach((e, k) => up(e, {S + 0.45:.3f} + k * 0.22, 16));
      tl.to(".nhan-tv.sau, .co.sau", {{ opacity: 0, duration: 0.12 }}, IT0[0]);"""
    L, cu = ['// ===== các bước =====',
             '      document.querySelectorAll("#san .chip").forEach((e, k) => pop(e, IT0[0] + 0.05 + k * 0.08, 0.7));'], "sau"
    def chu(id_, a, b):   # khối tím tên + dòng chi tiết
        L.append(f'      tl.fromTo("#{id_} .ten .khoi", {{ scaleX: 0 }}, {{ scaleX: 1, duration: 0.28, ease: "power2.out" }}, {a + 0.12:.3f});'
                 f' tl.fromTo("#{id_} .ten b", {{ opacity: 0, x: -20 }}, {{ opacity: 1, x: 0, duration: 0.2 }}, {a + 0.24:.3f}); up("#{id_} .dong", {b:.3f}, 14);')
    for k, it in enumerate(ITEMS):
        a, b = IT0[k], DOI[3 + 2 * k]
        z = IT0[k + 1] if k < N - 1 else HET
        D = z - b
        L.append(f'      // ----- bước {k + 1}: {it["chip"]} -----')
        L.append(f'      tl.set("#b{k}", {{ opacity: 1 }}, {a}); tl.set("#b{k}", {{ opacity: 0 }}, {z});')
        chu(f"b{k}", a, b - 0.05)
        L.append(f'      tl.set("#chip{k}", {{ borderColor: "#6F00FF" }}, {a}); tl.set("#chip{k}", {{ backgroundColor: "#6F00FF", color: "#fff" }}, {z});'
                 f' tl.set("#chip{k} .so", {{ opacity: 0 }}, {z}); tl.set("#chip{k} .xong", {{ opacity: 1 }}, {z});')
        if k:
            L.append(f'      tl.fromTo("#chip{k}", {{ scale: 1 }}, {{ scale: 1.08, duration: 0.12, yoyo: true, repeat: 1, immediateRender: false }}, {a});')
        if it.get("the"):   # ảnh trang thật nổi lên lúc gọi tên bước, rút xuống khi bắt đầu làm
            L.append(f'      tl.fromTo("#the{k}", {{ opacity: 0, y: 60, rotation: -5 }}, {{ opacity: 1, y: 0, rotation: -1.5, duration: 0.3, ease: "back.out(1.6)" }}, {a + 0.25:.3f});'
                     f' tl.to("#the{k}", {{ opacity: 0, y: 40, duration: 0.2 }}, {z - 0.2:.3f});')
            sfx.append(("whoosh-short", a + 0.2, 0.6, 0.16))
        m, ts = it.get("man"), None
        if m:
            L.append(f'      MH("{cu}", "m{k}", {a});'); cu = f"m{k}"
            ch = m.get("chon", 0)
            for r in range(1, ch + 1):   # dòng chọn đi dần xuống
                L.append(f'      tl.to("#mh-m{k} .chon", {{ y: {64 * r}, duration: 0.14, ease: "power2.out" }}, {b + D * (0.2 + 0.22 * r / ch):.3f});')
            if m.get("bam"):
                n = m["bam"]; t0 = b + 0.5 * D; dt = 0.26 * D / (n - 1)
                L.append(f'      tl.set("#mh-m{k} .dem", {{ opacity: 1 }}, {t0:.3f});')
                for i in range(n):
                    t = t0 + i * dt
                    L.append(f'      tl.set("#mh-m{k} .dem b", {{ textContent: "×{i + 1}" }}, {t:.3f}); tl.fromTo("#mh-m{k} .chon", {{ scale: 1 }}, {{ scale: 0.97, duration: 0.05, yoyo: true, repeat: 1, immediateRender: false }}, {t:.3f});')
                    sfx.append(("click-soft", t, 0.3, 0.35))
                ts = t0 + 0.3 * D
            if m.get("gat") is not None:
                tg = b + 0.62 * D
                L.append(f'      tl.to("#mh-m{k} .gat", {{ backgroundColor: "#6F00FF", duration: 0.15 }}, {tg:.3f}); tl.to("#mh-m{k} .gat i", {{ x: 24, duration: 0.15, ease: "power2.out" }}, {tg:.3f});')
                sfx.append(("click", tg, 0.3, 0.4)); ts = tg + 0.15
            if m.get("bao"):
                L.append(f'      tl.fromTo("#mh-m{k} .bao", {{ opacity: 0, y: 24 }}, {{ opacity: 1, y: 0, duration: 0.22, ease: "power2.out" }}, {ts - 0.08:.3f});')
        may = it.get("may")
        if may:   # laptop chung Wi-Fi: trang GitHub → terminal Claude Code → dán prompt → TV hỏi cho phép → chờ → màn hình mới
            Da = b - a
            L.append(f'      MH("{cu}", "truoc", {a});'); cu = "truoc"
            L.append(f'      tl.fromTo("#may", {{ opacity: 0, x: -90 }}, {{ opacity: 1, x: 0, duration: 0.32, ease: "back.out(1.4)" }}, {a + 0.25:.3f});'
                     f' pop("#wifi", {a + 0.55:.3f}, 0.5); tl.fromTo("#wifi .song", {{ opacity: 0 }}, {{ opacity: 1, duration: 0.15, stagger: 0.15 }}, {a + 0.75:.3f}); up("#wifi-chu", {a + 0.8:.3f}, 10);')
            if it.get("ghi"):
                L.append(f'      tl.fromTo("#ghi", {{ opacity: 0, scale: 1.3, rotation: 8 }}, {{ opacity: 1, scale: 1, rotation: 2, duration: 0.25, ease: "back.out(2)" }}, {a + 0.45 * Da:.3f});')
            tt = a + 0.78 * Da
            L.append(f'      tl.set("#may .trang", {{ opacity: 0 }}, {tt:.3f}); tl.set("#may .term", {{ opacity: 1 }}, {tt:.3f}); tl.set("#may .url", {{ textContent: "Claude Code · ~/{may["url"].split("/")[-1]}" }}, {tt:.3f});')
            L.append(f'      tl.fromTo("#may .pr", {{ opacity: 0, y: 16 }}, {{ opacity: 1, y: 0, duration: 0.25 }}, {b + 0.05:.3f});')
            sfx.append(("typing", b + 0.05, 0.8, 0.25))
            for i, f in enumerate([0.24, 0.42, 0.6, 0.8][:len(may["lenh"])]):
                L.append(f'      up("#may .tl:nth-child({i + 1})", {b + f * D:.3f}, 10);')
            if it.get("hoi"):
                th = b + 0.2 * D
                L.append(f'      tl.set("#hoi{k}", {{ opacity: 1 }}, {th:.3f}); tl.fromTo("#hoi{k} .ok", {{ scale: 1 }}, {{ scale: 0.9, duration: 0.07, yoyo: true, repeat: 1, immediateRender: false }}, {th + 0.55:.3f}); tl.set("#hoi{k}", {{ opacity: 0 }}, {th + 0.8:.3f});')
                sfx += [("notification", th, 0.8, 0.25), ("click", th + 0.55, 0.3, 0.35)]
            tc, tsau = b + 0.5 * D, b + 0.8 * D
            L.append(f'      MH("{cu}", "cho", {tc:.3f}); tl.fromTo("#mh-cho .quay", {{ rotation: 0 }}, {{ rotation: 720, duration: {tsau - tc:.3f}, ease: "none" }}, {tc:.3f});'
                     f' MH("cho", "sau", {tsau:.3f}); nay({tsau:.3f});'); cu = "sau"
            sfx.append(("chime", tsau, 1.2, 0.22)); ts = tsau + 0.25
        if it.get("dau"):
            ts = ts if ts is not None else b + 0.7 * D
            L.append(f'      tl.fromTo("#dau{k}", {{ opacity: 0, scale: 1.8, rotation: -14 }}, {{ opacity: 1, scale: 1, rotation: -7, duration: 0.18, ease: "power3.in" }}, {ts:.3f});'
                     f' tl.to("#dau{k}", {{ opacity: 0, duration: 0.15 }}, {z + 0.45:.3f});')
        dau.append(round(ts if ts is not None else b + 0.9, 3))
    for j, c in enumerate(CHOT):   # câu chốt an toàn: tem trên TV · dòng lệnh khôi phục trên laptop · hộp TV hỗ trợ / không hỗ trợ
        a = DOI[len(HIEN_MO) + 2 * N + j]; z = DOI[len(HIEN_MO) + 2 * N + j + 1]
        L.append(f'      // ----- chốt {j + 1} -----')
        L.append(f'      tl.set("#c{j}", {{ opacity: 1 }}, {a}); tl.set("#c{j}", {{ opacity: 0 }}, {z});')
        chu(f"c{j}", a, a + 0.5)
        if c.get("dau"):
            L.append(f'      tl.fromTo("#cd{j}", {{ opacity: 0, scale: 1.8, rotation: -12 }}, {{ opacity: 1, scale: 1, rotation: -5, duration: 0.18, ease: "power3.in" }}, {a + 0.6:.3f}); tl.to("#cd{j}", {{ opacity: 0, duration: 0.15 }}, {z:.3f});')
            sfx.append(("impact-bass-2", a + 0.6, 0.6, 0.16))
        if c.get("ma"):
            L.append(f'      tl.to("#may .pr, #may .tls", {{ opacity: 0, duration: 0.15 }}, {a + 0.25:.3f}); tl.set("#may .url", {{ textContent: "Claude Code · tools/restore.sh" }}, {a + 0.25:.3f});')
            for i in range(len(c["ma"])):
                L.append(f'      up("#may .tr:nth-child({i + 1})", {a + 0.45 + i * 0.35:.3f}, 8);')
            sfx.append(("typing", a + 0.45, 0.8, 0.2))
        if c.get("hop"):
            L.append(f'      tl.fromTo("#hop{j}", {{ opacity: 0, scale: 0.9 }}, {{ opacity: 1, scale: 1, duration: 0.25, ease: "back.out(1.6)" }}, {a + 0.2:.3f}); tl.to("#hop{j}", {{ opacity: 0, duration: 0.15 }}, {z - 0.15:.3f});'
                     f' document.querySelectorAll("#hop{j} span").forEach((e, i) => pop(e, {a + 0.4:.3f} + i * 0.25, 0.6));')
            sfx.append(("pop", a + 0.4, 0.4, 0.2))
    return mo, "\n".join(L), sfx, dau

CSS_KIEU_BUOC = """
      /* kiểu buoc: chữ mở nhỏ hơn (TV nằm dưới), danh sách ✓ dưới trái */
      #vien, .doo path { display:none; }   /* dấu x trang trí của khuôn rơi vào chỗ giấy ghi công */
      #k-mo .t1 .a { font-size:104px; } #k-mo .t1 .b { margin-top:10px; font-size:96px; }
      #k-mo .t2 .r1 { gap:24px; font-size:150px; } #k-mo .t2 .gh { width:132px; height:132px; } #k-mo .t2 .r2 { margin-top:4px; font-size:84px; }
      #k-mo .tich { position:absolute; left:60px; top:1500px; }
      #k-mo .tich div, .chip, .co-ok, .co-no { display:flex; align-items:center; white-space:nowrap; }
      #k-mo .tich div { width:max-content; margin-bottom:14px; gap:14px; padding:8px 24px 8px 10px; border:5px solid var(--ink); border-radius:34px; background:var(--paper); font:700 32px/1.1 'BVP'; box-shadow:5px 5px 0 var(--ink); opacity:0; }
      #k-mo .tich b, .chip b, .co-ok b, #k-cta .tai-o b { flex:none; border-radius:50%; background:var(--brand); color:#fff; text-align:center; font-weight:800; }
      #k-mo .xau b { background:var(--error); }
      #k-mo .tich b { width:42px; height:42px; font-size:26px; line-height:42px; }
      /* sân khấu: hàng chip bước + TV */
      #san { position:absolute; left:0; top:0; width:1080px; height:1920px; }
      .chips { position:absolute; left:60px; top:286px; width:960px; display:flex; gap:22px; }
      .chip { position:relative; flex:1; height:62px; gap:12px; padding:0 14px; border:5px solid var(--ink); border-radius:31px; background:var(--paper); color:var(--ink); font:700 25px/1 'BVP'; box-shadow:5px 5px 0 var(--ink); opacity:0; }
      .chip b { width:38px; height:38px; background:var(--ink); font-size:22px; line-height:38px; }
      .chip .xong { position:absolute; left:14px; top:7px; background:#fff; color:var(--brand); opacity:0; }
      .bchu { position:absolute; left:0; top:0; width:1080px; height:600px; opacity:0; }
      .bchu .ten { top:372px; } .bchu .dong { top:498px; font-size:38px; }
      #san .tv { position:absolute; left:60px; top:566px; width:960px; height:552px; }
      #san .vo { position:absolute; inset:0; border:12px solid var(--ink); border-radius:26px; background:#0E1020; box-shadow:12px 12px 0 var(--ink); overflow:hidden; }
      #san .man { position:absolute; inset:0; overflow:hidden; border-radius:14px; }
      #san .chan { position:absolute; left:400px; top:552px; width:160px; height:32px; background:var(--ink); clip-path:polygon(20% 0, 80% 0, 100% 100%, 0 100%); }
      .nhan-tv, .co { position:absolute; top:-30px; padding:8px 20px; border:4px solid var(--ink); border-radius:12px; color:#fff; font:800 30px/1 'BVP'; letter-spacing:.06em; box-shadow:5px 5px 0 var(--ink); opacity:0; }
      .nhan-tv { left:-14px; background:var(--ink); } .co { right:-14px; background:var(--error); font-family:'JBM'; letter-spacing:0; }
      .nhan-tv.sau, .co.sau { background:var(--brand); }
      .minh { position:absolute; right:60px; top:1160px; font:600 20px/1.2 'BVP'; color:var(--muted); white-space:nowrap; opacity:0; }
      /* màn hình TV (minh hoạ, vẽ bằng khối) */
      .mh { position:absolute; left:0; top:0; width:936px; height:528px; overflow:hidden; opacity:0; }
      .mh.anh .nen, .menu .mo .nen { position:absolute; left:0; top:0; width:936px; height:528px; object-fit:cover; }
      .menu .mo .nen { left:-480px; opacity:.4; }   /* menu mở đè lên ảnh màn hình chính, làm tối */
      .roi.anh .tieu { position:absolute; left:34px; top:132px; } .roi.anh .tieu b { display:block; font:700 42px/1.1 'BVP'; color:#fff; text-shadow:0 2px 10px rgba(0,0,0,.5); }
      .roi.anh .tieu span, .roi.anh .ad { display:inline-block; margin-top:12px; padding:5px 14px; border-radius:8px; background:var(--error); color:#fff; font:700 19px/1.2 'BVP'; }
      .roi.anh .ad { position:absolute; top:313px; margin:0; padding:2px 9px; font-size:15px; }
      .gon.anh .gio { text-shadow:0 2px 10px rgba(19,22,40,.35); }
      .roi { background:#101222; }
      .roi .hero { position:absolute; left:0; top:0; width:936px; height:300px; background:linear-gradient(100deg,#101222 32%,rgba(16,18,34,0) 72%),linear-gradient(135deg,#7A2E4B,#3A2A6B 60%,#8E3B2E); }
      .roi .hero b { position:absolute; left:34px; top:116px; font:700 46px/1.1 'BVP'; color:#fff; }
      .roi .hero span { position:absolute; left:34px; top:178px; padding:5px 14px; border-radius:8px; background:var(--error); color:#fff; font:700 19px/1.2 'BVP'; }
      .roi .top { position:absolute; left:30px; top:20px; display:flex; gap:10px; align-items:center; font:600 17px/1 'BVP'; color:#D9DCE5; }
      .roi .top .av { width:30px; height:30px; border-radius:50%; background:#2E9E8F; }
      .roi .top span { padding:8px 16px; border-radius:18px; } .roi .top .on { background:#E6E8F0; color:#101222; }
      .roi .top em { margin-left:400px; font-style:normal; color:#C6C8D2; }
      .roi .o5 { position:absolute; top:318px; width:160px; height:92px; border-radius:12px; }
      .roi .o5 b { position:absolute; right:6px; top:6px; padding:2px 8px; border-radius:6px; background:var(--error); color:#fff; font:700 14px/1.2 'BVP'; }
      .roi .ap { position:absolute; top:434px; width:62px; height:62px; border-radius:50%; }
      .gon .troi { position:absolute; inset:0; background:linear-gradient(180deg,#8FB0D8 0%,#D6E2EE 55%,#EFE6DA 100%); }
      .gon .nui { position:absolute; left:0; bottom:118px; width:936px; height:300px; }
      .gon .n1 { background:#5C7396; clip-path:polygon(0 70%,18% 35%,30% 55%,48% 12%,62% 48%,76% 26%,100% 62%,100% 100%,0 100%); }
      .gon .n2 { background:#33476A; clip-path:polygon(0 85%,22% 58%,40% 78%,58% 50%,80% 74%,100% 60%,100% 100%,0 100%); }
      .gon .ho { position:absolute; left:0; bottom:0; width:936px; height:120px; background:linear-gradient(180deg,#4F86A6,#2D5C7A); }
      .gon .gio { position:absolute; left:34px; top:26px; color:#fff; }
      .gon .gio small { display:block; font:700 15px/1 'BVP'; letter-spacing:.14em; } .gon .gio b { display:block; margin-top:6px; font:600 76px/1 'BVP'; }
      .gon .nut3 { position:absolute; right:26px; top:26px; display:flex; gap:10px; }
      .gon .nut3 span { padding:8px 16px; border-radius:18px; background:rgba(255,255,255,.35); color:#fff; font:600 16px/1 'BVP'; }
      .gon .dock { position:absolute; left:118px; bottom:30px; width:700px; height:118px; padding:14px; display:flex; gap:14px; border-radius:24px; background:rgba(255,255,255,.3); }
      .gon .dock i { flex:1; border-radius:14px; } .gon .dock i:first-child { outline:4px solid #fff; outline-offset:3px; }
      .menu { background:#101222; }
      .menu .mo { position:absolute; left:480px; top:0; right:0; bottom:0; background:linear-gradient(135deg,#2A2340,#1A2236); }
      .menu .pn { position:absolute; left:0; top:0; bottom:0; width:480px; padding:28px 30px; background:#1B1E2E; }
      .menu .pn small { display:block; font:600 18px/1 'BVP'; color:#9AA0B4; } .menu .pn h4 { margin-top:10px; font:700 32px/1.1 'BVP'; color:#fff; }
      .menu .ds { position:absolute; left:18px; right:18px; top:124px; }
      .menu .hg { position:relative; height:58px; margin-bottom:6px; display:flex; align-items:center; gap:16px; padding:0 18px; font:600 22px/1 'BVP'; color:#E6E8F0; white-space:nowrap; }
      .menu .ic { flex:none; width:22px; height:22px; border-radius:50%; border:3px solid #9AA0B4; }
      .menu .chon { position:absolute; left:0; right:0; top:0; height:58px; border:3px solid #fff; border-radius:14px; background:rgba(255,255,255,.14); }
      .menu .gat { flex:none; position:relative; margin-left:auto; width:54px; height:30px; border-radius:15px; background:#5B6070; }
      .menu .gat i { position:absolute; left:4px; top:4px; width:22px; height:22px; border-radius:50%; background:#fff; }
      .menu .dem { position:absolute; left:500px; width:92px; height:92px; margin-top:-17px; display:flex; align-items:center; justify-content:center; border-radius:50%; background:var(--brand); border:5px solid #fff; opacity:0; }
      .menu .dem b { font:800 34px/1 'BVP'; color:#fff; }
      .menu .bao { position:absolute; left:268px; bottom:30px; width:400px; padding:14px 0; border-radius:30px; background:#F4F4F6; color:#101222; text-align:center; font:700 22px/1 'BVP'; opacity:0; }
      .cho { background:#0B0C14; }
      .cho .quay { position:absolute; left:433px; top:229px; width:70px; height:70px; border-radius:50%; border:7px solid rgba(255,255,255,.18); border-top-color:#fff; }
      .hoi { position:absolute; left:208px; top:96px; width:520px; padding:28px 30px; border:2px solid #3A3F55; border-radius:20px; background:#1B1E2E; color:#fff; opacity:0; }
      .hoi b { display:block; font:700 30px/1.2 'BVP'; } .hoi small { display:block; margin-top:14px; font:600 18px/1.3 'BVP'; color:#B9BDC9; }
      .hoi code { display:block; margin-top:6px; font:600 18px/1.3 'JBM'; color:#B9BDC9; }
      .hoi .nut { margin-top:22px; display:flex; justify-content:flex-end; gap:14px; }
      .hoi .nut span { padding:10px 22px; border-radius:22px; font:700 20px/1 'BVP'; color:#E6E8F0; } .hoi .nut .ok { background:#F4F4F6; color:#101222; }
      /* tem · thẻ trích ảnh trang thật · laptop · Wi-Fi · giấy ghi công · hộp loại TV */
      .dau { position:absolute; left:610px; top:640px; padding:8px 24px 10px; border:7px solid var(--brand); border-radius:16px; background:rgba(255,255,255,.95); color:var(--brand); font:800 50px/1 'BVP'; letter-spacing:.04em; white-space:nowrap; box-shadow:6px 6px 0 var(--ink); opacity:0; }
      .dau.dai { left:150px; top:930px; font-size:46px; }
      .trich { position:absolute; left:100px; top:1186px; width:760px; overflow:hidden; border:7px solid var(--ink); border-radius:24px; background:var(--paper); box-shadow:12px 12px 0 var(--ink); opacity:0; }
      .trich .bar, #may .bar { height:46px; display:flex; align-items:center; gap:8px; padding:0 16px; border-bottom:5px solid var(--ink); }
      .trich .dot, #may .dot { flex:none; width:16px; height:16px; border-radius:50%; border:3px solid var(--ink); }
      .trich .url, #may .url { flex:1; margin-left:8px; padding:4px 14px; border-radius:16px; background:var(--surface); font:600 20px/1.2 'JBM'; color:var(--ink); white-space:nowrap; overflow:hidden; }
      .trich img { display:block; width:100%; } .trich .ng { padding:4px 16px 6px; font:600 16px/1.2 'BVP'; color:var(--muted); }
      #may { position:absolute; left:34px; top:1478px; width:520px; height:350px; opacity:0; }
      #may .vo-may { position:absolute; left:24px; top:0; width:472px; height:300px; overflow:hidden; border:8px solid var(--ink); border-radius:18px; background:var(--paper); }
      #may .bar { height:38px; padding:0 12px; border-bottom-width:4px; } #may .url { font-size:15px; }
      #may .mat { position:absolute; left:0; right:0; top:38px; bottom:0; overflow:hidden; }
      #may .trang { position:absolute; left:0; top:0; width:100%; }
      #may .term { position:absolute; inset:0; padding:10px 12px; background:var(--ink); color:#fff; opacity:0; }
      #may .dt { display:flex; align-items:center; gap:8px; font:600 16px/1 'JBM'; color:#C6C8D2; } #may .lgt { width:22px; height:22px; }
      #may .pr { display:block; width:100%; margin-top:8px; border-radius:6px; opacity:0; }
      #may .tl, #may .tr { margin-top:4px; font:700 16px/1.25 'BVP'; color:#fff; white-space:nowrap; opacity:0; }
      #may .trs { position:absolute; left:12px; right:12px; top:42px; } #may .tr { font:600 15px/1.35 'JBM'; color:#C9A7FF; }
      #may .de-may { position:absolute; left:0; top:300px; width:520px; height:24px; border-radius:0 0 20px 20px; background:var(--ink); }
      #may .ng { position:absolute; left:24px; top:332px; font:600 17px/1.2 'BVP'; color:var(--muted); white-space:nowrap; }
      #wifi { position:absolute; left:640px; top:1192px; width:170px; height:145px; opacity:0; }
      #wifi path, #wifi rect { fill:none; stroke:var(--ink); stroke-width:8; stroke-linecap:round; stroke-linejoin:round; }
      #wifi rect { fill:var(--paper); } #wifi .song { stroke:var(--brand); } #wifi .den { fill:var(--brand); stroke:none; }
      #wifi-chu { position:absolute; left:812px; top:1262px; font:800 30px/1 'BVP'; color:var(--ink); white-space:nowrap; opacity:0; }
      #ghi { position:absolute; left:60px; top:1200px; width:520px; padding:14px 22px; border-left:12px solid var(--brand); border-radius:8px; background:var(--brand-soft); font:700 28px/1.3 'BVP'; color:var(--ink); box-shadow:6px 6px 0 var(--ink); opacity:0; }
      .hop { position:absolute; left:110px; top:660px; width:860px; padding:30px 26px 22px; border:7px solid var(--ink); border-radius:28px; background:var(--paper); box-shadow:12px 12px 0 var(--ink); opacity:0; }
      .hop .h1, .hop .h2 { display:flex; flex-wrap:wrap; gap:16px; justify-content:center; } .hop .h2 { margin-top:18px; }
      .co-ok, .co-no { gap:12px; padding:12px 20px; border-radius:20px; }
      .co-ok { border:5px solid var(--brand); font:800 34px/1 'BVP'; color:var(--ink); } .co-ok b { width:40px; height:40px; font-size:26px; line-height:40px; }
      .co-no { border:5px solid var(--border); font:800 28px/1 'BVP'; color:var(--muted); } .co-no b { color:var(--error); font-size:30px; }
      .hop .lgh { width:44px; height:44px; } .hop .ng { margin-top:16px; text-align:center; font:600 20px/1.2 'BVP'; color:var(--muted); }
      /* CTA: danh sách tài nguyên thay lưới logo */
      #k-cta .tai-o { left:0; width:540px; height:76px; justify-content:flex-start; gap:16px; padding:0 22px; border-radius:38px; font:800 32px/1 'BVP'; white-space:nowrap; }
      #k-cta .tai-o b { width:44px; height:44px; font-size:26px; line-height:44px; }"""
if BUOC:   # kiểu buoc: sân khấu TV thay N cảnh mục · JS mở + bước + chốt · SFX thêm · tiếng "bụp" lúc đóng tem
    SAN = san_buoc()
    JS_MO_B, JS_MUC_B, SFX_B, T_DAU = js_buoc()
    SFX_TB = "".join(f'\n      <audio id="x{i}" class="clip" src="assets/sfx/{f}.mp3" data-start="{t:.3f}" data-duration="{d}" data-track-index="{130 + i}" data-volume="{v}"></audio>'
                     for i, (f, t, d, v) in enumerate(SFX_B))
CSS_BUOC = CSS_KIEU_BUOC if BUOC else ""

# Khối JS cảnh mở + N mục của hai kiểu danh sách (giữ nguyên từng ký tự); kiểu thiet-bi dùng JS_MO_TB / JS_MUC_TB
JS_MO = JS_MO_TB if TB else JS_MO_B if BUOC else f"""// ===== mở: chữ to trước, lưới nhỏ dưới =====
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
JS_MUC = JS_MUC_TB if TB else JS_MUC_B if BUOC else f"""// ===== 9 mục =====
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

# ---------- Kiểu ke-chuyen — kể một chuyện thật theo chương (thêm 29/10/2026, "Claude Code dọn TV trong một buổi chiều") ----------
# Bố cục: chữ to (tieu, y 372) · nhãn chương + ghi công (y 290) · sân khấu y 690–1250 (TV minh hoạ / thẻ bài đăng / ảnh thật / ảnh trang / 3 thẻ)
# · danh sách DS (y 1272) · phụ đề 1420 · thanh chương 1664 · nhân vật góc phải dưới. Việc trong khung: bảng VIEC trong JS bên dưới.
# ---------- Kiểu so-do — sơ đồ cây mọc dần trong một khung, máy quay lia theo nhánh (thêm 30/10/2026, "Hệ sinh thái OpenAI") ----------
# Dùng trong kiểu ke-chuyen: CANH = dict(so=dict(loai="so")) · mỗi câu viec="so" + so=[lệnh] · dữ liệu SO_DO (thân, nút, đường nối) · PT (phần tử trong ô) ·
# THANG · ANH_CODEX · NGUON_APP. Lệnh (thời điểm = phần của câu, 0 = đầu tiếng, 1 = hết tiếng):
#   ("cam", nút | "tong" | (x, y, tỉ lệ)[, dài, sớm]) máy quay bay tới · ("mo", nút[, phần]) vẽ đường + hiện nút, nút tím = đang nói ·
#   ("hien", [id], đầu, cuối) hiện lần lượt · ("an", [id]) ẩn đầu câu · ("gach", id, phần) gạch đỏ · ("tich", id, đầu, cuối) tích thẻ việc ·
#   ("quay", id) vòng xoay · ("ma",) hiện bóng cả cây · ("rung",) rung khung · ("sang-goc",) bóng rễ sáng tím · ("dat",) mặt đất sáng ·
#   ("het",) mọi đường sáng tím · ("hud", ngon | goc | thang? | anh | app | hdh | thang | o-day[, số câu giữ thêm]) lớp chữ trên khung.
SKX, SKY, SKW, SKH = 60, 610, 960, 790          # khung sơ đồ trên màn (viền 7 px → lòng 946 × 776, tâm 473, 388)
SCX, SCY = 473, 388
SW_, SH_, SC_, SR_ = 3000, 3760, 1000, 840       # thế giới · ô
SDAT, STHAN = 1180, (1500, 990)
SO_KQ = dict(ops=[], sfx=[])

def so_o(o):   # góc trái trên của ô (cột, hàng): hàng 0 = ngọn, hàng 1–3 = gốc dưới mặt đất
    c, r = o
    return c * SC_, 0 if r == 0 else 1240 + (r - 1) * SR_

def so_nut_xy(n):
    x0, y0 = so_o(n["o"])
    return (x0 + 500, y0 + 740) if n["o"][1] == 0 else (x0 + 500, y0 + 110)

ICON_SO = {
    "nao": '<path d="M50 18 C38 8 18 14 20 32 C8 36 8 56 20 60 C18 78 38 86 50 76 C62 86 82 78 80 60 C92 56 92 36 80 32 C82 14 62 8 50 18 Z" />'
           '<path d="M50 18 L50 76 M30 40 C38 40 40 48 50 48 M70 40 C62 40 60 48 50 48 M32 62 C40 58 44 64 50 62" />',
    "co-le": '<path d="M62 14 A20 20 0 0 0 44 42 L14 72 A8 8 0 0 0 26 84 L56 54 A20 20 0 0 0 84 36 L72 46 L60 40 L54 28 Z" />',
    "so-tay": '<rect x="18" y="12" width="64" height="78" rx="8" /><path d="M32 34 L38 40 L48 28 M56 36 L70 36 M32 56 L38 62 L48 50 M56 58 L70 58 M32 76 L70 76" />',
    "robot": '<rect x="20" y="32" width="60" height="48" rx="12" /><path d="M50 32 L50 20" /><circle cx="50" cy="15" r="5" /><circle cx="38" cy="54" r="6" />'
             '<circle cx="62" cy="54" r="6" /><path d="M40 70 L60 70 M12 50 L20 50 M80 50 L88 50" />',
    "nhom": '<circle cx="50" cy="26" r="12" /><circle cx="22" cy="70" r="11" /><circle cx="78" cy="70" r="11" /><path d="M42 36 L28 60 M58 36 L72 60 M33 70 L67 70" />',
}
def so_icon(ten, cls):
    return f'<svg class="{cls}" viewBox="0 0 100 100">{ICON_SO[ten]}</svg>'

def so_nut_html(id, n, ma=True):
    x, y = STHAN if id == "goc" else so_nut_xy(n)
    hinh = logo(n["logo"], "nl") if n.get("logo") else so_icon(n["icon"], "nl ni")
    ten = f'{hinh}<b>{n["ten"]}</b>'
    goc = " goc" if id != "goc" and n["o"][1] > 0 else ""
    return (f'<div class="nut-o{" than" if id == "goc" else ""}" style="left:{x}px;top:{y}px"><div class="nut" id="n-{id}">{ten}</div>'
            + (f'<div class="nut ma{goc}" id="nm-{id}">{ten}</div>' if ma else "") + "</div>")

def so_doi_d(d, x0, y0):   # đường SVG trong ô → toạ độ thế giới (chỉ M / L, cặp số)
    so = iter(re.findall(r"[ML]|-?\d+(?:\.\d+)?", d)); out = []
    for t in so:
        if t in "ML":
            out.append(t)
        else:
            out.append(f"{float(t) + x0:g} {float(next(so)) + y0:g}")
    return " ".join(out)

def so_dau_mui(d):   # đầu mũi tên ở cuối mỗi đoạn M a b L c d
    out = []
    for a, b, c, e in re.findall(r"M(-?[\d.]+) (-?[\d.]+) L(-?[\d.]+) (-?[\d.]+)", d):
        a, b, c, e = map(float, (a, b, c, e)); g = math.atan2(e - b, c - a)
        p1 = (c - 26 * math.cos(g - 0.5), e - 26 * math.sin(g - 0.5)); p2 = (c - 26 * math.cos(g + 0.5), e - 26 * math.sin(g + 0.5))
        out.append(f"M{p1[0]:.0f} {p1[1]:.0f} L{c:.0f} {e:.0f} L{p2[0]:.0f} {p2[1]:.0f}")
    return " ".join(out)

def so_pt(id):
    return next(p for p in PT if p[0] == id)

def canh_so(id, c):
    nuts = SO_DO["nut"]
    svg = [f'<path class="mat" id="so-mat" d="M0 {SDAT} ' + " ".join(f"Q{x + 125} {SDAT - 16} {x + 250} {SDAT} T{x + 500} {SDAT}" for x in range(0, SW_, 500)) + '" />',
           f'<path class="than-cay" d="M1500 1050 L1500 {SDAT + 6}" />']
    duong = "".join(f'<path class="dm" id="dm-{k}" d="{n["day"]}" />' for k, n in nuts.items())
    duong += "".join(f'<path class="dt" id="dt-{k}" d="{n["day"]}" pathLength="1" />' for k, n in nuts.items())
    pt, ve = [], []
    for p in PT:
        pid, nut, loai, x, y, chu, th = p
        x0, y0 = so_o(nuts[nut]["o"]); X, Y = x0 + x, y0 + y
        if loai in ("chip", "tim", "den", "hop"):
            sub = f'<small>{th["sub"]}</small>' if th.get("sub") else ""
            nho = " nho" if th.get("nho") else ""
            pt.append(f'<div class="cx" style="left:{X}px;top:{Y}px"><div class="chip {loai}{nho}" id="e-{pid}"><b>{chu}</b>{sub}<i class="gach"></i></div></div>')
        elif loai == "khoanh":
            pt.append(f'<div class="khoanh" id="e-{pid}" style="left:{X}px;top:{Y}px;width:{th["w"]}px;height:{th["h"]}px"></div>')
        elif loai == "icon":
            co = th.get("co", 160)
            pt.append(f'<div class="cx" style="left:{X}px;top:{Y}px"><div class="icon-to" id="e-{pid}" style="width:{co}px;height:{co}px">{so_icon(chu, "ic")}</div></div>')
        elif loai == "ds":
            rows = "".join(f'<div class="sdr"><span class="sv"><svg viewBox="0 0 40 40"><path d="M9 21 L17 29 L32 12" /></svg></span>{k + 1}. {t}</div>' for k, t in enumerate(th["dong"]))
            pt.append(f'<div class="cx" style="left:{X}px;top:{Y}px"><div class="the sods" id="e-{pid}"><div class="dst">{chu}</div>{rows}</div></div>')
        elif loai == "mui":
            d = so_doi_d(th["d"], x0, y0)
            dau = f'<path d="{so_dau_mui(d)}" />' if th.get("dau", True) else ""
            ve.append(f'<g class="mui" id="e-{pid}"><path d="{d}" />{dau}</g>')
        elif loai == "vong":
            r = th["r"]; heads = ""
            for g in (30, 150, 270):
                a = math.radians(g); hx, hy = X + r * math.cos(a), Y + r * math.sin(a); t1 = a + math.pi / 2
                pts = [(hx + 26 * math.cos(t1), hy + 26 * math.sin(t1)), (hx - 18 * math.cos(t1) + 22 * math.cos(a), hy - 18 * math.sin(t1) + 22 * math.sin(a)),
                       (hx - 18 * math.cos(t1) - 22 * math.cos(a), hy - 18 * math.sin(t1) - 22 * math.sin(a))]
                heads += '<path d="M' + " L".join(f"{u:.0f} {v:.0f}" for u, v in pts) + ' Z" />'
            ve.append(f'<g class="vong" id="e-{pid}"><circle cx="{X}" cy="{Y}" r="{r}" />{heads}</g>')
    nut_html = so_nut_html("goc", SO_DO["goc"], ma=False)
    nut_html2 = "".join(so_nut_html(k, n) for k, n in nuts.items())
    bac = lambda q: "".join(f'<div class="bac" style="left:{36 + k * 64}px;top:{600 - k * 92}px"><i>{k + 1}</i><b class="{"lq" if q else "ll"}">{"?" if q else t}</b></div>'
                            for k, t in enumerate(THANG))
    hud = (f'<div class="hud" id="h-ngon">NGỌN · phần anh chị thấy</div><div class="hud" id="h-goc">GỐC · phần làm việc</div>'
           f'<div class="the thang" id="h-thang0"><h3>Anh chị ở <span class="hl"><i></i><b>bậc mấy?</b></span></h3>{bac(True)}</div>'
           f'<div class="the thang" id="h-thang"><h3>6 bậc AI đang leo</h3>{bac(False)}<div class="o-day" id="h-oday">← Anh chị ở đây?</div></div>'
           f'<div class="the anhc" id="h-anh"><img src="{ANH_CODEX["anh"]}" /><div class="nh">{ANH_CODEX["nhan"]}</div><div class="hoi-to">?</div>'
           f'<div class="stamp">CODEX VẼ</div></div>'
           f'<div class="app-k" id="h-app"><div class="tb"><i></i><i></i><i></i><b>Chat</b><b>Work</b><b>Codex</b><span>một app trên máy tính</span></div></div>'
           f'<div class="nguon-app" id="h-nguon">{NGUON_APP}</div>'
           f'<div class="hud" id="h-hdh">Cả một hệ điều hành cho AI</div>')
    so_lenh()
    return (f'<div class="canh kc" id="k-{id}"><div class="khung-so"><div class="cam-a"><div class="cam-b">'
            f'<div id="so-than"><div class="dat-nen" style="top:{SDAT}px;height:{SH_ - SDAT}px"></div>'
            f'<div class="dat-chu" style="left:90px;top:{SDAT - 74}px">PHẦN NỔI ↑</div><div class="dat-chu g" style="left:90px;top:{SDAT + 16}px">PHẦN GỐC ↓</div>'
            f'<svg class="so-svg" viewBox="0 0 {SW_} {SH_}">{"".join(svg)}</svg></div>'
            f'<svg class="so-svg" viewBox="0 0 {SW_} {SH_}">{duong}{"".join(ve)}</svg>'
            f'{nut_html}{nut_html2}{"".join(pt)}</div></div>{hud}</div></div>')

def so_lenh():   # dịch lệnh từng câu → OPS (tween) + SFX
    O, F = SO_KQ["ops"], SO_KQ["sfx"]
    r3 = lambda v: round(v, 3)
    ft = lambda s, t, d, a, b, e="power2.out": O.append([s, r3(t), d, a, b, e])
    st = lambda s, t, v: O.append([s, r3(t), None, v, None, None])
    fx = lambda f, t, d, v: F.append((f, r3(t), d, v))
    nuts = SO_DO["nut"]
    cam = dict(F=None, s=None)
    da_mo, ma_t, dang = set(), None, [None]
    def dich_cam(muc):
        if muc == "tong":
            return (SW_ / 2, SH_ / 2), round(min((SKW - 14) / SW_, (SKH - 14) / SH_), 4)
        if isinstance(muc, tuple):
            return (muc[0], muc[1]), muc[2]
        x0, y0 = so_o(nuts[muc]["o"]); return (x0 + 500, y0 + 420), 0.94
    def bay(t, d, Fm, s):
        if cam["F"] is None:
            st(".cam-b", 0, dict(x=-Fm[0], y=-Fm[1])); st(".cam-a", 0, dict(scale=s * 1.12, transformOrigin="0px 0px"))
            ft(".cam-a", 0, 2.2, dict(scale=s * 1.12), dict(scale=s), "power2.out")
        else:
            F0, s0 = cam["F"], cam["s"]
            ft(".cam-b", t, d, dict(x=-F0[0], y=-F0[1]), dict(x=-Fm[0], y=-Fm[1]), "power3.inOut")
            xa = math.dist(F0, Fm)
            if xa > 1200 and abs(s - s0) < 0.3:   # bay xa: lùi ra giữa đường cho thấy cây
                g = min(s0, s) * 0.62
                ft(".cam-a", t, d / 2, dict(scale=s0), dict(scale=g), "sine.in"); ft(".cam-a", t + d / 2, d / 2, dict(scale=g), dict(scale=s), "sine.out")
            else:
                ft(".cam-a", t, d, dict(scale=s0), dict(scale=s), "power3.inOut")
        cam["F"], cam["s"] = Fm, s
    ve_day = set()
    def che(t, t1):   # thẻ phủ khung (thang, ảnh) → cây tạm ẩn, thẻ không đè chữ của cây
        ft(".cam-a", t + 0.2, 0.15, dict(opacity=1), dict(opacity=0))
        if t1: ft(".cam-a", t1 - 0.2, 0.2, dict(opacity=0), dict(opacity=1))
    def mo(nut, t):
        if nut not in da_mo:
            if ma_t is not None:
                ft(f"#nm-{nut}", t, 0.2, dict(opacity=1), dict(opacity=0))
            ft(f"#n-{nut}", t, 0.35, dict(opacity=0, scale=0.6), dict(opacity=1, scale=1), "back.out(2)")
            fx("pop.mp3", t, 0.4, 0.22)
        else:
            ft(f"#n-{nut}", t, 0.3, dict(scale=1.12), dict(scale=1), "back.out(3)")
        if (ma_t is not None or nut != "chatgpt") and nut not in ve_day:
            ve_day.add(nut)
            ft(f"#dt-{nut}", t - 0.45, 0.5, dict(strokeDashoffset=1), dict(strokeDashoffset=0), "power2.inOut"); fx("pen-short.mp3", t - 0.45, 0.6, 0.2)
        if dang[0] != nut:
            if dang[0]:
                ft(f"#n-{dang[0]}", t, 0.25, dict(backgroundColor="#6F00FF", color="#FFFFFF", borderColor="#131628"),
                   dict(backgroundColor="#FFFFFF", color="#131628", borderColor="#6F00FF"))
            ft(f"#n-{nut}", t, 0.25, dict(backgroundColor="#FFFFFF", color="#131628"), dict(backgroundColor="#6F00FF", color="#FFFFFF"))
            dang[0] = nut
        da_mo.add(nut)
    def hien(ids, t0, t1):
        for k, i in enumerate(ids):
            t = t0 + (t1 - t0) * k / max(len(ids) - 1, 1)
            loai = so_pt(i)[2]
            if loai == "mui":
                ft(f"#e-{i}", t, 0.3, dict(opacity=0), dict(opacity=1))
            elif loai == "vong":
                ft(f"#e-{i}", t, 0.3, dict(opacity=0), dict(opacity=1))
            elif loai == "khoanh":
                ft(f"#e-{i}", t, 0.35, dict(opacity=0, scale=0.94), dict(opacity=1, scale=1), "back.out(1.6)")
            else:
                ft(f"#e-{i}", t, 0.32, dict(opacity=0, scale=0.5), dict(opacity=1, scale=1), "back.out(2)")
            fx("ping.mp3" if loai in ("tim", "ds") else "click-soft.mp3", t, 0.5, 0.15 if loai in ("tim", "ds") else 0.12)
    for i, c in enumerate(CHUYEN):
        a, s, b, z = DOI[i], CAU[i][0], CAU[i][1], (DOI[i + 1] if i + 1 < len(DOI) else TONG)
        luc = lambda f: s + f * (b - s)
        for l in c.get("so", []):
            ten = l[0]
            if ten == "cam":
                d = l[2] if len(l) > 2 else 1.0; som = l[3] if len(l) > 3 else 0.3
                Fm, sc = dich_cam(l[1]); bay(max(a - som, 0), d, Fm, sc)
                if l[1] in ("tong",) or isinstance(l[1], tuple):
                    if i and "chuong" not in c: fx("whoosh-short.mp3", max(a - som, 0), 0.6, 0.24)
            elif ten == "mo":
                mo(l[1], luc(l[2] if len(l) > 2 else 0.4))
            elif ten == "hien":
                hien(l[1], luc(l[2]), luc(l[3]))
            elif ten == "an":
                for x in l[1]:
                    ft(f"#e-{x}", a, 0.2, dict(opacity=1), dict(opacity=0))
            elif ten == "gach":
                t = luc(l[2]); ft(f"#e-{l[1]} .gach", t, 0.25, dict(scaleX=0), dict(scaleX=1)); ft(f"#e-{l[1]} b", t, 0.2, dict(color="#131628"), dict(color="#8A8FA3"))
                fx("click.mp3", t, 0.3, 0.2)
            elif ten == "tich":
                n = len(so_pt(l[1])[6]["dong"])
                for k in range(n):
                    t = luc(l[2] + (l[3] - l[2]) * k / (n - 1)); q = f"#e-{l[1]} .sdr:nth-of-type({k + 2}) .sv"
                    ft(q, t, 0.12, dict(backgroundColor="#FFFFFF"), dict(backgroundColor="#6F00FF"))
                    ft(q + " path", t, 0.2, dict(strokeDashoffset=40), dict(strokeDashoffset=0)); fx("click-soft.mp3", t, 0.4, 0.14)
            elif ten == "quay":
                p = so_pt(l[1]); x0, y0 = so_o(nuts[p[1]]["o"]); o = f"{x0 + p[3]} {y0 + p[4]}"
                ft(f"#e-{l[1]}", a, z - a, dict(rotation=0, svgOrigin=o), dict(rotation=150, svgOrigin=o), "none")
            elif ten == "ma":
                ma_t = luc(0.15)
                ft("#so-than", a + 0.1, 0.4, dict(opacity=0), dict(opacity=1))
                ft("#n-goc", luc(0.1), 0.35, dict(opacity=0, scale=0.6), dict(opacity=1, scale=1), "back.out(2)")
                ft(".so-svg .dm", ma_t, 0.4, dict(opacity=0), dict(opacity=1, stagger=0.04))
                con = [k for k in nuts if k not in da_mo]
                for k, x in enumerate(con):
                    ft(f"#nm-{x}", ma_t + 0.05 * k, 0.3, dict(opacity=0, scale=0.7), dict(opacity=1, scale=1), "back.out(1.8)")
                for x in da_mo - ve_day:
                    ve_day.add(x)
                    ft(f"#dt-{x}", ma_t, 0.5, dict(strokeDashoffset=1), dict(strokeDashoffset=0), "power2.inOut")
                fx("sparkle.mp3", ma_t, 1.0, 0.18)
            elif ten == "rung":
                t = s + 0.05
                for k, (u, v) in enumerate([(0, -16), (-16, 14), (14, -8), (-8, 0)]):
                    ft(".cam-a", t + 0.06 * k, 0.06, dict(x=u), dict(x=v), "none")
                fx("impact-bass-1.mp3", t, 0.6, 0.2)
            elif ten == "sang-goc":
                ft(".nut.ma.goc", luc(0.25), 0.3, dict(borderColor="#8E93A6", color="#6B7083"), dict(borderColor="#6F00FF", color="#6F00FF", stagger=0.08))
            elif ten == "dat":
                ft("#so-mat", luc(0.4), 0.3, dict(stroke="#131628"), dict(stroke="#6F00FF"))
                ft(".dat-chu.g", luc(0.45), 0.3, dict(scale=1), dict(scale=1.25), "back.out(2)")
            elif ten == "het":
                if dang[0]:
                    ft(f"#n-{dang[0]}", a, 0.25, dict(backgroundColor="#6F00FF", color="#FFFFFF", borderColor="#131628"),
                       dict(backgroundColor="#FFFFFF", color="#131628", borderColor="#6F00FF"))
                ft(".so-svg .dt", luc(0.3), 0.3, dict(stroke="#131628"), dict(stroke="#6F00FF", stagger=0.06))
            elif ten == "hud":
                h, them = l[1], (l[2] if len(l) > 2 else 0)
                zz = DOI[i + 1 + them] if i + 1 + them < len(DOI) else TONG
                hien_hud = lambda sel, t, x=None: (ft(sel, t, 0.3, dict(opacity=0, scale=0.7, **(x or {})), dict(opacity=1, scale=1, **(x or {})), "back.out(2)"),
                                                     ft(sel, zz - 0.2, 0.2, dict(opacity=1), dict(opacity=0)))
                if h == "ngon":
                    hien_hud("#h-ngon", luc(0.5))
                elif h == "goc":
                    hien_hud("#h-goc", luc(0.2))
                elif h == "thang?":
                    hien_hud("#h-thang0", a + 0.05); che(a + 0.05, zz)
                    for k in range(6):
                        ft(f"#h-thang0 .bac:nth-of-type({k + 1})", a + 0.15 + 0.07 * k, 0.25, dict(opacity=0, y=20), dict(opacity=1, y=0))
                    fx("whoosh-short.mp3", a, 0.6, 0.22)
                elif h == "anh":
                    hien_hud("#h-anh", a + 0.05, dict(rotation=-2)); fx("pop.mp3", a + 0.05, 0.4, 0.2); che(a + 0.05, zz)
                    t = luc(0.8); ft("#h-anh .hoi-to", t - 0.1, 0.15, dict(opacity=1), dict(opacity=0))
                    ft("#h-anh .stamp", t, 0.2, dict(opacity=0, scale=1.9), dict(opacity=1, scale=1), "power3.in"); fx("impact-bass-1.mp3", t + 0.15, 0.6, 0.2)
                elif h == "app":
                    hien_hud("#h-app", luc(0.35)); hien_hud("#h-nguon", luc(0.5)); fx("sparkle.mp3", luc(0.35), 1.0, 0.18)
                elif h == "hdh":
                    ft("#h-hdh", luc(0.55), 0.35, dict(opacity=0, xPercent=-50, y=-20), dict(opacity=1, xPercent=-50, y=0), "back.out(2)")
                    ft("#h-hdh", zz - 0.2, 0.2, dict(opacity=1), dict(opacity=0)); fx("sparkle.mp3", luc(0.55), 1.0, 0.2)
                elif h == "thang":
                    hien_hud("#h-thang", a + 0.05); che(a + 0.05, None)
                    for k in range(6):
                        t = luc(0.12 + 0.8 * k / 5)
                        ft(f"#h-thang .bac:nth-of-type({k + 1})", t, 0.28, dict(opacity=0, y=24), dict(opacity=1, y=0), "back.out(2)"); fx("click-soft.mp3", t, 0.4, 0.15)
                elif h == "o-day":
                    t = luc(0.55)
                    for k in range(2, 6):
                        ft(f"#h-thang .bac:nth-of-type({k + 1})", t, 0.3, dict(opacity=1), dict(opacity=0.32))
                    ft("#h-thang .bac:nth-of-type(2)", t, 0.25, dict(backgroundColor="#FFFFFF", color="#131628"), dict(backgroundColor="#6F00FF", color="#FFFFFF"))
                    ft("#h-oday", t + 0.1, 0.3, dict(opacity=0, x=30), dict(opacity=1, x=0), "back.out(2)"); fx("ping.mp3", t, 0.8, 0.2)

SO_CSS = """
      /* sơ đồ cây */
      .khung-so { position:absolute; left:60px; top:610px; width:960px; height:790px; overflow:hidden; border:7px solid var(--ink); border-radius:30px; background:var(--paper);
        box-shadow:14px 14px 0 var(--ink); }
      .cam-a { position:absolute; left:473px; top:388px; width:0; height:0; transform-origin:0 0; }
      .cam-b { position:absolute; left:0; top:0; width:3000px; height:3760px; background:radial-gradient(circle, rgba(19,22,40,.11) 3px, transparent 3.6px) 0 0/60px 60px; }
      #so-than { position:absolute; left:0; top:0; width:3000px; height:3760px; opacity:0; }
      .dat-nen { position:absolute; left:0; width:3000px; background:var(--brand-soft); }
      .dat-chu { position:absolute; font:800 50px/1 'BVP'; letter-spacing:.1em; color:var(--muted); white-space:nowrap; transform-origin:0 50%; }
      .dat-chu.g { color:var(--brand); }
      .so-svg { position:absolute; left:0; top:0; width:3000px; height:3760px; overflow:visible; }
      .so-svg .mat { fill:none; stroke:var(--ink); stroke-width:12; stroke-linecap:round; }
      .so-svg .than-cay { stroke:var(--ink); stroke-width:28; stroke-linecap:round; }
      .so-svg .dm { fill:none; stroke:#9EA2B3; stroke-width:14; stroke-dasharray:22 22; stroke-linecap:round; opacity:0; }
      .so-svg .dt { fill:none; stroke:var(--ink); stroke-width:11; stroke-linecap:round; stroke-dasharray:1; stroke-dashoffset:1; }
      .so-svg .mui { opacity:0; } .so-svg .mui path { fill:none; stroke:var(--ink); stroke-width:8; stroke-linecap:round; stroke-linejoin:round; }
      .so-svg .vong { opacity:0; } .so-svg .vong circle { fill:none; stroke:var(--brand); stroke-width:10; stroke-dasharray:80 40; } .so-svg .vong path { fill:var(--brand); }
      .nut-o { position:absolute; transform:translate(-50%,-50%); }
      .nut { position:relative; display:flex; align-items:center; gap:18px; padding:16px 34px 20px; border:7px solid var(--ink); border-radius:28px; background:var(--paper);
        color:var(--ink); box-shadow:10px 10px 0 var(--ink); font:800 64px/1.1 'BVP'; letter-spacing:-.02em; white-space:nowrap; opacity:0; }
      .nut b { font-weight:800; } .nut .nl { width:66px; height:66px; flex:none; display:block; object-fit:contain; }
      .nut svg.ni * { fill:none; stroke:currentColor; stroke-width:8; stroke-linecap:round; stroke-linejoin:round; }
      .nut.ma { position:absolute; left:0; top:0; right:0; bottom:0; border-style:dashed; border-color:#8E93A6; color:#6B7083; background:#FFFFFF; box-shadow:none; }
      .nut.ma .nl { opacity:.45; }
      .nut-o.than .nut { background:var(--ink); color:#fff; font-size:84px; padding:18px 44px 24px; } .nut-o.than .nl { width:86px; height:86px; }
      .cx { position:absolute; transform:translate(-50%,-50%); }
      .chip { position:relative; display:flex; flex-direction:column; align-items:center; padding:12px 30px 15px; border:5px solid var(--ink); border-radius:999px;
        background:var(--paper); box-shadow:6px 6px 0 var(--ink); white-space:nowrap; opacity:0; }
      .chip b { font:700 42px/1.15 'BVP'; color:var(--ink); } .chip small { margin-top:4px; font:600 28px/1.1 'JBM'; color:var(--muted); }
      .chip.tim { background:var(--brand); } .chip.tim b { color:#fff; font-weight:800; }
      .chip.den { background:var(--ink); } .chip.den b { color:#fff; font-weight:800; }
      .chip.hop { border-radius:16px; } .chip.nho { padding:10px 22px 12px; } .chip.nho b { font-size:36px; }
      .chip .gach { position:absolute; left:-12px; right:-12px; top:50%; height:9px; margin-top:-4px; border-radius:5px; background:rgba(180,35,24,.86); transform:scaleX(0); transform-origin:0 50%; }
      .khoanh { position:absolute; border:7px dashed var(--brand); border-radius:44px; background:rgba(111,0,255,.05); opacity:0; }
      .icon-to { opacity:0; } .icon-to svg { width:100%; height:100%; }
      .icon-to svg * { fill:var(--brand-soft); stroke:var(--brand); stroke-width:5; stroke-linecap:round; stroke-linejoin:round; }
      .the.sods { width:540px; padding:22px 32px 24px; border-radius:26px; box-shadow:10px 10px 0 var(--ink); opacity:0; }
      .sods .dst { margin-bottom:10px; font:800 40px/1.1 'BVP'; color:var(--brand); }
      .sdr { display:flex; align-items:center; gap:16px; height:62px; font:700 38px/1 'BVP'; white-space:nowrap; }
      .sdr .sv { width:42px; height:42px; border:5px solid var(--ink); border-radius:10px; flex:none; display:flex; background:#fff; }
      .sdr .sv svg { width:100%; height:100%; } .sdr .sv path { fill:none; stroke:#fff; stroke-width:6; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:40; stroke-dashoffset:40; }
      /* lớp chữ trên khung */
      .hud { position:absolute; padding:10px 22px 13px; border-radius:16px; border:4px solid var(--ink); background:var(--brand); color:#fff; font:800 34px/1.1 'BVP';
        box-shadow:6px 6px 0 var(--ink); white-space:nowrap; opacity:0; z-index:3; }
      #h-ngon { right:24px; top:22px; } #h-goc { left:24px; top:690px; } #h-hdh { left:50%; top:20px; font-size:40px; }
      .the.thang { position:absolute; left:30px; top:30px; width:886px; height:716px; padding:28px 36px; box-shadow:10px 10px 0 var(--ink); opacity:0; z-index:3; }
      .thang h3 { font:800 54px/1.1 'BVP'; letter-spacing:-.02em; white-space:nowrap; }
      .bac { position:absolute; width:440px; height:80px; padding:0 22px; display:flex; align-items:center; gap:18px; border:5px solid var(--ink); border-radius:18px;
        background:var(--paper); color:var(--ink); box-shadow:6px 6px 0 var(--ink); font:800 40px/1 'BVP'; opacity:0; }
      .bac i { width:52px; height:52px; border-radius:12px; background:var(--ink); color:#fff; display:flex; align-items:center; justify-content:center; font:800 32px/1 'BVP'; font-style:normal; flex:none; }
      .bac .lq { color:var(--brand); font-size:46px; }
      .o-day { position:absolute; left:568px; top:478px; padding:12px 20px; border-radius:16px; border:4px solid var(--ink); background:var(--brand); color:#fff; font:800 34px/1 'BVP';
        box-shadow:5px 5px 0 var(--ink); white-space:nowrap; opacity:0; }
      .the.anhc { position:absolute; left:143px; top:100px; width:660px; padding:12px 12px 16px; border-radius:26px; box-shadow:10px 10px 0 var(--ink); opacity:0; z-index:3; }
      .anhc img { display:block; width:636px; height:358px; object-fit:cover; border-radius:16px; }
      .anhc .nh { margin-top:12px; font:700 28px/1.2 'BVP'; text-align:center; }
      .anhc .hoi-to { position:absolute; right:-24px; top:-30px; width:100px; height:100px; border-radius:50%; background:var(--ink); color:#fff; font:800 66px/100px 'BVP'; text-align:center; }
      .anhc .stamp { position:absolute; left:150px; top:130px; padding:10px 30px 14px; border:9px solid var(--brand); border-radius:18px; background:rgba(255,255,255,.95); color:var(--brand);
        font:800 80px/1 'BVP'; transform:rotate(-10deg); opacity:0; }
      .app-k { position:absolute; left:10px; top:166px; width:926px; height:380px; border:6px solid var(--brand); border-radius:26px; opacity:0; z-index:2; }
      .app-k .tb { height:70px; display:flex; align-items:center; gap:12px; padding:0 20px; border-radius:18px 18px 0 0; background:var(--brand); }
      .app-k .tb i { width:18px; height:18px; border-radius:50%; background:#fff; opacity:.7; }
      .app-k .tb b { padding:8px 18px; border-radius:12px; background:#fff; color:var(--brand); font:800 28px/1 'BVP'; } .app-k .tb i:nth-child(3) { margin-right:12px; }
      .app-k .tb span { margin-left:auto; color:#fff; font:700 24px/1 'BVP'; }
      .nguon-app { position:absolute; left:20px; bottom:16px; padding:6px 14px; border-radius:10px; background:rgba(19,22,40,.86); color:#fff; font:600 22px/1.3 'BVP'; opacity:0; z-index:3; }"""


# ---------- Khung mới trong kiểu ke-chuyen (thêm 30/10/2026, video "Famiu — chơi cùng con thay vì giành điện thoại") ----------
# dt: điện thoại hiện ảnh app thật (trái, x 60 · y 640, màn 436 × 949), mỗi câu một màn (man), vùng phóng to bên phải (soi, % màn), chạm (cham), nhãn (ghi)
# doi: hàng 1–4 thẻ ảnh + chữ (mui = mũi tên giữa thẻ) · gio: thanh 8 ô giờ · tin: thẻ tin nhắn nhóm · hinh: ảnh cắt + ô che "?" + khung tím
LOAI_MOI = ("dt", "doi", "gio", "tin", "hinh")
MOI = any(c.get("loai") in LOAI_MOI for c in tuy("CANH", {}).values())
DT_X, DT_Y, DT_W, DT_PAD = 60, 640, 460, 12
MW_ = DT_W - 2 * DT_PAD
MH_ = round(MW_ * tuy("MAN_TL", 2124 / 976))
ZX, ZY, ZW, ZH = 568, 860, 440, 470   # thẻ phóng bên phải: góc trái trên, lòng thẻ rộng / cao tối đa (lúc có danh sách DS)
ZY2, ZH2 = 700, 600                     # không có danh sách DS: thẻ lên cao, được cao hơn
DC_Y = 830                              # mép trên hàng thẻ (doi)

def thoi(i, c):   # giờ các việc trong câu i (JS + tiếng động dùng chung)
    s, b = CAU[i]
    x = {}
    for v in c.get("viec", "hien").split("+"):
        ten, *so = v.split(":")
        if ten == "lat":
            n = len(so); x["lat"] = [round(s + 0.1 + (b - s - 0.4) * j / n, 3) for j in range(n)]
        elif ten == "gach":
            x["gach"] = round(max(s + 0.15, b - 0.7), 3)
        elif ten == "nhan":
            x["nhan"] = round(max(s + 0.25, b - 0.6), 3)
        elif ten == "dem":
            n = int(so[1]); x["dem"] = [round(s + 0.2 + (b - s - 0.6) * j / (n - 1), 3) for j in range(n)]
        elif ten in ("gio-dem", "gio-hoi"):
            x["o"] = [round(DOI[i] + 0.1 + k * 0.12, 3) for k in range(8)]
            x["dn"] = round(s + (b - s) * 0.5, 3)
        elif ten == "gio-6":
            x["o"] = [round(s + 0.3 + (b - s - 0.6) * k / 5, 3) for k in range(6)]
        elif ten == "tin":
            x["tin"] = [round(DOI[i] + 0.3, 3), round(s + (b - s) * 0.55, 3)]
    if c.get("cham"):
        x["cham"] = round(s + min(1.0, (b - s) * 0.55), 3)
    return x

def sfx_moi(KCV):   # tiếng động của khung mới: (tệp, giây, dài, âm lượng)
    out = []
    for k, c in zip(KCV, CHUYEN):
        x = k["x"]
        if c.get("man") and not k["dau"] and c["man"] != CHUYEN[k["i"] - 1].get("man"):
            out.append(("whoosh-short.mp3", k["a"] - 0.05, 0.5, 0.14))
        if c.get("soi"): out.append(("pop.mp3", k["s"] + 0.55, 0.4, 0.16))
        if "cham" in x: out.append(("click.mp3", x["cham"], 0.3, 0.32))
        out += [("pop.mp3", t, 0.4, 0.2) for t in x.get("lat", [])]
        if "gach" in x: out.append(("impact-bass-1.mp3", x["gach"], 0.6, 0.18))
        if "nhan" in x: out.append(("ping.mp3", x["nhan"], 0.8, 0.15))
        out += [("click-soft.mp3", t, 0.3, 0.26) for t in x.get("dem", [])]
        v = c.get("viec", "")
        if "rung" in v: out.append(("impact-bass-2.mp3", k["s"], 0.6, 0.16))
        if "gio-dem" in v: out += [("click-soft.mp3", t, 0.3, 0.14) for t in x["o"]] + [("pop.mp3", x["dn"], 0.4, 0.18)]
        if "gio-hoi" in v: out.append(("pop.mp3", k["s"] + 0.3, 0.4, 0.18))
        if "gio-2" in v: out += [("ping.mp3", k["s"] + 0.3, 0.8, 0.16), ("pop.mp3", k["s"] + 1.0, 0.4, 0.16)]
        if "gio-6" in v: out.append(("typing.mp3", k["s"] + 0.3, min(1.6, k["b"] - k["s"] - 0.3), 0.2))
        out += [("notification.mp3", t, 0.8, 0.22) for t in x.get("tin", [])]
        if v == "mo": out.append(("sparkle.mp3", k["s"] + 0.1, 1.0, 0.2))
    return out

def zoom_co(soi, zh=ZH):   # lòng thẻ phóng (rộng, cao) giữ đúng tỉ lệ vùng
    x0, y0, x1, y1 = soi
    rw, rh = (x1 - x0) / 100, (y1 - y0) / 100 * tuy("MAN_TL", 2124 / 976)
    w = ZW; h = w * rh / rw
    if h > zh:
        h = zh; w = h * rw / rh
    return w, h

def canh_dt(id, c):
    man, zm, cu = [], [], None
    dsi = [i for i, cc in enumerate(CHUYEN) if "ds" in cc]
    for i, cc in enumerate(CHUYEN):
        if cc["canh"] != id: continue
        if cc.get("man") and cc["man"] != cu:
            man.append(f'<img class="dtm" id="m{i}" src="{MAN[cc["man"]]}" />'); cu = cc["man"]
        if cc.get("soi"):
            x0, y0, x1, y1 = cc["soi"]
            man.append(f'<i class="vk dk" id="kh{i}" style="left:{x0}%;top:{y0}%;width:{x1 - x0:.1f}%;height:{y1 - y0:.1f}%"></i>')
            co_ds = bool(dsi) and dsi[0] <= i <= dsi[-1]
            zy = ZY if co_ds else ZY2
            w, h = zoom_co(cc["soi"], ZH if co_ds else ZH2); iw = w / ((x1 - x0) / 100); ih = iw * tuy("MAN_TL", 2124 / 976)
            g = f'<div class="ghi">{cc["ghi"]}</div>' if cc.get("ghi") else ""
            zm.append(f'<div class="zm" id="z{i}" style="left:{ZX + (ZW - w) / 2:.0f}px;top:{zy}px;width:{w + 12:.0f}px;height:{h + 12:.0f}px"><div class="zi">'
                      f'<img src="{MAN[cc["man"]]}" style="width:{iw:.1f}px;height:{ih:.1f}px;left:{-x0 / 100 * iw:.1f}px;top:{-y0 / 100 * ih:.1f}px" /></div>{g}</div>')
        if cc.get("cham"):
            x, y = cc["cham"]
            man.append(f'<i class="rp" id="rp{i}" style="left:{x}%;top:{y}%"></i>')
    nh = f'<span class="nh">{tuy("MAN_NHAN", "")}</span>' if tuy("MAN_NHAN", "") else ""
    return f'<div class="canh kc" id="k-{id}"><div class="dt"><div class="mw">{"".join(man)}{nh}</div></div>{"".join(zm)}</div>'

def canh_doi(id, c):
    the = c["the"]; n = len(the); mui = c.get("mui")
    gap = 74 if mui else 30
    w = 600 if n == 1 else (960 - gap * (n - 1)) / n
    x0 = 540 - w / 2 if n == 1 else 60
    icon = {1: 220, 2: 200, 3: 170}.get(n, 120)
    out = []
    for k, (anh, chu, phu) in enumerate(the):
        x = x0 + k * (w + gap)
        ph = f'<span>{phu.replace("|", "<br>")}</span>' if phu else ""
        dem = '<em class="so">1</em>' if c.get("dem") and k == 0 else ""
        out.append(f'<div class="the dc c{k}" style="left:{x:.0f}px;width:{w:.0f}px"><img src="{anh}" style="width:{icon}px;height:{icon}px" />'
                   f'<b>{chu.replace("|", "<br>")}</b>{dem}{ph}<i class="gc"></i></div>')
        if mui and k < n - 1:
            out.append(f'<svg class="mt m{k}" style="left:{x + w + 7:.0f}px;top:{DC_Y + 34 + icon / 2 - 30:.0f}px" viewBox="0 0 60 60"><path d="M8 30 L50 30 M34 14 L50 30 L34 46" /></svg>')
    g = f'<div class="dghi">{c["ghi"]}</div>' if c.get("ghi") else ""
    return f'<div class="canh kc n{n}" id="k-{id}">{"".join(out)}{g}</div>'

def canh_gio(id, c):
    cw = (960 - 7 * 14) / 8
    o = "".join(f'<div class="oh o{k}" style="left:{60 + k * (cw + 14):.1f}px;width:{cw:.1f}px"><span>{k + 1}</span><b>?</b>'
                f'<img src="assets/app/icon-ai.webp" /></div>' for k in range(8))
    nh = (f'<div class="gl g2" style="left:60px">2 tiếng<br><span>bàn ý tưởng<br>+ duyệt</span></div>'
          f'<div class="gl g6" style="left:{60 + 2 * (cw + 14):.0f}px">6 tiếng<br><span>chờ AI viết</span></div>')
    dn = f'<div class="the gdn">{c["dn"]}</div>' if c.get("dn") else ""
    tk = ('<div class="gtk">' + "".join(f'<img src="{f}" />' for f in c["tk"]) + f'<div class="tkn">{c["tk_nhan"]}</div></div>') if c.get("tk") else ""
    return f'<div class="canh kc" id="k-{id}">{o}{nh}{dn}{tk}</div>'

def canh_tin(id, c):
    hlx = lambda d: re.sub(r"`([^`]+)`", r'<span class="hl"><i></i><b>\1</b></span>', d)
    bb = "".join(f'<div class="bb b{k}"><span class="av"></span><p>{hlx(t)}</p></div>' for k, t in enumerate(c["tin"]))
    return (f'<div class="canh kc" id="k-{id}"><div class="the tin"><div class="th"><img src="assets/app/icon-family.webp" /><b>{c["ten"]}</b></div>{bb}'
            f'<div class="ch">{c["ghi"]}</div></div></div>')

def canh_hinh(id, c):
    w = 940; h = w * c["cao"] / c["rong"]
    o = lambda cls, x0, y0, x1, y1, t="": f'<i class="{cls}" style="left:{x0}%;top:{y0}%;width:{x1 - x0:.1f}%;height:{y1 - y0:.1f}%">{t}</i>'
    mk = "".join(o("mk", *r, "<b>?</b>") for r in c["che"])
    vk = "".join(o("vk", *r) for r in c["che"])
    return (f'<div class="canh kc" id="k-{id}"><div class="the hinh" style="left:{540 - w / 2 - 7:.0f}px;top:860px;width:{w + 14:.0f}px;height:{h + 14:.0f}px">'
            f'<img src="{c["anh"]}" />{mk}{vk}<span class="nh2">{c["nhan"]}</span></div></div>')

JS_LUU = '''      tl.to("#k-cta .repo", { opacity: 0, y: -20, duration: 0.18 }, CUOI - 0.1);
      pop("#k-cta .luu", CUOI + 0.05, 0.7);
'''

JS_MOI = r"""        // ----- khung mới: dt · doi · gio · tin · hinh -----
        man(p, k) {
          const im = $("#m" + k.i);
          if (im) tl.fromTo(im, { opacity: 0, x: k.dau ? 0 : 50 }, { opacity: 1, x: 0, duration: k.dau ? 0.01 : 0.25, ease: "power2.out", immediateRender: false }, k.a);
          const kh = $("#kh" + k.i), z = $("#z" + k.i), rp = $("#rp" + k.i), g = $("#z" + k.i + " .ghi");
          if (kh) { tl.to(kh, { scaleX: 1, duration: 0.3, ease: "power2.out" }, k.s + 0.35); tl.to(kh, { opacity: 0, duration: 0.15 }, k.z - 0.15); }
          if (z) { tl.fromTo(z, { opacity: 0, scale: 0.7, x: -60 }, { opacity: 1, scale: 1, x: 0, duration: 0.3, ease: "back.out(1.6)", immediateRender: false }, k.s + 0.55);
                   tl.to(z, { opacity: 0, duration: 0.15 }, k.z - 0.15); }
          if (g) tl.fromTo(g, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.22, ease: "power2.out", immediateRender: false }, k.s + 1.2);
          if (rp) tl.fromTo(rp, { opacity: 0.95, scale: 0.2 }, { opacity: 0, scale: 1.7, duration: 0.55, ease: "power2.out", immediateRender: false }, k.x.cham);
        },
        lat(p, k, ts) {
          ts.forEach((c, j) => {
            const t = k.x.lat[j];
            tl.fromTo(p + " .dc.c" + c, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.24, ease: "back.out(2.2)", immediateRender: false }, t);
            const m = $(p + " .mt.m" + (c - 1));
            if (m) tl.fromTo(m, { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.2, ease: "power2.out", immediateRender: false }, t - 0.12);
          });
        },
        nhan(p, k, ts) {
          ts.forEach(c => tl.to(p + " .dc.c" + c, { borderColor: "#6F00FF", backgroundColor: "#F1E8FF", scale: 1.06, duration: 0.2, ease: "back.out(2)" }, k.x.nhan));
        },
        gach(p, k, ts) {
          ts.forEach(c => { tl.to(p + " .dc.c" + c + " .gc", { scaleX: 1, duration: 0.22, ease: "power3.out" }, k.x.gach);
            tl.to(p + " .dc.c" + c, { x: 8, duration: 0.05, yoyo: true, repeat: 3 }, k.x.gach + 0.2); });
        },
        rung(p, k) {
          tl.to(p + " .dc", { x: 10, duration: 0.05, yoyo: true, repeat: 5 }, k.s);
          tl.to(p + " .dc", { opacity: 0.35, scale: 0.94, duration: 0.25 }, k.s + 0.4);
        },
        dem(p, k, [c, n]) {
          const so = $(p + " .dc.c" + c + " .so");
          k.x.dem.forEach((t, j) => { tl.set(so, { textContent: String(j + 1) }, t);
            tl.fromTo(so, { scale: 1.4 }, { scale: 1, duration: 0.16, ease: "power2.out", immediateRender: false }, t); });
        },
        "gio-dem"(p, k) {
          k.x.o.forEach((t, j) => tl.fromTo(p + " .oh.o" + j, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.22, ease: "back.out(2)", immediateRender: false }, t));
          if ($(p + " .gdn")) tl.fromTo(p + " .gdn", { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.25, ease: "power2.out", immediateRender: false }, k.x.dn);
        },
        "gio-hoi"(p, k) {
          if (k.dau) k.x.o.forEach((t, j) => tl.fromTo(p + " .oh.o" + j, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.22, ease: "back.out(2)", immediateRender: false }, t));
          else if ($(p + " .gdn")) tl.to(p + " .gdn", { opacity: 0, duration: 0.15 }, k.a);
          tl.fromTo(p + " .oh b", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.2, ease: "back.out(2.4)", stagger: 0.06, immediateRender: false }, k.s + 0.3);
        },
        "gio-2"(p, k) {
          [0, 1].forEach(j => { tl.to(p + " .oh.o" + j, { backgroundColor: "#6F00FF", duration: 0.2 }, k.s + 0.3 + j * 0.12);
            tl.to(p + " .oh.o" + j + " b", { opacity: 0, duration: 0.1 }, k.s + 0.3 + j * 0.12);
            tl.to(p + " .oh.o" + j + " span", { color: "#FFFFFF", duration: 0.1 }, k.s + 0.3 + j * 0.12); });
          tl.fromTo(p + " .gl.g2", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.25, ease: "power2.out", immediateRender: false }, k.s + 0.5);
          tl.fromTo(p + " .gtk img", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.22, ease: "back.out(2)", stagger: 0.1, immediateRender: false }, k.s + 1.0);
          tl.fromTo(p + " .gtk .tkn", { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, k.s + 1.5);
        },
        "gio-6"(p, k) {
          tl.to(p + " .gtk", { opacity: 0.25, duration: 0.2 }, k.a);
          k.x.o.forEach((t, j) => { const o = p + " .oh.o" + (j + 2);
            tl.to(o, { backgroundColor: "#131628", duration: 0.15 }, t); tl.to(o + " b", { opacity: 0, duration: 0.1 }, t);
            tl.to(o + " span", { color: "#C6C8D2", duration: 0.1 }, t);
            tl.fromTo(o + " img", { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.2, ease: "back.out(2.4)", immediateRender: false }, t + 0.05); });
          tl.fromTo(p + " .gl.g6", { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.25, ease: "power2.out", immediateRender: false }, k.x.o[0]);
        },
        tin(p, k) {
          k.x.tin.forEach((t, j) => tl.fromTo(p + " .bb.b" + j, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: 0.25, ease: "back.out(1.6)", immediateRender: false }, t));
          $$(p + " .bb .hl").forEach(e => { tl.fromTo(e.querySelector("i"), { scaleX: 0 }, { scaleX: 1, duration: R, ease: "power2.out", immediateRender: false }, k.x.tin[1] + 0.35);
            tl.fromTo(e.querySelector("b"), { opacity: 0 }, { opacity: 1, duration: 0.15, immediateRender: false }, k.x.tin[1] + 0.4); });
        },
        hinh(p, k) {
          tl.fromTo(p + " .hinh", { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(1.8)", immediateRender: false }, k.a + 0.1);
        },
        che(p, k) {
          tl.to(p + " .mk", { scale: 1.1, duration: 0.18, yoyo: true, repeat: 3, ease: "sine.inOut" }, k.s + 0.2);
        },
        mo(p, k) {
          tl.to(p + " .mk", { opacity: 0, scale: 1.3, duration: 0.2 }, k.s + 0.05);
          $$(p + " .hinh .vk").forEach((e, n) => tl.to(e, { scaleX: 1, duration: 0.3, ease: "power2.out" }, k.s + 0.15 + n * 0.2));
        },
"""

CSS_MOI = """
      /* ----- khung mới: điện thoại ảnh app · thẻ phóng · hàng thẻ · thanh 8 giờ · tin nhắn · ảnh cắt ----- */
      .dt { position:absolute; left:""" + str(DT_X) + """px; top:""" + str(DT_Y) + """px; width:""" + str(DT_W) + """px; padding:""" + str(DT_PAD) + """px; border-radius:64px; background:var(--ink);
        box-shadow:14px 14px 0 rgba(19,22,40,.25); }
      .dt .mw { position:relative; width:""" + str(MW_) + """px; height:""" + str(MH_) + """px; border-radius:52px; overflow:hidden; background:#E8F0FC; }
      .dtm { position:absolute; left:0; top:0; width:""" + str(MW_) + """px; height:""" + str(MH_) + """px; opacity:0; }
      .dt .nh { position:absolute; left:50%; bottom:18px; transform:translateX(-50%); padding:5px 14px; border-radius:10px; background:rgba(19,22,40,.86); color:#fff;
        font:600 19px/1.2 'BVP'; white-space:nowrap; z-index:5; }
      .dk { z-index:3; border-width:6px; }
      .rp { position:absolute; width:110px; height:110px; margin:-55px 0 0 -55px; border-radius:50%; border:9px solid var(--brand); background:rgba(111,0,255,.2); opacity:0; z-index:4; }
      .zm { position:absolute; background:var(--paper); border:6px solid var(--ink); border-radius:26px; box-shadow:12px 12px 0 var(--ink); opacity:0; transform-origin:0 50%; z-index:2; }
      .zm .zi { position:absolute; inset:0; border-radius:20px; overflow:hidden; } .zm .zi img { position:absolute; display:block; }
      .zm .ghi { position:absolute; left:-6px; top:calc(100% + 24px); padding:9px 20px 11px; border-radius:16px; background:var(--brand); color:#fff; font:800 32px/1.1 'BVP';
        border:4px solid var(--ink); box-shadow:5px 5px 0 var(--ink); white-space:nowrap; opacity:0; }
      .dc { position:absolute; top:""" + str(DC_Y) + """px; display:flex; flex-direction:column; align-items:center; gap:12px; padding:34px 18px 40px; text-align:center; opacity:0; }
      .dc img { display:block; object-fit:contain; }
      .dc b { font:800 54px/1.12 'BVP'; letter-spacing:-.02em; } .n3 .dc b { font-size:44px; } .n4 .dc b { font-size:32px; }
      .dc span { font:600 30px/1.3 'BVP'; color:var(--muted); } .n4 .dc span { font-size:24px; }
      .dc .so { font-style:normal; font:800 132px/1 'BVP'; color:var(--brand); letter-spacing:-.03em; }
      .dc .gc { position:absolute; left:-6%; top:44%; width:112%; height:20px; border-radius:10px; background:rgba(180,35,24,.86); transform:rotate(-12deg) scaleX(0);
        transform-origin:0 50%; }
      .mt { position:absolute; width:60px; height:60px; opacity:0; }
      .mt path { fill:none; stroke:var(--ink); stroke-width:8; stroke-linecap:round; stroke-linejoin:round; }
      .dghi { position:absolute; left:90px; width:900px; top:1290px; text-align:center; font:600 25px/1.3 'BVP'; color:var(--muted); }
      .oh { position:absolute; top:800px; height:170px; border:5px solid var(--ink); border-radius:18px; background:var(--paper); box-shadow:6px 6px 0 var(--ink); opacity:0; }
      .oh span { position:absolute; left:0; right:0; top:12px; text-align:center; font:700 26px/1 'BVP'; color:var(--muted); }
      .oh b { position:absolute; left:0; right:0; top:56px; text-align:center; font:800 78px/1 'BVP'; color:var(--brand); opacity:0; }
      .oh img { position:absolute; left:50%; top:62px; width:76px; height:76px; margin-left:-38px; opacity:0; }
      .gl { position:absolute; top:1004px; font:800 46px/1.1 'BVP'; white-space:nowrap; opacity:0; } .gl span { font:600 28px/1.25 'BVP'; color:var(--muted); }
      .gl.g2 { color:var(--brand); }
      .the.gdn { position:absolute; left:90px; top:1030px; width:900px; padding:24px 30px; font:600 38px/1.35 'BVP'; opacity:0; } .gdn b { color:var(--brand); font-weight:800; }
      .gtk { position:absolute; left:60px; top:1176px; display:flex; gap:12px; }
      .gtk img { display:block; width:86px; height:172px; object-fit:cover; object-position:top; border:4px solid var(--ink); border-radius:12px; opacity:0; }
      .gtk .tkn { position:absolute; left:0; top:186px; white-space:nowrap; font:600 22px/1 'BVP'; color:var(--muted); opacity:0; }
      .the.tin { position:absolute; left:90px; top:780px; width:900px; padding:28px 30px 24px; }
      .tin .th { display:flex; align-items:center; gap:16px; font:800 32px/1 'BVP'; padding-bottom:18px; border-bottom:4px solid var(--surface); }
      .tin .th img { width:64px; height:64px; }
      .bb { display:flex; align-items:flex-start; gap:16px; margin-top:22px; opacity:0; }
      .bb .av { width:58px; height:58px; border-radius:50%; flex:none; background:#F5A524; border:4px solid var(--ink); } .bb.b1 .av { background:#2A7DE1; }
      .bb p { padding:16px 24px; border-radius:6px 28px 28px 28px; background:#EEF0F5; font:700 38px/1.3 'BVP'; }
      .tin .ch { margin-top:22px; font:600 21px/1.3 'BVP'; color:var(--muted); }
      .the.hinh { position:absolute; padding:0; border-radius:24px; opacity:0; } .hinh img { display:block; width:100%; height:100%; border-radius:18px; }
      .hinh .mk { position:absolute; border-radius:8px; background:var(--ink); display:flex; align-items:center; justify-content:center; }
      .hinh .mk b { font:800 30px/1 'BVP'; color:#fff; }
      .hinh .nh2 { position:absolute; left:0; top:calc(100% + 18px); font:600 22px/1 'BVP'; color:var(--muted); white-space:nowrap; }"""

def html_ke_chuyen():
    I = list(range(len(CHUYEN)))
    Z = [DOI[i + 1] if i + 1 < len(DOI) else TONG for i in I]
    KCV = [dict(i=i, canh=c["canh"], viec=c.get("viec", "hien"), a=DOI[i], s=CAU[i][0], b=CAU[i][1], z=Z[i], ds=c.get("ds")) for i, c in enumerate(CHUYEN)]
    if MOI:   # khung mới: giờ từng việc tính một lần ở đây, JS và tiếng động dùng chung
        for x, c in zip(KCV, CHUYEN):
            x["dau"] = x["i"] == 0 or CHUYEN[x["i"] - 1]["canh"] != c["canh"]
            x["x"] = thoi(x["i"], c)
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
        px = min(104 if len(dong) == 1 else tuy("TIEU_2_DONG", 104), int(860 / (0.6 * dai)))
        hlx = lambda d: re.sub(r"`([^`]+)`", r'<span class="hl"><i></i><b>\1</b></span>', d)
        return f'<div class="tieu" id="t{i}" style="font-size:{px}px">' + "".join(f"<div>{hlx(d)}</div>" for d in dong) + "</div>"

    def viecs(id):
        return [v.split(":")[0] for c in CHUYEN if c["canh"] == id for v in c.get("viec", "hien").split("+")]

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
                f'<div class="repo"{co}>{CTA["tu"]}</div><div class="luu">{CTA.get("luu") or ""}</div>'
                f'<div class="gui9">{CTA["gui"]}<span class="hl"><i></i><b>{CTA["gui_hl"]}</b></span></div>'
                f'<div class="the dm"><div class="dmh"><span class="av">T</span><b>Tin nhắn riêng</b><i>từ Tony Hoang</i></div>{dm}</div></div>')

    LAM = dict(tv=canh_tv, bai=canh_bai, anh=canh_anh, web=canh_web, an=canh_an, so=canh_so, dt=canh_dt, doi=canh_doi, gio=canh_gio, tin=canh_tin, hinh=canh_hinh)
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
      for v in x["viec"].split("+"):
        ten, *so = v.split(":")
        if ten == "sau": SFX.append(("sparkle.mp3", x["s"] + 0.3, 1.0, 0.22))
        if ten == "ket-noi": SFX.append(("typing.mp3", x["s"] + 0.4, 1.6, 0.26))
        if ten == "tat": SFX += [("impact-bass-1.mp3", x["b"] - 0.35, 0.6, 0.18)]
        if ten == "do": SFX += [("impact-bass-1.mp3", x["b"] - 0.3, 0.6, 0.16), ("sparkle.mp3", x["b"] - 0.3, 1.0, 0.18)]
        if ten == "ban-dung":
            n = int(so[0]); SFX += [("click-soft.mp3", x["s"] + 0.9 + k * (x["b"] - x["s"] - 1.4) / (n - 1), 0.3, 0.3) for k in range(n)] + [("ping.mp3", x["b"] - 0.25, 0.8, 0.22)]
        if ten == "go-loi": SFX.append(("click.mp3", x["s"] + 0.8, 0.3, 0.3))
        if ten in ("the", "khien"): SFX.append(("pop.mp3", x["s"] + 0.3, 0.4, 0.2))
      if x["ds"] is not None: SFX.append(("ping.mp3", x["b"] - 0.2, 0.8, 0.16))
    SFX += SO_KQ["sfx"] + (sfx_moi(KCV) if MOI else [])
    am = "".join(f'<audio id="fx{k}" class="clip" src="assets/sfx/{f}" data-start="{t:.3f}" data-duration="{d}" data-track-index="{100 + k}" data-volume="{v}"></audio>'
                 for k, (f, t, d, v) in enumerate(SFX))

    DATA = dict(T=TONG, MIENG=MIENG, DOI=DOI, CHOP=CHOP, CAU=CAU, TT=[x[0] for x in TU], NET=[x[1] for x in TU], CAP=CAP, KC=KCV, CANHS=CANHS,
                CHUONG=CHUONG, DSX=DSX, CHAM=CHAM, CTA0=CTA0, TU_KHOA=CTA["tu"], MAY={k: c.get("may", "") for k, c in CANH.items()})
    js = JS_KC
    if MOI:
        js = js.replace("      const VIEC = {\n", "      const VIEC = {\n" + JS_MOI)
    if CTA.get("luu", "") is None:   # không có câu "lưu lại": chữ khoá giữ tới hết
        js = js.replace(JS_LUU, "")
    if SO_KQ["ops"]:
        DATA["OPS"] = SO_KQ["ops"]
        js = js.replace("      const VIEC = {\n", "      const VIEC = {\n        so() {},\n").replace(MOC_SO, MOC_SO + JS_SO)
    for k, v in DATA.items():
        js = js.replace(f"__{k}__", json.dumps(v, ensure_ascii=False))
    return (HTML_KC.replace("__TONG__", str(TONG)).replace("__CSS__", (CSS_KC + (SO_CSS if SO_KQ["ops"] else "") + (CSS_MOI if MOI else "") + tuy("CSS_THEM", "")).replace("__NX__", str(NX)))
            .replace("__THAN__", f"""<div class="th-mark">TONY HOANG<i>/</i><b>AI &amp; GROWTH</b></div>
      <div id="cong">{logo(tuy("CONG_LOGO", "x.svg"), "xl")}<span>{CONG}</span></div>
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

MOC_SO = """      KC.forEach(k => k.viec.split("+").forEach(v => { const [ten, ...ts] = v.split(":"); VIEC[ten]("#k-" + k.canh, k, ts); }));"""
JS_SO = """
      // ===== sơ đồ cây (kiểu so-do): tween dựng sẵn trong Python =====
      __OPS__.forEach(([s, t, d, a, b, e]) => {
        if (d === null) tl.set(s, a, t);
        else tl.fromTo(s, a, Object.assign({ duration: d, ease: e, immediateRender: false }, b), t);
      });"""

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
      KC.forEach(k => k.viec.split("+").forEach(v => { const [ten, ...ts] = v.split(":"); VIEC[ten]("#k-" + k.canh, k, ts); }));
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
      .sc .m, .sc .e {{ opacity:0; }}{CSS_CC}{CSS_TB}{CSS_BUOC}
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
      {"".join(f'<audio id="s{k}" class="clip" src="assets/sfx/impact-bass-1.mp3" data-start="{T_DAU[k]:.3f}" data-duration="0.6" data-track-index="{110+k}" data-volume="0.16"></audio>' for k in range(N))}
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

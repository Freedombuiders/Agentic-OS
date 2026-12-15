# Sinh comp/index.html (HyperFrames 1920x1080, 30 fps) + work/sfx.json cho bản phối.
# Mọi số trên hình lấy từ nguồn thật (xem SOURCE.md). Chạy: python3 scripts/build.py
import json, os

DUR = 180.0
VO = [3.4, 9.3, 15.3, 22.4, 30.4, 37.4, 46.0, 59.0, 72.0, 87.0, 100.0, 113.0, 125.0, 136.0, 144.0, 155.0, 161.0, 171.0]
VLEN = [3.12, 4.56, 6.40, 4.08, 5.84, 4.00, 6.40, 5.68, 10.48, 5.52, 6.48, 5.20, 6.64, 2.40, 3.36, 3.36, 4.80, 3.28]
def w(seg, off):  # mốc tuyệt đối của một chữ trong đoạn giọng seg (1-based)
    return round(VO[seg - 1] + off, 3)

# ---------- phụ đề: (đoạn, lệch, chữ, từ khoá cam) ----------
SUBS = [
 (1,0.0,"Tất cả những video này",[]),(1,1.0,"không có ai ngồi quay hay ngồi dựng.",["không có ai"]),
 (2,0.0,"Chúng được làm bởi một đội bot AI.",["đội bot AI"]),(2,1.85,"Và đây là cách hệ thống đó",[]),(2,2.9,"xây kênh với số lượng lớn.",["xây kênh","số lượng lớn"]),
 (3,0.0,"Muốn một kênh ra video đều mỗi ngày,",["mỗi ngày"]),(3,1.8,"bạn cần cả một ê-kíp:",["ê-kíp"]),(3,3.3,"người lên ý tưởng, người viết,",[]),(3,4.75,"người quay, người dựng, người đăng.",[]),
 (4,0.0,"Bốn kênh là bốn ê-kíp.",["bốn ê-kíp"]),(4,1.4,"Đó là lý do hầu hết doanh nghiệp",[]),(4,2.9,"bỏ cuộc sau vài tuần.",["bỏ cuộc"]),
 (5,0.0,"Ở đây, mỗi vị trí đó là một bot AI.",["bot AI"]),(5,2.1,"Có bot làm giám đốc, bot săn trend,",[]),(5,3.85,"bot viết, bot dựng, bot thiết kế.",[]),
 (6,0.0,"Mỗi sản phẩm đi qua bảy khâu,",["bảy khâu"]),(6,1.25,"giống một dây chuyền nhà máy.",["dây chuyền"]),(6,2.95,"Xem từng khâu nhé.",[]),
 (7,0.0,"Khâu một: săn trend.",["săn trend"]),(7,1.16,"Mỗi ngày bot quét các kênh lớn,",[]),(7,3.06,"xem video nào đang lên,",[]),(7,4.38,"rút ra công thức vì sao nó viral.",["công thức"]),
 (8,0.0,"Khâu hai: kịch bản.",["kịch bản"]),(8,0.95,"Bot viết lời, chia từng giây,",[]),(8,2.5,"chọn góc máy và câu kêu gọi bình luận,",[]),(8,4.1,"đúng giọng của từng kênh.",["đúng giọng"]),
 (9,0.0,"Khâu ba: tạo giọng và hình.",["giọng và hình"]),(9,1.25,"Giọng đọc được nhân bản từ người thật.",["nhân bản"]),(9,3.15,"Hình được gửi cho nhiều model AI chạy cùng lúc.",["cùng lúc"]),(9,5.8,"Chỉ từ hai ảnh đôi giày và một ảnh người mẫu,",[]),(9,8.25,"hệ thống ra sáu video quảng cáo khác nhau.",["sáu video"]),
 (10,0.0,"Khâu bốn: dựng video.",["dựng video"]),(10,1.12,"Bot cắt theo nhịp nhạc, thêm phụ đề,",[]),(10,2.87,"chữ động, logo thật",["logo thật"]),(10,3.96,"và hiệu ứng chuyển cảnh.",[]),
 (11,0.0,"Khâu năm, khâu quan trọng nhất:",[]),(11,1.75,"kiểm tra.",["kiểm tra"]),(11,2.4,"Bot soi từng khung hình, nghe lại từng câu.",[]),(11,4.8,"Sai một dấu cũng bị trả về làm lại.",["trả về làm lại"]),
 (12,0.0,"Khâu sáu: đóng gói.",["đóng gói"]),(12,1.15,"Mỗi video đều có ảnh bìa, caption",[]),(12,3.1,"và từ khóa riêng, sẵn sàng lên sóng.",["sẵn sàng lên sóng"]),
 (13,0.0,"Khâu bảy: đăng và đo.",["đăng và đo"]),(13,1.15,"Một bài lên mọi nền tảng cùng lúc.",["cùng lúc"]),(13,2.65,"Bot đọc số view để biết kiểu video nào thắng,",["thắng"]),(13,5.05,"rồi làm nhiều hơn kiểu đó.",[]),
 (14,0.0,"Rồi vòng lặp đó chạy lại.",["vòng lặp"]),(14,1.3,"Mỗi ngày. Không nghỉ.",["Không nghỉ"]),
 (15,0.0,"Một kênh sáu video mỗi ngày.",["sáu video"]),(15,1.4,"Một kênh ba bài.",["ba bài"]),(15,2.0,"Một kênh năm video.",["năm video"]),
 (16,0.0,"Đó là cách một hệ thống agentic",["agentic"]),(16,1.62,"xây kênh với số lượng lớn.",["xây kênh","số lượng lớn"]),
 (17,0.0,"Còn bạn?",[]),(17,0.7,"Bạn chỉ làm hai việc:",["hai việc"]),(17,1.65,"đặt mục tiêu, rồi bấm duyệt.",["đặt mục tiêu","bấm duyệt"]),(17,2.9,"Mọi bài đăng đều qua tay bạn trước.",[]),
 (18,0.0,"Muốn xem sơ đồ đầy đủ bảy khâu này?",["bảy khâu"]),(18,1.8,"Bình luận chữ: XAYKENH",["XAYKENH"]),
]

STAGES = ["SĂN TREND","KỊCH BẢN","GIỌNG & HÌNH","DỰNG","QC","ĐÓNG GÓI","ĐĂNG & ĐO"]
KT = [45.0, 58.0, 71.0, 86.0, 99.0, 112.0, 124.0]  # đầu mỗi khâu
KEND = 135.0

clips = []     # chuỗi HTML
js = []        # chuỗi lệnh timeline
sfx = []       # (thời điểm, loại)
ids = set()
def clip(id_, start, dur, inner, style="", z=10, tag="div", cls=""):
    assert id_ not in ids, id_; ids.add(id_)
    clips.append(f'<{tag} id="{id_}" class="clip {cls}" data-start="{start:.3f}" data-duration="{dur:.3f}" data-track-index="{z}" style="position:absolute;z-index:{z};{style}">{inner}</{tag}>')
def video(id_, src, start, dur, mstart=0.0, style="", z=10, cls=""):
    assert id_ not in ids, id_; ids.add(id_)
    clips.append(f'<video id="{id_}" class="clip {cls}" src="{src}" muted playsinline data-start="{start:.3f}" data-duration="{dur:.3f}" data-media-start="{mstart:.3f}" data-track-index="{z}" style="position:absolute;z-index:{z};{style}"></video>')
def T(s): js.append(s)
def hit(t, kind="hit", flash=0.55):
    sfx.append((round(t, 3), kind))
    if flash: T(f"flash({t:.3f},{flash});")
def whoosh(t): sfx.append((round(t, 3), "whoosh"))

def kw_html(text, kws):
    out = text
    for k in kws:
        out = out.replace(k, f'<em>{k}</em>', 1)
    return out

# ---------- NỀN ----------
import random
rnd = random.Random(42)
parts = ''.join(f'<i class="pt" id="pt{i}" style="left:{rnd.uniform(0,1920):.0f}px;top:{rnd.uniform(0,1080):.0f}px;width:{(s:=rnd.choice([2,3,3,4,6]))}px;height:{s}px;opacity:{rnd.uniform(.15,.55):.2f}"></i>' for i in range(46))
clip("bg", 0, DUR, f'<div class="grid"></div><div class="glow" id="glow"></div>{parts}', "inset:0", z=0)
T("tl.to('#bg .pt',{y:-260,x:40,duration:180,ease:'none',stagger:{each:0.0,from:'random'}},0);")
T("tl.fromTo('#glow',{xPercent:-8},{xPercent:8,duration:180,ease:'sine.inOut'},0);")

# lớp chớp trắng + vệt sáng cam (chuyển cảnh)
clip("fl", 0, DUR, '<div id="flw"></div>', "inset:0;pointer-events:none", z=90)
clip("sk", 0, DUR, '<div id="skb"></div>', "inset:0;overflow:hidden;pointer-events:none", z=89)
def streak(t):
    whoosh(t - 0.12)
    T(f"tl.fromTo('#skb',{{xPercent:-160,opacity:1}},{{xPercent:260,opacity:1,immediateRender:false,duration:0.42,ease:'power2.in'}},{t-0.2:.3f});tl.set('#skb',{{opacity:0}},{t+0.23:.3f});")
def glitch(t, red=False):
    sfx.append((round(t, 3), "glitch"))
    col = "rgba(255,40,40,.55)" if red else "rgba(255,106,26,.45)"
    T(f"tl.set('#glb',{{background:'{col}'}},{t:.3f});tl.fromTo('#gl',{{opacity:1}},{{opacity:0,immediateRender:false,duration:0.34,ease:'steps(6)'}},{t:.3f});")
    T(f"tl.fromTo('#gls',{{x:-18}},{{x:0,immediateRender:false,duration:0.34,ease:'steps(5)'}},{t:.3f});")
clip("gl", 0, DUR, '<div id="glb"></div><div id="gls"></div>', "inset:0;opacity:0;pointer-events:none;mix-blend-mode:screen", z=88)

# ---------- H1 · 0–3.2 · 12 nhát cắt video thật ----------
video("h1v", "assets/h1.mp4", 0, 3.2, 0, "left:0;top:0;width:1920px;height:1080px", z=5)
clip("h1f", 0, 3.2, '<div class="pframe" style="width:562px;height:1000px"></div><div class="h1n mono" id="h1n">#01</div>', "left:679px;top:40px;width:562px;height:1000px", z=6)
for k in range(12):
    t = k * 0.2667
    hit(t + 0.001, "tick", 0.32 if k else 0.0)
    T(f"tl.set('#h1n',{{textContent:'#{k+1:02d}'}},{t:.3f});")

# ---------- H2 · 3.2–9.0 · tường 122 video + bộ đếm ----------
video("wallA", "assets/wall.mp4", 3.2, 6.0, 0, "left:-490px;top:-260px;width:2900px;height:1600px", z=4)
T("tl.fromTo('#wallA',{scale:2.3,rotation:-4},{scale:0.8,rotation:0,duration:5.8,ease:'power3.inOut'},3.2);")
clip("vigA", 3.2, 11.8, '<div class="vig"></div>', "inset:0", z=7)
clip("cnt", 3.9, 5.1, '<div class="cntbox" id="cntb"><div class="cntl">VIDEO THÀNH PHẨM ĐÃ ĐĂNG</div><div class="cntn mono" id="cntn">0</div><div class="cnts">đếm thật trong KOL Studio · 4 kênh · 04/12/2026</div></div>', "left:0;top:0;width:1920px;height:1080px", z=20)
T("tl.from('#cntb',{scale:0.6,opacity:0,duration:0.35,ease:'back.out(2)'},3.9);")
T("var cv={v:0};tl.to(cv,{v:122,duration:3.0,ease:'power2.in',onUpdate:function(){document.getElementById('cntn').textContent=Math.round(cv.v)}},4.1);")
for k in range(14):
    sfx.append((round(4.1 + 3.0 * ((k + 1) / 14) ** 0.5, 3), "tick"))
hit(7.12, "hit", 0.6)
T("tl.fromTo('#cntn',{scale:1.35,color:'#FF6A1A'},{scale:1,color:'#ffffff',duration:0.5,ease:'power3.out'},7.12);")
clip("htr", 7.5, 1.5, '<div class="stamp" id="htrs">HÀNG TRĂM VIDEO</div>', "left:0;top:770px;width:1920px;text-align:center", z=21)
T("tl.from('#htrs',{scale:2.2,opacity:0,rotation:-6,duration:0.28,ease:'power4.in'},7.5);")
hit(7.78, "hit", 0.4)
streak(9.0)

# ---------- H3 · 9.0–15.0 · tiêu đề đập 3 nhịp ----------
video("wallB", "assets/wall.mp4", 9.0, 6.0, 3.5, "left:-490px;top:-260px;width:2900px;height:1600px", z=4)
T("tl.fromTo('#wallB',{scale:0.9,opacity:0.35},{scale:1.05,opacity:0.22,duration:6,ease:'none'},9.0);")
clip("ttl", 9.0, 6.0, '<div class="ttl"><div id="tt0" class="ttsmall">ĐÂY LÀ CÁCH MỘT</div><div id="tt1">HỆ THỐNG AGENTIC</div><div id="tt2" class="or">XÂY KÊNH</div><div id="tt3">SỐ LƯỢNG LỚN</div></div>', "left:0;top:0;width:1920px;height:1080px", z=20)
T(f"tl.from('#tt0',{{y:30,opacity:0,duration:0.3}},{w(2,1.9):.3f});")
for i, t in enumerate([w(2, 2.26), w(2, 2.96), w(2, 3.69)]):
    T(f"tl.from('#tt{i+1}',{{scale:2.6,opacity:0,duration:0.2,ease:'power4.in'}},{t-0.2:.3f});")
    hit(t, "hit" if i < 2 else "boom", 0.7)
    T(f"shake({t:.3f},14);")
T("tl.to('#ttl .ttl',{scale:1.06,duration:1.6,ease:'none'},13.4);")
streak(15.0)

# ---------- P1 · 15–22 · một kênh cần cả ê-kíp ----------
ROLES = [("Ý TƯỞNG", "bulb"), ("VIẾT", "pen"), ("QUAY", "cam"), ("DỰNG", "cut"), ("ĐĂNG", "send")]
ICON = {
 "bulb": '<path d="M24 6a12 12 0 0 0-7 21.7V33h14v-5.3A12 12 0 0 0 24 6zM18 37h12M20 41h8"/>',
 "pen": '<path d="M10 38l3-10L31 10l7 7-18 18-10 3zM28 13l7 7"/>',
 "cam": '<rect x="6" y="14" width="26" height="20" rx="3"/><path d="M32 21l10-6v18l-10-6z"/>',
 "cut": '<circle cx="13" cy="34" r="5"/><circle cx="35" cy="34" r="5"/><path d="M16 30L34 8M32 30L14 8"/>',
 "send": '<path d="M42 6L6 21l14 6 6 14z M20 27L42 6"/>',
}
def person(lbl, ic, cls=""):
    return f'<div class="pr {cls}"><div class="prh"><svg viewBox="0 0 48 48"><circle cx="24" cy="16" r="8"/><path d="M8 44c1-10 8-15 16-15s15 5 16 15"/></svg><div class="pri"><svg viewBox="0 0 48 48">{ICON[ic]}</svg></div></div><div class="prl">{lbl}</div></div>'
clip("p1h", 15.0, 7.0, '<div class="hdr"><span class="hdrs">MUỐN 1 KÊNH RA VIDEO MỖI NGÀY</span><span class="hdrb">CẦN CẢ MỘT <b>Ê-KÍP</b></span></div>', "left:0;top:150px;width:1920px", z=20)
T("tl.from('#p1h .hdrs',{y:40,opacity:0,duration:0.3,ease:'power3.out'},15.15);")
T(f"tl.from('#p1h .hdrb',{{scale:1.8,opacity:0,duration:0.22,ease:'power4.in'}},{w(3,2.83)-0.22:.3f});")
hit(w(3, 2.83), "hit", 0.4)
clip("p1r", 15.0, 7.0, '<div class="prrow">' + ''.join(person(l, i) for l, i in ROLES) + '</div>', "left:0;top:420px;width:1920px", z=20)
for i, off in enumerate([3.54, 4.28, 4.82, 5.36, 5.91]):
    t = w(3, off)
    T(f"tl.from('#p1r .pr:nth-child({i+1})',{{y:120,scale:0.4,opacity:0,duration:0.26,ease:'back.out(2.2)'}},{t-0.12:.3f});")
    sfx.append((round(t, 3), "click"))
streak(22.0)

# ---------- P2 · 22–30 · 4 kênh = 4 ê-kíp → bỏ cuộc ----------
cl = ''
for c in range(4):
    cl += f'<div class="clu" id="clu{c}"><div class="clut">KÊNH {c+1}</div><div class="clup">' + ''.join(person("", i, "sm") for _, i in ROLES) + '</div></div>'
clip("p2", 22.0, 8.0, f'<div class="clus">{cl}</div>', "left:0;top:250px;width:1920px", z=20)
for c in range(4):
    t = 22.15 + c * 0.32 if c < 3 else w(4, 0.79)
    T(f"tl.from('#clu{c}',{{scale:0.3,opacity:0,y:80,duration:0.26,ease:'back.out(2)'}},{t:.3f});")
    hit(t + 0.1, "hit" if c == 3 else "click", 0.25 if c == 3 else 0)
clip("p2b", 25.2, 4.8, '<div class="quit" id="quit">BỎ CUỘC SAU VÀI TUẦN</div>', "left:0;top:720px;width:1920px;text-align:center", z=22)
t = w(4, 2.95)
T(f"tl.to('#p2 .clu',{{filter:'grayscale(1) brightness(.55)',y:30,rotation:function(i){{return [-4,3,-2,5][i]}},duration:0.4,ease:'power2.in'}},{t:.3f});")
T(f"tl.to('#p2 .prh',{{borderColor:'#ff3c3c',duration:0.2}},{t:.3f});")
T(f"tl.from('#quit',{{scale:2.4,opacity:0,duration:0.2,ease:'power4.in'}},{t-0.05:.3f});")
glitch(t, True); hit(t + 0.1, "boom", 0.0); T(f"shake({t+0.1:.3f},18);")
glitch(29.75, True)
streak(30.2)

# ---------- T1 · 30–37 · mỗi vị trí là một bot AI (đội thật) ----------
def botcard(id_, av, name, role, extra=""):
    avh = f'<img src="assets/av/{av}" class="bav"/>' if av else f'<div class="bav mono2">{name[0]}</div>'
    return f'<div class="bot" id="{id_}">{avh}<div class="btx"><div class="bn">{name}</div><div class="br">{role}</div>{extra}</div></div>'
clip("t1o", 30.2, 6.9, '<img id="t1img" class="shot" src="assets/man/org-zoom.jpg" style="width:1140px"/>', "left:720px;top:190px", z=12)
T("tl.fromTo('#t1img',{rotationY:-24,rotationX:6,x:300,opacity:0,transformPerspective:1800},{rotationY:-14,x:0,opacity:1,duration:0.6,ease:'power3.out'},30.25);")
T("tl.to('#t1img',{rotationY:-8,scale:1.05,duration:6,ease:'none'},30.85);")
clip("t1h", 30.2, 6.9, '<div class="lbl">ĐỘI BOT AI · HỆ THỐNG THẬT</div>', "left:150px;top:160px", z=20)
T("tl.from('#t1h .lbl',{x:-80,opacity:0,duration:0.3},30.4);")
TEAM = [("t1b0","atlas.png","Elon","CEO · giám đốc",2.57),("t1b1",None,"Yiming","Trend Scout · săn trend",3.32),("t1b2","lyra.png","Jimmy","Content · viết",3.90),("t1b3","kai.png","Casey","Editor · dựng",4.37),("t1b4","iris.png","Jony","Design · thiết kế",4.95)]
clip("t1c", 30.2, 6.9, '<div class="bstack">' + ''.join(botcard(i, a, n, r) for i, a, n, r, _ in TEAM) + '</div>', "left:150px;top:230px", z=21)
for i, a, n, r, off in TEAM:
    t = w(5, off)
    T(f"tl.from('#{i}',{{x:-620,opacity:0,duration:0.28,ease:'back.out(1.6)'}},{t-0.16:.3f});")
    hit(t + 0.08, "hit", 0.18)
streak(37.2)

# ---------- T2 · 37–45 · 7 khâu như dây chuyền ----------
nodes = ''.join(f'<div class="nd" id="nd{i}"><div class="ndn mono">{i+1}</div><div class="ndl">{s}</div></div>' for i, s in enumerate(STAGES))
clip("t2", 37.2, 7.4, f'<div class="t2h">DÂY CHUYỀN <b>7 KHÂU</b></div><div class="t2ceo">{botcard("t2b","atlas.png","Elon","CEO · điều phối")}</div><div class="t2line" id="t2line"></div><div class="nds">{nodes}</div>', "left:0;top:0;width:1920px;height:1080px", z=20)
T("tl.from('#t2 .t2h',{y:-40,opacity:0,duration:0.3},37.3);")
T("tl.from('#t2b',{scale:0.5,opacity:0,duration:0.3,ease:'back.out(2)'},37.5);")
T("tl.from('#t2line',{scaleX:0,duration:1.6,ease:'power2.inOut'},38.2);")
for i in range(7):
    t = 38.25 + i * 0.27
    T(f"tl.from('#nd{i}',{{y:60,opacity:0,scale:0.6,duration:0.22,ease:'back.out(2)'}},{t:.3f});")
    T(f"tl.to('#nd{i}',{{borderColor:'#FF6A1A',boxShadow:'0 0 40px rgba(255,106,26,.55)',duration:0.15}},{t+0.15:.3f});")
    sfx.append((round(t + 0.1, 3), "tick"))
T("tl.to('#t2 .nds',{y:-500,scale:0.46,opacity:0,duration:0.55,ease:'power3.in'},44.0);")
T("tl.to('#t2 .t2h, #t2 .t2ceo, #t2line',{opacity:0,duration:0.3},43.9);")
whoosh(44.0)

# ---------- THANH TIẾN TRÌNH 7 KHÂU ----------
pills = ''.join(f'<div class="pl" id="pl{i}"><span class="plk">✓</span><span class="pln mono">{i+1}</span>{s}</div>' for i, s in enumerate(STAGES))
clip("bar", 44.3, 98.7, f'<div class="barw" id="barw">{pills}<div class="barf" id="barf"></div></div>', "left:96px;top:52px;width:1728px", z=60)
T("gsap.set('#barf',{scaleX:0});")
T("tl.from('#barw',{y:-90,opacity:0,duration:0.4,ease:'back.out(1.6)'},44.3);")
hit(44.6, "hit", 0.0)
for i, t in enumerate(KT):
    T(f"tl.to('#pl{i}',{{backgroundColor:'#FF6A1A',color:'#ffffff',borderColor:'#FF6A1A',boxShadow:'0 0 34px rgba(255,106,26,.7)',duration:0.2}},{t+0.05:.3f});")
    T(f"tl.fromTo('#barw',{{y:0}},{{y:10,immediateRender:false,duration:0.09,yoyo:true,repeat:1,ease:'power2.out'}},{t:.3f});")
    T(f"tl.to('#barf',{{scaleX:{(i+1)/7:.4f},duration:0.35,ease:'power3.out'}},{t:.3f});")
    end = KT[i + 1] if i < 6 else KEND
    T(f"tl.to('#pl{i}',{{backgroundColor:'#26221d',color:'#f3ece2',borderColor:'#5a5045',boxShadow:'0 0 0 rgba(0,0,0,0)',duration:0.2}},{end-0.1:.3f});")
    T(f"tl.to('#pl{i} .plk',{{width:22,opacity:1,duration:0.2}},{end-0.1:.3f});")
    sfx.append((round(end - 0.05, 3), "ding"))
# C1: thanh chạy vòng nhanh dần
for j, t in enumerate([135.6 + x for x in [0, .5, .9, 1.25, 1.55, 1.8, 2.0, 2.2, 2.38, 2.54, 2.68, 2.8, 2.92, 3.04]]):
    i = j % 7
    T(f"tl.to('#pl{i}',{{backgroundColor:'#FF6A1A',duration:0.06,yoyo:true,repeat:1}},{t:.3f});")
    sfx.append((round(t, 3), "tick"))

# ---------- khung trái của các khâu ----------
INFO = [
 ("Yiming · Trend Scout", None, "Quét Reels theo 4 từ khoá, đọc like và bình luận", "Bảng 165 bài + mẫu viral"),
 ("Jimmy · Content", "lyra.png", "Viết lời, chia nhịp, chọn hình, CTA từ khoá", "Kịch bản 7 nhịp · CTA “CHUOI”"),
 ("Casey · Editor", "kai.png", "Đọc giọng nhân bản, gửi ảnh cho nhiều model video", "6 video quảng cáo"),
 ("Casey · Editor", "kai.png", "Cắt theo nhịp, phụ đề, chữ động, logo thật", "Video 9:16 hoàn chỉnh"),
 ("Elon · CEO  +  Casey", "atlas.png", "Soi từng khung, nghe lại từng câu, đo âm lượng", "ĐẠT hoặc TRẢ VỀ"),
 ("Jony · Design", "iris.png", "Ảnh bìa, caption từng kênh, từ khoá", "Gói sẵn sàng đăng"),
 ("KOL Studio", "LOGO", "Đăng cùng lúc Facebook · Instagram · YouTube, đọc số view", "Biết kiểu video nào thắng"),
]
for i, (who, av, does, out) in enumerate(INFO):
    t0 = KT[i]; t1 = (KT[i + 1] if i < 6 else KEND)
    if i == 2: t1 = 80.6  # cảnh 6 quảng cáo phủ kín màn
    nm, rl = (who.split(" · ", 1) + [""])[:2]
    if av == "LOGO":
        avh = '<div class="bav logo"><img src="assets/logo/logo-mark-or.svg"/></div>'
    elif av:
        avh = f'<img src="assets/av/{av}" class="bav"/>'
    else:
        avh = f'<div class="bav mono2">{nm[0]}</div>'
    two = '<img src="assets/av/kai.png" class="bav b2"/>' if i == 4 else ''
    inner = (f'<div class="kh"><div class="khn mono">{i+1}</div><div class="kht"><div class="khs">KHÂU {i+1} / 7</div><div class="khb">{STAGES[i]}</div></div></div>'
             f'<div class="bot kb">{avh}{two}<div class="btx"><div class="bn">{nm}</div><div class="br">{rl or "nền tảng đăng"}</div></div></div>'
             f'<div class="kd"><div class="kdl">BOT LÀM</div><div class="kdt">{does}</div></div>'
             f'<div class="kd ko"><div class="kdl">RA</div><div class="kdt">{out}</div></div>')
    clip(f"k{i}l", t0, t1 - t0, inner, "left:120px;top:150px;width:620px", z=30)
    T(f"tl.from('#k{i}l .kh',{{x:-260,opacity:0,duration:0.3,ease:'power4.out'}},{t0+0.05:.3f});")
    T(f"tl.from('#k{i}l .khn',{{scale:2.6,duration:0.3,ease:'power4.out'}},{t0+0.05:.3f});")
    T(f"tl.from('#k{i}l .kb',{{x:-520,opacity:0,duration:0.3,ease:'back.out(1.5)'}},{t0+0.45:.3f});")
    T(f"tl.from('#k{i}l .kd',{{y:40,opacity:0,duration:0.3,stagger:0.35,ease:'power3.out'}},{t0+1.4:.3f});")
    T(f"tl.to('#k{i}l',{{x:-80,opacity:0,duration:0.22,ease:'power2.in'}},{t1-0.24:.3f});")
    hit(t0 + 0.08, "boom" if i == 4 else "hit", 0.5)
    sfx.append((round(t0 + 0.5, 3), "whoosh"))
    if i > 0: streak(t0)

def card3d(id_, src, start, dur, x, y, wpx, ry=-18, rx=4, z=12, extra="", enter=0.0):
    clip(id_, start, dur, f'<img class="shot" id="{id_}i" src="{src}" style="width:{wpx}px"/>{extra}', f"left:{x}px;top:{y}px;width:{wpx}px", z=z)
    T(f"tl.fromTo('#{id_}',{{rotationY:{ry*1.8:.1f},rotationX:{rx},x:420,z:-300,opacity:0,transformPerspective:2000}},{{rotationY:{ry},x:0,z:0,opacity:1,duration:0.55,ease:'power3.out'}},{start+enter:.3f});")
    T(f"tl.to('#{id_}',{{rotationY:{ry*0.6:.1f},duration:{dur-0.6:.2f},ease:'none'}},{start+enter+0.55:.3f});")
    whoosh(start + enter)

# ---------- K1 · 45–58 · săn trend ----------
card3d("k1c", "assets/card/k1-trend.png", 45.3, 12.5, 800, 190, 1000, ry=-18)
clip("k1ig", 45.9, 11.9, '<div class="lgt big"><img src="assets/logo/instagram.svg"/></div>', "left:1730px;top:150px", z=16)
T("tl.from('#k1ig .lgt',{scale:0,rotation:-30,duration:0.3,ease:'back.out(2.4)'},45.9);")
clip("k1n", 49.6, 8.2, '<div class="tag">165 bài quét · 154 bài đọc được số</div>', "left:880px;top:880px", z=17)
T("tl.from('#k1n .tag',{y:30,opacity:0,duration:0.25},49.6);")
clip("k1hl", 48.6, 9.2, '<div class="hlbox" id="k1hlb"></div>', "left:808px;top:628px;width:1000px;height:52px", z=15)
T("tl.from('#k1hlb',{scaleX:0,transformOrigin:'left center',duration:0.35,ease:'power3.out'},48.6);")
clip("k1f", w(7, 4.7), 58.0 - w(7, 4.7), '<div class="callout">CÔNG THỨC VIRAL: <b>CTA từ khoá bình luận</b></div>', "left:860px;top:800px", z=18)
T(f"tl.from('#k1f .callout',{{scale:1.6,opacity:0,duration:0.22,ease:'power4.in'}},{w(7,4.7)-0.2:.3f});")
hit(w(7, 4.7), "hit", 0.3)

# ---------- K2 · 58–71 · kịch bản ----------
clip("k2c", 58.3, 12.5, '<div class="scrollwin" id="k2w"><img id="k2i" src="assets/card/k2-script.png" style="width:1000px"/></div>', "left:780px;top:190px", z=12)
T("tl.fromTo('#k2c',{rotationY:-34,x:420,opacity:0,transformPerspective:2000},{rotationY:-16,x:0,opacity:1,duration:0.55,ease:'power3.out'},58.3);")
T("tl.to('#k2i',{y:-200,duration:11,ease:'none'},59.0);")
whoosh(58.3)
clip("k2e", 59.6, 11.1, botcard("k2eb", "atlas.png", "Elon", "CEO · duyệt lời"), "left:780px;top:790px", z=18)
T("tl.from('#k2eb',{x:300,opacity:0,duration:0.3,ease:'back.out(1.6)'},59.6);")
for j, (off, txt) in enumerate([(1.6, "chia từng giây"), (2.54, "chọn góc máy"), (3.66, "CTA bình luận"), (4.42, "đúng giọng kênh")]):
    clip(f"k2t{j}", w(8, off), 71.0 - w(8, off), f'<div class="chipx">{txt}</div>', f"left:{820 + j*250}px;top:150px", z=19)
    T(f"tl.from('#k2t{j} .chipx',{{y:-40,scale:0.5,opacity:0,duration:0.22,ease:'back.out(2)'}},{w(8,off)-0.1:.3f});")
    sfx.append((w(8, off), "click"))
video("k2v", "assets/rv/fl01.mp4", 65.3, 5.6, 0, "left:1500px;top:250px;width:315px;height:560px", z=20, cls="phone")
T("tl.from('#k2v',{y:700,rotation:12,duration:0.45,ease:'back.out(1.4)'},65.3);")
clip("k2vl", 65.6, 5.3, '<div class="tag sm">FL-01 · thành phẩm từ kịch bản này</div>', "left:1440px;top:830px", z=21)
hit(65.6, "hit", 0.25)

# ---------- K3 · 71–86 · giọng & hình ----------
bars = ''.join(f'<i style="height:{20 + 60 * abs(((k * 37) % 23) / 23 - 0.5) * 2:.0f}px"></i>' for k in range(36))
clip("k3w", w(9, 1.2), 80.4 - w(9, 1.2), f'<div class="wave"><div class="wl">GIỌNG NHÂN BẢN TỪ NGƯỜI THẬT</div><div class="wb" id="k3wb">{bars}</div></div>', "left:820px;top:170px", z=16)
T(f"tl.from('#k3w .wave',{{x:200,opacity:0,duration:0.3}},{w(9,1.2):.3f});")
T(f"tl.fromTo('#k3wb i',{{scaleY:0.2}},{{scaleY:1,duration:0.18,yoyo:true,repeat:24,stagger:0.03,ease:'sine.inOut'}},{w(9,1.3):.3f});")
card3d("k3c", "assets/card/k3-jobs.png", w(9, 3.1), 80.4 - w(9, 3.1), 820, 380, 960, ry=-12, z=12)
MODELS = [("kling-color.svg", "Kling 4.0"), ("grok.svg", "Grok Imagine 1.5"), (None, "WAN 3.0"), (None, "MAGI-2"), ("google-color.svg", "Veo 3.1"), ("minimax-color.svg", "MiniMax · giọng")]
mh = ''.join(f'<div class="mdl" id="md{j}">' + (f'<span class="lgt"><img src="assets/logo/{f}"/></span>' if f else '') + f'<span>{n}</span></div>' for j, (f, n) in enumerate(MODELS))
clip("k3m", w(9, 4.6), 80.4 - w(9, 4.6), f'<div class="mdls">{mh}</div>', "left:820px;top:300px;width:1000px", z=18)
for j in range(6):
    t = w(9, 4.69) + j * 0.14
    T(f"tl.from('#md{j}',{{y:-50,scale:0.4,opacity:0,duration:0.2,ease:'back.out(2.4)'}},{t:.3f});")
    sfx.append((round(t, 3), "click"))
clip("k3in", w(9, 6.3), 80.4 - w(9, 6.3), '<div class="callout">ĐẦU VÀO: <b>2 ảnh đôi giày + 1 ảnh người mẫu</b></div>', "left:840px;top:880px", z=19)
T(f"tl.from('#k3in .callout',{{scale:1.5,opacity:0,duration:0.22,ease:'power4.in'}},{w(9,6.3)-0.15:.3f});")
hit(w(9, 6.4), "hit", 0.25)
# 6 quảng cáo thật (đã chọn đoạn không lộ logo/tên hãng)
video("k3ads", "assets/k3ads.mp4", 80.6, 5.0, 0, "left:0;top:0;width:1920px;height:1080px", z=35)
T("tl.fromTo('#k3ads',{scale:1.6,opacity:0},{scale:1,opacity:1,duration:0.3,ease:'power4.out'},80.6);")
clip("k3t", 80.6, 5.0, '<div class="adt"><span class="adn mono" id="adn">6</span> VIDEO QUẢNG CÁO · 5 MODEL · CÙNG LÚC</div><div class="adl">' + ''.join(f'<span>{n}</span>' for n in ["Kling 4.0", "Grok Imagine 1.5", "WAN 3.0", "MAGI-2", "Veo 3.1", "Veo 3.1 · bản nhanh"]) + '</div>', "left:0;top:0;width:1920px;height:1080px", z=36)
T("tl.from('#k3t .adt',{y:-80,opacity:0,duration:0.3,ease:'back.out(1.6)'},80.8);")
T("tl.from('#k3t .adl span',{y:30,opacity:0,duration:0.2,stagger:0.08},81.0);")
hit(80.6, "boom", 0.8); T("shake(80.6,16);")

# ---------- K4 · 86–99 · dựng ----------
card3d("k4c", "assets/card/k4-code.png", 86.4, 12.4, 790, 200, 820, ry=16, z=12)
clip("k4lb", 86.9, 11.9, '<div class="tag sm">TRƯỚC · mã dựng HyperFrames</div>', "left:800px;top:150px", z=16)
video("k4v", "assets/rv/fl01.mp4", 87.2, 11.6, 0, "left:1500px;top:180px;width:360px;height:640px", z=20, cls="phone")
T("tl.from('#k4v',{x:500,rotation:10,duration:0.45,ease:'back.out(1.3)'},87.2);")
clip("k4lb2", 87.6, 11.2, '<div class="tag sm or">SAU · video thành phẩm</div>', "left:1530px;top:840px", z=21)
T("tl.from('#k4lb2 .tag',{y:30,opacity:0,duration:0.25},87.6);")
for j, (off, txt) in enumerate([(1.65, "cắt theo nhịp nhạc"), (2.50, "phụ đề"), (2.87, "chữ động"), (3.72, "logo thật"), (4.57, "chuyển cảnh")]):
    clip(f"k4t{j}", w(10, off), 99.0 - w(10, off), f'<div class="chipx">{txt}</div>', f"left:{[790,1115,1270,790,980][j]}px;top:{[740,740,740,810,810][j]}px", z=22)
    T(f"tl.from('#k4t{j} .chipx',{{scale:0.4,opacity:0,duration:0.2,ease:'back.out(2.4)'}},{w(10,off)-0.08:.3f});")
    hit(w(10, off), "click", 0.12)
T("tl.to('#k4v',{scale:1.08,duration:0.12,yoyo:true,repeat:1},93.5);"); hit(93.5, "hit", 0.2)

# ---------- K5 · 99–112 · QC ----------
card3d("k5s", "assets/card/k5-sheet.jpg", 99.4, 4.2, 860, 160, 520, ry=-16, z=12)
clip("k5sl", 99.9, 3.7, '<div class="tag sm">soi từng khung hình · contact sheet thật</div>', "left:1400px;top:220px", z=16)
clip("k5wh", 101.6, 2.0, '<div class="tag sm or">whisper nghe lại từng câu</div>', "left:1400px;top:300px", z=16)
card3d("k5q", "assets/card/k5-qc.png", 103.6, 4.2, 790, 200, 1040, ry=-10, z=13)
clip("k5x", w(11, 4.8), 107.8 - w(11, 4.8), '<div class="xst" id="k5xs">✕ SAI DẤU: “Đế” đọc thành “Để”</div>', "left:880px;top:650px", z=22)
T(f"tl.from('#k5xs',{{scale:2.5,opacity:0,rotation:-8,duration:0.18,ease:'power4.in'}},{w(11,4.8)-0.16:.3f});")
glitch(w(11, 4.85), True); hit(w(11, 4.85), "boom", 0.0); T(f"shake({w(11,4.85):.3f},16);")
clip("k5r", w(11, 5.53), 107.8 - w(11, 5.53), '<div class="xst rt" id="k5rs">TRẢ VỀ LÀM LẠI</div>', "left:1090px;top:760px", z=22)
T(f"tl.from('#k5rs',{{x:200,opacity:0,duration:0.2,ease:'power4.out'}},{w(11,5.53):.3f});")
card3d("k5o", "assets/card/k5-qcok.png", 107.8, 4.2, 790, 200, 1040, ry=-10, z=14)
clip("k5ok", 108.6, 3.4, '<div class="okst" id="k5oks">✓ QC ĐẠT</div>', "left:1360px;top:700px", z=22)
T("tl.from('#k5oks',{scale:2.4,opacity:0,rotation:6,duration:0.2,ease:'power4.in'},108.4);")
hit(108.6, "ding", 0.3)

# ---------- K6 · 112–124 · đóng gói ----------
th = ''.join(f'<img class="th" id="th{j}" src="assets/th/t{j+1}.jpg"/>' for j in range(6))
clip("k6t", 112.3, 11.5, f'<div class="ths">{th}</div>', "left:780px;top:190px;width:1080px;height:640px", z=12)
for j in range(6):
    t = 112.4 + j * 0.16
    T(f"tl.fromTo('#th{j}',{{y:700,rotation:{(j-2.5)*14},opacity:0}},{{y:{abs(j-2.5)*22:.0f},rotation:{(j-2.5)*6},opacity:1,duration:0.4,ease:'back.out(1.4)'}},{t:.3f});")
    sfx.append((round(t + 0.1, 3), "shutter"))
clip("k6tl", 112.8, 4.4, '<div class="tag sm or">ẢNH BÌA THẬT · do Jony · Design làm</div>', "left:800px;top:150px", z=16)
T("tl.to('#k6t .ths',{x:-260,scale:0.72,opacity:0.5,duration:0.45,ease:'power3.inOut'},117.1);")
card3d("k6c", "assets/card/k6-caption.png", 117.3, 6.5, 980, 220, 860, ry=-14, z=14)
for j, (off, txt) in enumerate([(2.11, "ảnh bìa"), (2.57, "caption"), (3.16, "từ khoá CHUOI")]):
    clip(f"k6x{j}", w(12, off), 124.0 - w(12, off), f'<div class="chipx">{txt}</div>', f"left:{800 + j*240}px;top:880px", z=22)
    T(f"tl.from('#k6x{j} .chipx',{{scale:0.4,opacity:0,duration:0.2,ease:'back.out(2.4)'}},{w(12,off)-0.08:.3f});")
    hit(w(12, off), "click", 0.1)

# ---------- K7 · 124–135 · đăng & đo ----------
clip("k7p", 124.3, 4.0, '<div class="zoomwin" id="k7z"><img src="assets/man/post-review.jpg" id="k7i"/></div>', "left:780px;top:180px", z=12)
T("tl.fromTo('#k7p',{rotationY:-30,x:400,opacity:0,transformPerspective:2000},{rotationY:-10,x:0,opacity:1,duration:0.5,ease:'power3.out'},124.3);")
T("tl.to('#k7i',{scale:1.9,x:330,y:-160,duration:0.7,ease:'power3.inOut'},126.0);")
whoosh(124.3)
for j, f in enumerate(["facebook-color.svg", "instagram.svg", "youtube-color.svg"]):
    clip(f"k7l{j}", 126.4 + j * 0.12, 1.9 - j * 0.12, f'<div class="lgt big"><img src="assets/logo/{f}"/></div>', f"left:{900 + j*170}px;top:820px", z=20)
    T(f"tl.from('#k7l{j} .lgt',{{y:-120,scale:0,duration:0.24,ease:'back.out(2.6)'}},{126.4 + j*0.12:.3f});")
    hit(126.45 + j * 0.12, "click", 0.15)
clip("k7lt", 126.7, 1.6, '<div class="tag or">1 BÀI · 3 NỀN TẢNG · CÙNG LÚC</div>', "left:1400px;top:845px", z=21)
clip("k7g", 128.3, 6.6, '<div class="zoomwin" id="k7gz"><img src="assets/man/genie-growth.jpg" id="k7gi"/></div><div class="hlbox" id="k7gh" style="position:absolute;left:24px;top:342px;width:250px;height:80px"></div>', "left:780px;top:180px", z=13)
T("tl.fromTo('#k7g',{rotationY:-30,x:400,opacity:0,transformPerspective:2000},{rotationY:-10,x:0,opacity:1,duration:0.45,ease:'power3.out'},128.3);")
T("tl.from('#k7gh',{scaleX:0,transformOrigin:'left center',duration:0.3},129.3);")
whoosh(128.3)
clip("k7gt", 129.5, 5.4, '<div class="callout">Kênh Genie: <b>56.233 lượt xem tăng thêm</b> · đọc từ KOL Studio</div>', "left:800px;top:880px", z=21)
T("tl.from('#k7gt .callout',{y:40,opacity:0,duration:0.25},129.5);")
hit(129.6, "hit", 0.2)
clip("k7w", w(13, 4.68), KEND - w(13, 4.68), '<div class="win">THẮNG → LÀM THÊM</div>', "left:1240px;top:720px", z=22)
T(f"tl.from('#k7w .win',{{scale:2,opacity:0,duration:0.2,ease:'power4.in'}},{w(13,4.68)-0.15:.3f});")
hit(w(13, 4.68), "hit", 0.3)
streak(135.0)

# ---------- C1 · 135–143 · vòng lặp tăng tốc ----------
ring = ''.join(f'<div class="rn" style="transform:rotate({i*360/7:.2f}deg) translateY(-300px) rotate({-i*360/7:.2f}deg)"><div class="rnn mono">{i+1}</div><div class="rnl">{s}</div></div>' for i, s in enumerate(STAGES))
clip("c1", 135.0, 8.0, f'<div class="ring" id="c1r"><div class="rc"></div>{ring}</div><div class="c1t" id="c1t">MỖI NGÀY<br><b>KHÔNG NGHỈ</b></div>', "left:0;top:0;width:1920px;height:1080px", z=20)
T("tl.from('#c1r',{scale:0.3,opacity:0,duration:0.4,ease:'back.out(1.6)'},135.1);")
T("tl.to('#c1r',{rotation:1080,duration:7.9,ease:'power3.in'},135.1);")
T("tl.to('#c1r .rnl',{rotation:-1080,duration:7.9,ease:'power3.in'},135.1);")
T(f"tl.from('#c1t',{{scale:2,opacity:0,duration:0.22,ease:'power4.in'}},{w(14,1.33)-0.2:.3f});")
hit(w(14, 1.91), "hit", 0.4)
for j, r in enumerate(["13", "15", "17", "19", "02", "11", "05", "20"]):
    t = 139.0 + j * 0.42
    x = 200 + (j % 4) * 420; y = 140 if j % 2 else 600
    video(f"c1v{j}", f"assets/rv/r{r}.mp4", t, 1.0, 1.0, f"left:{x}px;top:{y}px;width:180px;height:320px", z=24, cls="phone")
    T(f"tl.fromTo('#c1v{j}',{{scale:0.2,opacity:0,z:-800,transformPerspective:1200}},{{scale:1.6,opacity:1,z:200,duration:0.95,ease:'power2.in'}},{t:.3f});")
    whoosh(t)
streak(143.0)

# ---------- C2 · 143–152 · 3 kênh đang chạy ----------
CH = [("r06", "THẮNG AI", "6 video / ngày · giao 07:00", w(15, 0.4)), ("r10", "TRỌNG DOCON", "3 bài / ngày", w(15, 1.62)), ("r01", "GENIE", "5 video / ngày", w(15, 2.59))]
for j, (r, nm, rt, t) in enumerate(CH):
    x = 230 + j * 520
    video(f"c2v{j}", f"assets/rv/{r}.mp4", t - 0.2, 151.6 - t + 0.2, 0.5, f"left:{x}px;top:150px;width:360px;height:640px", z=20, cls="phone")
    clip(f"c2l{j}", t - 0.2, 151.6 - t + 0.2, f'<div class="chn">{nm}</div><div class="chr">{rt}</div>', f"left:{x-60}px;top:810px;width:480px;text-align:center", z=21)
    T(f"tl.fromTo('#c2v{j}',{{y:-900,rotation:{(j-1)*8}}},{{y:0,rotation:0,duration:0.22,ease:'power4.in'}},{t-0.2:.3f});")
    T(f"tl.from('#c2l{j}',{{y:60,opacity:0,duration:0.25}},{t:.3f});")
    hit(t, "boom" if j == 2 else "hit", 0.45); T(f"shake({t:.3f},12);")
# dồn lên trước cú drop
sfx.append((147.6, "riser"))
T("tl.to('#c2v0,#c2v1,#c2v2',{scale:1.08,duration:4,ease:'power2.in'},147.6);")
T("tl.to('#c2v0,#c2v1,#c2v2,#c2l0,#c2l1,#c2l2',{x:function(i){return [-30,0,30,-30,0,30][i]},duration:0.05,yoyo:true,repeat:39,ease:'none'},149.6);")
clip("blk", 151.6, 0.4, '', "inset:0;background:#000", z=95)

# ---------- C3 · 152–160 · DROP: tường nổ tung ----------
video("wallC", "assets/wall.mp4", 152.0, 8.0, 1.0, "left:-490px;top:-260px;width:2900px;height:1600px", z=4)
T("tl.fromTo('#wallC',{scale:4.0,rotation:8},{scale:0.7,rotation:0,duration:2.2,ease:'expo.out'},152.0);")
T("tl.to('#wallC',{scale:0.62,duration:5.8,ease:'none'},154.2);")
hit(152.0, "boom", 1.0); T("shake(152.0,30);")
for j, r in enumerate(["01", "03", "06", "09", "10", "12", "15", "18"]):
    import math
    ang = j * math.pi / 4
    video(f"c3v{j}", f"assets/rv/r{r}.mp4", 152.0, 1.6, 0.4, "left:870px;top:380px;width:180px;height:320px", z=24, cls="phone")
    T(f"tl.fromTo('#c3v{j}',{{x:0,y:0,scale:0.4,rotation:0}},{{x:{math.cos(ang)*1300:.0f},y:{math.sin(ang)*800:.0f},scale:1.8,rotation:{(j-4)*14},duration:1.5,ease:'power3.out'}},152.0);")
clip("vigC", 152.0, 25.0, '<div class="vig"></div>', "inset:0", z=7)
clip("c3n", 152.25, 2.75, '<div class="cntbox big2" id="c3b"><div class="cntn mono">122</div><div class="cntl">VIDEO ĐÃ ĐĂNG · 4 KÊNH</div></div>', "left:0;top:0;width:1920px;height:1080px", z=20)
T("tl.from('#c3b',{scale:3,opacity:0,duration:0.3,ease:'power4.in'},152.05);")
T("tl.to('#c3b',{scale:0.6,opacity:0,duration:0.25,ease:'power2.in'},154.75);")
clip("c3t", 155.0, 5.0, '<div class="ttl"><div id="c3t1">HỆ THỐNG AGENTIC</div><div id="c3t2" class="or">XÂY KÊNH</div><div id="c3t3">SỐ LƯỢNG LỚN</div></div>', "left:0;top:0;width:1920px;height:1080px", z=20)
for i, (k, off) in enumerate([("c3t1", 0.75), ("c3t2", 1.65), ("c3t3", 2.41)]):
    T(f"tl.from('#{k}',{{scale:2.6,opacity:0,duration:0.2,ease:'power4.in'}},{w(16,off)-0.2:.3f});")
    hit(w(16, off), "boom" if i == 2 else "hit", 0.6); T(f"shake({w(16,off):.3f},18);")
streak(160.0)

# ---------- E1 · 160–170 · chủ chỉ đặt mục tiêu + bấm duyệt ----------
clip("e1", 160.0, 10.0, '<div class="zoomwin big" id="e1z"><img src="assets/man/post-review.jpg" id="e1i"/><div class="cur" id="cur"><svg viewBox="0 0 24 24"><path d="M3 2l7 19 2.6-7.4L20 11z" fill="#fff" stroke="#111" stroke-width="1.4"/></svg></div><div class="rip" id="rip"></div></div>', "left:360px;top:150px", z=12)
T("tl.fromTo('#e1',{rotationX:24,y:200,opacity:0,transformPerspective:2000},{rotationX:6,y:0,opacity:1,duration:0.55,ease:'power3.out'},160.1);")
whoosh(160.1)
# nút Duyệt trong ảnh 2400x1500 ở (1860,1433) → khung 1200x750 ở (930,716)
T("tl.fromTo('#cur',{x:520,y:330},{x:925,y:712,duration:1.2,ease:'power2.inOut'},162.0);")
tc = w(17, 2.41)
T(f"tl.to('#cur',{{scale:0.82,duration:0.08,yoyo:true,repeat:1}},{tc:.3f});")
T(f"tl.fromTo('#rip',{{scale:0,opacity:0.9}},{{scale:3.2,opacity:0,duration:0.5,ease:'power2.out'}},{tc:.3f});")
sfx.append((tc, "click")); hit(tc + 0.05, "hit", 0.35)
T(f"tl.to('#e1',{{rotationX:0,scale:1.04,duration:0.4,ease:'back.out(2)'}},{tc:.3f});")
for j, (off, txt) in enumerate([(1.69, "① ĐẶT MỤC TIÊU"), (2.41, "② BẤM DUYỆT")]):
    clip(f"e1c{j}", w(17, off), 170.0 - w(17, off), f'<div class="step">{txt}</div>', f"left:{170 + j*0}px;top:{200 + j*120}px", z=22)
    T(f"tl.from('#e1c{j} .step',{{x:-300,opacity:0,duration:0.24,ease:'back.out(1.8)'}},{w(17,off)-0.1:.3f});")
clip("e1s", w(17, 2.93), 170.0 - w(17, 2.93), '<div class="okst">MỌI BÀI ĐĂNG QUA TAY BẠN</div>', "left:170px;top:440px", z=22)
T(f"tl.from('#e1s .okst',{{y:50,opacity:0,duration:0.25}},{w(17,2.93):.3f});")
streak(170.0)

# ---------- E2 · 170–177 · CTA XAYKENH ----------
video("wallD", "assets/wall.mp4", 170.0, 7.0, 2.0, "left:-490px;top:-260px;width:2900px;height:1600px", z=4)
T("tl.fromTo('#wallD',{scale:0.75,opacity:0.3},{scale:0.85,opacity:0.3,duration:7,ease:'none'},170.0);")
clip("e2", 170.0, 7.0, '<div class="cta"><div class="ctq" id="ctq">Muốn sơ đồ đầy đủ 7 khâu?</div><div class="ctl" id="ctl">BÌNH LUẬN</div><div class="ctb" id="ctb">XAYKENH</div></div>', "left:0;top:0;width:1920px;height:1080px", z=20)
T("tl.from('#ctq',{y:-50,opacity:0,duration:0.3},170.2);")
T(f"tl.from('#ctl',{{scale:1.6,opacity:0,duration:0.2}},{w(18,1.83)-0.15:.3f});")
T(f"tl.from('#ctb',{{scale:3,opacity:0,rotation:-6,duration:0.25,ease:'power4.in'}},{w(18,2.33)-0.25:.3f});")
hit(w(18, 2.33), "boom", 0.6); T(f"shake({w(18,2.33):.3f},16);")
T(f"tl.to('#ctb',{{scale:1.07,duration:0.27,yoyo:true,repeat:5,ease:'sine.inOut'}},{w(18,2.33)+0.4:.3f});")

# ---------- E3 · 177–180 · logo ----------
clip("e3", 177.0, 3.0, '<div class="lock"><img src="assets/logo/logo-lockup-on-ink.svg" id="e3l"/><div class="lt" id="e3t">AGENTIC OS · hệ thống xây kênh</div></div>', "inset:0;background:#141210", z=80)
T("tl.from('#e3l',{scale:0.7,opacity:0,duration:0.5,ease:'back.out(1.6)'},177.05);")
T("tl.from('#e3t',{y:30,opacity:0,duration:0.4},177.4);")
hit(177.05, "hit", 0.4)

# ---------- PHỤ ĐỀ ----------
for n, (seg, off, text, kws) in enumerate(SUBS):
    t = w(seg, off)
    nxt = [w(s, o) for s, o, _, _ in SUBS[n + 1:n + 2] if s == seg]
    end = nxt[0] if nxt else VO[seg - 1] + VLEN[seg - 1] + 0.25
    clip(f"s{n:02d}", t, end - t, f'<div class="sub"><span>{kw_html(text, kws)}</span></div>', "left:0;top:952px;width:1920px", z=70)
    T(f"tl.from('#s{n:02d} span',{{y:22,opacity:0,duration:0.12,ease:'power2.out'}},{t:.3f});")

# ---------- ghép file ----------
CSS = open('scripts/style.css', encoding='utf-8').read()
html = f'''<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=1920, height=1080">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>{CSS}</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="{DUR}" data-width="1920" data-height="1080">
{chr(10).join(clips)}
</div>
<script>
const tl=gsap.timeline({{paused:true}});
function flash(t,a){{tl.fromTo('#flw',{{opacity:a}},{{opacity:0,duration:0.22,ease:'power2.out',immediateRender:false}},t);}}
function shake(t,m){{tl.fromTo('#root',{{x:m,y:-m*0.6}},{{x:0,y:0,duration:0.32,ease:'elastic.out(1.2,0.3)',immediateRender:false}},t);}}
{chr(10).join(js)}
window.__timelines=window.__timelines||{{}};window.__timelines["main"]=tl;
</script></body></html>'''
open('comp/index.html', 'w', encoding='utf-8').write(html)
json.dump(sorted(sfx), open('work/sfx.json', 'w'), indent=0)
print(len(clips), 'clips', len(js), 'tweens', len(sfx), 'sfx')

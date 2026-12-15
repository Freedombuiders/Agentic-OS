"""Sinh hf/index.html cho reel Trọng Docon · OpenJarvis (04/12/2026), theo khuôn lam_comp_v6.py bài Google:
nền đen than lưới mờ, khung anh Trọng viền cam ở nửa dưới, motion graphic ở nửa trên, phụ đề kem có từ khoá trong
ô cam, footer "TRỌNG DOCON · AGENTIC OS" + Genbot. Dựng lại đủ các cảnh của reel gốc theo đúng thứ tự, chữ tiếng Việt.
Đọc out/plan.json (lam_base.py)."""
import html, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
plan = json.load(open(os.path.join(HERE, 'out', 'plan.json')))
DUR = plan['total']
S = {r['id']: r for r in plan['segs']}
OR, INK, CREAM = '#fa4616', '#141210', '#f7efd9'
LINES = {d['id']: d for d in json.load(open(os.path.join(HERE, 'voice', 'lines.json'), encoding='utf8'))}

# *từ khoá* hiện trong ô cam; mỗi câu một khoá
CHUNKS = {
    'N01': 'Phòng lab AI|của *Stanford*|vừa biến *Jarvis*|của Tony Stark|thành *sự thật*|*Claude* cài nó|cho bạn chỉ trong|*ba phút*|Và việc nó làm|vào sáng hôm sau|thì *quá đỉnh*',
    'N02': 'Nó tên là|*OpenJarvis*|Có sẵn trên *GitHub*|mã nguồn mở|*hoàn toàn*',
    'N03': 'Không biết code?|*Không sao*|Dán link vào|*Claude Code*|gõ đúng *bốn chữ*|Install this for me|Ba phút, *xong*',
    'N04': 'Giờ nối *Gmail*|*lịch*, *tin nhắn*|cả app đo|*giấc ngủ* của bạn vào|Vì đây mới là|phần *đỉnh nhất*',
    'N05': 'Sáng hôm sau|bạn mở *laptop*|và một giọng trợ lý|*cất lên*',
    'J01': 'Chào buổi sáng, sếp.',
    'J02': 'Sếp ngủ có *năm tiếng*.|Lại thế.',
    'J03': 'Bốn mươi email|về qua đêm.|*Ba mươi bảy* cái là rác.|*Ba cái* quan trọng.',
    'J04': 'Khách lớn nhất|cần bản đề xuất|trước *mười hai giờ trưa*.',
    'J05': 'Cuộc họp đầu tiên|bắt đầu sau|*bốn mươi bảy phút* nữa.',
    'J06': 'Và sếp ơi,|mẹ sếp đã nhắn tin.|*Hai lần.*',
    'N06': 'Bạn chưa phải mở|*một app nào*',
    'N07a': 'Giờ đoán xem|*Jarvis* tốn bao nhiêu|*mỗi tháng?*',
    'N07b': '*Không đồng*|Bộ não AI chạy ngay|trên *laptop* của bạn|Không cần *thuê bao*',
    'N08': 'Tony Stark|cần cả *tỉ đô*|Bạn chỉ cần|*một đường link*|Bình luận *JARVIS*|mình gửi bạn|cách cài',
}
for k, v in CHUNKS.items():   # chữ phụ đề phải khớp đúng lời hiện trong lines.json
    assert re.sub(r'[\s.,?:]', '', v.replace('*', '').replace('|', '')) == re.sub(r'[\s.,?:]', '', LINES[k]['hien']), k

clips, tl, scenes, BUSY = [], [], [], []
def clip(cid, t0, d, body, track=2, style=''):
    clips.append(f'<div id="{cid}" class="clip" data-start="{t0:.3f}" data-duration="{d:.3f}" data-track-index="{track}" style="{style}">{body}</div>')
def anim(s): tl.append(s)
def seg_end(sid): r = S[sid]; return r['start'] + r['len']
def scene(t0, t1, sub, mode='dark'): scenes.append((t0, t1, sub, mode))

def chunk_times():
    """Mốc từng cụm phụ đề: mốc câu lấy đúng từ plan (line_off), trong câu chia theo độ dài chữ."""
    out = []
    for sid, r in S.items():
        for li, lid in enumerate(r['line']):
            cs = CHUNKS[lid].split('|'); t0 = r['voice_start'] + r['line_off'][li]; d = r['line_len'][li]
            last_line = li == len(r['line']) - 1
            w = [len(c.replace('*', '')) + 4 for c in cs]; tot = sum(w); t = t0
            for j, c in enumerate(cs):
                cd = d * w[j] / tot
                if j < len(cs) - 1: end = t + cd
                elif last_line: end = min(seg_end(sid), t0 + d + 0.35)
                else: end = r['voice_start'] + r['line_off'][li + 1]
                out.append((sid, lid, j, c, t, end)); t += cd
    return out
CT = chunk_times()
def when(word, lid=None):
    return next(t for _, l, _, c, t, _ in CT if word in c.replace('*', '') and (lid is None or l == lid))
def line_t(lid):
    return next(t for _, l, j, _, t, _ in CT if l == lid and j == 0)

# ── khối dùng chung (như v6) ──
CHROME = 76
def browser(cid, t0, t1, x, y, w, ch, src, url, tab, icon=None, track=3):
    fav = f'<img src="assets/logos/{icon}"/>' if icon else ''
    body = (f'<div class="win" style="width:{w}px;height:{ch + CHROME}px">'
            f'<div class="tabs"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i>'
            f'<div class="tab">{fav}<span>{html.escape(tab)}</span><b>×</b></div><em>+</em></div>'
            f'<div class="nav"><span class="ar">‹ › ↻</span><div class="url">{html.escape(url)}</div><u></u></div></div>')
    d = t1 - t0
    clip(cid, t0, d, body, track=track, style=f'position:absolute;left:{x}px;top:{y}px;z-index:20')
    clips.append(f'<video id="{cid}v" class="clip demo" src="assets/footage/{src}" muted playsinline data-start="{t0:.3f}" '
                 f'data-duration="{d:.3f}" data-media-start="0" data-track-index="{track + 1}" '
                 f'style="position:absolute;left:{x}px;top:{y + CHROME}px;width:{w}px;height:{ch}px;object-fit:contain;'
                 f'border-radius:0 0 16px 16px;background:{INK};z-index:21"></video>')
    anim(f'tl.from(["#{cid}","#{cid}v"],{{y:"+=46",opacity:0,duration:.3,ease:"power3.out"}},{t0:.3f});')

FX, FY, FW = 100, 1150, 880
SC = FW / 1080
def trong_frame(cid, t0, t1):
    BUSY.append((t0, t1))
    vy = round(FY - 200 * SC)
    clips.append(f'<video id="{cid}" class="clip" src="assets/base.mp4" muted playsinline data-start="{t0:.3f}" data-duration="{t1-t0:.3f}" '
                 f'data-media-start="{t0:.3f}" data-track-index="1" style="position:absolute;left:{FX}px;top:{vy}px;width:{FW}px;height:{round(1920*SC)}px;'
                 f'clip-path:inset({FY - vy}px 0 0 0 round 22px 22px 0 0);z-index:10"></video>')
    hd = ''.join(f'<i class="hd" style="left:{x}px;top:{y}px"></i>' for x, y in [(-12, -12), (FW / 2 - 12, -12), (FW - 12, -12), (-12, 300), (FW - 12, 300)])
    clip(f'{cid}f', t0, t1 - t0, f'<div class="tf" style="width:{FW}px;height:{1920 - FY + 40}px">{hd}</div>', track=2,
         style=f'position:absolute;left:{FX}px;top:{FY}px;z-index:11')

TK_SUB = 1040
def center(cid, t0, t1, body, top, track=3, z=20, pop='scale'):
    clip(cid, t0, t1 - t0, body, track=track, style=f'position:absolute;left:0;right:0;top:{top}px;z-index:{z};display:flex;justify-content:center')
    if pop == 'scale': anim(f'tl.from("#{cid}>*",{{scale:.6,opacity:0,duration:.32,ease:"back.out(2)"}},{t0:.3f});')
    elif pop == 'up': anim(f'tl.from("#{cid}>*",{{y:40,opacity:0,duration:.3,ease:"power3.out"}},{t0:.3f});')

def orb(cid, t0, t1, top, size=340, label=None, speaking=False, track=3):
    """Lõi Jarvis phát sáng, đổi sang tông cam. Vòng quay và nhịp thở chạy theo thời lượng cảnh."""
    lab = f'<div class="olab">{label}</div>' if label else ''
    wave = ''
    if speaking:
        wave = '<div class="wave">' + ''.join(f'<i style="height:{h}px"></i>' for h in [18, 34, 56, 30, 72, 44, 90, 52, 70, 36, 60, 28, 46, 20]) + '</div>'
    body = (f'<div class="orbw" style="width:{size * 1.9:.0f}px"><div class="orb" style="width:{size}px;height:{size}px">'
            f'<i class="ring r1"></i><i class="ring r2"></i><i class="ring r3"></i><b class="core"></b></div>{wave}{lab}</div>')
    center(cid, t0, t1, body, top, track=track)
    d = t1 - t0
    anim(f'tl.to("#{cid} .r1",{{rotation:{int(d * 40)},duration:{d:.3f},ease:"none"}},{t0:.3f});')
    anim(f'tl.to("#{cid} .r2",{{rotation:{-int(d * 26)},duration:{d:.3f},ease:"none"}},{t0:.3f});')
    n = max(1, int(d / (.42 if speaking else 1.2)))
    anim(f'tl.to("#{cid} .core",{{scale:{1.12 if speaking else 1.06},duration:{d / n / 2:.3f},repeat:{n * 2 - 1},yoyo:true,ease:"sine.inOut"}},{t0:.3f});')
    if speaking:
        anim(f'tl.to("#{cid} .wave i",{{scaleY:.25,duration:.16,repeat:{int(d / .16) - 1},yoyo:true,stagger:{{each:.05,from:"center"}},ease:"sine.inOut"}},{t0:.3f});')

def node(logo, lab, sub=''):
    s = f'<small>{html.escape(sub)}</small>' if sub else ''
    return f'<div class="node"><div class="nl"><img src="assets/logos/{logo}"/><em>✓</em></div><span>{html.escape(lab)}</span>{s}</div>'
APPS = [('gmail.png', 'Gmail'), ('calendar.png', 'Lịch'), ('messages.png', 'Tin nhắn'), ('oura.png', 'Giấc ngủ')]

def hub(cid, t0, t1, top, checks, size=210, gapx=620, gapy=330, subs=None, track=4):
    """Sơ đồ kết nối: 4 app quanh lõi Jarvis (Gmail · Lịch trên, Tin nhắn · Giấc ngủ dưới), dây sáng + dấu ✓ theo lời."""
    pos = [(-1, -1), (1, -1), (-1, 1), (1, 1)]
    ns = ''
    for k, ((lg, lb), (sx, sy)) in enumerate(zip(APPS, pos)):
        x = 540 + sx * gapx / 2 - size / 2; y = sy * gapy / 2 + gapy / 2
        ns += f'<div class="hn" id="{cid}n{k}" style="left:{x:.0f}px;top:{y:.0f}px;width:{size}px">{node(lg, lb, (subs or [""] * 4)[k])}</div>'
    lines = ''.join(f'<line id="{cid}l{k}" x1="540" y1="{gapy / 2 + 60:.0f}" x2="{540 + sx * gapx / 2:.0f}" y2="{sy * gapy / 2 + gapy / 2 + 60:.0f}"/>' for k, (sx, sy) in enumerate(pos))
    clip(cid, t0, t1 - t0, f'<svg class="wires" width="1080" height="{gapy + 200}">{lines}</svg>{ns}', track=track,
         style=f'position:absolute;left:0;top:{top}px;width:1080px;height:{gapy + 200}px;z-index:19')
    anim(f'tl.from("#{cid} .hn",{{scale:.4,opacity:0,duration:.3,stagger:.08,ease:"back.out(2)"}},{t0:.3f});')
    for k, tk in enumerate(checks):
        if tk is None: continue
        anim(f'tl.to("#{cid}l{k}",{{stroke:"{OR}",strokeOpacity:1,duration:.2}},{tk:.3f});')
        anim(f'tl.to("#{cid}n{k} em",{{scale:1,opacity:1,duration:.25,ease:"back.out(3)"}},{tk:.3f});')
        anim(f'tl.fromTo("#{cid}n{k} .nl",{{scale:1}},{{scale:1.15,duration:.15,yoyo:true,repeat:1}},{tk:.3f});')

# ── nền + Genbot (như v6) ──
clip('paper', 0, DUR, '<div class="paper"><i class="arc a1"></i><i class="arc a2"></i><div class="ruler"></div></div>', track=0,
     style='position:absolute;inset:0;z-index:0')
clip('gbot', 0, DUR, '<img class="gbot" src="assets/brand/genbot.png"/>', track=9, style='position:absolute;right:34px;top:34px;z-index:5')

# ── s01 hook: lõi Jarvis → đồng hồ 3:00 → lõi Jarvis ──
a, b = S['s01']['start'], seg_end('s01')
t_cl, t_mor = when('Claude cài nó'), when('Và việc nó làm')
orb('o1', a, t_cl, 330, size=330, label='PHÒNG LAB AI STANFORD VỪA TẠO RA')
center('k1', t_cl, t_mor, '<div class="clock"><svg width="460" height="460"><circle cx="230" cy="230" r="205" class="trk"/><circle cx="230" cy="230" r="205" class="prg" id="k1p"/></svg>'
       '<div class="cnum">3:00</div><div class="clab">PHÚT · TỪ CÀI ĐẶT TỚI XONG</div></div>', 300)
anim(f'tl.fromTo("#k1p",{{strokeDashoffset:1288}},{{strokeDashoffset:0,duration:{t_mor - t_cl:.3f},ease:"none"}},{t_cl:.3f});')
orb('o1b', t_mor, b, 330, size=330, label='SÁNG HÔM SAU…')
scene(a, b, TK_SUB); trong_frame('tr1', a, b)

# ── s02 OpenJarvis trên GitHub: quay trang thật, highlight cam ──
a, b = S['s02']['start'], seg_end('s02')
clip('p2', a, b - a, '<div class="pill">MÃ NGUỒN MỞ · 20 NGHÌN SAO</div>', track=6, style='position:absolute;left:0;right:0;top:200px;z-index:30;display:flex;justify-content:center')
anim(f'tl.from("#p2 .pill",{{y:20,opacity:0,duration:.25}},{when("mã nguồn mở"):.3f});')
browser('g2', a, b, 60, 300, 960, 610, 'rec-gh.mp4', 'github.com/open-jarvis/OpenJarvis', 'GitHub - open-jarvis/OpenJarvis: Personal AI, On Personal Devices', 'github.png')
scene(a, b, TK_SUB); trong_frame('tr2', a, b)

# ── s03 Không phải dân code? → Claude Code: dán link, gõ "Install this for me" ──
a, b = S['s03']['start'], seg_end('s03')
t_paste, t_type, t_done = when('Dán link vào'), when('gõ đúng bốn chữ'), when('Ba phút, xong')
t_ins = when('Install this for me')
center('h3', a, t_paste, '<div class="big">Không phải<br/><span class="kw">dân code?</span></div>', 420)
CMD = 'Install this for me'
typed = ''.join(f'<i>{html.escape(ch)}</i>' for ch in CMD)
term = (f'<div class="term"><div class="tbar2"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span>Claude Code</span></div>'
        f'<div class="tbody"><div class="tl" id="c3l1"><b>&gt;</b> <span class="lnk">github.com/open-jarvis/OpenJarvis</span></div>'
        f'<div class="tl" id="c3l2"><b>&gt;</b> <span class="typ">{typed}</span><u class="caret"></u></div>'
        f'<div class="tvi" id="c3vi">“Cài cái này cho tôi”</div>'
        f'<div class="tl ok" id="c3l3">✓ Đã cài OpenJarvis · <span class="kwo">3 phút</span></div></div></div>')
center('c3', t_paste, b, term, 320, pop='up')
anim(f'tl.set("#c3l1",{{opacity:0}},{t_paste:.3f});tl.to("#c3l1",{{opacity:1,duration:.15}},{t_paste + .35:.3f});')
anim(f'tl.from("#c3l1 .lnk",{{backgroundColor:"rgba(250,70,22,.55)",duration:.6}},{t_paste + .35:.3f});')
anim(f'tl.set("#c3 .typ i",{{opacity:0}},{t_paste:.3f});tl.to("#c3 .typ i",{{opacity:1,duration:.01,stagger:{min(.07, (t_done - t_ins - .3) / len(CMD)):.3f}}},{t_ins:.3f});')
anim(f'tl.set(["#c3vi","#c3l3"],{{opacity:0}},{t_paste:.3f});tl.to("#c3vi",{{opacity:1,y:0,duration:.25}},{t_ins + .6:.3f});')
anim(f'tl.fromTo("#c3l3",{{opacity:0,x:-20}},{{opacity:1,x:0,duration:.3,ease:"back.out(2)"}},{t_done:.3f});')
clip('c3c', t_type, t_ins - t_type, '<div class="pill">4 CHỮ</div>', track=6, style='position:absolute;left:0;right:0;top:220px;z-index:30;display:flex;justify-content:center')
scene(a, b, TK_SUB); trong_frame('tr3', a, b)

# ── s04 nối Gmail · Lịch · Tin nhắn · Giấc ngủ (logo thật) ──
a, b = S['s04']['start'], seg_end('s04')
orb('o4', a, b, 395, size=200)
hub('hb4', a, b, 230, [when('Giờ nối Gmail') + .35, when('lịch, tin nhắn') + .1, when('lịch, tin nhắn') + .55, when('giấc ngủ của bạn') + .1], size=200, gapx=700, gapy=420)
scene(a, b, TK_SUB); trong_frame('tr4', a, b)

# ── s05 8:13 sáng, mở laptop (voice-over, footer kênh) ──
a, b = S['s05']['start'], seg_end('s05')
center('t5', a, b, '<div class="tod"><div class="tnum">8:13</div><div class="tlab">SÁNG THỨ BA</div></div>', 260, pop='up')
lap = ('<div class="lap"><div class="lid" id="lid5"><div class="scr"><b class="glow"></b></div></div><div class="base"></div></div>')
center('l5', a, b, lap, 820, pop='up')
anim(f'tl.fromTo("#lid5",{{rotationX:-88}},{{rotationX:0,duration:.9,ease:"power2.out"}},{a + .35:.3f});')
anim(f'tl.fromTo("#l5 .glow",{{opacity:0,scale:.4}},{{opacity:1,scale:1,duration:.5}},{when("và một giọng trợ lý"):.3f});')
scene(a, b, 1500)

# ── s06 Jarvis đọc bản tin sáng: lõi nói + 4 app + thẻ theo từng câu ──
a, b = S['s06']['start'], seg_end('s06')
J = {k: line_t(k) for k in ('J01', 'J02', 'J03', 'J04', 'J05', 'J06')}
orb('o6', a, b, 205, size=230, label='JARVIS · ĐANG NÓI', speaking=True)
hub('hb6', a, b, 140, [J['J03'] + .1, J['J05'] + .1, J['J06'] + .4, J['J02'] + .1], size=150, gapx=830, gapy=330,
    subs=['40 thư mới', '3 lịch hẹn', '2 chưa đọc', 'đêm qua'])
CARD_Y = 1080
def jcard(cid, t0, t1, body):
    center(cid, t0, t1, f'<div class="jc">{body}</div>', CARD_Y, track=5, pop='up')
jcard('j1', J['J01'], J['J02'], '<div class="jh">08:13 · BẢN TIN BUỔI SÁNG</div><div class="jbig">Chào buổi sáng, <span class="o">sếp</span></div>')
bars = ''.join(f'<i style="height:{h}px" class="{"o" if k >= 5 else ""}"></i>' for k, h in enumerate([120, 150, 132, 160, 140, 70, 64]))
jcard('j2', J['J02'], J['J03'], f'<div class="jh">GIẤC NGỦ · ĐÊM QUA</div><div class="jrow"><div class="jbig n"><span id="j2n">5</span><small>tiếng</small></div><div class="bars">{bars}</div></div><div class="jsub">Lại ngủ ít · mục tiêu 8 tiếng</div>')
anim(f'tl.from("#j2 .bars i",{{scaleY:0,transformOrigin:"50% 100%",duration:.3,stagger:.05}},{J["J02"] + .2:.3f});')
dots = ''.join(f'<i id="j3d{k}"></i>' for k in range(40))
jcard('j3', J['J03'], J['J04'], f'<div class="jh">HỘP THƯ · QUA ĐÊM</div><div class="jrow"><div class="jbig n"><span id="j3n">40</span><small id="j3s">thư mới</small></div><div class="dots">{dots}</div></div>'
      f'<div class="jsub"><span class="gr">37 rác</span> · <span class="o">3 quan trọng</span></div>')
t37, t3 = when('Ba mươi bảy', 'J03'), when('Ba cái', 'J03')
anim(f'tl.from("#j3 .dots i",{{scale:0,duration:.15,stagger:.012}},{J["J03"] + .1:.3f});')
junk = ",".join('"#j3d%d"' % k for k in range(40) if k not in (4, 17, 29))
anim(f'tl.to([{junk}],{{backgroundColor:"#3a3530",duration:.25,stagger:.008}},{t37:.3f});')
anim(f'tl.to(["#j3d4","#j3d17","#j3d29"],{{backgroundColor:"{OR}",scale:1.35,duration:.25}},{t3:.3f});')
anim(f'tl.set("#j3 .jsub",{{opacity:0}},{J["J03"]:.3f});tl.to("#j3 .jsub",{{opacity:1,duration:.2}},{t37:.3f});')
jcard('j4', J['J04'], J['J05'], '<div class="jh">KHÁCH HÀNG LỚN NHẤT <span class="tag">ƯU TIÊN</span></div><div class="jmid">Cần bản đề xuất cuối cùng</div>'
      '<div class="dl"><div class="dlb"><i id="j4b"></i></div><span class="due">HẠN 12:00</span></div><div class="jsub">còn 3 giờ 47 phút</div>')
anim(f'tl.fromTo("#j4b",{{width:"0%"}},{{width:"62%",duration:1.2,ease:"power2.out"}},{J["J04"] + .2:.3f});')
jcard('j5', J['J05'], J['J06'], '<div class="jh">CUỘC HỌP ĐẦU TIÊN</div><div class="jrow"><div class="jbig n">9:00</div><div class="cd"><b id="j5n">47</b><small>phút nữa</small></div></div>')
jcard('j6', J['J06'], b, '<div class="jh"><img class="mi" src="assets/logos/messages.png"/>TIN NHẮN</div><div class="jrow msg"><div class="av">M</div><div><div class="jmid">Mẹ</div><div class="jsub" style="margin:0">đã nhắn cho sếp</div></div><div class="badge" id="j6b">2</div></div>')
anim(f'tl.from("#j6b",{{scale:0,duration:.35,ease:"back.out(3)"}},{when("Hai lần.", "J06"):.3f});')
scene(a, b, 940, 'jarvis')

# ── s07 tóm tắt: 0 app phải mở ──
a, b = S['s07']['start'], seg_end('s07')
tiles = [('GIẤC NGỦ', '5h', 'ngủ ít'), ('HỘP THƯ', '3/40', 'thư quan trọng'), ('HỌP', '9:00', 'sau 47 phút'), ('MẸ', '2 tin', 'gọi lại cho mẹ')]
g = ''.join(f'<div class="st"><div class="jh">{t}</div><div class="stn">{n}</div><div class="jsub">{s}</div><em>✓</em></div>' for t, n, s in tiles)
center('s7', a, b, f'<div class="sum"><div class="sh">BUỔI SÁNG CỦA BẠN · ĐÃ TÓM TẮT</div><div class="sg">{g}</div></div>', 250, pop='up')
anim(f'tl.from("#s7 .st",{{scale:.7,opacity:0,duration:.25,stagger:.08,ease:"back.out(2)"}},{a + .1:.3f});')
center('z7', when('một app nào', 'N06') - .1, b, '<div class="zero"><b>0</b><span>app<br/>phải mở</span></div>', 1010)
scene(a, b, 1460)

# ── s08 0 đồng/tháng, bộ não AI chạy trên laptop, không thuê bao ──
a, b = S['s08']['start'], seg_end('s08')
t0d, tbr, tsub = when('Không đồng', 'N07b'), when('Bộ não AI chạy ngay', 'N07b'), when('Không cần thuê bao', 'N07b')
center('q8', a, t0d, '<div class="money"><b>?</b><span>ĐỒNG / THÁNG</span></div>', 330)
center('z8', t0d, tbr, '<div class="money"><b>0</b><span>ĐỒNG / THÁNG</span></div>', 330)
center('l8', tbr, b, '<div class="lap sm"><div class="lid"><div class="scr"><div class="mini-orb"></div><div class="slab">BỘ NÃO AI · CHẠY TRÊN LAPTOP</div></div></div><div class="base"></div></div>', 360, pop='up')
center('n8', tsub, b, '<div class="stamp">KHÔNG THUÊ BAO</div>', 300, track=6, z=30)
scene(a, b, TK_SUB); trong_frame('tr8', a, b)

# ── s09 Tony Stark cần cả tỉ đô · bạn chỉ cần 1 link · CTA ──
a, b = S['s09']['start'], seg_end('s09')
t_you, t_cta = when('Bạn chỉ cần', 'N08'), when('Bình luận JARVIS', 'N08')
center('m9', a, t_you, '<div class="stark"><div class="jh">TONY STARK CẦN</div><div class="bill"><span id="m9n">0</span> $</div></div>', 380, pop='up')
anim(f'(()=>{{const o={{v:0}};tl.to(o,{{v:1e9,duration:{max(.6, t_you - a - .4):.3f},ease:"power3.out",onUpdate:()=>{{document.querySelector("#m9n").textContent=String(Math.round(o.v/1e6)*1e6).replace(/\\B(?=(\\d{{3}})+(?!\\d))/g,".")}}}},{a + .1:.3f});}})();')
center('y9', t_you, t_cta, '<div class="stark"><div class="jh">BẠN CHỈ CẦN</div><div class="link">🔗 github.com/open-jarvis/OpenJarvis</div></div>', 400, pop='up')
center('g9', t_cta, b, '<div class="cta"><div>Bình luận</div><div class="cbox"><i></i><span class="kw">JARVIS</span><b>↑</b></div><div class="csub">mình gửi bạn cách cài</div></div>', 300)
scene(a, b, TK_SUB); trong_frame('tr9', a, b)

# ── footer kênh ở các cảnh không có khung anh Trọng ──
free, t = [], 0.0
for b0, b1 in sorted(BUSY):
    if b0 > t + .05: free.append((t, b0))
    t = max(t, b1)
if t < DUR - .05: free.append((t, DUR))
for k, (f0, f1) in enumerate(free):
    clip(f'brand{k}', f0, f1 - f0, '<div class="foot"><span>TRỌNG DOCON · AGENTIC OS</span><img src="assets/brand/freedom-on-ink.svg"/></div>', track=8,
         style='position:absolute;left:70px;right:70px;top:1796px;z-index:5')
print('footer', [(round(x, 2), round(y, 2)) for x, y in free])

# ── phụ đề ──
def sub_at(t):
    for s0, s1, top, mode in scenes:
        if s0 <= t < s1: return top, mode
    return TK_SUB, 'dark'
def render_words(c):
    return re.sub(r'\*(.+?)\*', lambda m: f'<span class="kw">{m.group(1)}</span>', html.escape(c))
for sid, lid, j, c, t, end in CT:
    if lid == 'N08' and t >= t_cta - .05: continue        # chữ JARVIS to ở khối CTA đã thay phụ đề
    if lid == 'N03' and 'Install' in c: continue        # câu lệnh đã gõ trong cửa sổ Claude Code, kèm dịch
    top, mode = sub_at(t + .02)
    cid = f'u{lid}{j}'
    clip(cid, t, end - t, f'<div class="sub {mode}">{render_words(c)}</div>', track=7,
         style=f'position:absolute;left:40px;right:40px;top:{top}px;z-index:40;display:flex;justify-content:center')
    anim(f'tl.from("#{cid} .sub",{{y:14,opacity:0,duration:.14,ease:"power2.out"}},{t:.3f});')

CSS = open(os.path.join(HERE, 'v6.css.txt')).read().replace('{{', '{').replace('}}', '}').replace('{INK}', INK).replace('{CREAM}', CREAM).replace('{BLUE}', OR)
CSS += '''
.olab{white-space:nowrap;font:800 34px/1.2 BVP;letter-spacing:.14em;color:#f7efd9;opacity:.8;margin-top:34px;text-align:center}
.orbw{display:flex;flex-direction:column;align-items:center;position:relative}
.orb{position:relative;display:flex;align-items:center;justify-content:center}
.orb .core{position:absolute;inset:16%;border-radius:50%;background:radial-gradient(circle at 42% 38%,#fff6e8 0%,#ffb27a 16%,#fa4616 46%,#7a1c05 78%,rgba(60,14,4,0) 100%);
 box-shadow:0 0 60px 18px rgba(250,70,22,.55),0 0 160px 60px rgba(250,70,22,.25)}
.orb .ring{position:absolute;inset:0;border-radius:50%;border:3px dashed rgba(250,70,22,.55)}
.orb .r2{inset:7%;border:2px solid rgba(247,239,217,.18);border-top-color:#fa4616;border-right-color:#fa4616}
.orb .r3{inset:-9%;border:1.5px solid rgba(250,70,22,.22)}
.wave{position:absolute;top:50%;left:0;right:0;height:100px;margin-top:-50px;display:flex;align-items:center;justify-content:space-between;pointer-events:none}
.wave i{width:9px;border-radius:5px;background:#fa4616;opacity:.85;box-shadow:0 0 12px rgba(250,70,22,.7)}
.wave i:nth-child(n+5):nth-child(-n+10){opacity:0}
.clock{position:relative;width:460px;height:560px;display:flex;flex-direction:column;align-items:center}
.clock svg{transform:rotate(-90deg)}
.clock circle{fill:none;stroke-width:16}
.clock .trk{stroke:#2e2a26}.clock .prg{stroke:#fa4616;stroke-linecap:round;stroke-dasharray:1288;filter:drop-shadow(0 0 12px rgba(250,70,22,.7))}
.cnum{position:absolute;top:150px;left:0;right:0;text-align:center;font:900 170px/1 BVP;color:#f7efd9;letter-spacing:-4px}
.clab{white-space:nowrap;font:800 30px/1 BVP;letter-spacing:.1em;color:#fa4616;margin-top:34px}
.pill{background:#fa4616;color:#fff;font:800 30px/1 BVP;letter-spacing:.08em;padding:14px 26px 16px;border-radius:40px;box-shadow:0 10px 30px rgba(250,70,22,.4)}
.big{font:900 112px/1.12 BVP;color:#f7efd9;text-align:center;letter-spacing:-3px}
.big .kw{padding:4px 26px 16px;border-radius:24px}
.term{width:960px;border-radius:18px;background:#0d0c0b;box-shadow:0 26px 70px rgba(0,0,0,.65),0 0 0 1.5px rgba(247,239,217,.16);overflow:hidden}
.tbar2{height:50px;background:#2a2723;display:flex;align-items:center;gap:9px;padding-left:20px;position:relative}
.tbar2 i{width:14px;height:14px;border-radius:50%}
.tbar2 span{position:absolute;left:0;right:0;text-align:center;font:700 20px/50px Menlo,monospace;color:#c9c2b4}
.tbody{padding:34px 34px 40px;display:flex;flex-direction:column;gap:26px;min-height:440px}
.tl{font:600 36px/1.3 Menlo,monospace;color:#f7efd9;display:flex;align-items:center;gap:6px;white-space:nowrap}
.tl b{color:#fa4616}
.lnk{color:#ffb27a;text-decoration:underline;font-size:31px;border-radius:6px;padding:0 4px}
.typ{font-size:46px;font-weight:700}
.typ i{font-style:normal}
.caret{width:18px;height:46px;background:#fa4616;display:inline-block;margin-left:4px}
.tvi{font:700 34px/1 BVP;color:#c9c2b4;font-style:italic;padding-left:44px}
.tl.ok{color:#7fdc8f;font-size:34px}
.kwo{color:#fff;background:#fa4616;border-radius:8px;padding:0 10px 2px}
.wires line{stroke:#4a443d;stroke-width:4;stroke-opacity:.9;stroke-dasharray:10 8}
.hn{position:absolute;display:flex;justify-content:center}
.node{display:flex;flex-direction:column;align-items:center;gap:10px}
.nl{position:relative;width:118px;height:118px;border-radius:28px;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px #2e2a26,0 14px 30px rgba(0,0,0,.5)}
.nl img{width:84%;height:84%;object-fit:contain;border-radius:20px}
.nl em{position:absolute;right:-12px;top:-12px;width:42px;height:42px;border-radius:50%;background:#fa4616;color:#fff;font:900 26px/42px BVP;text-align:center;font-style:normal;opacity:0;transform:scale(0)}
.node span{font:800 30px/1 BVP;color:#f7efd9}
.node small{font:700 22px/1 BVP;color:#a39b8d}
.tod{display:flex;flex-direction:column;align-items:center;gap:12px}
.tnum{font:900 250px/1 BVP;color:#f7efd9;letter-spacing:-8px}
.tlab{font:800 34px/1 BVP;color:#fa4616;letter-spacing:.3em}
.lap{display:flex;flex-direction:column;align-items:center;perspective:1400px}
.lid{width:760px;height:470px;border-radius:24px 24px 6px 6px;background:#2a2723;padding:20px;transform-origin:50% 100%;box-shadow:0 0 0 3px #3b3631}
.scr{width:100%;height:100%;border-radius:10px;background:radial-gradient(ellipse at 50% 50%,#2b140b,#0d0c0b 70%);position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px}
.glow{width:150px;height:150px;border-radius:50%;background:radial-gradient(circle at 42% 38%,#fff6e8,#fa4616 50%,rgba(250,70,22,0) 75%);box-shadow:0 0 80px 30px rgba(250,70,22,.45)}
.base{width:900px;height:30px;border-radius:0 0 30px 30px;background:linear-gradient(#3b3631,#1f1c19)}
.lap.sm .lid{width:720px;height:440px}.lap.sm .base{width:850px}
.mini-orb{width:150px;height:150px;border-radius:50%;background:radial-gradient(circle at 42% 38%,#fff6e8,#fa4616 50%,rgba(250,70,22,0) 75%);box-shadow:0 0 80px 30px rgba(250,70,22,.45)}
.slab{font:800 26px/1 BVP;color:#f7efd9;letter-spacing:.12em}
.jc{width:940px;border-radius:28px;background:#1f1c19;border:2px solid #3b3631;padding:34px 40px 38px;box-shadow:0 20px 60px rgba(0,0,0,.6)}
.jh{font:800 26px/1 BVP;letter-spacing:.14em;color:#a39b8d;display:flex;align-items:center;gap:14px}
.jh .tag{background:#fa4616;color:#fff;border-radius:8px;padding:6px 10px;font-size:20px}
.jbig{font:900 72px/1.1 BVP;color:#f7efd9;margin-top:18px;letter-spacing:-2px}
.jbig.n{font-size:150px;line-height:1;display:flex;align-items:baseline;gap:14px}
.jbig small{font-size:42px;color:#a39b8d;letter-spacing:0}
.o{color:#fa4616}.gr{color:#8c867b}
.jrow{display:flex;align-items:center;justify-content:space-between;gap:30px;margin-top:10px}
.jsub{font:700 34px/1.2 BVP;color:#c9c2b4;margin-top:16px}
.jmid{font:800 52px/1.15 BVP;color:#f7efd9;margin-top:16px}
.bars{display:flex;align-items:flex-end;gap:14px;height:170px}
.bars i{width:34px;border-radius:8px;background:#5a534b}.bars i.o{background:#fa4616}
.dots{display:grid;grid-template-columns:repeat(8,30px);gap:12px}
.dots i{width:30px;height:30px;border-radius:7px;background:#c9c2b4}
.dl{display:flex;align-items:center;gap:24px;margin-top:26px}
.dlb{flex:1;height:18px;border-radius:9px;background:#2e2a26;overflow:hidden}
.dlb i{display:block;height:100%;background:#fa4616;border-radius:9px}
.due{background:#fa4616;color:#fff;font:800 28px/1 BVP;padding:12px 16px;border-radius:10px}
.cd{display:flex;flex-direction:column;align-items:center;width:250px;height:250px;border-radius:50%;border:12px solid #fa4616;justify-content:center}
.cd b{font:900 110px/1 BVP;color:#f7efd9}.cd small{font:700 28px/1 BVP;color:#a39b8d}
.mi{width:44px;height:44px}
.msg{justify-content:flex-start}
.av{width:120px;height:120px;border-radius:50%;background:#2fbf5a;color:#fff;font:900 60px/120px BVP;text-align:center}
.badge{margin-left:auto;width:120px;height:120px;border-radius:50%;background:#fa4616;color:#fff;font:900 76px/116px BVP;text-align:center;box-shadow:0 0 40px rgba(250,70,22,.6)}
.sum{display:flex;flex-direction:column;align-items:center;gap:30px}
.sh{font:800 30px/1 BVP;letter-spacing:.14em;color:#fa4616}
.sg{display:grid;grid-template-columns:440px 440px;gap:26px}
.st{position:relative;background:#1f1c19;border:2px solid #3b3631;border-radius:24px;padding:28px 30px}
.st em{position:absolute;right:22px;top:22px;width:40px;height:40px;border-radius:50%;background:#fa4616;color:#fff;font:900 24px/40px BVP;text-align:center;font-style:normal}
.stn{font:900 96px/1 BVP;color:#f7efd9;margin-top:16px;letter-spacing:-3px}
.zero{display:flex;align-items:center;gap:30px}
.zero b{font:900 300px/1 BVP;color:#fa4616;text-shadow:0 0 60px rgba(250,70,22,.5)}
.zero span{font:900 80px/1.05 BVP;color:#f7efd9}
.money{display:flex;flex-direction:column;align-items:center}
.money b{font:900 420px/1 BVP;color:#fa4616;letter-spacing:-10px;text-shadow:0 0 80px rgba(250,70,22,.45)}
.money span{font:900 64px/1 BVP;color:#f7efd9;letter-spacing:.12em}
.stamp{font:900 64px/1 BVP;color:#fff;background:#fa4616;padding:16px 30px 22px;border-radius:16px;transform:rotate(-6deg);box-shadow:0 16px 40px rgba(0,0,0,.5)}
.stark{display:flex;flex-direction:column;align-items:center;gap:30px}
.stark .jh{font-size:36px;color:#f7efd9}
.bill{font:900 118px/1 BVP;color:#fa4616;letter-spacing:-3px;text-shadow:0 0 50px rgba(250,70,22,.4)}
.link{font:700 40px/1 Menlo,monospace;color:#f7efd9;background:#1f1c19;border:3px solid #fa4616;border-radius:20px;padding:30px 34px}
.cbox{display:flex;align-items:center;gap:26px;background:#1f1c19;border:3px solid #fa4616;border-radius:90px;padding:20px 26px 20px 34px;box-shadow:0 20px 60px rgba(250,70,22,.35)}
.cbox i{width:60px;height:60px;border-radius:50%;border:6px solid #f7efd9}
.cbox .kw{font-size:150px}
.cbox b{width:90px;height:90px;border-radius:50%;background:#fa4616;color:#fff;font:900 60px/86px BVP;text-align:center}
.cta .csub{font:800 52px/1 BVP;color:#f7efd9;letter-spacing:0}
.sub.jarvis{color:#f7efd9;font:italic 700 58px/1.2 BVP;text-shadow:0 3px 14px rgba(0,0,0,.55)}
.sub.jarvis .kw{font-style:normal}
'''
page = f'''<!doctype html>
<html lang="vi" data-resolution="portrait"><head><meta charset="utf-8"><meta name="viewport" content="width=1080, height=1920">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
{CSS}
</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="{DUR}" data-width="1080" data-height="1920">
{chr(10).join(clips)}
</div>
<script>
window.__timelines=window.__timelines||{{}};
const tl=gsap.timeline({{paused:true}});
{chr(10).join(tl)}
window.__timelines["main"]=tl;
</script></body></html>'''
open(os.path.join(HERE, 'hf', 'index.html'), 'w', encoding='utf8').write(page)
print('clips', len(clips), 'tweens', len(tl), 'dur', DUR)
for s in scenes: print(f'  scene {s[0]:6.2f}-{s[1]:6.2f} sub@{s[2]} {s[3]}')

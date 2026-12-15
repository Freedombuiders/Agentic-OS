#!/usr/bin/env python3
"""Muse (Meta) 16:9 — sinh hf/index.html + out/sfx.json từ out/plan.json.
Khuôn: AI-vs-AI-AGENT-16x9 v3 (2D nét đen dày, logo Freedom Builders trái trên, đồng hồ đếm ngược, phụ đề nhấn cam).
Mọi logo/giao diện là file thật (assets/logo, assets/shot) — không vẽ lại. Vùng an toàn: x 96–1824, y 54–1026. Chữ nhấn ≤ 6 chữ."""
import html, json, os, re, math

HERE = os.path.dirname(os.path.abspath(__file__))
plan = json.load(open(os.path.join(HERE, 'out', 'plan.json')))
DUR = plan['total']
L = {l['id']: l for l in plan['lines']}
SC = {s['id']: s for s in plan['scenes']}

ORANGE, INK, BLUE, CL = '#FA4616', '#141210', '#2F80ED', '#D97757'
KEYS = ['trợ lý AI cá nhân', 'máy tính riêng', 'nhiều bước', 'trình duyệt riêng', 'trí nhớ', 'lịch hẹn', 'miễn phí', '20 đô', '100 đô',
        '12 triệu', '35 triệu', '64%', 'chậm lại', 'nhà giàu', 'Việt Nam', 'bạn duyệt', 'comment', 'ít phút', 'tự làm việc']

clips, tl, sfx = [], [], []
def clip(cid, t0, d, body, track=2, style=''):
    clips.append(f'<div id="{cid}" class="clip" data-start="{t0:.3f}" data-duration="{max(0.05, d):.3f}" data-track-index="{track}" style="{style}">{body}</div>')
def anim(s): tl.append(s)
def fx(t, name, db=None): sfx.append({'t': round(t, 3), 'name': name, **({'db': db} if db is not None else {})})
def ls(i): return L[i]['start']
def le(i): return L[i]['end']
def at(i, f): return L[i]['start'] + (L[i]['end'] - L[i]['start']) * f
def se(n): return SC[n]['end']
def ss(n): return SC[n]['start']
IMG = lambda n: f'assets/img/{n}.png'


def pop_in(cid, sel, t0, frm='{scale:.3,opacity:0,duration:.32,ease:"back.out(2.4)"}'):
    anim(f'tl.from("#{cid} {sel}",{frm},{t0:.3f});')


def sprite(cid, src, x, y, h, t0, d, z=10, frm='{y:60,opacity:0,duration:.45,ease:"back.out(1.8)"}', bob=True, extra=''):
    clip(cid, t0, d, f'<img class="spr" src="{src}" style="height:{h}px"/>', style=f'position:absolute;left:{x}px;top:{y}px;z-index:{z};{extra}')
    anim(f'tl.from("#{cid} .spr",{frm},{t0:.3f});')
    if bob:
        anim(f'tl.to("#{cid} .spr",{{y:-10,duration:1.1,yoyo:true,repeat:{max(1, int(d / 1.1) - 1)},ease:"sine.inOut"}},{t0 + 0.5:.3f});')


def words(text): return len(re.sub(r'[=:→·✓✗/]', ' ', re.sub(r'<[^>]+>', ' ', text)).split())


def big(cid, text, t0, d, color=INK, top=170, sound='ding'):
    assert words(text) <= 6, text
    clip(cid, t0, d, f'<div class="big" style="background:{color}">{html.escape(text)}</div>', track=8,
         style='position:absolute;left:96px;right:96px;top:%dpx;z-index:45;text-align:center' % top)
    pop_in(cid, '.big', t0, '{scale:.4,opacity:0,duration:.35,ease:"back.out(2.4)"}')
    if sound: fx(t0, sound)


def chip(cid, inner, x, y, t0, d, cls='', z=30, sound='pop', track=4):
    assert words(inner) <= 6, inner
    clip(cid, t0, d, f'<div class="chip {cls}">{inner}</div>', track=track, style=f'position:absolute;left:{x}px;top:{y}px;z-index:{z}')
    pop_in(cid, '.chip', t0)
    if sound: fx(t0, sound)


def shot(cid, src, x, y, w, t0, d, cap=None, z=20, dark=False, frm='{y:70,opacity:0,duration:.4,ease:"back.out(1.6)"}', sound='pop', track=3):
    """Ảnh chụp màn hình thật trong khung nét đen; cap = nhãn nguồn nhỏ."""
    c = f'<div class="capt">{html.escape(cap)}</div>' if cap else ''
    clip(cid, t0, d, f'<div class="shot{" dark" if dark else ""}" style="width:{w}px"><img src="assets/shot/{src}"/>{c}</div>', track=track,
         style=f'position:absolute;left:{x}px;top:{y}px;z-index:{z}')
    anim(f'tl.from("#{cid} .shot",{frm},{t0:.3f});')
    if sound: fx(t0, sound)


def lg(name, h=90, ext='svg', alt=''):
    return f'<img class="lg" src="assets/logo/{name}.{ext}" alt="{alt}" style="height:{h}px"/>'


def lgcard(cid, inner, label, x, y, t0, d, w=260, h=220, z=32, sound='pop', track=6):
    clip(cid, t0, d, f'<div class="lgcard" style="width:{w}px;height:{h}px">{inner}<span>{html.escape(label)}</span></div>', track=track,
         style=f'position:absolute;left:{x}px;top:{y}px;z-index:{z}')
    pop_in(cid, '.lgcard', t0, '{y:80,opacity:0,duration:.35,ease:"back.out(2)"}')
    if sound: fx(t0, sound)


# ── phụ đề cụm ngắn (giống v3) ──
def chunks(text):
    ws = text.split(); out, cur = [], []
    for w in ws:
        cur.append(w)
        if (re.search(r'[,.?!:]$', w) and len(cur) >= 3) or len(cur) >= 7:
            out.append(cur); cur = []
    if cur: out.append(cur)
    fixed = []
    for c in out:
        if len(c) <= 2 and fixed and len(fixed[-1]) < 8: fixed[-1] += c
        else: fixed.append(c)
    return fixed


def mark(txt):
    t = html.escape(txt)
    for k in sorted(KEYS, key=len, reverse=True):
        t = re.sub(r'(?<![\wÀ-ỹ/])(' + re.escape(html.escape(k)) + r')(?![\wÀ-ỹ])', r'<b>\1</b>', t, flags=re.I)
    t = re.sub(r'<b>([^<]*)<b>([^<]*)</b>([^<]*)</b>', r'<b>\1\2\3</b>', t)
    return t


for lid, l in L.items():
    t0, d = l['start'], l['end'] - l['start']
    cs = chunks(l['display']); w = [sum(len(x) + 1 for x in c) for c in cs]
    while len(cs) > 1:
        tot = sum(w); short = [j for j, v in enumerate(w) if d * v / tot < 0.9]
        if not short: break
        j = short[0]; k = j + 1 if j + 1 < len(cs) else j - 1; a, b = sorted((j, k))
        cs[a:b + 1] = [cs[a] + cs[b]]; w[a:b + 1] = [w[a] + w[b]]
    tot = sum(w); t = t0
    for j, (c, v) in enumerate(zip(cs, w)):
        cd = d * v / tot
        end = t + cd if j < len(cs) - 1 else t0 + d + 0.3
        clip(f'{lid}c{j}', t, end - t, f'<div class="sub">{mark(" ".join(c))}</div>', track=9,
             style='position:absolute;left:96px;right:96px;top:926px;z-index:70;text-align:center')
        t += cd

# ── khung chung ──
clip('brand', 0, DUR, '<div class="brandchip"><img src="assets/freedom-builders-white.png" alt="Freedom Builders"/></div>', track=10,
     style='position:absolute;left:96px;top:54px;z-index:80')
TOTS = math.ceil(DUR)
for s in range(TOTS):
    left = max(0, TOTS - 1 - s)
    clip(f'cd{s}', s, 1 if s < TOTS - 1 else DUR - s, f'<div class="clock"><i></i>{left // 60}:{left % 60:02d}</div>', track=11,
         style='position:absolute;right:96px;top:54px;z-index:80')
for s in plan['scenes'][1:]:
    t = s['start'] - 0.25
    clip(f'wp{s["id"]}', t, 0.6, '<div class="wipe"></div>', track=12, style='position:absolute;inset:0;z-index:90;pointer-events:none')
    anim(f'tl.fromTo("#wp{s["id"]} .wipe",{{xPercent:-110}},{{xPercent:110,duration:.55,ease:"power2.inOut",immediateRender:false}},{t:.3f});')
    fx(t, 'whoosh')

LOGO = lambda n: f'assets/logo/{n}.png'
def ic(n, h=110, alt=''): return f'<img class="lg" src="{LOGO(n)}" alt="{alt}" style="height:{h}px"/>'
def note(cid, text, x, y, t0, d, w=None):
    clip(cid, t0, d, f'<div class="note">{html.escape(text)}</div>', track=6, style=f'position:absolute;left:{x}px;top:{y}px;z-index:36' + (f';width:{w}px' if w else ''))
    anim(f'tl.from("#{cid} .note",{{opacity:0,duration:.3}},{t0:.3f});')

# ═════ S1: Thắng nói + vòng logo Meta hút vào Muse ═════
e1 = se(1)
clips.append(f'<video id="talk1" class="clip" src="assets/talk1.mp4" muted playsinline data-start="0" data-duration="{e1:.3f}" data-media-start="0" data-track-index="1" '
             'style="position:absolute;left:40px;top:180px;width:1080px;height:608px;object-fit:contain;mix-blend-mode:multiply;filter:brightness(1.04) contrast(1.03);z-index:5"></video>')
CX, CY, R = 1460, 470, 255
ring = [('facebook', 'Facebook'), ('instagram', 'Instagram'), ('messenger', 'Messenger'), ('whatsapp', 'WhatsApp'), ('threads', 'Threads')]
t_pull = ls('L02') + 0.1
for k, (n, alt) in enumerate(ring):
    a = -math.pi / 2 + k * 2 * math.pi / 5
    x, y = CX + R * math.cos(a) - 70, CY + R * math.sin(a) - 70
    t0 = 0.4 + k * 0.22
    clip(f's1r{k}', t0, t_pull + 0.6 - t0, f'<div class="rnd">{ic(n, 96, alt)}</div>', track=6, style=f'position:absolute;left:{x:.0f}px;top:{y:.0f}px;z-index:32')
    pop_in(f's1r{k}', '.rnd', t0); fx(t0, 'pop')
    anim(f'tl.to("#s1r{k} .rnd",{{x:{CX - 70 - x:.0f},y:{CY - 70 - y:.0f},scale:.2,opacity:0,duration:.5,ease:"power2.in"}},{t_pull + k * 0.04:.3f});')
fx(t_pull, 'whoosh')
t_m = at('L01', 0.78)
clip('s1m', t_m, ls('L03') - t_m, f'<div class="rnd big2">{ic("muse-icon", 190, "Muse")}</div>', track=7, style=f'position:absolute;left:{CX - 115}px;top:{CY - 115}px;z-index:40')
pop_in('s1m', '.rnd', t_m); fx(t_m, 'ding')
anim(f'tl.to("#s1m .rnd",{{scale:1.18,duration:.18,yoyo:true,repeat:1}},{t_pull + .5:.3f});')
chip('s1miu', 'Muse · đọc là “miu”', CX - 230, 760, t_m + 0.2, e1 - t_m - 0.2, 'orange', track=5)
t3 = ls('L03')
for k, txt in enumerate(['⚡ Khả năng', '💵 Giá', '📈 Độ phổ biến', '🧩 Ứng dụng']):
    t0 = at('L03', 0.18 + k * 0.16)
    chip(f's1k{k}', txt, 1180 + (k % 2) * 330 - (60 if k == 2 else 0), 230 + (k // 2) * 150, t0, e1 - t0, 'blue' if k == 0 else '', track=4)
shot('s1j', 'jolly-laptop.png', 1240, 530, 440, at('L03', 0.05), e1 - at('L03', 0.05), cap='Jolly · muse.ai', z=22, sound=None)
clips[-1] = clips[-1].replace('top:530px', 'top:500px')

# ═════ S2: Muse là gì ═════
t, e = ss(2), se(2)
t5 = ls('L05')
shot('s2l', 'launch.png', 96, 170, 960, t, t5 - t, cap='Meta Newsroom · ra mắt 08/09/2026')
clip('s2meta', t + 0.3, t5 - t - 0.3, f'<div class="lgcard" style="width:620px;height:190px">{ic("meta", 120, "Meta")}</div>', track=6, style='position:absolute;left:1160px;top:180px;z-index:32')
pop_in('s2meta', '.lgcard', t + 0.3); fx(t + 0.3, 'pop')
chip('s2a', '🤖 Trợ lý AI cá nhân', 1160, 430, at('L04', 0.3), t5 - at('L04', 0.3), 'blue')
chip('s2b', '🚀 Ra mắt 8/9/2026', 1160, 570, at('L04', 0.62), t5 - at('L04', 0.62), 'orange xl', sound='ding')
sprite('s2rb', IMG('robot-xanh-ban'), 96, 230, 400, t5, e - t5)
chip('s2cb', '💬 Chatbot: trả lời, chờ', 96, 660, at('L05', 0.1), e - at('L05', 0.1), 'ink', track=5)
shot('s2p', 'play-09.png', 560, 170, 760, at('L05', 0.25), e - at('L05', 0.25), cap='Muse trên tablet · Google Play')
for k, (txt, f) in enumerate([('🖥 Máy tính riêng', 0.42), ('🧠 Nhớ bạn là ai', 0.62), ('🔁 Tự làm nhiều bước', 0.8)]):
    chip(f's2s{k}', txt, 1360, 220 + k * 150, at('L05', f), e - at('L05', f), 'orange' if k == 0 else 'blue' if k == 2 else '', track=5)

# ═════ S3: trình duyệt, kết nối, mục tiêu, ví dụ của Thắng ═════
t, e = ss(3), se(3)
t7, t8 = ls('L07'), ls('L08')
shot('s3b', 'play-10.png', 96, 170, 920, t, t7 - t, cap='Trình duyệt riêng · Google Play')
chip('s3bc', '🌐 Trình duyệt riêng', 1100, 180, at('L06', 0.12), t7 - at('L06', 0.12), 'orange', track=5)
for k, (n, lab, f) in enumerate([('gmail-512', 'Gmail', 0.4), ('calendar', 'Lịch', 0.52), ('facebook', 'Facebook', 0.66), ('instagram', 'Instagram', 0.8)]):
    t0 = at('L06', f)
    lgcard(f's3c{k}', ic(n, 100, lab), lab, 1100 + (k % 2) * 360, 330 + (k // 2) * 270, t0, t7 - t0, w=320, h=240)
shot('s3r', 'play-14.png', 96, 170, 920, t7, at('L07', 0.7) - t7, cap='Tự lập kế hoạch, báo cáo · Google Play', sound=None)
shot('s3sp', 'spaces.png', 96, 170, 920, at('L07', 0.7), t8 - at('L07', 0.7), cap='Spaces: ứng dụng nhỏ · Meta 06/11/2026', frm='{opacity:0,duration:.2}')
for k, (txt, f) in enumerate([('🎯 Giao một mục tiêu', 0.05), ('🔎 Tự nghiên cứu', 0.3), ('📊 Bảng theo dõi', 0.5), ('📱 Ứng dụng nhỏ', 0.7)]):
    chip(f's3g{k}', txt, 1100, 200 + k * 150, at('L07', f), t8 - at('L07', f), 'orange' if k == 0 else '', track=5)
sprite('s3t', IMG('thang-p4'), 220, 240, 600, t8, e - t8, z=10)
lgcard('s3mi', ic('muse-icon', 120, 'Muse'), 'Muse', 640, 260, t8 + 0.15, e - t8 - 0.15, w=280, h=250)
chip('s3l1', '🧹 Lọc bài AI', 1060, 280, at('L08', 0.35), e - at('L08', 0.35), 'blue', track=5)
chip('s3l2', '⏰ Chạy lịch mỗi ngày', 1060, 430, at('L08', 0.6), e - at('L08', 0.6), 'orange', track=5)
note('s3n', 'Minh hoạ', 640, 560, t8 + 0.2, e - t8 - 0.2)

# ═════ S4: trí nhớ + lịch hẹn, Feed/Ideas/Goals, Jolly ═════
t, e = ss(4), se(4)
t10 = ls('L10')
shot('s4g', 'goals.png', 96, 170, 470, t, t10 - t, cap='Goals · blog muse.ai')
shot('s4s', 'status.png', 610, 170, 430, at('L09', 0.45), t10 - at('L09', 0.45), cap='Việc đang chạy · blog muse.ai')
chip('s4h', 'Trí nhớ + lịch hẹn', 1110, 180, t + 0.2, t10 - t - 0.2, 'orange xl', sound='ding')
for k, (txt, f) in enumerate([('🧠 Nhớ mục tiêu', 0.22), ('📌 Việc còn dở', 0.4), ('⏰ Đến giờ tự chạy', 0.6), ('🔔 Xong tự báo', 0.82)]):
    t0 = at('L09', f)
    clip(f's4x{k}', t0, t10 - t0, f'<div class="stp"><b>{k + 1}</b>{txt}<em>✓</em></div>', track=5, style=f'position:absolute;left:1110px;top:{330 + k * 115}px;z-index:30')
    pop_in(f's4x{k}', '.stp', t0, '{x:120,opacity:0,duration:.3,ease:"back.out(2)"}'); fx(t0, 'check', -6)
shot('s4sb', 'sidebar.png', 96, 170, 440, t10, e - t10, cap='Menu Muse · Google Play', sound=None)
shot('s4i', 'ideas.png', 580, 170, 620, at('L10', 0.22), e - at('L10', 0.22), cap='Ideas · blog muse.ai')
chip('s4fig', 'Feed · Ideas · Goals', 96, 690, at('L10', 0.05), e - at('L10', 0.05), 'blue', track=5)
tj = at('L10', 0.55)
for k, (n, f) in enumerate([('jolly-au', 0), ('jolly-sg', 0.14), ('jolly-uk', 0.28)]):
    t0 = tj + (e - tj) * f
    shot(f's4j{k}', f'{n}.png', 1250, 170, 520 if k < 2 else 440, t0, e - t0, cap='Jolly · Meta Newsroom', z=20 + k, sound='pop')
shot('s4v', 'veda.png', 1250, 600, 260, at('L10', 0.85), e - at('L10', 0.85), cap='Avatar tự đặt · muse.ai', z=26)
chip('s4d', '🎭 Đổi theo ý bạn', 580, 620, at('L10', 0.78), e - at('L10', 0.78), 'orange', track=5)

# ═════ S5: giá ═════
t, e = ss(5), se(5)
t14 = ls('L14')
plans = [('Free', 'Miễn phí', 'Giới hạn theo tuần', BLUE, 'L11', 0.15, 'ding'),
         ('Power', '$20/tháng', '≈ 520 nghìn đ', ORANGE, 'L12', 0.1, 'money'),
         ('Maximum', '$100/tháng', '≈ 2,6 triệu đ · 6× lượt', INK, 'L13', 0.05, 'money')]
for k, (nm, pr, sub, c, lid, f, snd) in enumerate(plans):
    t0 = at(lid, f) if k else t + 0.15
    clip(f's5p{k}', t0, e - t0, f'<div class="card3 price" style="border-color:{c}">{ic("muse-icon", 80, "Muse")}<h4 style="background:{c}">{nm}</h4><b>{html.escape(pr)}</b><span>{html.escape(sub)}</span></div>', track=5,
         style=f'position:absolute;left:{96 + k * 604}px;top:180px;z-index:30')
    pop_in(f's5p{k}', '.card3', t0, '{y:80,opacity:0,duration:.35,ease:"back.out(2)"}'); fx(t0, snd)
    if k:
        anim(f'tl.to("#s5p{k} .card3",{{scale:1.05,duration:.25,yoyo:true,repeat:1}},{t0 + .4:.3f});')
chip('s5call', '📞 Gọi điện doanh nghiệp Mỹ', 760, 740, at('L13', 0.62), t14 - at('L13', 0.62), 'orange', track=6)
note('s5n', 'Giá tại Mỹ · meta.com/help · 12/2026 · quy đổi tham khảo', 96, 750, t + 0.3, t14 - t - 0.3, w=620)
big('s5big', 'KHÔNG MIỄN PHÍ VÔ HẠN', t14 + 0.1, e - t14 - 0.1, ORANGE, top=740, sound='funny')

# ═════ S6: độ phổ biến ═════
t, e = ss(6), se(6)
t16, t17 = ls('L16'), ls('L17')
BASE, MAXH = 790, 470
for k, (val, lab, h, f) in enumerate([('12 triệu', 'Mỹ + Canada · 6 tuần', 12 / 35 * MAXH, 0.3), ('≈ 35 triệu', 'Toàn cầu · đến 12/2026', MAXH, 0.72)]):
    t0 = at('L15', f); x = 150 + k * 420
    clip(f's6b{k}', t0, e - t0, f'<div class="bar" style="height:{h:.0f}px;background:{ORANGE if k else BLUE}"><b>{val}</b></div><div class="blab">{lab}</div>', track=5,
         style=f'position:absolute;left:{x}px;top:{BASE - h:.0f}px;z-index:30')
    anim(f'tl.from("#s6b{k} .bar",{{scaleY:0,transformOrigin:"50% 100%",duration:.5,ease:"back.out(1.4)"}},{t0:.3f});'); fx(t0, 'pop')
clip('s6base', t, e - t, '<div style="width:880px;height:8px;background:#141210;border-radius:4px"></div>', track=4, style=f'position:absolute;left:110px;top:{BASE}px;z-index:31')
lgcard('s6as', ic('app-store', 90, 'App Store'), 'App Store', 1110, 190, t + 0.3, t17 - t - 0.3, w=320, h=200)
lgcard('s6gp', ic('google-play', 90, 'Google Play'), 'Google Play', 1480, 190, t + 0.5, t17 - t - 0.5, w=340, h=200)
chip('s6sl', '📉 Tăng trưởng chậm lại', 1110, 450, t16 + 0.1, e - t16 - 0.1, 'ink', sound='funny')
chip('s6p', '64% từ quảng cáo trả tiền', 1110, 600, at('L16', 0.55), e - at('L16', 0.55), 'orange')
note('s6n', 'Sensor Tower qua Adweek · 11/12/2026', 1110, 740, t + 0.4, e - t - 0.4, w=700)
big('s6big', 'NHỜ NHÀ GIÀU CHỐNG LƯNG', t17 + 0.05, e - t17 - 0.05, INK, top=200, sound='boom')

# ═════ S7: ứng dụng + giới hạn ═════
t, e = ss(7), se(7)
t19 = ls('L19')
tiles = [('play-14.png', '✍ Làm nội dung', 0.1), ('play-10.png', '🔎 Nghiên cứu', 0.28), ('goals.png', '✅ Quản lý việc', 0.46), ('smb.png', '🤝 Chăm khách', 0.62), ('checkout.png', '🛒 Bạn duyệt mua', 0.8)]
for k, (img, lab, f) in enumerate(tiles):
    t0 = at('L18', f) if k else t + 0.15
    clip(f's7t{k}', t0, t19 - t0, f'<div class="tile"><img src="assets/shot/{img}"/></div><div class="tlab">{lab}</div>', track=5,
         style=f'position:absolute;left:{96 + k * 348}px;top:220px;z-index:30;width:330px')
    pop_in(f's7t{k}', '.tile', t0, '{y:80,opacity:0,duration:.35,ease:"back.out(2)"}'); pop_in(f's7t{k}', '.tlab', t0 + .1); fx(t0, 'pop')
tc = at('L18', 0.9)
anim(f'tl.to("#s7t4 .tile",{{scale:1.1,boxShadow:"12px 12px 0 #FA4616",duration:.25,yoyo:true,repeat:1}},{tc:.3f});'); fx(tc, 'click')
note('s7n', 'Ảnh: Meta (Google Play, Newsroom, muse.ai)', 96, 760, t + 0.3, t19 - t - 0.3)
big('s7big', 'GIỚI HẠN', t19 + 0.05, e - t19 - 0.05, INK, top=170)
clip('s7c', at('L19', 0.12), e - at('L19', 0.12), '<div class="crow">' + ''.join(f'<span>{c}</span>' for c in ['🇺🇸 Mỹ', '🇨🇦 Canada', '🇸🇬 Singapore', '🇦🇺 Úc', '🇬🇧 Anh']) + '</div>', track=4,
     style='position:absolute;left:96px;right:96px;top:330px;z-index:30;text-align:center')
anim(f'tl.from("#s7c .crow span",{{y:40,opacity:0,stagger:.08,duration:.3,ease:"back.out(2)"}},{at("L19", 0.12):.3f});'); fx(at('L19', 0.12), 'pop')
chip('s7vn', '🇻🇳 Việt Nam: chưa mở', 300, 480, at('L19', 0.25), e - at('L19', 0.25), 'orange xl', sound='alert')
chip('s7r', '🗺 Tính năng theo vùng', 1060, 500, at('L19', 0.5), e - at('L19', 0.5), 'blue')
chip('s7m', '💳 Tiền bạc: bạn duyệt', 700, 660, at('L19', 0.75), e - at('L19', 0.75), '')

# ═════ S8: chốt + CTA ═════
t, e = ss(8), DUR
t_cta = ls('L21')
big('s8big', 'KHÔNG CHỈ LÀ CHATBOT', t + 0.15, t_cta - t - 0.15, ORANGE, top=170)
for k, (em, a, b, f) in enumerate([('🖥', 'Máy tính riêng', 'chạy cả khi tắt app', 0.5), ('🧠', 'Có trí nhớ', 'nhớ mục tiêu, việc dở', 0.68), ('⚙️', 'Tự làm việc', 'xong tự báo bạn', 0.84)]):
    t0 = at('L20', f)
    clip(f's8c{k}', t0, t_cta - t0, f'<div class="card3" style="height:380px;border-color:{[BLUE, ORANGE, INK][k]}"><i class="em">{em}</i><b>{a}</b><span>{b}</span></div>', track=5,
         style=f'position:absolute;left:{96 + k * 604 + 50}px;top:330px;z-index:30')
    pop_in(f's8c{k}', '.card3', t0, '{y:80,opacity:0,duration:.35,ease:"back.out(2)"}'); fx(t0, 'check')
lgcard('s8m0', ic('muse-icon', 100, 'Muse'), 'Muse', 760, 330, at('L20', 0.08), at('L20', 0.5) - at('L20', 0.08), w=400, h=300)
vd = min(10.0, e - t_cta)
clips.append(f'<video id="talk2" class="clip" src="assets/talk2.mp4" muted playsinline data-start="{t_cta:.3f}" data-duration="{vd:.3f}" data-media-start="0" data-track-index="1" '
             'style="position:absolute;left:560px;top:150px;width:800px;height:450px;object-fit:contain;mix-blend-mode:multiply;filter:brightness(1.04) contrast(1.03);z-index:5"></video>')
if t_cta + vd < e:
    clip('talk2h', t_cta + vd, e - t_cta - vd, '<img src="assets/img/talk2-last.png" style="width:800px;height:450px;object-fit:contain;mix-blend-mode:multiply;filter:brightness(1.04) contrast(1.03)"/>', track=1,
         style='position:absolute;left:560px;top:150px;z-index:5')
clip('s8j', t_cta, e - t_cta, '<div class="rnd face"><img src="assets/shot/jolly-face.png" alt="Jolly"/></div>', track=6, style='position:absolute;left:170px;top:220px;z-index:30')
pop_in('s8j', '.rnd', t_cta)
clip('s8mi', t_cta + 0.15, e - t_cta - 0.15, f'<div class="rnd big2">{ic("muse-icon", 190, "Muse")}</div>', track=7, style='position:absolute;left:1470px;top:230px;z-index:30')
pop_in('s8mi', '.rnd', t_cta + 0.15)
clip('s8cta', t_cta, e - t_cta, '<div class="cta">💬 Comment <span>chủ đề tiếp theo</span></div>', track=8,
     style='position:absolute;left:96px;right:96px;top:690px;z-index:50;text-align:center')
pop_in('s8cta', '.cta', t_cta, '{scale:.4,opacity:0,duration:.35,ease:"back.out(2.6)"}')
anim(f'tl.to("#s8cta .cta",{{scale:1.06,duration:.2,yoyo:true,repeat:3,ease:"power1.inOut"}},{t_cta + .6:.3f});')
fx(t_cta, 'sent')
page = f'''<!doctype html>
<html lang="vi" data-resolution="landscape"><head><meta charset="utf-8"><meta name="viewport" content="width=1920, height=1080">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
@font-face{{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Bold.ttf') format('truetype');font-weight:700}}
@font-face{{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-ExtraBold.ttf') format('truetype');font-weight:800}}
@font-face{{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Black.ttf') format('truetype');font-weight:900}}
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:1920px;height:1080px;overflow:hidden;background:#fff;font-family:BVP;color:{INK}}}
.spr{{display:block;mix-blend-mode:multiply}}
.sub{{display:inline-block;max-width:1600px;font:800 46px/1.25 BVP;color:#fff;background:rgba(20,18,16,.86);padding:12px 30px 14px;border-radius:16px}}
.sub b{{color:#FF8A5C;font-weight:900}}
.brandchip{{display:flex;align-items:center;gap:10px;background:{INK};border-radius:26px;padding:8px 22px}}
.brandchip img{{height:80px;width:auto;display:block}}
.clock{{display:flex;align-items:center;gap:12px;background:#fff;border:5px solid {INK};border-radius:18px;padding:6px 20px;font:900 44px/1 BVP;font-variant-numeric:tabular-nums;box-shadow:5px 5px 0 {INK}}}
.clock i{{width:26px;height:26px;border-radius:50%;border:5px solid {ORANGE};display:block}}
.wipe{{position:absolute;top:0;bottom:0;left:0;width:55%;background:linear-gradient(100deg,transparent,rgba(250,70,22,.35),rgba(255,255,255,.95),rgba(250,70,22,.35),transparent)}}
.big{{display:inline-block;font:900 68px/1.1 BVP;color:#fff;padding:14px 36px 12px;border-radius:22px;border:6px solid {INK};box-shadow:8px 8px 0 {INK}}}
.chip{{display:inline-flex;align-items:center;gap:12px;font:800 38px/1 BVP;padding:18px 26px 16px;border-radius:18px;border:5px solid {INK};background:#fff;box-shadow:6px 6px 0 {INK};white-space:nowrap}}
.chip.blue{{background:{BLUE};color:#fff}}.chip.orange{{background:{ORANGE};color:#fff}}.chip.ink{{background:{INK};color:#fff;box-shadow:6px 6px 0 #999}}
.chip.xl{{font-size:54px;padding:20px 32px 16px}}
.lg{{display:block;width:auto}}
.lgcard{{background:#fff;border:5px solid {INK};border-radius:22px;box-shadow:7px 7px 0 {INK};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}}
.lgcard span{{font:900 34px/1 BVP}}
.vs{{display:grid;place-items:center;width:150px;height:150px;border-radius:50%;background:{ORANGE};color:#fff;font:900 64px/1 BVP;border:6px solid {INK};box-shadow:6px 6px 0 {INK}}}
.tag{{display:flex;align-items:center;gap:14px;background:#fff;border:5px solid {INK};border-radius:16px;padding:10px 20px;box-shadow:5px 5px 0 {INK}}}
.tag b{{font:900 40px/1 BVP}}
.shot{{background:#fff;border:6px solid {INK};border-radius:18px;box-shadow:9px 9px 0 {INK};overflow:hidden;position:relative}}
.shot.dark{{background:#262A33}}
.shot img{{display:block;width:100%;height:auto}}
.capt{{position:absolute;left:0;right:0;bottom:0;font:800 24px/1 BVP;color:#fff;background:rgba(20,18,16,.82);padding:9px 16px}}
.feat{{display:flex;align-items:center;gap:20px;width:540px;background:#fff;border:5px solid {INK};border-radius:20px;padding:18px 24px;box-shadow:7px 7px 0 {INK}}}
.feat i{{font-style:normal;font-size:56px}}.feat b{{display:block;font:900 44px/1.1 BVP;color:{CL}}}.feat span{{font:800 32px/1.2 BVP}}
.xrow{{display:flex;align-items:center;justify-content:space-between;width:620px;font:800 40px/1 BVP;background:#fff;border:5px solid {INK};border-radius:18px;padding:18px 24px;box-shadow:6px 6px 0 {INK}}}
.xrow em{{font-style:normal;display:grid;place-items:center;width:62px;height:62px;border-radius:50%;background:#E53935;color:#fff;font:900 40px/1 BVP;border:4px solid {INK}}}
.stp{{display:flex;align-items:center;gap:18px;width:620px;font:800 38px/1 BVP;background:#fff;border:5px solid {INK};border-radius:16px;padding:12px 20px;box-shadow:5px 5px 0 {INK}}}
.stp b{{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:12px;background:{ORANGE};color:#fff;font:900 32px/1 BVP}}
.stp em{{margin-left:auto;font-style:normal;color:#27AE60;font:900 44px/1 BVP}}
.lane{{border:6px solid {INK};border-radius:22px;padding:16px 28px;box-shadow:8px 8px 0 {INK};color:#fff}}
.lane.blue{{background:{BLUE}}}.lane.orange{{background:{ORANGE}}}
.lane h3{{display:flex;align-items:center;gap:16px;font:900 52px/1.1 BVP}}
.lane h3 .lg{{background:#fff;border-radius:12px;padding:6px}}
.paper{{width:420px;background:#fff;border:5px solid {INK};border-radius:14px;padding:18px 22px;box-shadow:6px 6px 0 {INK};display:flex;flex-direction:column;gap:8px}}
.paper span{{font:800 36px/1.2 BVP}}.paper .lines i{{display:block;height:16px;background:#ddd;border-radius:8px;margin:12px 0}}
.paper em{{font:900 32px/1 BVP;font-style:normal;color:#fff;background:{BLUE};align-self:flex-start;padding:10px 16px;border-radius:10px}}
.card3{{width:390px;height:400px;position:relative;background:#fff;border:7px solid;border-radius:26px;box-shadow:8px 8px 0 {INK};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:20px}}
.card3 b{{font:900 52px/1 BVP}}.card3 span{{font:800 34px/1.2 BVP}}
.hl{{position:absolute;left:3%;right:3%;height:6.5%;border:5px solid {ORANGE};border-radius:10px;background:rgba(250,70,22,.12)}}
.ccmark{{display:flex;align-items:center;gap:22px}}.ccmark b{{font:900 70px/1 BVP;color:{CL}}}
.cta{{display:inline-block;background:{ORANGE};color:#fff;font:900 76px/1.1 BVP;padding:18px 40px 16px;border-radius:24px;border:6px solid {INK};box-shadow:8px 8px 0 {INK}}}
.cta span{{background:#fff;color:{INK};padding:0 16px;border-radius:12px}}
.rnd{{display:grid;place-items:center;width:140px;height:140px;background:#fff;border:5px solid {INK};border-radius:50%;box-shadow:5px 5px 0 {INK}}}
.rnd.big2{{width:230px;height:230px;border-radius:40px}}.rnd.big2 img{{border-radius:34px}}
.rnd.face{{width:280px;height:280px;overflow:hidden}}.rnd.face img{{width:100%;height:100%;object-fit:cover}}
.note{{display:inline-block;font:800 24px/1.3 BVP;color:#fff;background:rgba(20,18,16,.82);padding:9px 16px;border-radius:10px}}
.card3.price{{width:520px;height:520px;gap:14px}}.card3 h4{{font:900 40px/1 BVP;color:#fff;padding:10px 26px;border-radius:14px}}
.card3.price b{{font:900 74px/1 BVP}}.card3 .em{{font-style:normal;font-size:84px}}
.bar{{width:300px;border:6px solid {INK};border-bottom:0;border-radius:18px 18px 0 0;box-shadow:7px 0 0 {INK};position:relative}}
.bar b{{position:absolute;left:-40px;right:-40px;top:-74px;text-align:center;font:900 56px/1 BVP;color:{INK}}}
.blab{{position:absolute;left:-30px;width:360px;text-align:center;font:800 30px/1.15 BVP;margin-top:20px}}
.tile{{width:330px;height:420px;background:#fff;border:5px solid {INK};border-radius:18px;box-shadow:7px 7px 0 {INK};overflow:hidden;display:grid;place-items:center}}
.tile img{{max-width:100%;max-height:100%;display:block}}
.tlab{{margin-top:22px;text-align:center;font:900 34px/1.1 BVP}}
.crow{{display:flex;justify-content:center;gap:22px}}.crow span{{font:800 40px/1 BVP;background:#fff;border:5px solid {INK};border-radius:16px;padding:14px 22px;box-shadow:5px 5px 0 {INK}}}
</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="{DUR}" data-width="1920" data-height="1080" style="position:relative;width:1920px;height:1080px;background:#fff">
{chr(10).join(clips)}
</div>
<script>
window.__timelines=window.__timelines||{{}};
const tl=gsap.timeline({{paused:true}});
{chr(10).join(tl)}
window.__timelines["main"]=tl;
</script></body></html>'''
open(os.path.join(HERE, 'hf', 'index.html'), 'w', encoding='utf8').write(page)
json.dump(sorted(sfx, key=lambda e: e['t']), open(os.path.join(HERE, 'out', 'sfx.json'), 'w'), indent=1)
print('clips', len(clips), 'tweens', len(tl), 'sfx', len(sfx), 'dur', DUR)

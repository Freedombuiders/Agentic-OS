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


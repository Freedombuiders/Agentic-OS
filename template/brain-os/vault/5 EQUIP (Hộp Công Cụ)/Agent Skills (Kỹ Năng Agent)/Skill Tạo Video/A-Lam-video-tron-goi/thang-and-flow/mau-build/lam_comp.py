"""Sinh hf/index.html: nền base.mp4 + lớp đồ họa (thẻ ảnh chụp 3D, logo thật, phụ đề cụm từ, CTA).
Đọc out/plan.json do lam_base.py tạo. Chữ chỉ nằm trong vùng an toàn x 60–1020, y 250–1440."""
import html, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
plan = json.load(open(os.path.join(HERE, 'out', 'plan.json')))
DUR = plan['total']
S = {r['id']: r for r in plan['segs']}
TEXT = {}
for ln in open(os.path.join(HERE, 'voice', 'lines.tsv'), encoding='utf8'):
    k, v = ln.rstrip('\n').split('\t'); TEXT[k] = v
TEXT['L05c'] = open(os.path.join(HERE, 'voice', 'seg', 'L05c.txt'), encoding='utf8').read().strip()

ORANGE, INK, KEM = '#FA4616', '#141210', '#F6EFE6'
KEYS = ['luật chơi', 'AI agent', 'cửa hàng', 'Amboras', 'Y Combinator', 'thương hiệu', 'hoàn chỉnh', 'ảnh bối cảnh',
        'AB test', 'bản thắng', 'email', 'Google', 'ChatGPT', 'một chỗ', 'miễn phí', 'bảng giá', 'SHOP', 'agency', 'phiên bản']

clips, tl = [], []
def clip(cid, t0, d, body, track=2, style=''):
    clips.append(f'<div id="{cid}" class="clip" data-start="{t0:.3f}" data-duration="{d:.3f}" data-track-index="{track}" style="{style}">{body}</div>')
def anim(s): tl.append(s)

def seg_t(sid):
    r = S[sid]; return r['start'], r['len']

# ── phụ đề cụm 3–7 từ (tối đa 2 dòng), mỗi cụm đứng ≥ 1 s cho dễ đọc; căn theo số ký tự trong khoảng câu nói ──
def chunks_of(text):
    words = text.split()
    out, cur = [], []
    for w in words:
        cur.append(w)
        if (re.search(r'[,.?!]$', w) and len(cur) >= 3) or len(cur) >= 7:
            out.append(cur); cur = []
    if cur: out.append(cur)
    # gộp cụm 1 từ vào cụm trước
    fixed = []
    for c in out:
        if len(c) <= 2 and fixed and len(fixed[-1]) < 7: fixed[-1] += c
        else: fixed.append(c)
    return fixed

# cụm phụ đề viết tay, ngắt đúng từ ghép tiếng Việt
CHUNKS = {}
for ln in open(os.path.join(HERE, 'voice', 'sub-chunks.tsv'), encoding='utf8'):
    k, v = ln.rstrip('\n').split('\t'); CHUNKS[k] = [c.split() for c in v.split('|')]

def mark(txt):
    t = html.escape(txt)
    for k in sorted(KEYS, key=len, reverse=True):
        t = re.sub(r'(?<![\wÀ-ỹ])(' + re.escape(html.escape(k)) + r')(?![\wÀ-ỹ])', r'<b>\1</b>', t)
    return t

SUB_TOP = 1236
def subtitles(sid, skip=False):
    r = S[sid]
    if skip or not r.get('line'): return
    t0, d = r['voice_start'], r['voice_len']
    cs = CHUNKS[r['line']] if r['line'] in CHUNKS else chunks_of(TEXT[r['line']])
    weights = [sum(len(w) + 2 for w in c) for c in cs]
    # cụm nào dưới 1 s thì gộp với cụm sau (hoặc trước) để chữ đứng đủ lâu
    while len(cs) > 1:
        tot = sum(weights)
        short = [j for j, w in enumerate(weights) if d * w / tot < 1.0]
        if not short: break
        j = short[0]; k = j + 1 if j + 1 < len(cs) else j - 1
        a, b = sorted((j, k))
        cs[a:b + 1] = [cs[a] + cs[b]]; weights[a:b + 1] = [weights[a] + weights[b]]
    tot = sum(weights); t = t0
    for j, (c, w) in enumerate(zip(cs, weights)):
        cd = d * w / tot
        end = t + cd if j < len(cs) - 1 else t0 + d + 0.25
        txt = ' '.join(c).rstrip('.,')
        cid = f'{sid}c{j}'
        clip(cid, t, end - t, f'<div class="sub">{mark(txt)}</div>', track=5,
             style=f'position:absolute;left:60px;right:60px;top:{SUB_TOP}px;z-index:40;text-align:center')
        anim(f'tl.from("#{cid} .sub",{{y:16,opacity:0,duration:.22,ease:"power2.out"}},{t:.3f});')
        t += cd

# ── nhãn kênh (cả video trừ outro) ──
t_out = S['s12']['start']
clip('brand', 0, t_out, f'<div class="brandchip"><img src="assets/freedom-mark.svg" alt=""/><span>THẮNG AI</span></div>', track=6,
     style='position:absolute;left:60px;top:262px;z-index:50')
anim('tl.from("#brand .brandchip",{x:-40,opacity:0,duration:.4,ease:"power3.out"},0.15);')

# ── s01: hook ──
t, d = seg_t('s01')
clip('hook', t, d, '<div class="hook"><div class="h1">BÁN HÀNG ONLINE</div><div class="h2">SẮP ĐỔI <span>LUẬT CHƠI</span></div></div>', track=3,
     style='position:absolute;left:60px;right:60px;top:1150px;z-index:30;text-align:center')
anim(f'tl.from("#hook .h1",{{y:40,opacity:0,duration:.3,ease:"back.out(2)"}},{t+0.05:.3f});')
anim(f'tl.from("#hook .h2",{{scale:.6,opacity:0,duration:.35,ease:"back.out(2.4)"}},{t+0.55:.3f});')
anim(f'tl.to("#hook .h2 span",{{scale:1.12,duration:.14,yoyo:true,repeat:1,ease:"power1.inOut"}},{t+1.2:.3f});')

# ── s02: chip quy trình ──
t, d = seg_t('s02')
clip('flow2', t + 0.5, d - 0.6, '<div class="steps sm"><div class="st">Mô tả thương hiệu</div><div class="ar">→</div><div class="st o">Cửa hàng</div></div>', track=3,
     style='position:absolute;left:60px;right:60px;top:1090px;z-index:30;display:flex;justify-content:center')
anim(f'tl.from("#flow2 .st",{{y:30,opacity:0,stagger:.6,duration:.3,ease:"back.out(2)"}},{t+0.5:.3f});')
anim(f'tl.from("#flow2 .ar",{{x:-20,opacity:0,duration:.25}},{t+0.85:.3f});')

# ── s03: thẻ trang chủ Amboras xoay 3D + logo thật + YC ──
t, d = seg_t('s03')
clip('card3', t, d + 0.2, '<div class="persp"><div class="card" style="width:900px;height:562px"><img src="assets/shots/01-hero.png" style="width:100%;height:100%;object-fit:cover;object-position:0 0"/></div></div>', track=3,
     style='position:absolute;left:90px;top:420px;width:900px;height:562px;z-index:20')
anim(f'tl.fromTo("#card3 .card",{{rotationY:-38,rotationX:12,z:-500,opacity:0}},{{rotationY:-8,rotationX:4,z:0,opacity:1,duration:.7,ease:"power3.out",immediateRender:false}},{t+0.05:.3f});')
anim(f'tl.to("#card3 .card",{{rotationY:6,rotationX:-2,duration:{d-0.75:.3f},ease:"none"}},{t+0.75:.3f});')
clip('logo3', t + 0.9, d - 0.7, '<div class="logochip"><img src="assets/shots/logo-amboras.png" alt="Amboras"/></div>', track=4,
     style='position:absolute;left:0;right:0;top:1040px;z-index:31;display:flex;justify-content:center')
anim(f'tl.from("#logo3 .logochip",{{scale:.4,opacity:0,duration:.4,ease:"back.out(2.6)"}},{t+0.9:.3f});')
yc = S['s03']['voice_start'] + S['s03']['voice_len'] * 0.55
clip('yc3', yc, t + d - yc, '<div class="badge">Được Y Combinator rót vốn</div>', track=4,
     style='position:absolute;left:0;right:0;top:1150px;z-index:31;display:flex;justify-content:center')
anim(f'tl.from("#yc3 .badge",{{y:24,opacity:0,duration:.3,ease:"back.out(2)"}},{yc:.3f});')

# ── s04: thẻ Store design lật 3D ──
t, d = seg_t('s04')
clip('card4', t, d, '<div class="persp"><div class="card" style="width:940px;height:535px"><img src="assets/shots/03-store-crop.png" style="width:100%;height:100%;object-fit:cover"/></div></div>', track=3,
     style='position:absolute;left:70px;top:430px;width:940px;height:535px;z-index:20')
anim(f'tl.fromTo("#card4 .card",{{rotationX:70,y:200,opacity:0}},{{rotationX:6,y:0,opacity:1,duration:.6,ease:"power3.out",immediateRender:false}},{t+0.1:.3f});')
anim(f'tl.to("#card4 .card",{{rotationX:0,rotationY:-6,scale:1.04,duration:{d-0.7:.3f},ease:"none"}},{t+0.7:.3f});')
clip('tag4', t + 0.8, d - 0.9, '<div class="steps"><div class="st x">Mẫu có sẵn</div><div class="st o">Theo đúng thương hiệu</div></div>', track=4,
     style='position:absolute;left:60px;right:60px;top:1040px;z-index:31;display:flex;justify-content:center')
anim(f'tl.from("#tag4 .st",{{y:24,opacity:0,stagger:.9,duration:.3,ease:"back.out(2)"}},{t+0.8:.3f});')

# ── s05: thẻ Product photography trượt vào ──
t, d = seg_t('s05')
clip('card5', t, d, '<div class="persp"><div class="card" style="width:470px;height:478px"><img src="assets/shots/06-product-photography.png" style="width:100%;height:100%;object-fit:cover"/></div></div>', track=3,
     style='position:absolute;left:520px;top:330px;width:470px;height:478px;z-index:20')
anim(f'tl.fromTo("#card5 .card",{{x:520,rotationY:-50,opacity:0}},{{x:0,rotationY:-14,opacity:1,duration:.55,ease:"power3.out",immediateRender:false}},{t+0.5:.3f});')
anim(f'tl.to("#card5 .card",{{rotationY:-4,y:-14,duration:{d-1.05:.3f},ease:"none"}},{t+1.05:.3f});')

# ── s06: nhấn AB TEST ──
t, d = seg_t('s06')
ab = S['s06']['voice_start'] + S['s06']['voice_len'] * 0.72
clip('ab6', ab, t + d - ab, '<div class="big">AB TEST</div>', track=3,
     style='position:absolute;left:60px;right:60px;top:1060px;z-index:30;text-align:center')
anim(f'tl.from("#ab6 .big",{{scale:2.2,opacity:0,duration:.3,ease:"power4.out"}},{ab:.3f});')

# ── s07: A/B testing ──
t, d = seg_t('s07')
clip('card7', t, d, '<div class="persp"><div class="card" style="width:360px;height:476px"><img src="assets/shots/07-a-b-testing.png" style="width:100%;height:100%;object-fit:cover"/></div></div>', track=3,
     style='position:absolute;left:90px;top:360px;width:360px;height:476px;z-index:20')
anim(f'tl.fromTo("#card7 .card",{{rotationY:60,x:-300,opacity:0}},{{rotationY:16,x:0,opacity:1,duration:.55,ease:"power3.out",immediateRender:false}},{t+0.1:.3f});')
anim(f'tl.to("#card7 .card",{{rotationY:6,duration:{d-0.7:.3f},ease:"none"}},{t+0.65:.3f});')
v0, vl = S['s07']['voice_start'], S['s07']['voice_len']
clip('steps7', v0, t + d - v0, '<div class="vsteps"><div class="st">1 · Tạo phiên bản</div><div class="st">2 · Chia lượt khách</div><div class="st o">3 · Chọn bản thắng</div></div>', track=4,
     style='position:absolute;left:60px;right:60px;top:930px;z-index:31;display:flex;justify-content:center')
for k, f in enumerate((0.0, 0.38, 0.75)):
    anim(f'tl.from("#steps7 .st:nth-child({k+1})",{{x:-60,opacity:0,duration:.3,ease:"back.out(2)"}},{v0 + vl*f:.3f});')

# ── s08: email + SEO, hai thẻ xoè 3D ──
t, d = seg_t('s08')
clip('card8', t, d, '<div class="persp" style="width:100%;height:100%">'
     '<div class="card c8a" style="position:absolute;left:30px;top:0;width:430px;height:560px"><img src="assets/shots/04-email.png" style="width:100%;height:100%;object-fit:cover;object-position:0 0"/></div>'
     '<div class="card c8b" style="position:absolute;left:500px;top:40px;width:420px;height:555px"><img src="assets/shots/05-seo-geo-aeo.png" style="width:100%;height:100%;object-fit:cover;object-position:0 0"/></div></div>', track=3,
     style='position:absolute;left:60px;top:390px;width:960px;height:620px;z-index:20')
anim(f'tl.fromTo("#card8 .c8a",{{rotationY:70,x:-260,opacity:0}},{{rotationY:14,x:0,opacity:1,duration:.55,ease:"power3.out",immediateRender:false}},{t+0.1:.3f});')
anim(f'tl.fromTo("#card8 .c8b",{{rotationY:-70,x:260,opacity:0}},{{rotationY:-14,x:0,opacity:1,duration:.55,ease:"power3.out",immediateRender:false}},{S["s08"]["voice_start"] + S["s08"]["voice_len"]*0.42:.3f});')
anim(f'tl.to("#card8 .card",{{y:-12,duration:{d-0.7:.3f},ease:"none"}},{t+0.7:.3f});')
clip('ai8', S['s08']['voice_start'] + S['s08']['voice_len'] * 0.6, d * 0.4, '<div class="steps"><div class="st">Google</div><div class="st">ChatGPT</div></div>', track=4,
     style='position:absolute;left:60px;right:60px;top:1060px;z-index:31;display:flex;justify-content:center')
anim(f'tl.from("#ai8 .st",{{y:24,opacity:0,stagger:.25,duration:.3,ease:"back.out(2)"}},{S["s08"]["voice_start"] + S["s08"]["voice_len"]*0.6:.3f});')

# ── s09: bảng điều khiển + 4 chip ──
t, d = seg_t('s09')
clip('card9', t, d, '<div class="persp"><div class="card" style="width:940px;height:506px"><img src="assets/shots/02-app.png" style="width:100%;height:100%;object-fit:cover;object-position:0 0"/></div></div>', track=3,
     style='position:absolute;left:70px;top:380px;width:940px;height:506px;z-index:20')
anim(f'tl.fromTo("#card9 .card",{{rotationX:-55,y:-200,opacity:0}},{{rotationX:-6,y:0,opacity:1,duration:.6,ease:"power3.out",immediateRender:false}},{t+0.1:.3f});')
anim(f'tl.to("#card9 .card",{{rotationX:0,rotationY:5,duration:{d-0.7:.3f},ease:"none"}},{t+0.7:.3f});')
v0, vl = S['s09']['voice_start'], S['s09']['voice_len']
clip('chips9', v0, t + d - v0, '<div class="chips"><div class="st">Đơn hàng</div><div class="st">Ảnh</div><div class="st">Email</div><div class="st">Số liệu</div></div>', track=4,
     style='position:absolute;left:60px;right:60px;top:950px;z-index:31;display:flex;justify-content:center')
for k, f in enumerate((0.0, 0.1, 0.17, 0.26)):
    anim(f'tl.from("#chips9 .st:nth-child({k+1})",{{y:30,scale:.6,opacity:0,duration:.25,ease:"back.out(2.4)"}},{v0 + vl*f:.3f});')
clip('no9', v0 + vl * 0.55, t + d - (v0 + vl * 0.55), '<div class="badge dark">Không cài thêm app · Không thuê agency</div>', track=4,
     style='position:absolute;left:60px;right:60px;top:1080px;z-index:31;display:flex;justify-content:center')
anim(f'tl.from("#no9 .badge",{{y:24,opacity:0,duration:.3,ease:"back.out(2)"}},{v0 + vl*0.55:.3f});')

# ── s10: giá ──
t, d = seg_t('s10')
v0, vl = S['s10']['voice_start'], S['s10']['voice_len']
clip('price10', v0, t + d - v0, '<div class="price"><div class="pc"><small>Bắt đầu</small><b>Miễn phí</b></div><div class="pc o"><small>Nâng cao</small><b>Theo gói</b></div></div>', track=3,
     style='position:absolute;left:60px;right:60px;top:1010px;z-index:30;display:flex;justify-content:center')
anim(f'tl.from("#price10 .pc:nth-child(1)",{{rotationY:-90,opacity:0,duration:.4,ease:"back.out(1.8)"}},{v0:.3f});')
anim(f'tl.from("#price10 .pc:nth-child(2)",{{rotationY:90,opacity:0,duration:.4,ease:"back.out(1.8)"}},{v0 + vl*0.35:.3f});')

# ── s11: CTA ──
t, d = seg_t('s11')
clip('cta11', t + 0.1, d - 0.05, '<div class="cta">Bình luận <span>SHOP</span></div><div class="cta2">nhận link + cách bắt đầu</div>', track=3,
     style='position:absolute;left:60px;right:60px;top:1120px;z-index:30;text-align:center')
anim(f'tl.from("#cta11 .cta",{{scale:.5,opacity:0,duration:.35,ease:"back.out(2.6)"}},{t+0.1:.3f});')
anim(f'tl.to("#cta11 .cta",{{scale:1.07,duration:.18,yoyo:true,repeat:3,ease:"power1.inOut"}},{t+0.6:.3f});')
anim(f'tl.from("#cta11 .cta2",{{y:20,opacity:0,duration:.3}},{t+0.5:.3f});')

for sid in ('s02', 's03', 's04', 's05', 's06', 's07', 's08', 's09', 's10'):
    subtitles(sid)

# ── vệt sáng ở mỗi chỗ nối (cảm giác chuyển cảnh nhanh) ──
for r in plan['segs'][1:-1]:
    t = r['start']
    cid = 'fl' + r['id']
    clip(cid, max(0, t - 0.12), 0.45, '<div class="flash"></div>', track=7, style='position:absolute;inset:0;z-index:60;pointer-events:none')
    anim(f'tl.fromTo("#{cid} .flash",{{xPercent:-120,opacity:.0}},{{xPercent:120,opacity:.55,duration:.42,ease:"power2.inOut",immediateRender:false}},{max(0, t-0.12):.3f});')

page = f'''<!doctype html>
<html lang="vi" data-resolution="portrait"><head><meta charset="utf-8"><meta name="viewport" content="width=1080, height=1920">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
@font-face{{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Bold.ttf') format('truetype');font-weight:700}}
@font-face{{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-ExtraBold.ttf') format('truetype');font-weight:800}}
@font-face{{font-family:'BVP';src:url('assets/fonts/BeVietnamPro-Black.ttf') format('truetype');font-weight:900}}
*{{margin:0;padding:0;box-sizing:border-box}}
html,body{{width:1080px;height:1920px;overflow:hidden;background:#000;font-family:BVP}}
.persp{{perspective:1500px;width:100%;height:100%}}
.card{{border-radius:28px;overflow:hidden;border:6px solid #fff;background:#fff;box-shadow:0 40px 90px rgba(0,0,0,.55),0 0 0 2px rgba(250,70,22,.35);transform-style:preserve-3d}}
.sub{{display:inline-block;max-width:960px;font:800 62px/1.2 BVP;color:#fff;-webkit-text-stroke:3px rgba(0,0,0,.6);paint-order:stroke fill;text-shadow:0 6px 22px rgba(0,0,0,.8)}}
.sub b{{color:{ORANGE};font-weight:900}}
.brandchip{{display:flex;align-items:center;gap:12px;background:rgba(20,18,16,.78);border:2px solid rgba(250,70,22,.8);border-radius:99px;padding:10px 22px 10px 14px}}
.brandchip img{{width:40px;height:40px;border-radius:50%;background:{KEM};padding:5px}}
.brandchip span{{font:900 30px/1 BVP;color:#fff;letter-spacing:.06em}}
.hook .h1{{display:inline-block;background:{INK};color:#fff;font:900 76px/1.1 BVP;padding:16px 34px 14px;border-radius:20px;margin-bottom:14px}}
.hook .h2{{display:inline-block;background:#fff;color:{INK};font:900 82px/1.1 BVP;padding:16px 34px 14px;border-radius:20px}}
.hook .h2 span{{display:inline-block;color:{ORANGE}}}
.steps{{display:flex;gap:18px;align-items:center;flex-wrap:wrap;justify-content:center}}
.st{{background:rgba(20,18,16,.88);color:#fff;font:800 40px/1 BVP;padding:20px 28px 18px;border-radius:18px;border:3px solid rgba(255,255,255,.25)}}
.st.o{{background:{ORANGE};border-color:{ORANGE}}}
.st.x{{text-decoration:line-through;text-decoration-thickness:5px;text-decoration-color:{ORANGE};color:#bbb}}
.steps.sm{{flex-wrap:nowrap}}.steps.sm .st{{font-size:36px;padding:18px 24px 16px}}
.ar{{font:900 54px/1 BVP;color:{ORANGE}}}
.vsteps{{display:flex;flex-direction:column;gap:14px;align-items:flex-start}}
.chips{{display:flex;gap:14px}}
.chips .st{{font-size:38px;padding:18px 22px 16px}}
.logochip{{background:#F5F5F2;border-radius:24px;padding:18px 30px;box-shadow:0 20px 50px rgba(0,0,0,.45)}}
.logochip img{{height:96px;display:block}}
.badge{{background:{ORANGE};color:#fff;font:800 40px/1 BVP;padding:18px 30px 16px;border-radius:99px;box-shadow:0 14px 36px rgba(0,0,0,.4)}}
.badge.dark{{background:rgba(20,18,16,.9);border:3px solid {ORANGE};font-size:36px}}
.big{{display:inline-block;font:900 150px/1 BVP;color:#fff;background:{ORANGE};padding:20px 44px 14px;border-radius:30px;box-shadow:0 24px 60px rgba(0,0,0,.45)}}
.price{{display:flex;gap:26px;perspective:1200px}}
.pc{{width:400px;background:rgba(20,18,16,.9);border:3px solid rgba(255,255,255,.25);border-radius:24px;padding:24px 0 26px;text-align:center;color:#fff}}
.pc small{{display:block;font:700 34px/1 BVP;color:#d8cfc4;margin-bottom:14px}}
.pc b{{font:900 58px/1 BVP}}
.pc.o{{background:{ORANGE};border-color:{ORANGE}}}.pc.o small{{color:#fff}}
.cta{{display:inline-block;background:{ORANGE};color:#fff;font:900 88px/1.1 BVP;padding:22px 44px 18px;border-radius:26px;box-shadow:0 20px 60px rgba(0,0,0,.5)}}
.cta span{{background:#fff;color:{INK};padding:0 18px;border-radius:14px}}
.cta2{{margin-top:18px;font:800 48px/1.2 BVP;color:#fff;-webkit-text-stroke:2px rgba(0,0,0,.6);paint-order:stroke fill;text-shadow:0 4px 16px rgba(0,0,0,.8)}}
.flash{{position:absolute;top:0;bottom:0;left:0;width:60%;background:linear-gradient(100deg,transparent,rgba(255,236,220,.9),transparent);filter:blur(30px)}}
</style></head>
<body><div id="root" data-composition-id="main" data-start="0" data-duration="{DUR}" data-width="1080" data-height="1920">
<video id="base" class="clip" src="assets/base.mp4" muted playsinline data-start="0" data-duration="{DUR}" data-media-start="0" data-track-index="0" style="position:absolute;inset:0;width:1080px;height:1920px;object-fit:contain"></video>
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

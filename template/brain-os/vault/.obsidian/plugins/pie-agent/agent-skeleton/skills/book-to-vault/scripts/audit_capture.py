#!/usr/bin/env python3
"""Chốt G1 — soát capture markdown với lớp chữ PDF. Exit 1 nếu còn lỗi chặn.

  audit_capture.py <file.pdf> <capture.md> [--header-y 52] [--footer-y 590] [--skip-pages 1-12,199-208]

Bắt các lỗi docling đã gặp thật:
  A. Đoạn md có ≥2 khúc KHÔNG có trong PDF  → dòng bị xáo, câu ghép sai chỗ, chữ lạ (chặn)
  B. Trang PDF có ≥2 khúc KHÔNG có trong md → mất câu/mất đoạn (chặn; trang bỏ có chủ đích → --skip-pages)
  C. Từ dính / gạch nối vỡ                  → mất gạch dài ("impactpositive"), "hypothe- sis" (chặn)
  D. Mục lục PDF chưa thành heading          (chặn)
  E. Ngoặc thẳng, gạch mềm, ký tự điều khiển (cảnh báo)
  F. Ảnh trỏ tới file không tồn tại          (chặn)
  G. Highlight PDF vs đoạn ==…==              (chặn nếu mất hết, cảnh báo nếu lệch nhiều)
  H. Đoạn md sai thứ tự so với PDF            (chặn) — docling hay đảo đoạn quanh chỗ sang trang
Một khúc lệch đơn lẻ thường chỉ là ranh giới trang / chú thích chân trang nên không tính.
"""
import argparse, os, re, sys
if hasattr(sys.stdout, 'reconfigure'):   # console Windows mặc định không phải UTF-8
    sys.stdout.reconfigure(encoding='utf-8')
from collections import Counter
import fitz

ap = argparse.ArgumentParser()
ap.add_argument('pdf'); ap.add_argument('md')
ap.add_argument('--header-y', type=float, default=0); ap.add_argument('--footer-y', type=float, default=1e6)
ap.add_argument('--skip-pages', default='')
ap.add_argument('--max-list', type=int, default=25)
ap.add_argument('--toc', help='file JSON [[level, title, page], …] thay cho mục lục nhúng của PDF')
ap.add_argument('--no-toc-running', action='store_true', help='sách KHÔNG có tên chương chạy đầu trang: đừng coi dòng đầu trang trùng tiêu đề mục lục là header (tránh xoá heading thật khi mục mới bắt đầu ở đầu trang)')
A = ap.parse_args()
import json
TOC = json.load(open(A.toc, encoding='utf-8')) if A.toc else None

SOFT = '­'
doc = fitz.open(A.pdf)
md = open(A.md, encoding='utf-8').read()
skip = set()
for part in filter(None, A.skip_pages.split(',')):
    a, _, b = part.partition('-')
    skip.update(range(int(a), int(b or a) + 1))

raw = []
for p in doc:
    ts = []
    for b in p.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            if l['bbox'][3] < A.header_y or l['bbox'][1] > A.footer_y:
                continue
            t = ''.join(s['text'] for s in l['spans']).strip()
            if t:
                ts.append(t)
    raw.append(ts)
# dòng chạy đầu/chân trang (lặp ở ≥4 trang) và dòng chỉ có số trang
freq = Counter(t for ts in raw for t in ts[:2] + ts[-2:])
running = {t for t, n in freq.items() if n >= 4}
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
toc_titles = {norm(re.sub(r'^\s*\d+\.\s*', '', t)) for _, t, _ in (TOC or doc.get_toc())}
for ts in ([] if A.no_toc_running else raw):   # tên chương chạy đầu trang của chương ngắn (lặp < 4 lần)
    running.update(t for t in ts[:2] if len(norm(t)) > 3 and any(x == norm(t) or (len(norm(t)) > 8 and x.startswith(norm(t))) for x in toc_titles))


def join_lines(ts):
    out = ''
    for t in ts:
        if t in running or re.fullmatch(r'[0-9ivxlc]+', t.lower()):
            continue
        out = out[:-1] + t if out.endswith(SOFT) else (out + ' ' + t if out else t)
    return out


pages = [join_lines(ts) for ts in raw]
full = ''
for t in pages:   # gạch mềm cuối trang nối sang trang sau
    full = full[:-1] + t if full.endswith(SOFT) else full + ' ' + t
an = lambda s: ''.join(c.lower() for c in s.replace(SOFT, '') if c.isalnum())
pdf_an = ''.join(an(t) for t in pages)

body = re.sub(r'```.*?```', '', md, flags=re.S)
body = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', body).replace('==', '')
# chữ chép tay từ ảnh (PDF không có lớp chữ): dòng "*(Chép lại từ hình…)*" + các đoạn "> …" ngay sau → không soát với PDF
body = re.sub(r'^\*\(Chép lại từ hình[^\n]*\n(?:\s*\n)*(?:>[^\n]*\n(?:\s*\n)*)*', '', body, flags=re.M)
md_an = an(body)
errors, warns = [], []


def err(title, items=()):
    errors.append((title, list(items)))


# A. md → PDF
paras = [p for p in re.split(r'\n\s*\n', body) if len(an(p)) >= 80 and not p.lstrip().startswith(('#', '|', '- ', '*('))]
bad_a = []
for p in paras:
    k = an(p)
    n = sum(k[s:s + 40] not in pdf_an for s in range(0, len(k) - 39, 40))
    if n >= 2:
        bad_a.append(f'[{n} khúc] ' + p.strip()[:150].replace('\n', ' '))
if bad_a:
    err(f'A. {len(bad_a)} đoạn md lệch PDF (dòng xáo / câu ghép sai / chữ lạ)', bad_a)

# H. thứ tự đoạn: đoạn md phải xuất hiện trong PDF theo đúng thứ tự (docling hay đảo đoạn quanh chỗ sang trang)
pos = []
for p in paras:
    k = an(p)
    key = k[:50] if len(k) >= 50 else k
    hit = pdf_an.find(key)
    if hit >= 0 and pdf_an.find(key, hit + 1) < 0:      # chỉ dùng đoạn định vị được duy nhất
        pos.append((hit, p.strip()[:110].replace('\n', ' ')))
bad_h = []
for i in range(1, len(pos) - 1):
    a_, b_, c_ = pos[i - 1][0], pos[i][0], pos[i + 1][0]
    if not (a_ < b_ < c_) and a_ < c_:                 # đoạn giữa lệch khỏi chuỗi tăng dần của 2 đoạn kề
        bad_h.append(f'{pos[i][1]}  ⟵ sau: {pos[i - 1][1][:60]}')
if bad_h:
    err(f'H. {len(bad_h)} đoạn nằm sai thứ tự so với PDF (docling đảo đoạn) — chuyển về đúng chỗ', bad_h)

# B. PDF → md
bad_b = []
for i, t in enumerate(pages):
    if i + 1 in skip:
        continue
    k = an(t)
    lost = [s for s in range(0, len(k) - 59, 60) if k[s:s + 60] not in md_an]
    if len(lost) >= 2:
        bad_b.append(f'p{i + 1} [{len(lost)} khúc] …{k[lost[0]:lost[0] + 80]}')
if bad_b:
    err(f'B. {len(bad_b)} trang PDF có đoạn không thấy trong md (mất câu; trang bỏ có chủ đích → --skip-pages)', bad_b)

# C. từ dính / gạch nối vỡ
pdf_words = {w.lower() for w in re.findall(r'[A-Za-z]+', full)}
flat = [t for ts in raw for t in ts]   # nối qua cả ranh giới trang
for _ in [0]:   # từ bị ngắt dòng bằng gạch "asser-|tions" → nhận cả dạng ghép
    for x, y in zip(flat, flat[1:]):
        m1, m2 = re.search(r'([A-Za-z]+)[-\u00ad]$', x), re.match(r'([A-Za-z]+)', y)
        if m1 and m2:
            pdf_words.add((m1.group(1) + m2.group(1)).lower())
own = '\n'.join(l for l in body.split('\n') if not l.lstrip().startswith('*('))
own = re.sub(r'\[\[[^\]]*\]\]|https?://\S+', '', own)
odd = sorted({w for w in re.findall(r'[A-Za-z]+', own) if len(w) >= 6 and not w.isupper() and w.lower() not in pdf_words})
if odd:
    err(f'C. {len(odd)} từ không có trong PDF (từ dính do mất gạch dài, chữ vỡ)', [', '.join(odd[:80])])
within = ' '.join(t for ts in raw for t in ts)   # từng dòng riêng: gạch nối cuối dòng không tạo ra "abc- def"
broken = sorted(set(re.findall(r'\b[a-z]{2,}- [a-z]{2,}\b', body)) - set(re.findall(r'\b[a-z]{2,}- [a-z]{2,}\b', within)))
if broken:
    err(f'C. {len(broken)} gạch nối vỡ dạng "abc- def"', [', '.join(broken[:40])])
# từ bị ngắt ở chỗ sang trang thành hai đoạn: "Fun-" + dòng trống + "damental" (cả hai nửa đều có trong PDF nên kiểm tra trên không bắt)
split = re.findall(r'(\S*[A-Za-z]-)\n\s*\n([a-z]\S*)', body)
if split:
    err(f'C. {len(split)} từ bị tách đôi qua chỗ sang trang', [', '.join(f'{a}|{b}' for a, b in split[:40])])

# D. heading theo mục lục
heads = {norm(h) for h in re.findall(r'^#{1,3} (.+)$', md, flags=re.M)}
missing = [t for l, t, p in (TOC or doc.get_toc()) if l <= 2 and p > 0 and t.lower() not in ('copyright', 'contents')
           and not t.lower().endswith('.pdf') and norm(t) not in heads
           and not any(norm(t) in h or h in norm(t) for h in heads if len(h) > 8)]
if missing:
    err(f'D. {len(missing)} mục lục PDF chưa thành heading', [' | '.join(missing[:30])])

# E. ký tự
sq = len(re.findall(r"[A-Za-z]'[A-Za-z]|(?<=\s)'|'(?=\s)", body)); dq = body.count('"')
if sq or dq:
    warns.append(f'E. ngoặc thẳng còn sót: {sq} dấu \' · {dq} dấu "')
if SOFT in md:
    warns.append(f'E. còn {md.count(SOFT)} gạch mềm (U+00AD)')
# gạch nằm đúng chỗ xuống dòng của PDF mà md mất ("54–\n65%" → "5465%", "order-of-\nmagnitude" → "order-ofmagnitude")
pdf_lines = '\n'.join(p.get_text() for p in doc)
pdf_flat = pdf_lines.replace('-\n', '\x00').replace('–\n', '\x00').replace('—\n', '\x00')
lost = []
for m in re.finditer(r'(\S{1,15})([–—-])\n(\S{1,15})', pdf_lines):
    a, dash, b = m.groups()
    if a + dash + b in md or a + b not in md:
        continue
    num = re.search(r'\d$', a) and re.match(r'\d', b)                  # 54–|65% → chắc chắn là gạch thật
    inline = re.search(re.escape(re.sub(r'\W+$', '', a + dash + b)), pdf_flat)   # dạng có gạch còn xuất hiện liền dòng ở chỗ khác
    if num or inline:
        lost.append(a + dash + b)
if lost:   # cảnh báo: chỉ số–số hoặc dạng có gạch còn gặp liền dòng ở chỗ khác trong PDF
    warns.append(f'C. {len(lost)} chỗ gạch ở chỗ xuống dòng PDF bị mất — tra PDF từng chỗ: ' + ', '.join(sorted(set(lost))[:30]))
if re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', md):
    warns.append('E. còn ký tự điều khiển')

# F. ảnh
base = os.path.dirname(A.md)
dead = [p for p in re.findall(r'!\[[^\]]*\]\(([^)]+)\)', md) if not os.path.exists(os.path.join(base, p))]
if dead:
    err('F. ảnh không tồn tại', dead)

# G. highlight
n_hl = sum(len(list(p.annots(types=[fitz.PDF_ANNOT_HIGHLIGHT]) or [])) for p in doc)
n_md = len(re.findall(r'==[^=\n]+==', md))
if n_hl and n_md == 0:
    err(f'G. PDF có {n_hl} highlight nhưng capture không có ==…==')
elif n_hl and abs(n_hl - n_md) > max(3, n_hl * 0.25):
    warns.append(f'G. highlight PDF {n_hl} vs đoạn ==…== {n_md} — lệch nhiều')

print(f'Capture: {A.md}\n  {len(md):,} ký tự · {len(paras)} đoạn soát · {len(pages)} trang PDF '
      f'(bỏ {len(skip)}) · highlight {n_hl} → {n_md} đoạn ==')
for title, items in errors:
    print('❌', title)
    for x in items[:A.max_list]:
        print('     ·', x)
    if len(items) > A.max_list:
        print(f'     … (+{len(items) - A.max_list})')
for x in warns:
    print('⚠️ ', x)
print('G1 PASS' if not errors else f'G1 FAIL — {len(errors)} nhóm lỗi')
sys.exit(1 if errors else 0)

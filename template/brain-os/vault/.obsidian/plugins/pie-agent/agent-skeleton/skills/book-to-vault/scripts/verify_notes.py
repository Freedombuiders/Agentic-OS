#!/usr/bin/env python3
"""Chốt G-part / G9 — soát note sách trong vault. Exit 1 nếu có lỗi chặn.

  verify_notes.py <book_dir> <capture_md> [--files a.md b.md ...] [--final]

  book_dir   : 2.INPUT/5.BOOKS/<Tác giả - Tên sách>   (tương đối từ gốc vault hoặc tuyệt đối)
  capture_md : 1.CAPTURE/<Tác giả - Tên sách>/<...>.md
  --files    : chỉ soát các file này (mặc định: cả thư mục)
  --final    : thêm kiểm toàn cuốn (MOC phủ đủ note, số đếm theo type, note mồ côi khỏi map)

Kiểm mỗi note:
  F  frontmatter: title · type · sources = ĐÚNG 1 dòng = capture_md · created · updated · llm_managed: true
     không có `id:`; atomic note có confidence + last_reviewed; principle có strength hợp lệ
  Q  mọi trích dẫn `↳ "..."` là chuỗi con NGUYÊN VĂN của capture (chuẩn hoá ngoặc cong, bỏ ==)
     atomic note có ≥1 trích dẫn
  L  mọi [[wikilink]] trỏ tới note có thật (basename, NFC); không wikilink vào 1.CAPTURE
  M  mermaid: có classDef default; mọi node có :::class; nhãn không mở đầu "N. " (Obsidian hiểu là list)
  S  map có mục "Atomic note đã bóc"; atomic note link về ít nhất một _map-
"""
import argparse, os, re, sys, unicodedata
if hasattr(sys.stdout, 'reconfigure'):   # console Windows mặc định không phải UTF-8
    sys.stdout.reconfigure(encoding='utf-8')
from collections import Counter

VAULT = os.path.abspath(os.environ.get('PIE_VAULT_ROOT') or os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))   # PIE_VAULT_ROOT: Pie đặt khi chạy bản đi kèm từ Thư mục làm việc (#1589)
ATOMIC = {'concept', 'method', 'principle', 'framework', 'case', 'evidence', 'pattern', 'synthesis'}
NEED_CONF = {'concept', 'method', 'principle', 'synthesis', 'framework', 'pattern'}
STRENGTH = {'hard-rule', 'guideline', 'heuristic'}

ap = argparse.ArgumentParser()
ap.add_argument('book_dir'); ap.add_argument('capture')
ap.add_argument('--files', nargs='*'); ap.add_argument('--final', action='store_true')
A = ap.parse_args()
absv = lambda p: p if os.path.isabs(p) else os.path.join(VAULT, p)
book = absv(A.book_dir)
capture_rel = os.path.relpath(absv(A.capture), VAULT).replace(os.sep, '/')   # Windows: \\ → /
nfc = lambda s: unicodedata.normalize('NFC', s)
qn = lambda s: nfc(s).replace('“', '"').replace('”', '"').replace('’', "'").replace('‘', "'").replace('==', '').replace(' ', ' ').replace('–', '-')
cap = re.sub(r'\s+', ' ', qn(open(absv(A.capture), encoding='utf-8').read()))

names = set()
for r, d, fs in os.walk(VAULT):
    d[:] = [x for x in d if x not in ('.obsidian', '.git', '.trash', 'node_modules')]
    names.update(nfc(f[:-3]) for f in fs if f.endswith('.md'))
    names.update(nfc(f) for f in fs if not f.endswith('.md'))


def fm(text):
    m = re.match(r'^---\n(.*?)\n---\n', text, re.S)
    if not m:
        return None, text
    d, key = {}, None
    for line in m.group(1).split('\n'):
        km = re.match(r'^([A-Za-z_]+):\s*(.*)$', line)
        if km:
            key = km.group(1); d[key] = km.group(2).strip()
        elif key and line.strip().startswith('- '):
            d[key] = (d[key] if isinstance(d[key], list) else ([] if d[key] in ('', '[]') else [d[key]])) + [line.strip()[2:].strip().strip('"\'')]
    return d, text[m.end():]


files = sorted(f for f in os.listdir(book) if f.endswith('.md'))
targets = [os.path.basename(f) for f in A.files] if A.files else files
errors, warns, types, notes_meta = [], [], Counter(), {}

for f in targets:
    text = open(os.path.join(book, f), encoding='utf-8').read()
    meta, body = fm(text)
    E = lambda msg: errors.append(f'{f}: {msg}')
    if meta is None:
        E('F thiếu frontmatter'); continue
    t = meta.get('type', '')
    notes_meta[f] = (t, body)
    types[t] += 1
    for k in ('title', 'type', 'created', 'updated'):
        if not meta.get(k):
            E(f'F thiếu {k}')
    if meta.get('llm_managed') != 'true':
        E('F llm_managed phải là true')
    if 'id' in meta:
        E('F có trường `id:` (cấm — chỉ plugin gắn uid)')
    src = meta.get('sources')
    src = src if isinstance(src, list) else ([src.strip('"\'')] if src and src != '[]' else [])
    if t != 'moc' and src != [capture_rel]:
        E(f'F sources phải đúng 1 dòng "{capture_rel}" (đang: {src})')
    if t in NEED_CONF and (not meta.get('confidence') or not meta.get('last_reviewed')):
        E('F thiếu confidence/last_reviewed')
    if t == 'principle' and meta.get('strength', '').strip('"') not in STRENGTH:
        E(f'F strength phải thuộc {sorted(STRENGTH)}')
    if t not in ATOMIC | {'map', 'moc'}:
        warns.append(f'{f}: type "{t}" lạ — kiểm template')

    quotes = re.findall(r'↳\s*"(.*)"\s*$', body, re.M)
    for q in quotes:
        # cho phép lược bằng ... / … và chèn [chữ] của người trích: từng khúc còn lại phải nguyên văn
        parts = [p for p in re.split(r'\s*(?:\.\.\.|…|\[[^\]]*\])\s*', re.sub(r'\s+', ' ', qn(q))) if len(p) >= 6]
        if not parts or any(p not in cap for p in parts):
            E(f'Q trích dẫn không khớp capture: "{q[:90]}"')
    if t in ATOMIC and not quotes:
        E('Q atomic note không có trích dẫn gốc nào')

    for l in re.findall(r'\[\[([^\]|#]+)', body):
        if '1.CAPTURE' in l:
            E(f'L wikilink vào 1.CAPTURE: [[{l}]]')
        elif nfc(l.strip()) not in names:
            E(f'L link gãy: [[{l}]]')

    for i, blk in enumerate(re.findall(r'```mermaid\n(.*?)```', body, re.S), 1):
        if 'classDef default' not in blk:
            E(f'M sơ đồ {i}: thiếu classDef default')
        for ln in blk.split('\n'):
            if re.search(r'\w+\s*[\[\(\{]+"', ln) and ':::' not in ln and not ln.strip().startswith(('classDef', '%%')):
                E(f'M sơ đồ {i}: node không có :::class → {ln.strip()[:70]}'); break
        if re.search(r'[\[\(\{]"\s*\d+\.\s', blk):
            E(f'M sơ đồ {i}: nhãn mở đầu "N. " (Obsidian render thành list)')

    if t == 'map' and 'Atomic note đã bóc' not in body:
        E('S map thiếu mục "## Atomic note đã bóc"')
    if t in ATOMIC and not re.search(r'\[\[_map-', body):
        warns.append(f'{f}: S chưa link về map nào')

if A.final:
    allm = {}
    for f in files:
        meta, body = fm(open(os.path.join(book, f), encoding='utf-8').read())
        allm[f] = (meta or {}).get('type', ''), body
    atomic = [f[:-3] for f, (t, _) in allm.items() if t in ATOMIC]
    maps = [f[:-3] for f, (t, _) in allm.items() if t == 'map']
    mocs = [f for f, (t, _) in allm.items() if t == 'moc']
    if len(mocs) != 1:
        errors.append(f'FINAL cần đúng 1 MOC trong thư mục (đang {len(mocs)})')
    else:
        mb = allm[mocs[0]][1]
        linked = {nfc(l) for l in re.findall(r'\[\[([^\]|#]+)', mb)}
        miss = [n for n in atomic + maps if nfc(n) not in linked]
        if miss:
            errors.append(f'FINAL MOC thiếu link tới {len(miss)} note: {miss}')
        cnt = Counter(t for t, _ in allm.values() if t in ATOMIC)
        m = re.search(r'(\d+)\s+atomic note\s*\(([^)]*)\)', mb)
        if not m:
            errors.append('FINAL MOC thiếu dòng tổng "N atomic note (a concept · …)"')
        else:
            claimed = {k: int(v) for v, k in re.findall(r'(\d+)\s+([a-z]+)', m.group(2))}
            if int(m.group(1)) != len(atomic) or claimed != dict(cnt):
                errors.append(f'FINAL số đếm trong MOC sai: ghi {m.group(1)} {claimed} — thực tế {len(atomic)} {dict(cnt)}')
    in_maps = set()
    for mname in maps:
        in_maps.update(nfc(l) for l in re.findall(r'\[\[([^\]|#]+)', allm[mname + '.md'][1]))
    orphan = [n for n in atomic if nfc(n) not in in_maps]
    if orphan:
        errors.append(f'FINAL {len(orphan)} note chưa nằm trong mục "Atomic note đã bóc" của map nào: {orphan}')
    print('Đếm theo type:', dict(Counter(t for t, _ in allm.values())))

print(f'Soát {len(targets)} file trong {os.path.relpath(book, VAULT)}')
for e in errors:
    print('❌', e)
for w in warns:
    print('⚠️ ', w)
print('PASS' if not errors else f'FAIL — {len(errors)} lỗi')
sys.exit(1 if errors else 0)

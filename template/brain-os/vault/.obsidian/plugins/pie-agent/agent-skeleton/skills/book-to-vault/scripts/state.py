#!/usr/bin/env python3
"""Sổ trạng thái pipeline sách → vault. Mỗi cuốn một file JSON ở _agent/skill-data/book-to-vault/<slug>.json.

  state.py init  <slug> --pdf P --title T --author A [--year Y]
  state.py plan  <slug> [--toc toc.json]  # sinh unit từ mục lục PDF hoặc mục lục tự dựng (chạy sau G1)
  state.py add   <slug> <id> <kind> <label> [--after ID]
  state.py chunks <slug> --pages N [--size S]   # sách dày: thay P1-convert bằng khúc P1-c001.. (S trang/khúc, mặc định 50) + P1-merge
  state.py next  <slug>                  # in unit đầu tiên chưa done (đây là "goal" kế tiếp)
  state.py set   <slug> <id> <status> [--note "..."]   # status: todo|doing|done|blocked|skipped
  state.py show  <slug>

init/plan/add/chunks/set nhận thêm --out FILE: ghi state mới vào FILE thay vì _agent/skill-data/book-to-vault/<slug>.json (chạy trong Sandbox chỉ ghi được
thư mục làm việc; plugin chép FILE vào vault). Không có --out thì ghi tại chỗ như cũ.
"""
import argparse, datetime, json, os, re, sys
if hasattr(sys.stdout, 'reconfigure'):   # console Windows mặc định không phải UTF-8
    sys.stdout.reconfigure(encoding='utf-8')

VAULT = os.path.abspath(os.environ.get('PIE_VAULT_ROOT') or os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))   # PIE_VAULT_ROOT: Pie đặt khi chạy bản đi kèm từ Thư mục làm việc (#1589)
DIR = os.path.join(VAULT, '_agent', 'skill-data', 'book-to-vault')
STATUSES = {'todo', 'doing', 'done', 'blocked', 'skipped'}

BASE_UNITS = [
    ('P0-probe', 'probe', 'Soi PDF: mục lục, lớp chữ, highlight, ảnh'),
    ('P1-convert', 'convert', 'docling convert → md + json'),
    ('P2-clean', 'clean', 'Dọn bản docling bằng clean_docling.py + config'),
    ('G1-capture', 'gate', 'Chốt capture: audit_capture.py sạch + review mẫu'),
    ('P3-plan', 'plan', 'Sinh unit map/chương từ mục lục (state.py plan)'),
]
TAIL_UNITS = [
    ('P9-moc', 'moc', 'MOC tổng cho cả cuốn'),
    ('G9-final', 'gate', 'Chốt cuối: verify toàn bộ + review cuối + báo cáo'),
]


def path(slug):
    return os.path.join(DIR, f'{slug}.json')


def load(slug):
    p = path(slug)
    if not os.path.exists(p):
        sys.exit(f'Chưa có state cho "{slug}". Chạy: state.py init {slug} ...')
    return json.load(open(p, encoding='utf-8'))


OUT = None


def save(st):
    if not OUT:
        os.makedirs(DIR, exist_ok=True)
    st['updated'] = datetime.datetime.now().isoformat(timespec='seconds')
    with open(OUT or path(st['slug']), 'w', encoding='utf-8') as f:
        json.dump(st, f, ensure_ascii=False, indent=2)


def unit(id_, kind, label):
    return {'id': id_, 'kind': kind, 'label': label, 'status': 'todo', 'note': ''}


def cmd_init(a):
    if os.path.exists(path(a.slug)):
        sys.exit(f'State "{a.slug}" đã có — dùng show/next để chạy tiếp.')
    name = f'{a.author} - {a.title}'
    st = {
        'slug': a.slug, 'title': a.title, 'author': a.author, 'year': a.year, 'pdf': os.path.abspath(a.pdf),
        'capture_dir': f'1.CAPTURE/{name}', 'capture_md': f'1.CAPTURE/{name}/{name}.md',
        'book_dir': f'2.INPUT/5.BOOKS/{name}', 'work_dir': '', 'units': [unit(*u) for u in BASE_UNITS + TAIL_UNITS],
        'created': datetime.date.today().isoformat(),
    }
    save(st)
    print(json.dumps(st, ensure_ascii=False, indent=2))


def cmd_plan(a):
    import fitz
    st = load(a.slug)
    raw = json.load(open(a.toc, encoding='utf-8')) if a.toc else fitz.open(st['pdf']).get_toc()
    toc = [(l, re.sub(r'\s+', ' ', t).strip(), p) for l, t, p in raw if p > 0]
    tail_at = next(i for i, u in enumerate(st['units']) if u['id'] == 'P9-moc')
    have = {u['id'] for u in st['units']}
    new, part, ch = [], 0, 0
    has_parts = any(l == 1 for l, _, _ in toc) and any(l == 2 for l, _, _ in toc)
    for l, t, p in toc:
        if has_parts and l == 1 and re.match(r'(?i)^part\b', t):
            if part:
                new.append(unit(f'G-part{part}', 'gate', f'Chốt Part {part}: verify + review'))
            part += 1
            new.append(unit(f'M-part{part}', 'map', f'Map Part {part}: {t}'))
        elif (has_parts and l == 2 and part) or (not has_parts and l == 1 and re.match(r'^\d+', t)):
            ch += 1
            new.append(unit(f'N-ch{ch}', 'notes', f'Atomic note chương {ch}: {t}'))
    if part:
        new.append(unit(f'G-part{part}', 'gate', f'Chốt Part {part}: verify + review'))
    new = [u for u in new if u['id'] not in have]
    st['units'][tail_at:tail_at] = new
    save(st)
    for u in new:
        print(u['id'], '—', u['label'])
    print(f'+{len(new)} unit. Không có Part trong mục lục → tự chèn map theo nhóm chương bằng "add".' if not part else f'+{len(new)} unit.')


def cmd_add(a):
    st = load(a.slug)
    if any(u['id'] == a.id for u in st['units']):
        sys.exit(f'Unit {a.id} đã có.')
    at = len(st['units']) - 2
    if a.after:
        at = next(i for i, u in enumerate(st['units']) if u['id'] == a.after) + 1
    st['units'].insert(at, unit(a.id, a.kind, a.label))
    save(st)
    print('added', a.id)


def cmd_chunks(a):
    if a.pages < 1 or not 10 <= a.size <= 200:
        sys.exit('--pages phải >= 1 và --size trong 10..200 trang.')
    st = load(a.slug)
    if any(re.fullmatch(r'P1-c\d{3}', u['id']) for u in st['units']):
        sys.exit('Sổ đã có khúc P1-c… — chạy tiếp bằng next/set, không chia lại.')
    at = next((i for i, u in enumerate(st['units']) if u['id'] == 'P1-convert'), None)
    if at is None or st['units'][at]['status'] == 'done':
        sys.exit('Cần unit P1-convert chưa done (todo / doing / blocked: chạy cả cuốn một phát hỏng thì chuyển sang chia khúc) để thay bằng khúc.')
    if -(-a.pages // a.size) > 999:
        sys.exit('Quá 999 khúc (id P1-cNNN ba chữ số) — tăng --size.')
    new = [unit(f'P1-c{i + 1:03d}', 'convert', f'docling trang {s}-{min(s + a.size - 1, a.pages)}')
           for i, s in enumerate(range(1, a.pages + 1, a.size))]
    new.append(unit('P1-merge', 'convert', f'Ghép {len(new)} khúc docling thành bộ md + json + ảnh (merge_chunks.py --pages {a.pages})'))
    st['units'][at:at + 1] = new
    save(st)
    print(f'{len(new) - 1} khúc × {a.size} trang + P1-merge')


def cmd_next(a):
    st = load(a.slug)
    for u in st['units']:
        if u['status'] == 'blocked':
            print(f"BLOCKED {u['id']} — {u['label']}\n  note: {u['note']}")
            return
        if u['status'] in ('todo', 'doing'):
            print(f"NEXT {u['id']} [{u['kind']}] — {u['label']}" + (f"\n  note: {u['note']}" if u['note'] else ''))
            return
    print('ALL DONE')


def cmd_set(a):
    if a.status not in STATUSES:
        sys.exit(f'status phải thuộc {sorted(STATUSES)}')
    st = load(a.slug)
    u = next((u for u in st['units'] if u['id'] == a.id), None)
    if not u:
        sys.exit(f'Không có unit {a.id}')
    u['status'] = a.status
    if a.note is not None:
        u['note'] = a.note
    if a.work_dir:
        st['work_dir'] = a.work_dir
    save(st)
    print(a.id, '→', a.status)


def cmd_show(a):
    st = load(a.slug)
    print(f"{st['author']} — {st['title']} ({st.get('year') or '?'})")
    for k in ('pdf', 'work_dir', 'capture_md', 'book_dir'):
        print(f'  {k}: {st[k]}')
    mark = {'todo': ' ', 'doing': '>', 'done': 'x', 'blocked': '!', 'skipped': '-'}
    for u in st['units']:
        print(f"  [{mark[u['status']]}] {u['id']:<12} {u['label']}" + (f"  — {u['note']}" if u['note'] else ''))


p = argparse.ArgumentParser()
sp = p.add_subparsers(dest='cmd', required=True)
x = sp.add_parser('init'); x.add_argument('--out'); x.add_argument('slug'); x.add_argument('--pdf', required=True); x.add_argument('--title', required=True); x.add_argument('--author', required=True); x.add_argument('--year', default='')
x = sp.add_parser('plan'); x.add_argument('--out'); x.add_argument('slug'); x.add_argument('--toc', help='JSON [[level, title, page]…]: L1 "PART …" + L2 chương, khi mục lục PDF hỏng')
x = sp.add_parser('add'); x.add_argument('--out'); x.add_argument('slug'); x.add_argument('id'); x.add_argument('kind'); x.add_argument('label'); x.add_argument('--after')
x = sp.add_parser('chunks'); x.add_argument('--out'); x.add_argument('slug'); x.add_argument('--pages', type=int, required=True); x.add_argument('--size', type=int, default=50)
x = sp.add_parser('next'); x.add_argument('slug')
x = sp.add_parser('set'); x.add_argument('--out'); x.add_argument('slug'); x.add_argument('id'); x.add_argument('status'); x.add_argument('--note'); x.add_argument('--work-dir', dest='work_dir')
x = sp.add_parser('show'); x.add_argument('slug')
a = p.parse_args()
OUT = getattr(a, 'out', None)
globals()['cmd_' + a.cmd](a)

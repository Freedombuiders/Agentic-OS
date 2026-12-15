#!/usr/bin/env python3
"""Dọn bản markdown docling của một cuốn sách PDF thành capture sạch.

  clean_docling.py <config.json> [--out-dir DIR]

--out-dir DIR: ghi capture vào DIR/capture.md và ảnh vào DIR/images/ (bỏ qua "out_md" của config). Dùng khi chạy trong Sandbox của plugin (chỉ ghi được
Thư mục làm việc); plugin chép DIR/capture.md và DIR/images vào vault. Không có --out-dir thì ghi vào "out_md" như cũ.
Đường dẫn trong config: tương đối tính từ thư mục chứa config; "vault:<đường dẫn>" tính từ gốc vault (suy ra từ vị trí script, không được chứa ".."); đường tuyệt đối vẫn được nhận, giữ nguyên.

Làm 5 việc, theo thứ tự:
  1. Ảnh: giữ hình thật (keep_images), thay ảnh trang mở Part bằng heading, thay ảnh "trang chữ bị chụp"
     (intro_pictures) bằng chữ PDF, bỏ ảnh trang trí.
  2. Rác cấu trúc: &amp;, dòng rác (junk_line_regex), mục lục dựng lại từ TOC PDF, cắt đoạn (drop_sections).
  3. Cấp heading theo TOC PDF: L1 → "#", L2 → "##", top_headings → "##", còn lại "###".
  4. Dấu câu + gạch nối mềm: căn từng khúc ≤220 ký tự với lớp chữ PDF (bỏ dải header/footer) để lấy lại “ ” ‘ ’ — –.
  5. Highlight PDF → ==…== (không vắt qua dòng).

Config (JSON) — đường dẫn tương đối tính từ thư mục chứa config:
{
  "pdf": "book.pdf", "docling_md": "out/book.md", "docling_json": "out/book.json",
  "artifacts_dir": "out/book_artifacts",          # nơi docling để ảnh (image-export-mode referenced)
  "out_md": "/abs/vault/1.CAPTURE/A - T/A - T.md",
  "book_title": "The McKinsey Way",
  "toc": [[2, "1. Framing the Problem", 23], …],  # TUỲ CHỌN: mục lục tự dựng khi mục lục nhúng của PDF hỏng
  "hyphen_join": ["keywords"],
  "hyphen_keep": ["data-saturated"],             # TUỲ CHỌN: từ ghép ngắt dòng cần GIỮ gạch nối mà bước tự động đoán sai                   # TUỲ CHỌN: từ ghép ngắt dòng mà bước khôi phục gạch nối giữ nhầm → ép viết liền
  "dedupe_paragraphs": true,                      # TUỲ CHỌN: bỏ đoạn ≥80 ký tự lặp nguyên văn (ebook có trang bị nhân đôi)
  "header_y": 52, "footer_y": 590,                # từ probe_pdf.py
  "part_prefix": "PART",                          # TOC L1 bắt đầu bằng chuỗi này = trang mở Part; "" = mọi L1
  "keep_images": {"8": "fig-issue-tree.png"},     # chỉ số picture docling → tên file; hoặc "auto" = giữ mọi hình thật, tên fig-p<trang>-<chỉ số>.png (#1132)
  "min_image_area": 30000,                        # TUỲ CHỌN, chỉ với "auto": hình có diện tích (rộng×cao, px) nhỏ hơn số này bị bỏ. Sách Hormozi: dải tên/icon/QR nhỏ ≤ 26.550 bị bỏ; hình vẽ nhỏ như 166×210 = 34.860 và sơ đồ dải ngang 680×85 = 57.800 được giữ (thà thừa 1 QR còn hơn mất hình thật) (#1130)
  "intro_pictures": [7, 10],                      # picture là trang chữ bị chụp → thay bằng chữ PDF
  "picture_headings": {"199": "## INDEX"},        # picture (theo SỐ TRANG) → dòng thay thế
  "start_at": "## CONTENTS",                      # TUỲ CHỌN: bỏ mọi thứ trước heading này (bìa, bản quyền)
  "contents": ["## CONTENTS", "## ACKNOWLEDGMENTS"],   # [heading mục lục, heading ngay sau] hoặc null
  "drop_sections": [["## INDEX", "## ABOUT THE AUTHOR", "*(Bỏ Index: …)*"]],
  "top_headings": ["CONTENTS", "INTRODUCTION", "INDEX"],
  "heading_overrides": {"ISSUE TREE FOR ACME WIDGETS": "*Issue tree for Acme Widgets*"},
  "drop_headings": ["THE MCKINSEY WAY"],
  "junk_line_regex": ["^(##\\s+)?(orn11\\s*)+$"],
  "replacements": [["T hink", "Think"]],          # sửa trước khi căn PDF (mỗi cặp phải khớp ĐÚNG 1 lần nếu "strict")
  "replace_sections": [["## Appendix B: …", "## INDEX", "appendixBC.md"]],   # TUỲ CHỌN: thay đoạn vỡ bằng file dựng tay từ chữ PDF
  "post_fixes": [["done it’which", "done it”—which"]]   # sửa sau cùng, mỗi cặp khớp đúng 1 lần
}
"""
import difflib, json, os, re, shutil, sys
if hasattr(sys.stdout, 'reconfigure'):   # console Windows mặc định không phải UTF-8
    sys.stdout.reconfigure(encoding='utf-8')
import fitz

SOFT = '­'
PUNCT = set('“”‘’—–')

cfg_path = os.path.abspath(sys.argv[1])
base = os.path.dirname(cfg_path)
C = json.load(open(cfg_path, encoding='utf-8'))
VAULT = os.path.abspath(os.environ.get('PIE_VAULT_ROOT') or os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))   # PIE_VAULT_ROOT: Pie đặt khi chạy bản đi kèm từ Thư mục làm việc (#1589)   # đúng khi script ở <vault>/_agent/skills/<tên>/scripts (như state.py)


def rel(p):
    if p.startswith('vault:'):
        if '..' in p[6:].replace('\\', '/').split('/'):
            sys.exit(f'đường dẫn vault: không được chứa "..": {p}')
        return os.path.join(VAULT, p[6:])
    return p if os.path.isabs(p) else os.path.join(base, p)



doc = fitz.open(rel(C['pdf']))
md = open(rel(C['docling_md']), encoding='utf-8').read()
_dj = json.load(open(rel(C['docling_json']), encoding='utf-8'))
pics = _dj.get('pictures', [])
MISSING_IMAGES = set(_dj.get('missing_images', []))   # merge_chunks: docling bỏ file ảnh (#1121)
OUT_DIR = sys.argv[sys.argv.index('--out-dir') + 1] if '--out-dir' in sys.argv else None
OUT_MD = os.path.join(OUT_DIR, 'capture.md') if OUT_DIR else C['out_md']
os.makedirs(os.path.join(os.path.dirname(OUT_MD), 'images'), exist_ok=True)
HEADER_Y, FOOTER_Y = C.get('header_y', 0), C.get('footer_y', 10 ** 6)
report = {}


def body_lines(pno):
    """Dòng chữ thân trang, bỏ header/footer: [(x0, size, text)]."""
    out = []
    for b in doc[pno - 1].get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = ''.join(sp['text'] for sp in l['spans'])
            if not any(c.isalnum() for c in t) or l['bbox'][3] < HEADER_Y or l['bbox'][1] > FOOTER_Y:
                continue
            out.append((l['bbox'][0], max(sp['size'] for sp in l['spans']), t))
    return out


def join_lines(ts):
    s = ''
    for t in ts:
        t = t.strip()
        s = s[:-1] + t if s.endswith(SOFT) else ((s + ' ' + t) if s else t)
    return s


def page_paragraphs(pno):
    """Chữ 1 trang → đoạn: đoạn mới khi lề trái đổi (trừ dòng thụt đầu đoạn) hoặc cỡ chữ đổi sang chú thích."""
    ls = body_lines(pno)
    if not ls:
        return []
    left = min(x for x, _, _ in ls)
    paras, cur, prev = [], [], None
    for x, sz, t in ls:
        if prev is not None:
            px, psz = prev
            indent_then_base = 10 <= px - left <= 25 and abs(x - left) <= 3
            if (abs(x - px) > 3 and not indent_then_base) or (abs(sz - psz) > 1 and min(sz, psz) < 9.5):
                paras.append(join_lines(cur)); cur = []
        cur.append(t); prev = (x, sz)
    paras.append(join_lines(cur))
    return [p for p in paras if p]


# ---------- 1. ảnh ----------
# mục lục: lấy từ config "toc" (khi mục lục nhúng của PDF hỏng/thiếu) hoặc từ PDF
toc = [(l, re.sub(r'\s+', ' ', t).strip(), p) for l, t, p in (C.get('toc') or doc.get_toc()) if p > 0]
# bỏ mục lục rác do trình xuất PDF nhúng (đường dẫn file, web, tên file .pdf)
toc = [(l, t, p) for l, t, p in toc if not re.search(r'(?i)file:|https?:|www\.|\.(com|net|org|html?|pdf)\b', t)]
prefix = C.get('part_prefix', 'PART')
part_pages = {p: t for l, t, p in toc if l == 1 and t.upper().startswith(prefix.upper())}
KEEP_CFG = C.get('keep_images') or {}
if KEEP_CFG != 'auto' and not isinstance(KEEP_CFG, dict):
    sys.exit(f'keep_images phải là {{"<chỉ số picture>": "fig-….png"}} hoặc "auto", không phải {KEEP_CFG!r}')
AUTO_KEEP = KEEP_CFG == 'auto'   # #1132: giữ mọi hình thật (diện tích ≥ min_image_area, #1130) thay vì bắt khai tay từng chỉ số
keep = {} if AUTO_KEEP else {int(k): v for k, v in KEEP_CFG.items()}
DEFAULT_MIN_AREA = 30000
if AUTO_KEEP and 'min_image_px' in C:   # chỉ "auto" từng dùng khoá này; dict/rỗng bỏ qua như trước
    sys.exit(f'min_image_px (lọc theo cạnh ngắn) đã bỏ: làm rơi sơ đồ dải ngang như 680×85. Dùng "min_image_area" (diện tích px, mặc định {DEFAULT_MIN_AREA}) hoặc xoá dòng này')
MIN_AREA = C.get('min_image_area', DEFAULT_MIN_AREA)


def not_tiny(pic):
    size = (pic.get('image') or {}).get('size') or {}
    w, h = size.get('width'), size.get('height')
    return not (w and h) or w * h >= MIN_AREA   # json không có kích thước → giữ (không đoán được); lọc theo DIỆN TÍCH, không theo cạnh ngắn (#1130)


intro = set(C.get('intro_pictures', []))
pic_heads = {int(k): v for k, v in C.get('picture_headings', {}).items()}
img_re = re.compile(r'!\[Image\]\([^)]*?image_(\d{6})_[0-9a-f]+\.png\)')
counts = {'kept': 0, 'part_heading': 0, 'intro_text': 0, 'dropped': 0}


def repl_img(m):
    i = int(m.group(1))
    page = pics[i]['prov'][0]['page_no'] if i < len(pics) and pics[i].get('prov') else -1
    if i in keep:
        counts['kept'] += 1
        return f'![Image](images/{keep[i]})'
    if page in part_pages:
        counts['part_heading'] += 1
        return '# ' + part_pages[page].replace(': ', ' — ', 1).replace(':', '')
    if i in intro:
        counts['intro_text'] += 1
        return '\n\n'.join(page_paragraphs(page))
    if page in pic_heads:
        return pic_heads[page]
    if AUTO_KEEP and i < len(pics) and i not in MISSING_IMAGES and not_tiny(pics[i]):   # hình thiếu file: bỏ, không làm vỡ cả bước (chỉ khai tay mới là lỗi)
        keep[i] = f'fig-p{max(page, 0):04d}-{i}.png'   # page = -1 khi picture không có prov
        counts['kept'] += 1
        return f'![Image](images/{keep[i]})'
    counts['dropped'] += 1
    return ''


md = img_re.sub(repl_img, md)
art = rel(C.get('artifacts_dir', ''))
for i, name in keep.items():
    src = [f for f in os.listdir(art) if f.startswith(f'image_{i:06d}_')]
    if not src:
        sys.exit(f'Không thấy ảnh image_{i:06d}_* trong {art}')
    shutil.copy(os.path.join(art, src[0]), os.path.join(os.path.dirname(OUT_MD), 'images', name))
report['images'] = counts
# #1132: keep_images rỗng mà docling có hình → trước đây bỏ IM LẶNG (Hormozi: 167 hình dropped, 0 hình vào capture)
IMG_WARNING = (f'cảnh báo: {counts["dropped"]} hình bị bỏ vì keep_images rỗng — sách có hình thật thì khai keep_images '
               f'({{"<chỉ số picture>": "fig-<chủ-đề>.png"}}) hoặc đặt "keep_images": "auto" (giữ mọi hình có diện tích ≥ min_image_area, mặc định {DEFAULT_MIN_AREA})'
               if not KEEP_CFG and counts['dropped'] else None)

# ---------- 2. rác cấu trúc ----------
if C.get('start_at'):   # bỏ bìa / bản quyền trước heading này
    md = md[md.index(C['start_at']):]
md = md.replace('&amp;', '&')
for rx in C.get('junk_line_regex', []):
    md = re.sub(rx, '', md, flags=re.M)
md = re.sub(r'^This page intentionally left blank\.\s*$', '', md, flags=re.M)
for bad, good in C.get('replacements', []):
    md = md.replace(bad, good)
if C.get('contents'):
    a_h, b_h = C['contents']
    lines = [a_h, '']
    minl = min((l for l, _, _ in toc), default=1)
    for l, t, p in toc:
        if t.upper() in ('COPYRIGHT', 'CONTENTS'):
            continue
        lines.append('    ' * (l - minl) + '- ' + t.replace(': ', ' — ', 1))
    a, b = md.index(a_h), md.index(b_h)
    md = md[:a] + '\n'.join(lines) + '\n\n' + md[b:]
for a_h, b_h, note in C.get('drop_sections', []):   # b_h = "" → cắt tới hết file
    a = md.index(a_h); b = md.index(b_h, a) if b_h else len(md)
    md = md[:a] + a_h + '\n\n' + note + '\n\n' + md[b:]

# ---------- 3. cấp heading theo TOC ----------
norm = lambda s: re.sub(r'[^A-Z0-9]', '', s.upper())
l1 = {norm(re.sub(r'^PART\s+\w+\s*[:—-]?\s*', '', t)): t for l, t, p in toc if l == 1}
l1.update({norm(t): t for l, t, p in toc if l == 1})
l2 = {norm(re.sub(r'^\d+\.\s*', '', t)): t for l, t, p in toc if l == 2}
l2.update({norm(t): t for l, t, p in toc if l == 2})
top = {norm(x) for x in C.get('top_headings', [])}
over = C.get('heading_overrides', {})
drop_h = {norm(x) for x in C.get('drop_headings', [])}


def fix_heading(m):
    h = m.group(1).strip()
    if h in over:
        return over[h]
    k = norm(h)
    if k in drop_h:
        return ''
    if h.endswith(':'):
        return f'**{h}**'
    if k in top:
        return f'## {h}'
    if k in l2 and k not in l1:
        return f'## {l2[k]}'
    for kk, full in l2.items():
        if len(k) > 20 and kk.startswith(k):
            return f'## {full}'
    return f'### {h}'


md = re.sub(r'^## (.+)$', fix_heading, md, flags=re.M)
md = f"# {C['book_title']}\n\n" + md.lstrip()

# ---------- 4. dấu câu + gạch nối mềm theo lớp chữ PDF ----------
pdf_raw = '\n'.join(join_lines([t for _, _, t in body_lines(n + 1)]) for n in range(doc.page_count))
alnum_idx = [i for i, c in enumerate(pdf_raw) if c.isalnum()]
alnum_str = ''.join(pdf_raw[i] for i in alnum_idx)
restored = [0, 0]


def restore(par, cursor):
    par = par.replace(SOFT + ' ', '').replace(SOFT, '')
    key = ''.join(c for c in par if c.isalnum())
    if len(key) < 25:
        return par, cursor
    s = alnum_str.find(key[:40], cursor)
    if s < 0:
        s = alnum_str.find(key[:40])
    if s < 0:
        restored[1] += 1
        return par, cursor
    e = alnum_str.find(key[-40:], s)
    if e < 0 or e - s > len(key) * 1.5:
        restored[1] += 1
        return par, cursor
    win = re.sub(r'\s+', ' ', pdf_raw[alnum_idx[s]: alnum_idx[e + min(39, len(key) - 1)] + 2])
    out = list(par)
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, par, win, autojunk=False).get_opcodes():
        if op == 'replace' and i2 - i1 == j2 - j1:
            for k in range(i2 - i1):
                if par[i1 + k] in "'\"-" and win[j1 + k] in PUNCT:
                    out[i1 + k] = win[j1 + k]
    restored[0] += 1
    return ''.join(out), s


blocks = md.split('\n\n')
cur = 0
for n, blk in enumerate(blocks):
    if blk.startswith(('#', '![', '|')):
        continue
    lines = blk.split('\n')
    for li, ln in enumerate(lines):
        pre = re.match(r'^(\s*-\s+|\*+)?', ln).group(0)
        body = ln[len(pre):].replace(SOFT + ' ', '').replace(SOFT, '')
        fixed = []
        for ch in re.findall(r'.{1,220}(?:\s|$)', body) or [body]:
            r, cur = restore(ch, cur)
            fixed.append(r)
        lines[li] = pre + ''.join(fixed)
    blocks[n] = '\n'.join(lines)
md = '\n\n'.join(blocks)
report['punct_chunks'] = {'aligned': restored[0], 'not_found_in_pdf': restored[1]}


def smart_quotes(line):
    """Ngoặc thẳng còn sót: “ ” cho trích dẫn, ’ cho apostrophe (sách tiếng Anh)."""
    if line.startswith('![') or line.startswith('```'):
        return line
    line = re.sub(r"(?<=[A-Za-z])'(?=[A-Za-z])", '’', line)
    line = re.sub(r"(?:(?<=^)|(?<=[\s(\[—=*]))'(?=\S)", '“', line)
    line = re.sub(r"(?<=\S)'(?=[\s.,;:!?)—=*]|$)", '”', line)
    return line


if C.get('smart_quotes', True):
    md = '\n'.join(smart_quotes(l) for l in md.split('\n'))
md = re.sub(r'^- (?=[—-])', '', md, flags=re.M)
md = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '', md)
md = re.sub(r'^[ \t]+$', '', md, flags=re.M)
md = re.sub(r'^-(?=[A-Z])', '—', md, flags=re.M)
md = re.sub(r'(?<=\w) +([.,;:!?])(?=\s|$)', r'\1', md)
md = re.sub(r'(?<=\S) {2,}', ' ', md)
md = re.sub(r'\n{3,}', '\n\n', md)   # gom dòng trống trước dedupe/post_fixes để chuỗi sửa khớp với văn bản cuối
if C.get('dedupe_paragraphs'):
    seen, kept, dropped = set(), [], 0
    for blk in md.split('\n\n'):
        k = re.sub(r'\s+', ' ', blk).strip()
        if len(k) >= 80 and not k.startswith(('#', '|', '![')) and k in seen:
            dropped += 1; continue
        seen.add(k); kept.append(blk)
    md = '\n\n'.join(kept); report['dedupe_dropped'] = dropped
for bad, good in C.get('post_fixes', []):
    if md.count(bad) != 1:
        sys.exit(f'post_fix không khớp đúng 1 lần ({md.count(bad)}): {bad!r}')
    md = md.replace(bad, good)

# ---------- 5. highlight → ==…== ----------
hls = []
for p in doc:
    words = p.get_text('words')
    for a in p.annots(types=[fitz.PDF_ANNOT_HIGHLIGHT]) or []:
        quads = [fitz.Quad(a.vertices[k:k + 4]).rect for k in range(0, len(a.vertices), 4)]
        sel = [w for w in words if any((fitz.Rect(w[:4]) & q).get_area() >= 0.5 * fitz.Rect(w[:4]).get_area() for q in quads)]
        if sel:
            hls.append(' '.join(w[4] for w in sel))
md_idx = [i for i, c in enumerate(md) if c.isalnum()]
md_alnum = ''.join(md[i] for i in md_idx)
spans, miss, cursor = [], [], 0
for h in hls:
    key = ''.join(c for c in h.replace(SOFT, '') if c.isalnum())
    if len(key) < 6:
        continue
    s = md_alnum.find(key, cursor)
    if s < 0:
        s = md_alnum.find(key)
    if s < 0:
        miss.append(h[:70]); continue
    spans.append((md_idx[s], md_idx[s + len(key) - 1] + 1)); cursor = s
spans.sort()
merged = []
for a, b in spans:
    while b < len(md) and md[b] in '.,;:!?”’)':
        b += 1
    if merged and a <= merged[-1][1] + 1:
        merged[-1] = (merged[-1][0], max(merged[-1][1], b))
    else:
        merged.append((a, b))
out, last = [], 0
for a, b in merged:
    out.append(md[last:a])
    parts = []
    for ln in md[a:b].split('\n'):
        m = re.match(r'^(\s*(?:-\s+|#+\s+)?)(.*?)(\s*)$', ln)
        parts.append(f'{m.group(1)}=={m.group(2)}=={m.group(3)}' if m.group(2).strip() else ln)
    out.append('\n'.join(parts)); last = b
md = ''.join(out) + md[last:]
report['highlights'] = {'in_pdf': len(hls), 'wrapped_spans': len(merged), 'miss': miss}

for a_h, b_h, src in C.get('replace_sections', []):   # đoạn docling vỡ quá nặng → thay bằng file dựng tay từ chữ PDF
    a = md.index(a_h); b = md.index(b_h, a) if b_h else len(md)
    md = md[:a] + open(rel(src), encoding='utf-8').read().rstrip() + '\n\n' + md[b:]
# mục danh sách "- Nhãn -Nội dung": docling đổi gạch dài sau nhãn in đậm thành " -"
md, n_lbl = re.subn(r'(?m)^(\s*- [^\n]{1,90}?) -(?=[A-Z“])', r'\1—', md)
report['list_label_dashes'] = n_lbl

# heading in hoa bị dính vào đầu/cuối đoạn văn ("IMPLEMENTATION GUIDANCE At the…", "…too. IMPLEMENTATION GUIDANCE")
for k, v in C.get('heading_overrides', {}).items():
    if v.startswith('#') and k.isupper():
        md = re.sub(rf'(?m)^{re.escape(k)} (?=[A-Z“])', v + '\n\n', md)
        md = re.sub(rf'(?<=[.!?”]) {re.escape(k)}$', '\n\n' + v, md, flags=re.M)
# dấu "·" lạc thành dòng/mục rỗng
md = re.sub(r'(?m)^\s*(?:- )?·\s*$\n?', '', md)
# câu bị tách thành 2 đoạn ở chỗ sang trang: đoạn trước không có dấu kết, đoạn sau mở đầu chữ thường
md, n_join = re.subn(r'(?m)^(?![#|!>*-])(.*[A-Za-z0-9,;)])\n\n(?=[a-z])', r'\1 ', md)
# …kể cả khi đoạn sau mở bằng ngoặc kép, hoặc nửa sau bị docling biến thành mục danh sách ("- steps you might…")
md, n2 = re.subn(r'(?m)^(?![#|!>*])(.*[A-Za-z])\n\n(?=“[A-Z])', r'\1 ', md)
md, n3 = re.subn(r'(?m)^(.*[A-Za-z,])\n\n- (?=[a-z])', r'\1 ', md)
n_join += n2 + n3
report['split_sentences_joined'] = n_join
# từ bị gạch nối cứng ở ranh giới trang / khúc docling ("…the inter-" ⏎⏎ "national…"): nối bằng khoảng trắng, bước gạch nối bên dưới quyết nối liền hay giữ gạch
md, n_hy = re.subn(r'(?m)^(?![#|!>*-])(.*[A-Za-z]{2}-)\n\n(?=[a-z])', r'\1 ', md)
report['split_hyphens_joined'] = n_hy

# gạch nối cứng ở cuối dòng PDF ("fact-|based") bị docling nối liền ("factbased") → phân loại từ ghép / ngắt âm tiết
body_lines_all = [ln.strip() for n in range(doc.page_count) for ln in doc[n].get_text().split('\n') if ln.strip()]
inner = []   # chữ "trong lòng dòng": bỏ mảnh cuối dòng có gạch và mảnh đầu dòng ngay sau nó (chính là chỗ đang xét)
for i, ln in enumerate(body_lines_all):
    toks = ln.split()
    if toks and ln.endswith('-'):
        toks = toks[:-1]
    if toks and i and body_lines_all[i - 1].endswith('-'):
        toks = toks[1:]
    inner.append(' '.join(toks))
inline = ' '.join(inner)
inline_words = {w.lower() for w in re.findall(r"[A-Za-z]+(?:-[A-Za-z]+)+", inline)}
plain_words = {w.lower() for w in re.findall(r'[A-Za-z]+', inline)}
fixed_hy = []
SUFFIXES = {'ing', 'ed', 'er', 'ers', 'es', 'ly', 'ness', 'ment', 'ments', 'tion', 'able', 'ful'}
DICT = set()
for _p in ('/usr/share/dict/words', '/usr/dict/words'):          # macOS/Linux; Windows không có → chỉ dùng SUFFIXES
    if os.path.exists(_p):
        DICT = {w.strip().lower() for w in open(_p, encoding='utf-8', errors='ignore')}
        break
for x, y in zip(body_lines_all, body_lines_all[1:]):
    m1, m2 = re.search(r'([A-Za-z]+)-$', x), re.match(r'([A-Za-z]+)', y)
    if not (m1 and m2):
        continue
    a_, b_ = m1.group(1), m2.group(1)
    joined, hyph = (a_ + b_), f'{a_}-{b_}'
    force_join = joined.lower() in {w.lower() for w in C.get('hyphen_join', [])}
    force_keep = hyph.lower() in {w.lower() for w in C.get('hyphen_keep', [])}
    if (joined.lower() in plain_words or force_join) and not force_keep:   # viết liền có ở chỗ khác, hoặc config ép viết liền
        md = re.sub(rf'\b{a_}- {b_}\b', joined, md)
        continue
    both_words = (len(a_) >= 3 and len(b_) >= 3 and a_.lower() in plain_words and b_.lower() in plain_words
                  and b_.lower() not in SUFFIXES and joined.lower() not in DICT
                  and not (joined.lower().endswith('s') and joined.lower()[:-1] in DICT))
    keep = force_keep or hyph.lower() in inline_words or both_words
    if keep and re.search(rf'\b{joined}\b', md):
        md = re.sub(rf'\b{joined}\b', hyph, md); fixed_hy.append(hyph)
    spaced = rf'\b{a_}- {b_}\b'                                # docling giữ nguyên "abc- def"
    if re.search(spaced, md):
        md = re.sub(spaced, hyph if keep else joined, md); fixed_hy.append(hyph if keep else joined)
# gạch MỀM cuối dòng (U+00AD) luôn là ngắt âm tiết: "ful- fillment" → "fulfillment"
# (giữ gạch nối treo hợp lệ: "two- to three-hour", "under- or over-", "performance- and output-")
for x, y in zip(body_lines_all, body_lines_all[1:]):
    m1, m2 = re.search(r'([A-Za-z]+)\u00ad$', x), re.match(r'([A-Za-z]+)', y)
    if m1 and m2 and m2.group(1).lower() not in ('and', 'or', 'to'):
        a_, b_ = m1.group(1), m2.group(1)
        if re.search(rf'\b{a_}- {b_}\b', md):
            md = re.sub(rf'\b{a_}- {b_}\b', a_ + b_, md); fixed_hy.append(a_ + b_)
# còn sót "abc- def" (chỗ ngắt nằm ở ranh giới khối/trang): quyết theo từ vựng trong lòng dòng + từ điển
def _spaced(m):
    a_, b_ = m.group(1), m.group(2)
    if b_.lower() in ('and', 'or', 'to'):
        return m.group(0)                                   # gạch nối treo hợp lệ
    if f'{a_}-{b_}'.lower() in inline_words:
        fixed_hy.append(f'{a_}-{b_}'); return f'{a_}-{b_}'
    j_ = (a_ + b_).lower()
    if j_ in plain_words or j_ in DICT or j_[:-1] in DICT or (j_.endswith('ies') and j_[:-3] + 'y' in DICT):
        fixed_hy.append(a_ + b_); return a_ + b_
    return m.group(0)
md = re.sub(r'\b([A-Za-z]{2,})- ([a-z]{2,})\b', _spaced, md)
report['hyphen_compounds_restored'] = sorted(set(fixed_hy))

# chữ hoa trang trí đầu chương bị tách: "F irst" → "First" (chỉ ghép khi từ ghép có thật trong PDF)
pdf_words = {w.lower() for w in re.findall(r'[A-Za-z]+', pdf_raw.replace(SOFT, ''))}
def _dropcap(m):
    w = m.group(1) + m.group(2)
    return w if w.lower() in pdf_words else m.group(0)
md, n_dc = re.subn(r'(?m)^([A-Z]) ([a-z]+)\b', _dropcap, md)
report['dropcap_checked'] = n_dc
md = re.sub(r'\n{3,}', '\n\n', md).strip() + '\n'
open(OUT_MD, 'w', encoding='utf-8').write(md)
print(json.dumps(report, ensure_ascii=False, indent=2))
print('→', OUT_MD)
if IMG_WARNING:
    print('⚠', IMG_WARNING)

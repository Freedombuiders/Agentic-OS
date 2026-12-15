#!/usr/bin/env python3
"""Ghép các khúc docling (mỗi khúc một thư mục con, đã qua docling_post.py --from --to) thành MỘT bộ md + json + ảnh như docling chạy cả cuốn.

  merge_chunks.py <thư mục chứa các khúc> --pages N --out DIR

<thư mục chứa các khúc>: tuyệt đối, hoặc tương đối từ gốc vault (tương đối: không có "..", và mọi khúc/file phải nằm thật bên trong thư mục đó — symlink trỏ ra ngoài bị từ chối). Mỗi thư mục con có chunk.meta.json {from,to}. Các khúc xếp theo trang (không theo tên),
phải phủ ĐÚNG trang 1..N, không hổng, không trùng — sai thì dừng và nêu trang thiếu/trùng, KHÔNG ghi gì.

Đầu ra (DIR):
  book.md              md các khúc nối theo thứ tự; tham chiếu ảnh viết lại thành book_artifacts/image_<chỉ số TOÀN CỤC>_<hash>.png
  book.json            {"name","pictures":[…],"chunks":[…]}: pictures đánh lại self_ref theo chỉ số toàn cục, prov.page_no cộng (from-1) về trang gốc của PDF
  book_artifacts/      ảnh minh hoạ của mọi khúc, đổi tên theo chỉ số toàn cục (khúc nào cũng đếm từ 0 nên tên gốc đụng nhau)
Trong config clean_docling.py: docling_md=<DIR>/book.md, docling_json=<DIR>/book.json, artifacts_dir=<DIR>/book_artifacts. book.json chỉ có pictures (clean_docling
chỉ đọc mục đó). Hình có trong json nhưng docling bỏ file ảnh (vẫn tăng chỉ số): giữ nguyên chỉ số + trang, KHÔNG copy file, cảnh báo ra stderr và ghi `missing_images` (chỉ số toàn cục) vào book.json — clean_docling chỉ cần các ảnh được giữ (keep_images); giữ một ảnh thiếu thì chính clean_docling báo lỗi. Lưu ý: đoạn văn vắt qua ranh giới khúc bị tách ở ranh đó (docling từng khúc không thấy trang kế); bước dọn dấu câu của clean_docling xử lý như chỗ sang trang.
"""
import argparse, copy, glob, json, os, re, shutil, sys
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

VAULT = os.path.abspath(os.environ.get('PIE_VAULT_ROOT') or os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))   # PIE_VAULT_ROOT: Pie đặt khi chạy bản đi kèm từ Thư mục làm việc (#1589)
IMG = re.compile(r'image_(\d{6})_([0-9a-f]+)\.png$')
IMG_REF = re.compile(r'!\[Image\]\(([^)]*?)image_(\d{6})_([0-9a-f]+)\.png\)')


def read_json(path):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def read_text(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def resolve_root(root):
    if not os.path.isabs(root):
        if '..' in root.replace('\\', '/').split('/'):
            sys.exit(f'đường dẫn không được chứa "..": {root}')
        root = os.path.join(VAULT, root)
    if not os.path.isdir(root):
        sys.exit(f'Không thấy thư mục khúc: {root}')
    return root


def inside(path, base):
    real_base = os.path.realpath(base)
    return os.path.realpath(path) == real_base or os.path.realpath(path).startswith(real_base + os.sep)


def load_meta(name, path):
    try:
        m = read_json(path)
        first, last = m['from'], m['to']
    except (OSError, ValueError, KeyError, TypeError):
        sys.exit(f'Khúc "{name}": chunk.meta.json hỏng hoặc thiếu from/to — chạy lại khúc này.')
    if not (isinstance(first, int) and isinstance(last, int) and 1 <= first <= last):
        sys.exit(f'Khúc "{name}": chunk.meta.json có dải trang sai ({first}-{last}).')
    return first, last


def load_chunks(root):
    chunks = []
    for name in sorted(os.listdir(root)):
        d = os.path.join(root, name)
        if not os.path.isdir(d):
            continue
        if not inside(d, root):
            sys.exit(f'Khúc "{name}" trỏ ra ngoài thư mục khúc.')
        meta = os.path.join(d, 'chunk.meta.json')
        if not os.path.exists(meta) and os.path.exists(os.path.join(d, 'book.json')):
            continue   # kết quả ghép lần trước nằm cùng thư mục: ghép lại được
        if not os.path.exists(meta):
            sys.exit(f'Thư mục khúc "{name}" không có chunk.meta.json (docling_post.py --from --to chưa chạy xong?).')
        first, last = load_meta(name, meta)
        mds = glob.glob(os.path.join(d, '*.md'))
        jss = [f for f in glob.glob(os.path.join(d, '*.json')) if os.path.basename(f) != 'chunk.meta.json']
        if len(mds) != 1 or len(jss) != 1:
            sys.exit(f'Khúc "{name}" cần đúng 1 file .md và 1 file .json, thấy {len(mds)} md, {len(jss)} json.')
        if not (inside(mds[0], d) and inside(jss[0], d)):
            sys.exit(f'Khúc "{name}": md/json trỏ ra ngoài thư mục khúc.')
        chunks.append({'name': name, 'from': first, 'to': last, 'dir': d, 'md': mds[0], 'json': jss[0]})
    if not chunks:
        sys.exit(f'Không có khúc nào trong {root}.')
    return sorted(chunks, key=lambda c: c['from'])


def check_cover(chunks, pages):
    expect = 1
    for c in chunks:
        if c['from'] > expect:
            sys.exit(f'thiếu trang {expect}-{c["from"] - 1} (khúc "{c["name"]}" bắt đầu ở trang {c["from"]}).')
        if c['from'] < expect:
            sys.exit(f'trùng trang {c["from"]}-{min(c["to"], expect - 1)} (khúc "{c["name"]}" chồng lên khúc trước).')
        expect = c['to'] + 1
    if expect - 1 < pages:
        sys.exit(f'thiếu trang {expect}-{pages} (khúc cuối kết thúc ở trang {expect - 1}, sách có {pages} trang).')
    if expect - 1 > pages:
        sys.exit(f'khúc vượt số trang: kết thúc ở trang {expect - 1}, sách chỉ có {pages} trang.')


def chunk_images(c):
    files = {}
    for r, _, names in os.walk(c['dir']):
        if os.path.basename(r).endswith('_artifacts'):
            for f in names:
                m = IMG.match(f)
                if m:
                    src = os.path.join(r, f)
                    if not inside(src, c['dir']):
                        sys.exit(f'Khúc "{c["name"]}": ảnh {f} trỏ ra ngoài thư mục khúc.')
                    files[int(m.group(1))] = (src, m.group(2))
    return files


def merge_chunk(c, base):
    """Một khúc → (picture đã đánh lại chỉ số toàn cục từ `base`, md đã viết lại tham chiếu ảnh, [(file nguồn, tên mới)], [chỉ số toàn cục của hình thiếu file])."""
    pics = read_json(c['json']).get('pictures', [])
    files = chunk_images(c)
    md = read_text(c['md'])
    md_hash = {int(m.group(2)): m.group(3) for m in IMG_REF.finditer(md)}
    remap, copies, out, missing = {}, [], [], []
    for k, pic in enumerate(pics):
        pic = copy.deepcopy(pic)
        pic['self_ref'] = f'#/pictures/{base + k}'
        for pv in pic.get('prov', []):
            pv['page_no'] += c['from'] - 1
        if k in files:
            src, h = files[k]
            remap[k] = f'image_{base + k:06d}_{h}.png'
            copies.append((src, remap[k]))
            if isinstance(pic.get('image'), dict) and pic['image'].get('uri'):
                pic['image']['uri'] = f'book_artifacts/{remap[k]}'
        else:
            print(f'cảnh báo: khúc "{c["name"]}": thiếu file ảnh image_{k:06d}_* (picture {k} → toàn cục {base + k}) — giữ chỉ số, bỏ file.', file=sys.stderr)
            missing.append(base + k)
            remap[k] = f'image_{base + k:06d}_{md_hash.get(k, "0")}.png'   # tên giữ chỗ cho tham chiếu md; không có file
            pic.pop('image', None)
        out.append(pic)

    def sub(m):
        k = int(m.group(2))
        if k not in remap:
            sys.exit(f'Khúc "{c["name"]}": md tham chiếu ảnh {k} không có trong json.')
        return f'![Image](book_artifacts/{remap[k]})'
    return out, IMG_REF.sub(sub, md).strip('\n'), copies, missing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('root'); ap.add_argument('--pages', type=int, required=True); ap.add_argument('--out', required=True)
    a = ap.parse_args()
    chunks = load_chunks(resolve_root(a.root))
    check_cover(chunks, a.pages)
    # Gom hết vào bộ nhớ + kiểm đủ ảnh TRƯỚC khi ghi, để lỗi không để lại capture nửa vời.
    md_parts, pictures, copies, missing = [], [], [], []
    for c in chunks:
        pics, md, cps, miss = merge_chunk(c, len(pictures))
        pictures += pics; md_parts.append(md); copies += cps; missing += miss
    os.makedirs(os.path.join(a.out, 'book_artifacts'), exist_ok=True)
    for src, new in copies:
        shutil.copyfile(src, os.path.join(a.out, 'book_artifacts', new))
    with open(os.path.join(a.out, 'book.json'), 'w', encoding='utf-8') as f:
        json.dump({'name': 'book', 'pictures': pictures, 'missing_images': missing, 'chunks': [{'from': c['from'], 'to': c['to']} for c in chunks]}, f, ensure_ascii=False)
    with open(os.path.join(a.out, 'book.md'), 'w', encoding='utf-8') as f:
        f.write('\n\n'.join(md_parts) + '\n')
    gone = (': ' + ','.join(map(str, missing))) if missing else ''   # không lồng nháy trong f-string: python3 3.9 của macOS không biên dịch được
    print(f'ghép {len(chunks)} khúc, {a.pages} trang, {len(pictures)} ảnh ({len(missing)} thiếu file{gone}) → {a.out}/book.md')


main()

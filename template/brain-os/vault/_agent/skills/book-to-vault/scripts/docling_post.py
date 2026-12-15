#!/usr/bin/env python3
"""Dọn đầu ra docling ngay sau khi convert: bỏ ảnh TỪNG TRANG, giữ ảnh minh hoạ thật.

  docling_post.py <out_dir> [--from A --to B]

docling (referenced) xuất 1 PNG cho MỖI trang (page_NNNNNN_<hash>.png, ~130KB) ngoài ảnh minh hoạ (image_NNNNNN_<hash>.png); CLI không có cờ tắt.
Sách 700 trang = 700 file / ~95MB chỉ riêng ảnh trang → vượt hạn byte của bước chép. Script xoá page_*.png trong mọi thư mục *_artifacts dưới <out_dir>
và gỡ tham chiếu ảnh trang (pages[*].image) khỏi *.json cho khỏi trỏ vào file đã xoá. Chạy lại không đổi gì.

--from/--to: đây là khúc trang A..B của sách. Ghi <out_dir>/chunk.meta.json {"from","to"} cho merge_chunks.py. docling ra số trang khác B-A+1
thì DỪNG (không im lặng cụt).
"""
import argparse, glob, json, os, re, sys
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

def write_json_atomic(path, data, **kw):
    # meta là dấu "khúc đã xong": ghi qua .tmp rồi đổi tên, kill giữa chừng không để lại meta hỏng.
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(data, f, **kw)
    os.replace(tmp, path)


p = argparse.ArgumentParser()
p.add_argument('out_dir'); p.add_argument('--from', dest='first', type=int); p.add_argument('--to', dest='last', type=int)
a = p.parse_args()
PAGE_IMG = re.compile(r'^page_\d{6}_[0-9a-f]+\.png$')

removed = 0
for root, dirs, files in os.walk(a.out_dir):
    if os.path.basename(root).endswith('_artifacts'):
        for f in files:
            if PAGE_IMG.match(f):
                os.remove(os.path.join(root, f)); removed += 1

n_pages = None
for jp in sorted(glob.glob(os.path.join(a.out_dir, '*.json'))):
    if os.path.basename(jp) == 'chunk.meta.json':
        continue
    with open(jp, encoding='utf-8') as f:
        d = json.load(f)
    pages = d.get('pages') if isinstance(d.get('pages'), dict) else {}
    n_pages = len(pages)
    if any('image' in pg for pg in pages.values()):
        for pg in pages.values():
            pg.pop('image', None)
        write_json_atomic(jp, d, ensure_ascii=False)

if a.first is not None or a.last is not None:
    if a.first is None or a.last is None or a.first < 1 or a.last < a.first:
        sys.exit('--from/--to phải đi cùng nhau và from <= to.')
    want = a.last - a.first + 1
    if n_pages is None:
        sys.exit(f'Không thấy file .json docling trong {a.out_dir} — không ghi meta khúc.')
    if n_pages != want:
        sys.exit(f'docling ra {n_pages} trang, dải {a.first}-{a.last} cần {want} trang (thiếu trang) — không ghi meta khúc.')
    write_json_atomic(os.path.join(a.out_dir, 'chunk.meta.json'), {'from': a.first, 'to': a.last})
print(f'đã bỏ {removed} ảnh trang' + (f'; khúc {a.first}-{a.last} ({n_pages} trang)' if a.first is not None else ''))

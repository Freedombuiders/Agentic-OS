#!/usr/bin/env python3
"""Soi PDF trước khi convert: mục lục, lớp chữ, highlight, ảnh, cỡ trang, dải header/footer.

  probe_pdf.py <file.pdf>
"""
import collections, re, sys
if hasattr(sys.stdout, 'reconfigure'):   # console Windows mặc định không phải UTF-8
    sys.stdout.reconfigure(encoding='utf-8')
import fitz

doc = fitz.open(sys.argv[1])
print(f'Trang: {doc.page_count}  ·  metadata: {doc.metadata.get("title")!r} / {doc.metadata.get("author")!r}')

toc = doc.get_toc()
print(f'\nMục lục PDF: {len(toc)} mục' + ('' if toc else '  ⚠️ KHÔNG có mục lục nhúng → phải dựng heading tay (đọc trang Contents)'))
for l, t, p in toc[:80]:
    print(f'  {"  " * (l - 1)}L{l} p{p}: {re.sub(chr(10), " ", t)[:90]}')
if len(toc) > 80:
    print(f'  … (+{len(toc) - 80})')

no_text = [i + 1 for i in range(doc.page_count) if len(doc[i].get_text().strip()) < 20]
print(f'\nTrang gần như không có chữ: {len(no_text)}' + (f'  {no_text[:40]}' if no_text else ''))
if len(no_text) > doc.page_count * 0.5:
    print('  ⚠️ PDF có vẻ là bản SCAN → đi nhánh OCR: dùng Hành động `pdf.ocr` (chia khúc, xem SKILL.md P1) thay book.docling*; bước căn dấu câu theo lớp chữ sẽ yếu.')

hl = collections.Counter()
for p in doc:
    for a in p.annots(types=[fitz.PDF_ANNOT_HIGHLIGHT]) or []:
        hl[p.number + 1] += 1
print(f'\nHighlight: {sum(hl.values())} trên {len(hl)} trang' + (f'  (trang đầu: {sorted(hl)[:15]})' if hl else ''))

imgs = [(i + 1, len(doc[i].get_images())) for i in range(doc.page_count) if doc[i].get_images()]
print(f'Trang có ảnh: {len(imgs)}  {imgs[:30]}')

# dải header/footer: y của các dòng lặp lại ở nhiều trang (số trang, tên chương chạy đầu trang)
h = doc[min(10, doc.page_count - 1)].rect.height
import re as _re
txt = lambda l: ''.join(sp['text'] for sp in l['spans']).strip()
looks_running = lambda t: len(t) <= 45 and (_re.search(r'\d', t) is not None or len(t.split()) <= 6)
tops, bots, top_run, bot_run, n = [], [], 0, 0, 0
for i in range(min(doc.page_count, 80)):
    lines = [l for b in doc[i].get_text('dict')['blocks'] for l in b.get('lines', []) if txt(l)]
    if len(lines) < 8:
        continue
    lines.sort(key=lambda l: l['bbox'][1]); n += 1
    tops.append(lines[0]['bbox'][3]); bots.append(lines[-1]['bbox'][1])
    top_run += looks_running(txt(lines[0])); bot_run += looks_running(txt(lines[-1]))
if n:
    tops.sort(); bots.sort()
    ty, by = tops[len(tops)//2], bots[len(bots)//2]
    print(f'\nCỡ trang ~{doc[10 % doc.page_count].rect.width:.0f}×{h:.0f}. Dòng trên cùng y1 trung vị {ty:.0f} '
          f'({top_run}/{n} trang trông như header); dòng dưới cùng y0 trung vị {by:.0f} ({bot_run}/{n} trang trông như footer).')
    hy = f'{ty + 2:.0f}' if top_run >= n * 0.6 else 'không đặt (dòng trên cùng là chữ thân bài)'
    fy = f'{by - 2:.0f}' if bot_run >= n * 0.6 else 'không đặt (dòng dưới cùng là chữ thân bài — đặt footer_y sẽ cắt mất chữ)'
    print(f'  Gợi ý: header_y = {hy} · footer_y = {fy}')
    print('  (Watermark/logo lẻ ở mép trang → loại bằng junk_line_regex, đừng hạ footer_y.)')

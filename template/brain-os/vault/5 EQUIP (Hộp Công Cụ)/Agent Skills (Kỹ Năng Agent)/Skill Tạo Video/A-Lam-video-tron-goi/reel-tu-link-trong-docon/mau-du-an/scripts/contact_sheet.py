#!/usr/bin/env python3
"""Ghép 16 khung QC (4×4, 270×480) giống contact-sheet-v3: python -I contact_sheet.py <thư mục khung> <tiền tố> <ra.png> <16 mốc giây, phẩy>"""
import sys
from PIL import Image, ImageDraw, ImageFont
d, pre, out = sys.argv[1:4]
T = sys.argv[4].split(',')  # 16 mốc giây, vd từ tai-goc (goc/moc-16.txt)
im = Image.new('RGB', (1140, 2100), 'black'); dr = ImageDraw.Draw(im)
f = ImageFont.truetype('comp/assets/JetBrainsMono-VF.ttf', 22)
for i, t in enumerate(T):
    x, y = 12 + (i % 4) * 282, (i // 4) * 522
    dr.text((x, y + 10), f'{pre}-{t} s', font=f, fill='white')
    im.paste(Image.open(f'{d}/{pre}-{t}.png').convert('RGB').resize((270, 480), Image.LANCZOS), (x, y + 42))
im.save(out)

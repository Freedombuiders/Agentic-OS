#!/usr/bin/env python3
"""Cắt một dải trang của PDF ra file PDF mới (khúc để chạy docling từng đoạn).

  split_pdf.py <pdf> <từ> <đến> --out FILE      # trang 1-based, gồm cả hai đầu

Dải sai (từ > đến, từ < 1, đến > số trang) thì dừng và KHÔNG tạo FILE.
"""
import argparse, os, sys
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')
import fitz

p = argparse.ArgumentParser()
p.add_argument('pdf'); p.add_argument('first', type=int); p.add_argument('last', type=int); p.add_argument('--out', required=True)
a = p.parse_args()
try:
    src = fitz.open(a.pdf)
except Exception as e:
    sys.exit(f'Không mở được PDF {a.pdf}: {e}')
if a.first < 1 or a.last < a.first or a.last > len(src):
    sys.exit(f'Dải trang {a.first}-{a.last} không hợp lệ: PDF có {len(src)} trang.')
dst = fitz.open()
dst.insert_pdf(src, from_page=a.first - 1, to_page=a.last - 1)
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
dst.save(a.out)
dst.close(); src.close()
print(f'trang {a.first}-{a.last} ({a.last - a.first + 1} trang) → {a.out}')

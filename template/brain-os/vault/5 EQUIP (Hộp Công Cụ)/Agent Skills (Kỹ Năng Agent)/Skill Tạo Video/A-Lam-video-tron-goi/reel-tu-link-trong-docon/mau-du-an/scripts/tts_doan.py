#!/usr/bin/env python3
"""Đọc từng đoạn vi/doan.json bằng VieNeu (chạy máy, miễn phí) → work/giong/doan-XX.wav.
  ~/.local/vieneu/.venv/bin/python -I tts_doan.py <doan.json> <thư-mục-ra> --preset "Hải Đăng"
  ~/.local/vieneu/.venv/bin/python -I tts_doan.py <doan.json> <thư-mục-ra> --mau <mẫu-giọng.wav>
--mau = giọng nhân bản (cùng cách gọi với giong-vieneu.py của skill mkt-long-tieng: infer(text, ref_audio=mẫu)).
"""
import argparse, json, os
from vieneu import Vieneu

ap = argparse.ArgumentParser()
ap.add_argument("doan"); ap.add_argument("ra")
ap.add_argument("--preset", default="Hải Đăng"); ap.add_argument("--mau")
ap.add_argument("--chi", help="chỉ đọc lại các id này, vd 3,7")
ap.add_argument("--nhiet", type=float, default=0.7, help="temperature; thấp = đọc đều, ít lạc âm")
a = ap.parse_args()
os.makedirs(a.ra, exist_ok=True)
doan = json.load(open(a.doan, encoding="utf-8"))["doan"]
chi = {int(x) for x in a.chi.split(",")} if a.chi else None
tts = Vieneu()
kw = {"ref_audio": a.mau} if a.mau else {"voice": tts.get_preset_voice(a.preset)}
for d in doan:
    if chi and d["id"] not in chi:
        continue
    out = os.path.join(a.ra, f"doan-{d['id']:02d}.wav")
    tts.save(tts.infer(d["doc"], temperature=a.nhiet, **kw), out)
    print("đã đọc", out)

#!/usr/bin/env python3
"""Giọng KOL nhân bản bằng VieNeu-TTS (miễn phí, chạy máy) — dùng khi HeyGen hết lượt.
  ~/.local/vieneu/.venv/bin/python -I giong-vieneu.py <chữ.txt> <mẫu-giọng.wav> <ra.wav>
Rồi: python3 -I $K/scripts/giong-heygen.py ghep loi-thoai.txt --wav <ra.wav> --ra nguon/giong --kiem
"""
import sys
from vieneu import Vieneu
text = open(sys.argv[1], encoding="utf-8").read().strip()
tts = Vieneu()
tts.save(tts.infer(text, ref_audio=sys.argv[2]), sys.argv[3])

"""VieNeu-TTS v3 Turbo, giọng có sẵn theo trường "v" (0 đồng). python -I tts.py lines.json outdir [ID ...]"""
import json, sys, numpy as np, soundfile as sf
from vieneu import Vieneu
L = json.load(open(sys.argv[1], encoding="utf-8")); out = sys.argv[2]; only = set(sys.argv[3:])
tts = Vieneu(); cache = {}
for d in L:
    if only and d["id"] not in only: continue
    name = d.get("v", "Hải Đăng"); v = cache.setdefault(name, tts.get_preset_voice(name))
    a = np.asarray(tts.infer(d["doc"], voice=v, temperature=float(d.get("temp", 0.4))), dtype=np.float32).reshape(-1)
    nz = np.where(np.abs(a) > 0.01)[0]; sr = tts.sample_rate if hasattr(tts, "sample_rate") else 24000
    if len(nz): a = a[max(0, nz[0]-int(.03*sr)): nz[-1]+int(.08*sr)]
    sf.write(f"{out}/{d['id']}.wav", a, sr); print(d["id"], name, round(len(a)/sr, 2), flush=True)

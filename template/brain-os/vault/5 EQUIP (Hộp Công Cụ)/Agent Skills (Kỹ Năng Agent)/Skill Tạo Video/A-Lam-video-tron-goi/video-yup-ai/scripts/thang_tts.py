# Lồng giọng anh Thắng bằng VieNeu-TTS (v3 Turbo, clone từ audio mẫu).
# Cách dùng: python thang_tts.py job.json
# job.json = {"ref": "D:\\AutoEdit\\voices\\anh-thang.wav", "items": [{"id": "c1", "text": "...", "out": "D:\\...\\c1.wav"}]}
import sys, json, os, time
sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
job = json.load(open(sys.argv[1], encoding="utf-8"))
print("LOADING", flush=True)
t0 = time.time()
from vieneu import Vieneu
tts = Vieneu()
print(f"LOADED {time.time()-t0:.1f}s", flush=True)
for it in job["items"]:
    t1 = time.time()
    v = it.get("voice", job.get("voice"))
    if v:  # giong mau VieNeu (vd "Trúc Ly") thay cho giong nhan ban
        wav = tts.infer(text=it["text"], voice=tts.get_preset_voice(v))
    else:
        wav = tts.infer(text=it["text"], ref_audio=job["ref"], denoise=True)
    os.makedirs(os.path.dirname(it["out"]), exist_ok=True)
    tts.save(wav, it["out"])
    print(f"DONE {it['id']} {time.time()-t1:.1f}s", flush=True)
print("ALLDONE", flush=True)

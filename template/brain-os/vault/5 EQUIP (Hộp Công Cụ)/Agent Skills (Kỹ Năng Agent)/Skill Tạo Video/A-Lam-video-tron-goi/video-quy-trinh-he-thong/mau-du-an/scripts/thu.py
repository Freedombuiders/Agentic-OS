import json,sys,os
from vieneu import Vieneu
tts=Vieneu(); v=tts.get_preset_voice("Hải Đăng")
jobs=json.load(open(sys.argv[1]))
os.makedirs("work/thu",exist_ok=True)
for k,t in jobs:
    for n in range(int(sys.argv[2])):
        tts.save(tts.infer(t,temperature=0.6,voice=v),f"work/thu/{k}-{n}.wav")

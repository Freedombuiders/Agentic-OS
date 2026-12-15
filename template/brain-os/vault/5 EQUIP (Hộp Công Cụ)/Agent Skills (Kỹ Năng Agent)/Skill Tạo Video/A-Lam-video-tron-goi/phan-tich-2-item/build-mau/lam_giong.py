#!/usr/bin/env python3
"""Ghép giọng 18 câu → out/voice.wav + out/plan.json (mốc cảnh chạy theo giọng).
Nguồn: voice/minimax/Lxx.mp3 (giọng clone Thắng, BẢN GIAO) nếu đủ, không thì voice/TAM-vieneu-KHONG-GIAO/Lxx.wav (giọng tạm).
Tốc độ 1.1 (atempo giữ cao độ), lặng trong câu nén ≤0,24 s, lặng giữa câu 0,30 s, giữa cảnh 0,35 s."""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); V = os.path.join(HERE, 'voice'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
TEMPO, GAP_IN, GAP_SCENE, HOLD_END = 1.1, 0.28, 0.30, 2.2
lines = []
for ln in open(os.path.join(V, 'lines.tsv'), encoding='utf8'):
    if ln.strip():
        k, s, t = ln.rstrip('\n').split('\t'); lines.append(dict(id=k, scene=int(s), spoken=t))
disp = dict(l.rstrip('\n').split('\t') for l in open(os.path.join(V, 'display.tsv'), encoding='utf8') if l.strip())
mm = [os.path.join(V, 'minimax', f"{l['id']}.mp3") for l in lines]
src = 'vieneu-clone-thang'
seg = os.path.join(OUT, 'seg'); os.makedirs(seg, exist_ok=True)
probe = lambda f: float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).decode())
for i, l in enumerate(lines):
    inp = mm[i] if src == 'minimax' else os.path.join(V, src, f"{l['id']}.wav")
    w = os.path.join(seg, f"{l['id']}.wav")
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', inp, '-af',
        'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,'
        f'silenceremove=stop_periods=-1:stop_duration=0.22:stop_threshold=-36dB:stop_silence=0.16,atempo={TEMPO}', '-ar', '48000', '-ac', '1', w], check=True)
    l['len'] = round(probe(w), 3); l['display'] = disp[l['id']]; l['wav'] = w
t = 0.3; scenes = []; prev = None
for l in lines:
    if l['scene'] != prev:
        if prev is not None:
            t += GAP_SCENE - GAP_IN
            st = round(t - 0.2, 3); scenes[-1]['end'] = st
        else: st = 0.0
        scenes.append(dict(id=l['scene'], start=st, end=None)); prev = l['scene']
    l['start'] = round(t, 3); l['end'] = round(t + l['len'], 3); t = l['end'] + GAP_IN
total = round(lines[-1]['end'] + HOLD_END, 3); scenes[-1]['end'] = total
args = ['ffmpeg', '-v', 'error', '-y']; fl = []
for i, l in enumerate(lines):
    args += ['-i', l['wav']]; ms = int(l['start'] * 1000); fl.append(f'[{i}]adelay={ms}|{ms}[a{i}]')
fl.append(''.join(f'[a{i}]' for i in range(len(lines))) + f'amix=inputs={len(lines)}:normalize=0,apad,atrim=0:{total},loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[v]')
subprocess.run(args + ['-filter_complex', ';'.join(fl), '-map', '[v]', '-ac', '1', '-ar', '48000', os.path.join(OUT, 'voice.wav')], check=True)
for l in lines: l.pop('wav')
json.dump(dict(voice_source=src, total=total, scenes=scenes, lines=lines), open(os.path.join(OUT, 'plan.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(dict(src=src, total=total, scenes=scenes), ensure_ascii=False))

#!/usr/bin/env python3
"""Trộn âm: out/voice.wav (−16 LUFS) + nhạc nền (thư viện, hạ −15 dB, sidechain theo giọng) + SFX theo out/sfx.json
→ out/mix.wav, master −14 LUFS, đỉnh −1 dBTP (loudnorm 2 lượt)."""
import json, os, subprocess, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, *(['..'] * 6)))
LIB = os.path.join(REPO, 'assets', 'audio-lib')
OUT = os.path.join(HERE, 'out')
SR = 48000
plan = json.load(open(os.path.join(OUT, 'plan.json')))
DUR = plan['total']
events = json.load(open(os.path.join(OUT, 'sfx.json')))

# vai trò → các mẫu (xoay vòng), mức gợi ý so với giọng
ROLE = {
    'whoosh': (['whoosh__fast-swoosh', 'whoosh__swish-swoosh-cutscene-sound-effect_204', 'whoosh__swish-swoosh-cutscene-sound-effect_565'], -14),
    'pop': (['pop__pop_7e9Is8L', 'pop__pop-sound-effect_AsEdnw2'], -16),
    'typing': (['typing__keyboard-click'], -18),
    'ding': (['ding__ding-sound-effect_2'], -16),
    'check': (['check__check-mark_oPG7Xo5'], -16),
    'alert': (['alert__metal-gear-alert-sound-effect_XKoHReZ'], -14),
    'click': (['click__mouse-click-by-ek6_VR0O6PL'], -14),
    'sent': (['sent__sentmessage'], -14),
    'money': (['money__kaching-sound-fx'], -16),
    'funny': (['funny__bonk_7zPAD7C'], -16),
    'boom': (['boom__vine-boom-meme_cCCpxZG'], -16),
}
# lấy goi_y_db thật từ thư viện nếu có
lib = json.load(open(os.path.join(LIB, 'thu-vien.json')))['sound_effect']
for role, (names, _) in ROLE.items():
    for it in lib.get(role, []):
        if os.path.basename(it['wav'])[:-4] == names[0]:
            ROLE[role] = (names, it['goi_y_db'])


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


cache, rot, last = {}, {}, {}
track = np.zeros(int((DUR + 2) * SR), dtype=np.float32)
for e in events:
    names, db = ROLE[e['name']]
    i = rot.get(e['name'], 0); rot[e['name']] = i + 1
    nm = names[i % len(names)]
    if nm not in cache: cache[nm] = load(os.path.join(HERE, 'hf', 'assets', 'sfx', nm + '.wav'))
    # chống dồn: cùng vai trò cách nhau < 0.12 s thì bỏ
    if e['t'] - last.get(e['name'], -9) < 0.12: continue
    last[e['name']] = e['t']
    g = 10 ** ((db + e.get('db', 0)) / 20)  # tệp sfx đã cân đỉnh −3 dBFS; giọng đang −16 LUFS
    s = int(max(0, e['t']) * SR); x = cache[nm] * g
    track[s:s + len(x)] += x[:len(track) - s]
sfx_wav = os.path.join(OUT, 'sfx.wav')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-t', f'{DUR}', sfx_wav], input=track.tobytes(), check=True)

music = os.path.join(LIB, 'nhac', 'Velocity_of_Thought.mp3')
M_START, M_ADJ = 14.0, -3.9
fc = (f'[1:a]atrim=start={M_START},asetpts=PTS-STARTPTS,atrim=0:{DUR},volume={M_ADJ - 15}dB,'
      f'afade=t=in:d=0.6,afade=t=out:st={DUR - 1.8}:d=1.8,aformat=channel_layouts=stereo[m];'
      '[0:a]aformat=channel_layouts=stereo,asplit=2[v][vk];'
      '[m][vk]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=300[md];'
      '[2:a]aformat=channel_layouts=stereo[s];'
      '[v][md][s]amix=inputs=3:normalize=0:duration=first[pre]')
pre = os.path.join(OUT, 'pre.wav')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', os.path.join(OUT, 'voice.wav'), '-i', music, '-i', sfx_wav,
                '-filter_complex', fc, '-map', '[pre]', '-ar', str(SR), pre], check=True)
r = subprocess.run(['ffmpeg', '-hide_banner', '-i', pre, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
j = json.loads(r[r.rindex('{'):r.rindex('}') + 1])
ln = (f'loudnorm=I=-14:TP=-1.2:LRA=11:measured_I={j["input_i"]}:measured_TP={j["input_tp"]}:measured_LRA={j["input_lra"]}:'
      f'measured_thresh={j["input_thresh"]}:offset={j["target_offset"]}:linear=true')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', pre, '-af', ln, '-ar', str(SR), os.path.join(OUT, 'mix.wav')], check=True)
print('mix ok', j['input_i'], '→ −14')

# Phối âm: giọng (VieNeu Hải Đăng) + nhạc CC0 + SFX CC0 → work/mix.wav, voice.wav
# Nhạc nằm dưới giọng 16 dB; chuẩn hoá cuối −14 LUFS / TP −1 dB làm ở bước ffmpeg loudnorm.
import json, subprocess, numpy as np
SR = 48000; DUR = 180.0; N = int(SR * DUR)
LIB = '/Users/freedombuilders/Github/freedom_os/store/video-edit/library/'
VO = [3.4, 9.3, 15.3, 22.4, 30.4, 37.4, 46.0, 59.0, 72.0, 87.0, 100.0, 113.0, 125.0, 136.0, 144.0, 155.0, 161.0, 171.0]

def load(path, ss=0.0, t=None):
    cmd = ['ffmpeg', '-v', 'error', '-ss', str(ss)] + (['-t', str(t)] if t else []) + ['-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).copy()
def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(x[np.abs(x) > 1e-4] ** 2)) + 1e-9)
def place(buf, x, t, g=1.0):
    i = int(t * SR); j = min(N, i + len(x))
    if j > i: buf[i:j] += x[:j - i] * g

# giọng
voice = np.zeros(N, np.float32)
for k, t in enumerate(VO):
    place(voice, load(f'work/giong/doan-{k+1:02d}.wav'), t)
voice *= 10 ** ((-18 - rms_db(voice)) / 20)

# nhạc: A (Shortcuts) 0–151.6 · im 151.6–152 · B (Energetic Electro, từ 22 s) 152–180
def fade(x, a, b):
    ia, ib = int(a * SR), int(b * SR)
    if ia: x[:ia] *= np.linspace(0, 1, ia)
    if ib: x[-ib:] *= np.linspace(1, 0, ib)
    return x
A = fade(load(LIB + 'bgm/nang-luong/shortcuts.ogg', 0, 151.6), 0.05, 0.15)
B = fade(load(LIB + 'bgm/hoi-hop/energetic-electro.ogg', 22.0, 28.0), 0.0, 2.5)
A *= 10 ** ((-20 - rms_db(A)) / 20); B *= 10 ** ((-18 - rms_db(B)) / 20)
music = np.zeros(N, np.float32); place(music, A, 0.0); place(music, B, 152.0)
# dồn lên trước drop: nhạc tăng dần 135 → 151.6
ramp = np.ones(N, np.float32); i0, i1 = int(135 * SR), int(151.6 * SR)
ramp[i0:i1] = np.linspace(1.0, 1.6, i1 - i0)
music *= ramp

# ducking: bao giọng làm mượt (attack 40 ms, release 300 ms) → nhạc thấp hơn giọng 16 dB
env = np.abs(voice); hop = 480
fr = env[:N // hop * hop].reshape(-1, hop).max(1)
act = (fr > 10 ** (-40 / 20)).astype(np.float32)
sm = np.zeros_like(act); g = 0.0
for n, a in enumerate(act):
    g = g + (a - g) * (0.6 if a > g else 0.035); sm[n] = g
duck_db = -14.0  # nhạc −20 RMS → −34 khi có giọng (giọng −18): thấp hơn giọng 16 dB
gain = 10 ** ((sm * duck_db) / 20)
gf = np.ones(N, np.float32); gf[:len(gain) * hop] = np.repeat(gain, hop)
music *= gf

# SFX
KIND = {'tick': ('sfx/kenney-tick-1.mp3', 0.35), 'whoosh': ('sfx/whoosh.mp3', 0.35), 'hit': ('sfx/kenney-punch-heavy-2.mp3', 0.5),
        'click': ('sfx/kenney-click-1.mp3', 0.45), 'boom': ('sfx/sub-drop.mp3', 0.9), 'ding': ('sfx/ding.mp3', 0.25),
        'shutter': ('sfx/kenney-switch-1.mp3', 0.3), 'glitch': ('sfx/glitch.mp3', 0.45), 'riser': ('sfx/riser.mp3', 0.6)}
cache = {k: load(LIB + f) for k, (f, _) in KIND.items()}
sfx = np.zeros(N, np.float32)
ev = json.load(open('work/sfx.json')) + [[149.35, 'riser'], [145.2, 'riser']]
for t, k in ev:
    place(sfx, cache[k], t, KIND[k][1])
    if k == 'boom': place(sfx, cache['hit'], t, 0.5)
# cú drop lớn
place(sfx, cache['boom'], 152.0, 0.6)
sfx *= 10 ** (-6 / 20)

mix = voice + music + sfx
mix = np.stack([mix, mix], 1)
def wav(path, x):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[1] if x.ndim > 1 else 1), '-i', '-', '-c:a', 'pcm_s24le', path], input=x.astype(np.float32).tobytes(), check=True)
wav('work/mix-raw.wav', mix)
wav('voice.wav', voice)
print('ok', float(np.abs(mix).max()))

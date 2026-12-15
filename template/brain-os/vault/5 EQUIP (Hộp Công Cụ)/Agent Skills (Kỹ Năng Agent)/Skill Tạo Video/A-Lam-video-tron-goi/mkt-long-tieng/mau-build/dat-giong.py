# Đặt từng câu giọng Việt (HeyGen giọng KOL hoặc LucyLab) đúng giây người nói câu đó, rồi hạ tiếng gốc khi giọng Việt đang đọc.
#   vào: nguon/giong/voice.wav + voice.srt (bản cũ: nguon/giong-lucylab/) (mỗi đoạn của nguon/loi-thoai.txt một khối) · assets/audio/goc.wav · assets/video/clip.json
#        cau-hinh.json mục "dat" (khối SRT → giây bắt đầu) và "tieng_goc" ({volume, ratio} · null = tắt hẳn)
#   ra : assets/audio/voice.wav + voice.srt (giờ đã đặt) · assets/audio/goc-ha.wav
# Câu dài hơn chỗ của nó (tới mốc câu sau − 0,1 s) được tua nhanh tối đa 1,15×; dài hơn nữa thì dừng, báo rút câu.
# Chạy: python3 -I build/dat-giong.py
import json
import os
import re
import subprocess

P = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = f'{P}/nguon/giong' if os.path.exists(f'{P}/nguon/giong/voice.srt') else f'{P}/nguon/giong-lucylab'
C = json.load(open(f'{P}/build/cau-hinh.json', encoding='utf-8'))
TOTAL = json.load(open(f'{P}/assets/video/clip.json'))['dur']
DAT = {int(k): float(v) for k, v in C['dat'].items()}
TUA_MAX = 1.15


def sec(x):
    h, m, r = x.split(':')
    s, ms = r.split(',')
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def ts(t):
    ms = round(t * 1000)
    return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'


raw = open(f'{G}/voice.srt', encoding='utf-8').read().strip()
blocks = []
for b in re.split(r'\n\s*\n', raw):
    L = b.split('\n')
    a, c = L[1].split(' --> ')
    blocks.append((int(L[0]), sec(a), sec(c)))
text = [p.strip() for p in open(f'{P}/nguon/loi-thoai.txt', encoding='utf-8').read().split('\n\n') if p.strip()]
assert len(text) == len(blocks), f'loi-thoai.txt có {len(text)} đoạn, voice.srt có {len(blocks)} khối'
thieu = [i for i, _, _ in blocks if i not in DAT]
assert not thieu, f'cau-hinh.json "dat" thiếu khối {thieu}'

parts, labels, srt, prev = [], [], [], 0.0
for k, (i, s, e) in enumerate(blocks):
    at = DAT[i]
    assert at >= prev - 1e-6, f'khối {i} đặt ở {at} s, chồng lên khối trước (hết lúc {prev:.2f} s)'
    nxt = DAT.get(i + 1)
    slot = (nxt - 0.1 if nxt is not None else TOTAL - 0.3) - at
    d = e - s
    tua = d / slot if d > slot else 1.0
    assert tua <= TUA_MAX, f'câu {i} dài {d:.2f} s, chỗ chỉ {slot:.2f} s (phải tua {tua:.2f}×) — rút câu hoặc dời mốc'
    dd = d / tua
    prev = at + dd
    ms = round(at * 1000)
    f = f'[s{k}]atrim={s:.3f}:{e:.3f},asetpts=PTS-STARTPTS'
    if tua > 1.001:
        f += f',atempo={tua:.4f}'
        print(f'  câu {i}: tua {tua:.2f}× ({d:.2f} → {dd:.2f} s)')
    parts.append(f'{f},afade=t=in:d=0.005,afade=t=out:st={dd - 0.01:.3f}:d=0.01,adelay={ms}|{ms}[p{k}]')
    labels.append(f'[p{k}]')
    srt.append(f'{i}\n{ts(at)} --> {ts(at + dd)}\n{text[k]}\n')

# asplit rõ ràng: dùng [0:a] nhiều lần không qua asplit làm ffmpeg 7.0 kẹt ở giữa (Mac mini 15/11/2026)
fc = f'[0:a]asplit={len(parts)}' + ''.join(f'[s{k}]' for k in range(len(parts))) + ';' + ';'.join(parts) + f';{"".join(labels)}amix=inputs={len(labels)}:normalize=0,aresample=48000,apad=whole_dur={TOTAL}[v]'  # apad không giới hạn + atrim kẹt trên ffmpeg 7.0
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-nostdin', '-i', f'{G}/voice.wav', '-filter_complex', fc,
                '-map', '[v]', '-ac', '1', '-t', str(TOTAL), f'{P}/assets/audio/voice.wav'], check=True)  # -t: chặn apad chạy mãi (ffmpeg 7.0 trên Mac mini)
open(f'{P}/assets/audio/voice.srt', 'w', encoding='utf-8').write('\n'.join(srt))

TG = C.get('tieng_goc')
ha = f'{P}/assets/audio/goc-ha.wav'
if TG and os.path.exists(f'{P}/assets/audio/goc.wav'):
    # -6 dB lúc nghỉ (vẫn nghe tiếng cười, hội trường), tự hạ thêm khi giọng Việt đọc: ratio 2 ≈ thấp hơn giọng 20 dB; ratio 20 = mất hẳn
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-nostdin', '-i', f'{P}/assets/audio/goc.wav', '-i', f'{P}/assets/audio/voice.wav', '-filter_complex',
                    f'[0:a]volume={TG.get("volume", 0.5)},apad=whole_dur={TOTAL}[g];[1:a]aformat=channel_layouts=stereo,aresample=48000[k];'
                    f'[g][k]sidechaincompress=threshold=0.02:ratio={TG.get("ratio", 2)}:attack=15:release=400[o]',
                    '-map', '[o]', '-t', str(TOTAL), ha], check=True)
elif os.path.exists(ha):
    os.remove(ha)
print(f'đặt xong {len(blocks)} câu · giọng hết lúc {prev:.2f} s / clip {TOTAL} s · tiếng gốc: {"hạ" if TG else "tắt"}')

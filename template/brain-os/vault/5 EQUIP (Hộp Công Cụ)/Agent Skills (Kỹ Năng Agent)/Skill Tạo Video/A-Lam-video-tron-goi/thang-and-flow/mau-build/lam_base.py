"""Ghép nền video + tiếng cho reel FLOW-DgL0ePoS.

- Cảnh nói (talk): lấy clip Flow, dò khoảng nói bằng silencedetect, co giãn câu MiniMax (atempo 0.8–1.25)
  cho khớp khẩu hình rồi đặt đúng chỗ miệng bắt đầu mấp máy. Tiếng Flow bị bỏ.
- Cảnh lồng tiếng (vo): B-roll Flow, câu MiniMax giữ nguyên tốc độ, tiếng B-roll giữ nhỏ làm SFX.
- Nối bằng xfade (mỗi chỗ nối một kiểu), xuất build/out/base.mp4 + build/out/voice.wav + build/out/plan.json.
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
SEG = os.path.join(OUT, 'seg'); os.makedirs(SEG, exist_ok=True)
FLOW = '/Users/TEN-MAY-CUA-BAN/flow-mcp-out'
VOICE = os.path.join(HERE, 'voice', 'seg')
W, H, FPS = 1080, 1920, 30
X = 0.22            # độ dài chuyển cảnh
LEAD = 0.12         # nền vào trước tiếng
TAIL = 0.30         # nghỉ sau câu

CLIPS = json.load(open(os.path.join(HERE, 'clips.json')))   # tên → đường dẫn mp4

SEGS = [
    # id,   kiểu,   clip,  câu,   vào clip (vo), chuyển cảnh vào
    ('s01', 'talk', 'T1a', 'L01', 0.0, None),
    ('s02', 'talk', 'T1b', 'L02', 0.0, 'smoothleft'),
    ('s03', 'vo',   'B1',  'L03', 0.0, 'zoomin'),
    ('s04', 'vo',   'B1b', 'L04', 0.0, 'fadewhite'),
    ('s05', 'vo',   'B2',  'L05c', 0.0, 'smoothup'),
    ('s06', 'talk', 'T2',  'L06', 0.0, 'zoomin'),
    ('s07', 'vo',   'B3',  'L07', 0.0, 'smoothleft'),
    ('s08', 'vo',   'BG8', 'L08', 0.0, 'circleopen'),
    ('s09', 'vo',   'B4',  'L09', 0.0, 'smoothright'),
    ('s10', 'talk', 'T3',  'L10', 0.0, 'fadewhite'),
    ('s11', 'talk', 'T4',  'L11', 0.0, 'smoothup'),
    ('s12', 'outro', 'OUTRO', None, 0.0, 'fade'),
]


def sh(cmd, **kw):
    r = subprocess.run(cmd, capture_output=True, text=True, **kw)
    if r.returncode:
        sys.exit(f'LỖI {cmd[:6]}…\n{r.stderr[-1500:]}')
    return r


def dur(p):
    return float(sh(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p]).stdout)


def speech_span(p):
    """Khoảng có tiếng nói đầu tiên → cuối cùng trong clip Flow (silencedetect)."""
    err = sh(['ffmpeg', '-hide_banner', '-i', p, '-af', 'highpass=f=120,silencedetect=n=-32dB:d=0.25', '-f', 'null', '-']).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
    D = dur(p)
    # các đoạn có tiếng = phần bù của các đoạn lặng
    sil = list(zip(starts, ends + [D] * (len(starts) - len(ends))))
    spans, t = [], 0.0
    for a, b in sil:
        if a - t > 0.12: spans.append((t, a))
        t = b
    if D - t > 0.12: spans.append((t, D))
    if not spans: return 0.0, D
    return spans[0][0], spans[-1][1]


def vf_fit(extra=''):
    # nguồn đã là 9:16; scale + pad giữ trọn khung, không cắt chủ thể
    return f'scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x141210,setsar=1,fps={FPS}{extra}'


plan, voice_parts = [], []
T = 0.0
for i, (sid, kind, clip, line, vin, trans) in enumerate(SEGS):
    src = CLIPS[clip]
    last = i == len(SEGS) - 1
    rec = dict(id=sid, kind=kind, clip=clip, line=line, trans=trans, start=round(T, 3))
    if kind == 'outro':
        S = dur(src)
        sh(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', vf_fit(), '-t', f'{S:.3f}', '-an', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', f'{SEG}/{sid}.mp4'])
        sh(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '2', '-ar', '48000', f'{SEG}/{sid}.wav'])
        voice_parts.append((f'{SEG}/{sid}.wav', T, 1.0))
        rec.update(len=S)
    else:
        mp3 = f'{VOICE}/{line}.mp3'
        d = dur(mp3)
        if kind == 'talk':
            on, off = speech_span(src)
            span = max(0.6, off - on)
            f = d / span
            fc = min(1.25, max(0.8, f))
            d_eff = d / fc
            vspeed = span / d_eff               # tốc độ phát hình (>1 = tua nhanh để khớp câu MiniMax ngắn hơn)
            v_in = max(0.0, on - LEAD * vspeed)
            S = LEAD + d_eff + TAIL
            need_src = S * vspeed + (0 if last else X * vspeed)
            setpts = f',setpts={1/vspeed:.4f}*(PTS-STARTPTS)' if abs(vspeed - 1) > 0.01 else ''
            sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{v_in:.3f}', '-i', src, '-t', f'{need_src:.3f}', '-vf', vf_fit(setpts), '-an', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', f'{SEG}/{sid}.mp4'])
            af = f'atempo={fc:.4f}' if abs(fc - 1) > 0.005 else 'anull'
            sh(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-af', af, '-ac', '2', '-ar', '48000', f'{SEG}/{sid}.wav'])
            voice_parts.append((f'{SEG}/{sid}.wav', T + LEAD, 1.0))
            rec.update(flow_speech=[round(on, 3), round(off, 3)], tempo=round(fc, 4), tempo_wanted=round(f, 4), video_speed=round(vspeed, 4))
        else:
            d_eff = d
            S = LEAD + d + TAIL
            need = S + (0 if last else X)
            have = dur(src) - vin
            setpts = f',setpts={need / have:.4f}*(PTS-STARTPTS)' if have < need else ''
            sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{vin:.3f}', '-t', f'{min(need, have):.3f}', '-i', src, '-t', f'{need:.3f}', '-vf', vf_fit(setpts), '-an', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', f'{SEG}/{sid}.mp4'])
            sh(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-ac', '2', '-ar', '48000', f'{SEG}/{sid}.wav'])
            voice_parts.append((f'{SEG}/{sid}.wav', T + LEAD, 1.0))
            # tiếng B-roll làm SFX nhỏ (nếu clip có tiếng)
            has_a = sh(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', src]).stdout.strip()
            if has_a and not clip.startswith('BG'):
                sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{vin:.3f}', '-i', src, '-t', f'{S:.3f}', '-vn', '-af', 'volume=0.16,afade=t=out:st=%.3f:d=0.25' % max(0, S - 0.25), '-ac', '2', '-ar', '48000', f'{SEG}/{sid}-sfx.wav'])
                voice_parts.append((f'{SEG}/{sid}-sfx.wav', T, 1.0))
        rec.update(len=round(S, 3), voice_start=round(T + LEAD, 3), voice_len=round(d_eff, 3))
    plan.append(rec)
    T += rec['len']

TOTAL = T + 0  # seg cuối không có đuôi xfade
# ── nối hình bằng xfade ──
inp, fc, prev, off = [], [], 'v0', 0.0
for i, r in enumerate(plan):
    inp += ['-i', f'{SEG}/{r["id"]}.mp4']
    fc.append(f'[{i}:v]settb=AVTB,fps={FPS},format=yuv420p[v{i}]')
for i in range(1, len(plan)):
    off += plan[i - 1]['len']
    lab = f'x{i}'
    fc.append(f'[{prev}][v{i}]xfade=transition={plan[i]["trans"]}:duration={X}:offset={off - 0.0:.3f}[{lab}]')
    prev = lab
sh(['ffmpeg', '-v', 'error', '-y', *inp, '-filter_complex', ';'.join(fc), '-map', f'[{prev}]', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', str(FPS), f'{OUT}/base.mp4'])

# ── whoosh nhẹ ở mỗi chỗ nối ──
sh(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=0.45:amplitude=0.5:seed=7',
    '-af', 'highpass=f=500,lowpass=f=5000,afade=t=in:d=0.18,afade=t=out:st=0.2:d=0.25,volume=0.22', '-ac', '2', '-ar', '48000', f'{OUT}/whoosh.wav'])
for r in plan[1:]:
    voice_parts.append((f'{OUT}/whoosh.wav', max(0, r['start'] - 0.2), 1.0))

# ── trộn tiếng ──
inp, fc = [], []
for k, (p, t, v) in enumerate(voice_parts):
    inp += ['-i', p]
    ms = int(round(t * 1000))
    fc.append(f'[{k}:a]adelay={ms}|{ms},apad[a{k}]')
fc.append(''.join(f'[a{k}]' for k in range(len(voice_parts))) + f'amix=inputs={len(voice_parts)}:normalize=0:duration=longest,atrim=0:{TOTAL:.3f}[mx]')
sh(['ffmpeg', '-v', 'error', '-y', *inp, '-filter_complex', ';'.join(fc), '-map', '[mx]', '-ar', '48000', '-ac', '2', f'{OUT}/mix-raw.wav'])
sh(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUT}/mix-raw.wav', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', f'{OUT}/voice.wav'])

json.dump(dict(total=round(TOTAL, 3), xfade=X, segs=plan), open(f'{OUT}/plan.json', 'w'), ensure_ascii=False, indent=1)
print(f'Tổng {TOTAL:.2f}s')
for r in plan:
    print(r['id'], r['kind'], r['start'], r['len'], {k: r[k] for k in ('flow_speech', 'tempo', 'tempo_wanted', 'video_speed') if k in r})

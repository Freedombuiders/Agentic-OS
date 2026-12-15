"""Ghép nền video + tiếng cho reel Trọng Docon · OpenJarvis (04/12/2026), theo khuôn lam_base.py bài Google.
Giọng Jarvis (J01–J06): VieNeu "Minh Đức" + lọc hơi máy (JARVIS_AF), để tách khỏi giọng anh Trọng.
Giọng: VieNeu-TTS v3 Turbo, giọng có sẵn "Hải Đăng" (voice/seg/*.wav). Mỗi đoạn có thể gồm nhiều câu.

- Cảnh nói (talk): lấy clip Flow, dò khoảng nói bằng silencedetect, co giãn câu TTS (atempo 0.8–1.25)
  cho khớp khẩu hình rồi đặt đúng chỗ miệng bắt đầu mấp máy. Tiếng Flow bị bỏ.
- Cảnh lồng tiếng (vo): B-roll Flow, câu TTS giữ nguyên tốc độ, tiếng B-roll giữ nhỏ làm SFX.
- Nối bằng xfade (mỗi chỗ nối một kiểu), xuất build/out/base.mp4 + build/out/voice.wav + build/out/plan.json.
"""
import json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
SEG = os.path.join(OUT, 'seg'); os.makedirs(SEG, exist_ok=True)
VOICE = os.path.join(HERE, 'voice', 'seg')
W, H, FPS = 1080, 1920, 30
X = 0.12            # độ dài chuyển cảnh
LEAD = 0.08         # nền vào trước tiếng
TAIL = 0.14         # nghỉ sau câu

CLIPS = json.load(open(os.path.join(HERE, 'clips.json')))   # tên → đường dẫn mp4

SEGS = [
    ('s01', 'talk', 'T1', ['N01'], 0.0, None),
    ('s02', 'talk', 'T2', ['N02'], 0.0, 'fade'),
    ('s03', 'talk', 'T3', ['N03'], 0.0, 'fade'),
    ('s04', 'talk', 'T4', ['N04'], 0.0, 'fade'),
    ('s05', 'vo',   'BG', ['N05'], 0.0, 'fade'),
    ('s06', 'vo',   'BG', ['J01', 'J02', 'J03', 'J04', 'J05', 'J06'], 0.0, 'fade'),
    ('s07', 'vo',   'BG', ['N06'], 0.0, 'fade'),
    ('s08', 'talk', 'T5', ['N07a', 'N07b'], 0.0, 'fade'),
    ('s09', 'talk', 'T6', ['N08'], 0.0, 'fade'),
]
GAP = {'s06': 0.6, 's08': 0.6}           # nghỉ giữa các câu trong đoạn
EXTRA = {'s05': 0.5, 's06': 0.5, 's07': 1.2, 's09': 0.6}   # giữ hình thêm sau câu (nhịp)
JARVIS_AF = 'highpass=f=170,lowpass=f=7200,aecho=0.8:0.55:11|19:0.22|0.14,acompressor=threshold=-20dB:ratio=3,volume=1.1'
LINE_OFF = {}                            # đoạn → mốc bắt đầu từng câu (giây, tính từ đầu giọng đoạn, trước co giãn)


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
    return f'scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x141210,setsar=1{extra}'   # extra phải kết thúc bằng fps (xem fps_tail)


def fps_tail(pad=False):
    # tpad theo số khung (stop=…) sau fps; stop_duration bị bỏ qua khi có setpts phía trước
    return f',fps={FPS}' + (',tpad=stop_mode=clone:stop=60' if pad else '')


def join_lines(sid, lines, gap=0.16):
    gap = GAP.get(sid, gap)
    offs, t = [], 0.0
    for l in lines: offs.append(round(t, 3)); t += dur(f'{VOICE}/{l}.wav') + gap
    LINE_OFF[sid] = offs
    out = f'{SEG}/{sid}-voice-src.wav'
    jf = (',' + JARVIS_AF) if sid == 's06' else ''
    if len(lines) == 1:
        sh(['ffmpeg', '-v', 'error', '-y', '-i', f'{VOICE}/{lines[0]}.wav', '-ar', '48000', '-ac', '1', *(['-af', JARVIS_AF[0:]] if jf else []), out]); return out
    ins, fl = [], []
    for k, l in enumerate(lines):
        ins += ['-i', f'{VOICE}/{l}.wav']
        fl.append(f'[{k}:a]aresample=48000,aformat=channel_layouts=mono' + (f',apad=pad_dur={gap}' if k < len(lines) - 1 else '') + f'[p{k}]')
    fl.append(''.join(f'[p{k}]' for k in range(len(lines))) + f'concat=n={len(lines)}:v=0:a=1' + jf + '[o]')
    sh(['ffmpeg', '-v', 'error', '-y', *ins, '-filter_complex', ';'.join(fl), '-map', '[o]', out]); return out


plan, voice_parts = [], []
T = 0.0
for i, (sid, kind, clip, line, vin, trans) in enumerate(SEGS):
    src = CLIPS[clip]
    last = i == len(SEGS) - 1
    rec = dict(id=sid, kind=kind, clip=clip, line=line, trans=trans, start=round(T, 3))
    if False:
        S = dur(src)
        sh(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', vf_fit(fps_tail()), '-t', f'{S:.3f}', '-an', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', f'{SEG}/{sid}.mp4'])
        sh(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vn', '-ac', '2', '-ar', '48000', f'{SEG}/{sid}.wav'])
        voice_parts.append((f'{SEG}/{sid}.wav', T, 1.0))
        rec.update(len=S)
    else:
        mp3 = join_lines(sid, line)
        d = dur(mp3)
        if kind == 'talk':
            on, off = speech_span(src)
            span = max(0.6, off - on)
            f = d / span
            fc = min(1.25, max(0.92, f))
            d_eff = d / fc
            vspeed = span / d_eff               # tốc độ phát hình (>1 = tua nhanh để khớp câu TTS ngắn hơn)
            v_in = max(0.0, on - LEAD * vspeed)
            S = LEAD + d_eff + TAIL + EXTRA.get(sid, 0)
            need_src = S * vspeed + (0 if last else X * vspeed)
            setpts = f',setpts={1/vspeed:.4f}*(PTS-STARTPTS)' if abs(vspeed - 1) > 0.01 else ''
            out_len = S + (0 if last else X)    # clip Flow hết sớm thì giữ khung cuối cho đủ chỗ nối
            sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{v_in:.3f}', '-i', src, '-t', f'{out_len:.3f}', '-vf', vf_fit(setpts + fps_tail(True)), '-an', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', f'{SEG}/{sid}.mp4'])
            af = f'atempo={fc:.4f}' if abs(fc - 1) > 0.005 else 'anull'
            sh(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-af', af, '-ac', '2', '-ar', '48000', f'{SEG}/{sid}.wav'])
            voice_parts.append((f'{SEG}/{sid}.wav', T + LEAD, 1.0))
            rec.update(flow_speech=[round(on, 3), round(off, 3)], tempo=round(fc, 4), tempo_wanted=round(f, 4), video_speed=round(vspeed, 4))
        else:
            d_eff = d
            S = LEAD + d + TAIL + EXTRA.get(sid, 0)
            need = S + (0 if last else X)
            have = dur(src) - vin
            setpts = f',setpts={need / have:.4f}*(PTS-STARTPTS)' if have < need else ''
            if False: setpts += ',gblur=sigma=14,eq=brightness=-0.10:saturation=0.85'   # B-roll laptop chỉ làm nền mờ sau thẻ Jules
            sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{vin:.3f}', '-t', f'{min(need, have):.3f}', '-i', src, '-t', f'{need:.3f}', '-vf', vf_fit(setpts + fps_tail()), '-an', '-c:v', 'libx264', '-crf', '14', '-pix_fmt', 'yuv420p', f'{SEG}/{sid}.mp4'])
            sh(['ffmpeg', '-v', 'error', '-y', '-i', mp3, '-ac', '2', '-ar', '48000', f'{SEG}/{sid}.wav'])
            voice_parts.append((f'{SEG}/{sid}.wav', T + LEAD, 1.0))
            # tiếng B-roll làm SFX nhỏ (nếu clip có tiếng)
            has_a = sh(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', src]).stdout.strip()
            if has_a and clip != 'BG' and False:
                sh(['ffmpeg', '-v', 'error', '-y', '-ss', f'{vin:.3f}', '-i', src, '-t', f'{S:.3f}', '-vn', '-af', 'volume=0.16,afade=t=out:st=%.3f:d=0.25' % max(0, S - 0.25), '-ac', '2', '-ar', '48000', f'{SEG}/{sid}-sfx.wav'])
                voice_parts.append((f'{SEG}/{sid}-sfx.wav', T, 1.0))
        rec.update(len=round(S, 3), voice_start=round(T + LEAD, 3), voice_len=round(d_eff, 3),
                   line_off=[round(o * d_eff / d, 3) for o in LINE_OFF[sid]], line_len=[round(dur(f'{VOICE}/{l}.wav') * d_eff / d, 3) for l in line])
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
    '-af', 'highpass=f=500,lowpass=f=5000,afade=t=in:d=0.18,afade=t=out:st=0.2:d=0.25,volume=0.16', '-ac', '2', '-ar', '48000', f'{OUT}/whoosh.wav'])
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
sh(['ffmpeg', '-v', 'error', '-y', '-i', f'{OUT}/mix-raw.wav', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', f'{OUT}/voice.wav'])

json.dump(dict(total=round(TOTAL, 3), xfade=X, segs=plan), open(f'{OUT}/plan.json', 'w'), ensure_ascii=False, indent=1)
print(f'Tổng {TOTAL:.2f}s')
for r in plan:
    print(r['id'], r['kind'], r['start'], r['len'], {k: r[k] for k in ('flow_speech', 'tempo', 'tempo_wanted', 'video_speed') if k in r})

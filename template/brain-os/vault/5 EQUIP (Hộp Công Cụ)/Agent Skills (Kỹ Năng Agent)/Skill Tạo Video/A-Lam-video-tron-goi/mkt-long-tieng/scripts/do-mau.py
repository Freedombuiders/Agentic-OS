# Đo video mẫu trước khi lồng tiếng — chạy trên máy (ffmpeg + whisper-cli), không API trả phí.
#   do-mau.py xem <mau.mp4> <thư mục ra> [--lang en]
#       → khổ, thời lượng · tờ khung 1 giây/khung (to-mau.jpg) · vùng sáng theo hàng/cột (gợi ý "cat")
#       → lời gốc: loi-goc.srt (theo câu) + tu.txt (từng chữ "chữ@bắt đầu-kết thúc") bằng whisper
#   do-mau.py phong <mau.mp4> <giây> <x,y,w,h> <ra.png>
#       → phóng ×3 một vùng của khung (đọc logo, đo toạ độ phụ đề in sẵn)
#   do-mau.py dai <mau.mp4> <x,y,w,h>
#       → những giây phụ đề in sẵn hiện trong dải đó (điểm trắng > 235 có bóng < 80 cách 3 px bên dưới), ra JSON cho "xoa_luc_hien.on"
#   do-mau.py so-sanh <mau.mp4> <thư mục snapshot> <ra.jpg>
#       → ghép cặp khung mẫu · khung mới cùng giây (ảnh frame-NN-at-<giây>s.png của `hyperframes snapshot`)
# Toạ độ x,y,w,h luôn tính trên khung mẫu gốc (vd 720 × 1280).
import json
import os
import re
import subprocess
import sys

WHISPER = os.path.expanduser('~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin')


def run(*a, **k):
    return subprocess.run(list(a), check=True, **k)


def probe(f):
    o = run('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', f,
            capture_output=True, text=True).stdout
    d = json.loads(o)
    s = d['streams'][0]
    a, b = s['r_frame_rate'].split('/')
    return s['width'], s['height'], float(d['format']['duration']), float(a) / float(b)


def raw(f, vf, w, h):
    """các khung xám w × h (bytes) sau bộ lọc vf"""
    d = run('ffmpeg', '-v', 'error', '-i', f, '-vf', vf + ',format=gray', '-f', 'rawvideo', '-', capture_output=True).stdout
    n = w * h
    return [d[i * n:(i + 1) * n] for i in range(len(d) // n)]


def vung_sang(prof, nguong=12):
    out, s = [], None
    for i, v in enumerate(list(prof) + [0]):
        if v > nguong and s is None:
            s = i
        if v <= nguong and s is not None:
            if i - s >= 4:
                out.append((s, i))
            s = None
    return out


def xem(mau, ra, lang='en'):
    os.makedirs(f'{ra}/khung', exist_ok=True)
    W, H, dur, fps = probe(mau)
    print(f'khổ {W} × {H} · {dur:.2f} s · {fps:.0f} fps')
    run('ffmpeg', '-v', 'error', '-y', '-i', mau, '-vf', 'fps=1,scale=240:-1', f'{ra}/khung/f_%03d.jpg')
    n = len(os.listdir(f'{ra}/khung'))
    cot = 8
    run('ffmpeg', '-v', 'error', '-y', '-i', mau, '-vf', f'fps=1,scale=240:-1,tile={cot}x{(n + cot - 1) // cot}', '-frames:v', '1', f'{ra}/to-mau.jpg')
    print(f'tờ khung: {ra}/to-mau.jpg ({n} khung, khung thứ i = giây i−1)')
    # độ sáng trung bình từng hàng / cột ở giữa video → vùng có hình (gợi ý "cat"; dải chữ tiêu đề cũng hiện thành vùng sáng)
    mid = f'{dur / 2:.2f}'
    hang = run('ffmpeg', '-v', 'error', '-ss', mid, '-i', mau, '-frames:v', '1', '-vf', f'scale=1:{H},format=gray', '-f', 'rawvideo', '-', capture_output=True).stdout
    cot_ = run('ffmpeg', '-v', 'error', '-ss', mid, '-i', mau, '-frames:v', '1', '-vf', f'scale={W}:1,format=gray', '-f', 'rawvideo', '-', capture_output=True).stdout
    print('vùng sáng theo hàng (y):', ', '.join(f'{a}–{b}' for a, b in vung_sang(hang)))
    print('vùng sáng theo cột (x):', ', '.join(f'{a}–{b}' for a, b in vung_sang(cot_)))
    run('ffmpeg', '-v', 'error', '-y', '-i', mau, '-ar', '16000', '-ac', '1', f'{ra}/audio.wav')
    run('whisper-cli', '-m', WHISPER, '-l', lang, '-f', f'{ra}/audio.wav', '-osrt', '-of', f'{ra}/loi-goc', capture_output=True)
    run('whisper-cli', '-m', WHISPER, '-l', lang, '-f', f'{ra}/audio.wav', '-ml', '1', '-sow', '-oj', '-of', f'{ra}/tu', capture_output=True)
    tu = [f"{s['text'].strip()}@{s['offsets']['from'] / 1000:.2f}-{s['offsets']['to'] / 1000:.2f}"
          for s in json.load(open(f'{ra}/tu.json'))['transcription'] if s['text'].strip()]
    open(f'{ra}/tu.txt', 'w', encoding='utf-8').write(' '.join(tu) + '\n')
    print(f'lời gốc: {ra}/loi-goc.srt · từng chữ: {ra}/tu.txt ({len(tu)} chữ)')
    print(open(f'{ra}/loi-goc.srt', encoding='utf-8').read())


def phong(mau, t, box, ra):
    x, y, w, h = box
    run('ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', mau, '-frames:v', '1', '-vf', f'crop={w}:{h}:{x}:{y},scale={w * 3}:-1', ra)
    print(ra)


def dai(mau, box):
    x, y, w, h = box
    W, H, dur, fps = probe(mau)
    h2 = h + 4  # lấy thêm 4 hàng dưới để so bóng
    frames = raw(mau, f'crop={w}:{min(h2, H - y)}:{x}:{y}', w, min(h2, H - y))
    hh = min(h2, H - y)
    dem = []
    for f in frames:
        c = 0
        for yy in range(0, hh - 3):
            r, r3 = f[yy * w:(yy + 1) * w], f[(yy + 3) * w:(yy + 4) * w]
            for xx in range(0, w - 2):
                if r[xx] > 235 and r3[xx + 2] < 80:
                    c += 1
        dem.append(c)
    v = sorted(dem)
    # ngưỡng = giữa khe lớn nhất của dãy số đếm (tắt ≈ vài chục, bật ≈ hàng trăm)
    k = max(range(len(v) - 1), key=lambda i: v[i + 1] - v[i])
    th = (v[k] + v[k + 1]) / 2
    # Elon: tắt ≤ 72, bật ≥ 526 (gấp 7 lần) — dưới 3 lần là không tách rõ
    if v[-1] < 100 or v[k + 1] < 3 * max(v[k], 1):
        print(f'⚠ không tách rõ bật / tắt (thấp nhất {v[0]}, cao nhất {v[-1]}) — xem lại dải, hoặc phụ đề hiện suốt → dùng "xoa_suot"')
    on = [c > th for c in dem]
    # nối khe ≤ 2 khung, bỏ đoạn bật < 3 khung, nới 1 khung hai đầu
    iv, s = [], None
    for i, o in enumerate(on + [False]):
        if o and s is None:
            s = i
        if not o and s is not None:
            iv.append([s, i]); s = None
    gop = []
    for a, b in iv:
        if gop and a - gop[-1][1] <= 2:
            gop[-1][1] = b
        else:
            gop.append([a, b])
    gop = [[a, b] for a, b in gop if b - a >= 3]
    n = len(dem)
    out = [[round(max(0, (a - 1) / fps), 2), round(dur + 0.1, 2) if b >= n - 1 else round((b + 1) / fps, 2)] for a, b in gop]
    print(f'{n} khung · ngưỡng {th:.0f} (tắt ≤ {v[k]}, bật ≥ {v[k + 1]}) · {len(out)} đoạn hiện')
    print(json.dumps(out))


def so_sanh(mau, snap, ra):
    anh = sorted((float(m.group(1)), os.path.join(snap, f)) for f in os.listdir(snap) if (m := re.match(r'frame-\d+-at-([\d.]+)s\.png$', f)))
    if not anh:
        sys.exit(f'không thấy frame-NN-at-<giây>s.png trong {snap}')
    tmp = []
    for i, (t, f) in enumerate(anh):
        m = f'{ra}.mau{i}.png'
        run('ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', mau, '-frames:v', '1', '-vf', 'scale=360:640', m)
        tmp.append((m, f, t))
    args, fc, cot = [], [], 3
    # ffmpeg 9 của Homebrew (09/11/2026) không có drawtext (thiếu libfreetype) → bỏ nhãn giây, in thứ tự ra màn hình
    co_chu = ' drawtext ' in subprocess.run(['ffmpeg', '-hide_banner', '-filters'], capture_output=True, text=True).stdout
    for i, (m, f, t) in enumerate(tmp):
        args += ['-i', m, '-i', f]
        nhan = f",drawtext=text='{t:g}s':x=12:y=12:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6" if co_chu else ''
        fc.append(f'[{2 * i}:v]scale=360:640,setsar=1[a{i}];[{2 * i + 1}:v]scale=360:640,setsar=1{nhan}[b{i}];[a{i}][b{i}]hstack[p{i}]')
    if not co_chu:
        print('ffmpeg không có drawtext — cặp xếp trái → phải, trên → dưới theo giây: ' + ' · '.join(f'{t:g}s' for _, _, t in tmp))
    n = len(tmp)
    lay = '|'.join(f'{(i % cot) * 740}_{(i // cot) * 660}' for i in range(n))
    fc.append(''.join(f'[p{i}]' for i in range(n)) + (f'xstack=inputs={n}:layout={lay}:fill=0x131628' if n > 1 else 'null'))
    run('ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', ';'.join(fc), '-frames:v', '1', ra)
    for m, _, _ in tmp:
        os.remove(m)
    print(f'{ra} · {n} cặp (trái: mẫu · phải: bản mới)')


if __name__ == '__main__':
    a = sys.argv[1:]
    hop = lambda s: [int(v) for v in s.split(',')]
    if a[:1] == ['xem']:
        xem(a[1], a[2], a[a.index('--lang') + 1] if '--lang' in a else 'en')
    elif a[:1] == ['phong']:
        phong(a[1], float(a[2]), hop(a[3]), a[4])
    elif a[:1] == ['dai']:
        dai(a[1], hop(a[2]))
    elif a[:1] == ['so-sanh']:
        so_sanh(a[1], a[2], a[3])
    else:
        sys.exit(__doc__ or open(__file__, encoding='utf-8').read().split('import json')[0])

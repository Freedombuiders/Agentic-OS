# Cắt clip từ video mẫu và xoá dấu của kênh gốc (logo, dấu chìm, phụ đề in sẵn) theo build/cau-hinh.json.
#   vào: nguon/mau.mp4 · cau-hinh.json mục "cat", "xoa_suot", "xoa_luc_hien"
#   ra : assets/video/clip.mp4 (rộng 1080, 30 fps, không tiếng) · assets/video/clip.json (thời lượng, khổ) · assets/audio/goc.wav
# Chạy: python3 -I build/lam-clip.py
import json
import os
import subprocess

P = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = json.load(open(f'{P}/build/cau-hinh.json', encoding='utf-8'))
MAU = f'{P}/nguon/mau.mp4'


def probe(f):
    o = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', f],
                       capture_output=True, text=True, check=True).stdout
    d = json.loads(o)
    v = next(s for s in d['streams'] if s['codec_type'] == 'video')
    return v['width'], v['height'], float(d['format']['duration']), any(s['codec_type'] == 'audio' for s in d['streams'])


W, H, _, co_tieng = probe(MAU)
cw, ch, cx, cy = C.get('cat') or [W, H, 0, 0]


def xoa(b):
    # vùng xoá ghi theo toạ độ khung mẫu gốc (đo thẳng trên khung, do-mau.py) → đổi sang toạ độ trong vùng cắt;
    # delogo cần chừa 1 px quanh vùng xoá
    x, y, w, h = b
    x, y = max(1, x - cx), max(1, y - cy)
    return f'delogo=x={x}:y={y}:w={min(w, cw - 1 - x)}:h={min(h, ch - 1 - y)}'


vf = [f'crop={cw}:{ch}:{cx}:{cy}'] + [xoa(b) for b in C.get('xoa_suot', [])]
xl = C.get('xoa_luc_hien') or {}
if xl.get('o'):
    # phụ đề in sẵn chỉ xoá lúc nó hiện: xoá cả lúc không có chữ để lại vệt (khung 8,6 s video Elon)
    on = '+'.join(f'between(t,{a},{b})' for a, b in xl['on'])
    vf += [xoa(b) + f":enable='{on}'" for b in xl['o']]
# xoa_theo_canh: dấu chỉ hiện ở một số cảnh (vd bảng tên chương trình trên phông phòng thu khi quay cận): [{"o": [[x,y,w,h],…], "on": [[từ giây, tới giây],…]}, …]
for nhom in C.get('xoa_theo_canh', []):
    on = '+'.join(f'between(t,{a},{b})' for a, b in nhom['on'])
    vf += [xoa(b) + f":enable='{on}'" for b in nhom['o']]
vf += ['scale=1080:-2:flags=lanczos', 'fps=30', 'format=yuv420p']

os.makedirs(f'{P}/assets/video', exist_ok=True)
os.makedirs(f'{P}/assets/audio', exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', MAU, '-an', '-vf', ','.join(vf), '-c:v', 'libx264', '-crf', '14', '-preset', 'slow',
                '-movflags', '+faststart', f'{P}/assets/video/clip.mp4'], check=True)
if co_tieng:
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', MAU, '-vn', '-ar', '48000', '-ac', '2', f'{P}/assets/audio/goc.wav'], check=True)
w, h, dur, _ = probe(f'{P}/assets/video/clip.mp4')
# mau_w / mau_h: khổ khung mẫu gốc — build.mjs cần để đổi toạ độ mẫu sang khung 1080 khi "cat" để trống
json.dump({'dur': round(dur, 3), 'w': w, 'h': h, 'mau_w': W, 'mau_h': H, 'tieng_goc': co_tieng}, open(f'{P}/assets/video/clip.json', 'w'))
print(f'clip {w} × {h} · {dur:.2f} s · tiếng gốc: {"có" if co_tieng else "không"} · xoá {len(C.get("xoa_suot", []))} vùng suốt + {len(xl.get("o", []))} vùng lúc hiện')

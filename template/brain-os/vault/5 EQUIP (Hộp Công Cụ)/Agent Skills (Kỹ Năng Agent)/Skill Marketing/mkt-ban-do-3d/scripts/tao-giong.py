#!/usr/bin/env python3
"""Tạo giọng LucyLab cho project bản đồ (Windows + Mac) bằng lucylab-tts.py của reel-motion-video — gói 3 lỗi đã gặp 11/11/2026:
  1. lucylab-tts.py đọc khoá ở ~/Developer/GitHub/tony-brain/.env (đường Mac) → script này tìm .env của vault ở cả hai nơi,
     nạp LUCYLAB_* vào biến môi trường (không in, không chép ra tệp khác).
  2. Windows in chữ Việt ra console bằng cp1252 → lỗi UnicodeEncodeError NGAY SAU khi đã tạo export (mất mã export).
     → chạy con bằng `python -X utf8`.
  3. Mạng chập chờn (getaddrinfo failed): lỗi trước khi tạo export thì thử lại; mất mã export thì hỏi lại server
     (gửi lại cùng lời → server trả "export in progress" kèm existingExportId, không tốn lượt) rồi tải bằng --export-id.

Dùng:
  python -X utf8 -I tao-giong.py <project>                 # loi-thoai.txt → giong/voice.wav + voice.srt
  python -X utf8 -I tao-giong.py <project> --cau 30 <tệp>  # làm lại riêng câu 30 rồi ghép vào giọng cũ, dời mốc phía sau
"""
import argparse, json, os, re, shutil, subprocess, sys, time
from pathlib import Path

HOME = Path.home()
VAULT = next((p for p in [HOME / 'Developer/GitHub/tony-brain', HOME / 'Documents/GitHub/tony-brain'] if (p / '.env').exists()), None)
if not VAULT:
    sys.exit('Không thấy .env của vault tony-brain.')
TTS = VAULT / '.claude/skills/reel-motion-video/scripts/lucylab-tts.py'
for line in (VAULT / '.env').read_text(encoding='utf-8').splitlines():
    if line.startswith('LUCYLAB_') and '=' in line:
        k, v = line.split('=', 1)
        os.environ.setdefault(k.strip(), v.strip().strip('\'"'))
os.environ['PYTHONIOENCODING'] = 'utf-8'


def rpc(method, inp):
    import urllib.request, urllib.error
    body = json.dumps({'method': method, 'input': inp}, ensure_ascii=False).encode()
    req = urllib.request.Request('https://api.lucylab.io/json-rpc', data=body, headers={
        'Authorization': 'Bearer ' + os.environ['LUCYLAB_API_KEY'], 'Content-Type': 'application/json', 'User-Agent': 'ban-do-3d'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b'{}')


def tao(loi: Path, ra: Path):
    """Gửi lời → mã export (thử lại khi lỗi mạng; nếu đã có export chạy dở thì lấy mã của nó)."""
    text = re.sub(r'\n\s*\n+', '\n\n', loi.read_text(encoding='utf-8').strip())
    so = sorted(set(re.findall(r'\S*\d\S*', text)))
    if so:
        print('⚠ còn chữ số trong lời đọc (máy có thể đọc sai):', ', '.join(so[:12]))
    for i in range(8):
        try:
            r = rpc('ttsLongText', {'text': text, 'userVoiceId': os.environ['LUCYLAB_VOICE_ID'], 'speed': 1.12})
        except Exception as e:
            print(f'… lỗi mạng ({e}) — thử lại sau {5 + 5 * i} giây', flush=True)
            time.sleep(5 + 5 * i)
            continue
        if 'result' in r:
            eid = r['result']['projectExportId']
            print(f"export {eid} · {r['result'].get('characterCount')} ký tự", flush=True)
            return eid
        err = r.get('error', {})
        if 'in progress' in err.get('message', ''):
            eid = err.get('data', {}).get('existingExportId')
            print('đang có export chạy dở → dùng', eid, '(nếu đó là export của video khác, chờ nó xong rồi chạy lại)', flush=True)
            return eid
        sys.exit(f'LucyLab lỗi: {err.get("message") or r}')
    sys.exit('Mạng lỗi quá nhiều lần.')


def tai(eid, ra: Path):
    ra.mkdir(parents=True, exist_ok=True)
    for i in range(5):
        p = subprocess.run([sys.executable, '-X', 'utf8', '-I', str(TTS), '--export-id', eid, '--ra', str(ra)])
        if p.returncode == 0:
            return
        time.sleep(10)
    sys.exit(f'Không tải được export {eid} — chạy lại: lucylab-tts.py --export-id {eid} --ra {ra}')


def sec(x):
    h, m, s = x.split(':')
    return int(h) * 3600 + int(m) * 60 + float(s.replace(',', '.'))


def fmt(t):
    return f'{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{t % 60:06.3f}'.replace('.', ',')


ap = argparse.ArgumentParser()
ap.add_argument('project')
ap.add_argument('--cau', type=int, help='làm lại riêng câu số N (đánh số từ 1)')
ap.add_argument('loi_cau', nargs='?', help='tệp lời đọc của câu đó (một đoạn)')
a = ap.parse_args()
P = Path(a.project)

if not a.cau:
    eid = tao(P / 'loi-thoai.txt', P / 'giong')
    tai(eid, P / 'giong')
    (P / 'giong/export-id.txt').write_text(eid)
    sys.exit(0)

# --- làm lại một câu, ghép vào giọng cũ
G = P / 'giong'
cu = P / f'giong-truoc-cau{a.cau}'
if cu.exists():
    shutil.rmtree(cu)
shutil.copytree(G, cu)
tmp = P / f'giong-cau{a.cau}'
eid = tao(Path(a.loi_cau), tmp)
tai(eid, tmp)
B = []
for b in re.split(r'\n\s*\n', (cu / 'voice.srt').read_text(encoding='utf-8').strip()):
    L = b.splitlines()
    x, y = [sec(s.strip()) for s in L[1].split('-->')]
    B.append([int(L[0]), x, y, L[2:]])
i = a.cau - 1
s0, e0 = B[i][1], B[i][2]
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(tmp / 'voice.wav')], capture_output=True, text=True).stdout)
sr = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', str(cu / 'voice.wav')], capture_output=True, text=True).stdout.strip()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(cu / 'voice.wav'), '-i', str(tmp / 'voice.wav'), '-filter_complex',
                f'[0]atrim=0:{s0},asetpts=N/SR/TB[a];[1]aresample={sr},asetpts=N/SR/TB[b];[0]atrim=start={e0},asetpts=N/SR/TB[c];[a][b][c]concat=n=3:v=0:a=1',
                str(G / 'voice.wav')], check=True)
d = dur - (e0 - s0)
moi = (tmp / 'voice.srt').read_text(encoding='utf-8').strip().splitlines()[2:]
out = []
for n, x, y, t in B:
    if n == a.cau:
        y, t = s0 + dur, moi
    elif n > a.cau:
        x, y = x + d, y + d
    out.append(f'{n}\n{fmt(x)} --> {fmt(y)}\n' + '\n'.join(t))
(G / 'voice.srt').write_text('\n\n'.join(out) + '\n', encoding='utf-8')
print(f'ghép câu {a.cau}: dài {dur:.2f} s (cũ {e0 - s0:.2f} s) → mọi mốc sau giây {s0:.2f} dời {d:+.3f} s.')
print(f'Việc tiếp: sửa câu {a.cau} trong loi-hien.txt + loi-thoai.txt · dời khung máy quay ghi bằng SỐ GIÂY sau {s0:.2f} thêm {d:+.3f}'
      f' (mốc "bN"/"eN" tự dời) · lam-timeline.py · xoá khung từ f{int(s0 * 30):05d}.jpg trở đi · render.sh')

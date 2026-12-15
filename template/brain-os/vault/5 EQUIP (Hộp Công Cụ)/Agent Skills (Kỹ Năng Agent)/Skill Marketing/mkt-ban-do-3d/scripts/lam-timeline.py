#!/usr/bin/env python3
"""kich-ban.json + giong/voice.srt + loi-hien.txt  →  timeline.json (khuôn ban-do.html đọc).

Dùng:  python -X utf8 -I lam-timeline.py <thư mục project>
       python -X utf8 -I lam-timeline.py <project> --khong-giong 60   # chưa có giọng: thử nhịp 60 giây, bỏ phụ đề

Mốc thời gian trong kich-ban.json viết được:
  số giây (12.5) · "b7" = lúc câu 7 bắt đầu đọc · "e7" = lúc câu 7 đọc xong · "b7+1.5" / "e7-0.3" · "het" = cuối video.
Câu đánh số từ 1, theo thứ tự đoạn trong loi-hien.txt (= khối SRT).

kich-ban.json:
{
  "het": "e37+0.7",                                  # giây kết thúc phần chính (trước đoạn kết 3 giây)
  "the_so":  {"5": ["116 / 120 km", "Chạy trên cầu cạn"]},      # thẻ số bên phải, hiện suốt câu đó
  "the_ten": {"7": [1, "Cổ Loa", "GA SỐ 1 · HÀ NỘI"]},          # thẻ giữa trên, 3,2 giây từ đầu câu
  "hien":    {"truong-1": ["b12", "het"]},           # nhãn / vòng bán kính (theo id) chỉ hiện trong khoảng này
  "ve":      {"duong-truong": ["b12", "b12+1.8"]},   # đường đi (theo id) vẽ dần trong khoảng này
  "may_quay": [                                      # khung máy quay, nội suy mượt (PCHIP)
    [0,      {"c": [105.9, 21.0], "z": 9.4, "p": 38, "b": -4}],          # c = [kinh độ, vĩ độ]; b = góc tuyệt đối
    ["b5",   {"km": 0.85, "tr": 0.45, "z": 16.2, "p": 64, "off": -40}]   # km = tâm theo tuyến chính; tr = mũi tàu (km);
  ]                                                                        # off = lệch so với hướng tàu
}
"""
import argparse, json, re, sys
from pathlib import Path


def sec(x):
    h, m, s = x.split(':')
    return int(h) * 3600 + int(m) * 60 + float(s.replace(',', '.'))


ap = argparse.ArgumentParser()
ap.add_argument('project')
ap.add_argument('--khong-giong', type=float, help='chưa có giọng: độ dài giả (giây), chia đều các câu')
a = ap.parse_args()
P = Path(a.project)
K = json.loads((P / 'kich-ban.json').read_text(encoding='utf-8'))
H = [x.strip() for x in re.split(r'\n\s*\n', (P / 'loi-hien.txt').read_text(encoding='utf-8').strip())] if (P / 'loi-hien.txt').exists() else []

if a.khong_giong:
    n = max(1, len(H))
    step = a.khong_giong / n
    B = [(i * step, (i + 1) * step - 0.3) for i in range(n)]
else:
    B = []
    for b in re.split(r'\n\s*\n', (P / 'giong/voice.srt').read_text(encoding='utf-8').strip()):
        L = b.splitlines()
        x, y = [s.strip() for s in L[1].split('-->')]
        B.append((sec(x), sec(y)))
    if H and len(H) != len(B):
        sys.exit(f'loi-hien.txt có {len(H)} đoạn nhưng voice.srt có {len(B)} khối — phải bằng nhau')

END = None


def T(x):
    if isinstance(x, (int, float)):
        return float(x)
    m = re.fullmatch(r'\s*(het|[be]\d+)\s*([+-]\s*[\d.]+)?\s*', str(x))
    if not m:
        sys.exit(f'mốc thời gian lạ: {x!r}')
    k, d = m.group(1), float((m.group(2) or '0').replace(' ', ''))
    if k == 'het':
        if END is None:
            sys.exit('"het" dùng trước khi biết END')
        return END + d
    i = int(k[1:]) - 1
    if not 0 <= i < len(B):
        sys.exit(f'{x!r}: không có câu {i + 1} (có {len(B)} câu)')
    return B[i][0 if k[0] == 'b' else 1] + d


END = round(T(K.get('het', f'e{len(B)}+0.7')), 3)
subs = []
for i, ((s, e), t) in enumerate(zip(B, H)):
    nxt = B[i + 1][0] if i + 1 < len(B) else END
    subs.append({'s': round(s, 3), 'e': round(min(nxt, e + 0.6), 3), 'text': t})
if a.khong_giong:
    subs = []
facts = [{'s': B[int(k) - 1][0], 'e': (subs[int(k) - 1]['e'] if subs else B[int(k) - 1][1]), 'big': v[0], 'small': v[1]} for k, v in K.get('the_so', {}).items()]
titles = [{'s': B[int(k) - 1][0], 'e': B[int(k) - 1][0] + 3.2, 'n': v[0], 'ten': v[1], 'nhan': v[2] if len(v) > 2 else ''} for k, v in K.get('the_ten', {}).items()]
hien = {k: [round(T(v[0]), 3), round(T(v[1]), 3) if len(v) > 1 else 1e9] for k, v in K.get('hien', {}).items()}
ve = {k: [round(T(v[0]), 3), round(T(v[1]), 3)] for k, v in K.get('ve', {}).items()}
kf = []
for t, f in K['may_quay']:
    kf.append({'t': round(T(t), 3), **f})
kf.sort(key=lambda k: k['t'])
for x, y in zip(kf, kf[1:]):
    if y['t'] - x['t'] < 0.001:
        sys.exit(f"hai khung máy quay trùng giây {x['t']}")
for k in kf:
    if 'c' not in k and 'km' not in k and 'tr' not in k:
        sys.exit(f"khung {k['t']}: thiếu c / km / tr")
    if 'z' not in k or 'p' not in k:
        sys.exit(f"khung {k['t']}: thiếu z (zoom) hoặc p (pitch)")
out = {'end': END, 'kf': kf, 'subs': subs, 'facts': facts, 'titles': titles, 'hien': hien, 've': ve}
(P / 'timeline.json').write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding='utf-8')
print(f'timeline.json · {END:.2f} giây · {round(END * 30)} khung · {len(kf)} khung máy quay · {len(subs)} phụ đề · {len(facts)} thẻ số · {len(titles)} thẻ tên')

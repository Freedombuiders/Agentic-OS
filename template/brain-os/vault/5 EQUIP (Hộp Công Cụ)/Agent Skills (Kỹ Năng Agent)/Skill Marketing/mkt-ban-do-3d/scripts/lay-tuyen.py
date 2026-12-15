#!/usr/bin/env python3
"""Lấy một tuyến hạ tầng (đường sắt, metro, cao tốc, đường) từ OpenStreetMap → khối "tuyen" cho canh.json.

Dùng:
  python -X utf8 -I lay-tuyen.py --relation 20449690 --ten "Hà Nội – Hạ Long" --km-that 120.2 --tau --cau \
      --ga "Ga Cổ Loa|Hà Nội|21.0962,105.87886" --ga "Ga Hạ Long Xanh|Quảng Ninh|20.9581,106.9545" --ra tuyen.json
  python -X utf8 -I lay-tuyen.py --tim "Đường sắt tốc độ cao Hà Nội Quảng Ninh"     # chỉ in các relation tìm được để chọn
  python -X utf8 -I lay-tuyen.py --ways 123,456,789 ...                              # khi tuyến chưa có relation

Ra: {"tuyen":[{ten, line:[[lon,lat]…], ga:[{ten,phu,lon,lat}], km_that, toc_do:[[km,"120 km/h"]…], tau, cau}]}
In ra: chiều dài, số đoạn way, chỗ hở giữa các đoạn (> 50 m là nghi thiếu đoạn), khoảng cách mỗi ga tới tuyến.
OSM chưa có tuyến → vẽ tay bằng --diem "lat,lon;lat,lon;…" (ghi rõ "hướng tuyến minh hoạ" trên hình).
"""
import argparse, json, math, sys, time, urllib.parse, urllib.request

UA = {'User-Agent': 'ban-do-3d/1.0 (map video tool)'}
OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']


def overpass(q):
    for i in range(6):
        url = OVERPASS[i % len(OVERPASS)]
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers=UA)
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except Exception as e:
            print(f'… Overpass lỗi ({url.split("/")[2]}): {e} — thử lại', file=sys.stderr)
            time.sleep(5 + 5 * i)
    sys.exit('Overpass không trả lời.')


def dist(a, b):
    kx = 111320 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110574)


def chain(ways, ga=(), noi=60):
    """Chọn chuỗi way liền nhau (đầu nối đầu ≤ noi mét) khớp tuyến nhất — bỏ đoạn song song / nhánh phụ của relation.
    Có ≥ 2 ga: chuỗi phải đi từ gần ga đầu tới gần ga cuối; chấm = tổng khoảng cách các ga tới chuỗi + 50 m mỗi km dài thêm.
    Không có ga: lấy chuỗi dài nhất."""
    meta = [w for w in ways if w.get('geometry')]
    segs = [[(p['lon'], p['lat']) for p in w['geometry']] for w in meta]
    if not segs:
        sys.exit('Không có hình học way.')
    ln = [sum(dist(p, q) for p, q in zip(s, s[1:])) for s in segs]
    cand = []
    sys.setrecursionlimit(10000)

    def dfs(path, tail, total):
        cand.append((total, list(path)))
        if len(cand) > 200000:
            return
        used = {j for j, _ in path}
        for j in range(len(segs)):
            if j in used:
                continue
            for rev in (False, True):
                if dist(tail, segs[j][-1] if rev else segs[j][0]) <= noi:
                    path.append((j, rev))
                    dfs(path, segs[j][0] if rev else segs[j][-1], total + ln[j])
                    path.pop()

    for i in range(len(segs)):
        for rev in (False, True):
            dfs([(i, rev)], segs[i][0] if rev else segs[i][-1], ln[i])

    def pts(path):
        return [p for j, rev in path for p in (segs[j][::-1] if rev else segs[j])]

    if len(ga) >= 2:
        def score(c):
            P = pts(c[1])[::4] + [pts(c[1])[-1]]
            if dist(P[0], ga[0]) > 3000 or dist(P[-1], ga[-1]) > 3000:
                return 1e18
            return sum(min(dist(p, g) for p in P) for g in ga) + c[0] / 1000 * 50
        best = min(cand, key=score)
        if score(best) >= 1e18:
            print('⚠ không chuỗi nào đi từ ga đầu tới ga cuối — lấy chuỗi dài nhất', file=sys.stderr)
            best = max(cand)
    else:
        best = max(cand)
    line, order = [], []
    for j, rev in best[1]:
        s = segs[j][::-1] if rev else segs[j]
        line = line + (s[1:] if line and dist(line[-1], s[0]) < 1 else s)
        order.append((meta[j], s))
    bo = [meta[j]['id'] for j in range(len(segs)) if j not in {k for k, _ in best[1]}]
    print(f'chọn {len(best[1])}/{len(segs)} way: {[meta[j]["id"] for j, _ in best[1]]}' + (f' · bỏ {bo}' if bo else ''), file=sys.stderr)
    return line, order, []


ap = argparse.ArgumentParser()
g = ap.add_mutually_exclusive_group(required=True)
g.add_argument('--relation', type=int)
g.add_argument('--ways')
g.add_argument('--tim', help='tìm relation theo tên (railway / route / highway) ở Việt Nam')
g.add_argument('--diem', help='vẽ tay: "lat,lon;lat,lon;…"')
ap.add_argument('--ten', default='')
ap.add_argument('--km-that', type=float, help='chiều dài chính thức (km) — HUD đếm theo số này')
ap.add_argument('--ga', action='append', default=[], help='"Tên|Phụ|lat,lon" (lặp lại)')
ap.add_argument('--tau', action='store_true', help='vẽ đoàn tàu 3D chạy trên tuyến')
ap.add_argument('--cau', action='store_true', help='vẽ cầu cạn có trụ')
ap.add_argument('--ra', help='ghi JSON ra tệp (mặc định in ra)')
a = ap.parse_args()

if a.tim:
    q = f'[out:json][timeout:120];area["ISO3166-1"="VN"]->.vn;relation(area.vn)["name"~"{a.tim}",i];out tags;'
    for r in overpass(q)['elements']:
        t = r.get('tags', {})
        print(r['id'], '·', t.get('type'), t.get('route') or t.get('railway') or t.get('highway') or '', '·', t.get('name'))
    sys.exit(0)

if a.diem:
    line = [(float(x.split(',')[1]), float(x.split(',')[0])) for x in a.diem.split(';')]
    order, gaps = [], []
else:
    if a.relation:
        q = f'[out:json][timeout:180];relation({a.relation});way(r);out geom tags;'
    else:
        q = f'[out:json][timeout:180];way(id:{a.ways});out geom tags;'
    ways = [e for e in overpass(q)['elements'] if e['type'] == 'way']
    gll = [(float(x.split('|')[2].split(',')[1]), float(x.split('|')[2].split(',')[0])) for x in a.ga]
    line, order, gaps = chain(ways, gll)

cum = [0.0]
for p, q in zip(line, line[1:]):
    cum.append(cum[-1] + dist(p, q))
L = cum[-1] / 1000
scale = (a.km_that / L) if a.km_that else 1
# tốc độ tối đa theo từng đoạn way
toc = []
k = 0.0
for w, s in order:
    v = w.get('tags', {}).get('maxspeed')
    seg = sum(dist(p, q) for p, q in zip(s, s[1:])) / 1000
    if v and (not toc or toc[-1][1] != f'{v} km/h'):
        toc.append([round(k * scale, 2), f'{v} km/h'])
    k += seg
ga = []
for x in a.ga:
    ten, phu, ll = (x.split('|') + ['', ''])[:3]
    lat, lon = [float(v) for v in ll.split(',')]
    i = min(range(len(line)), key=lambda j: dist(line[j], (lon, lat)))
    ga.append({'ten': ten, 'phu': phu, 'lon': lon, 'lat': lat, 'km': round(cum[i] / 1000 * scale, 2)})
    print(f'ga {ten}: km {cum[i] / 1000 * scale:.2f} · cách tuyến {dist(line[i], (lon, lat)):.0f} m', file=sys.stderr)
out = {'tuyen': [{'ten': a.ten, 'line': [[round(x, 6), round(y, 6)] for x, y in line], 'ga': ga,
                  **({'km_that': a.km_that} if a.km_that else {}), **({'toc_do': toc} if toc else {}),
                  'tau': a.tau, 'cau': a.cau}]}
print(f'tuyến {a.ten}: {L:.1f} km theo OSM · {len(order)} way · {len(line)} điểm · chỗ hở > 50 m: {gaps or "không"}', file=sys.stderr)
s = json.dumps(out, ensure_ascii=False)
if a.ra:
    open(a.ra, 'w', encoding='utf-8').write(s)
    print('ghi', a.ra, file=sys.stderr)
else:
    print(s)

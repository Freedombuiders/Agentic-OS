#!/usr/bin/env python3
"""Một dự án bất động sản → ranh giới (OSM) + tiện ích quanh dự án + đường lái xe tới tiện ích → khối JSON cho canh.json.

Dùng:
  python -X utf8 -I lay-du-an.py --tim "Vinhomes Ocean Park" --ten "Vinhomes Ocean Park" --phu "Gia Lâm, Hà Nội" --ra du-an.json
  python -X utf8 -I lay-du-an.py --osm way/123456 ...           # khi đã biết id OSM của ranh giới
  python -X utf8 -I lay-du-an.py --tam 21.00,105.94 --ban-kinh 0.6 ...   # OSM chưa có ranh giới: vẽ hình tròn quanh tâm, ghi rõ "ranh giới minh hoạ"
Tuỳ chọn:
  --tien-ich 5        bán kính tìm tiện ích (km), mặc định 5
  --vong 1,3,5        vòng bán kính quanh dự án (km)
  --duong 5           lấy đường lái xe (OSRM) tới 5 tiện ích gần nhất, mỗi loại một cái
  --loai truong,benh-vien,tttm,cho,ga,cong-vien,dai-hoc   loại tiện ích muốn lấy

Ra: {"vung":[…], "diem":[…], "duong":[…], "vong":[…]} — id cố định để kich-ban.json gọi ("hien", "ve"):
  vùng "du-an" · vòng "vong" · điểm "<loại>-<số>" (vd "truong-1") · đường "duong-<loại>-<số>"
In ra bảng tiện ích (tên · loại · km đường chim bay · phút lái xe) để chọn cái đưa vào kịch bản.
Số phút lái xe là ước tính của OSRM (không tính kẹt xe) — trên hình ghi "≈ N phút lái xe".
"""
import argparse, json, math, sys, time, urllib.parse, urllib.request

UA = {'User-Agent': 'ban-do-3d/1.0 (map video tool)'}
OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
LOAI = {
    'truong': ('Trường học', '["amenity"="school"]'),
    'dai-hoc': ('Đại học', '["amenity"="university"]'),
    'benh-vien': ('Bệnh viện', '["amenity"="hospital"]'),
    'tttm': ('TTTM / siêu thị', '["shop"~"mall|supermarket|department_store"]'),
    'cho': ('Chợ', '["amenity"="marketplace"]'),
    'ga': ('Ga / metro', '["railway"~"station|halt"]'),
    'cong-vien': ('Công viên', '["leisure"="park"]'),
}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def overpass(q):
    for i in range(6):
        url = OVERPASS[i % len(OVERPASS)]
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers=UA)
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except Exception as e:
            print(f'… Overpass lỗi: {e} — thử lại', file=sys.stderr)
            time.sleep(5 + 5 * i)
    sys.exit('Overpass không trả lời.')


def dist(a, b):
    kx = 111320 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * kx, (a[1] - b[1]) * 110574)


def ring_of(geo):
    if geo['type'] == 'Polygon':
        return geo['coordinates'][0]
    if geo['type'] == 'MultiPolygon':
        return max((p[0] for p in geo['coordinates']), key=len)
    return None


ap = argparse.ArgumentParser()
g = ap.add_mutually_exclusive_group(required=True)
g.add_argument('--tim')
g.add_argument('--osm')
g.add_argument('--tam')
ap.add_argument('--ban-kinh', type=float, default=0.5)
ap.add_argument('--ten', required=True)
ap.add_argument('--phu', default='')
ap.add_argument('--tien-ich', type=float, default=5)
ap.add_argument('--vong', default='1,3,5')
ap.add_argument('--duong', type=int, default=5)
ap.add_argument('--loai', default='truong,benh-vien,tttm,cho,ga,cong-vien,dai-hoc')
ap.add_argument('--chon', help='id tiện ích lấy đường lái xe, vd "tttm-3,benh-vien-2,dai-hoc-1" (mặc định: gần nhất mỗi loại)')
ap.add_argument('--moc', action='append', default=[], help='mốc xa "Tên|Phụ|lat,lon" (vd Hồ Gươm) — luôn lấy đường lái xe')
ap.add_argument('--ra')
a = ap.parse_args()

vien, nguon = None, ''
if a.tim:
    r = get('https://nominatim.openstreetmap.org/search?' + urllib.parse.urlencode(
        {'q': a.tim, 'format': 'json', 'polygon_geojson': 1, 'countrycodes': 'vn', 'limit': 5}))
    for x in r:
        print(f"  Nominatim: {x['osm_type']}/{x['osm_id']} · {x.get('type')} · {x['display_name'][:90]}", file=sys.stderr)
    hit = next((x for x in r if x.get('geojson', {}).get('type') in ('Polygon', 'MultiPolygon')), None)
    if hit:
        vien, nguon = ring_of(hit['geojson']), f"{hit['osm_type']}/{hit['osm_id']}"
    elif r:
        a.tam = f"{r[0]['lat']},{r[0]['lon']}"
        print('⚠ OSM không có ranh giới cho tên này → vẽ hình tròn quanh điểm tìm được (minh hoạ)', file=sys.stderr)
    else:
        sys.exit('Không tìm thấy — thử tên khác, hoặc --tam lat,lon')
elif a.osm:
    t, i = a.osm.split('/')
    q = f'[out:json][timeout:120];{t}({i});out geom;'
    e = overpass(q)['elements'][0]
    if t == 'way':
        vien = [[p['lon'], p['lat']] for p in e['geometry']]
    else:
        outer = [m for m in e['members'] if m.get('role') == 'outer' and m.get('geometry')]
        vien = [[p['lon'], p['lat']] for m in outer for p in m['geometry']]
    nguon = a.osm
if vien is None:
    lat, lon = [float(v) for v in a.tam.split(',')]
    kx = 111320 * math.cos(math.radians(lat))
    vien = [[lon + math.cos(k / 48 * 2 * math.pi) * a.ban_kinh * 1000 / kx, lat + math.sin(k / 48 * 2 * math.pi) * a.ban_kinh * 1000 / 110574] for k in range(49)]
    nguon = 'minh hoạ (hình tròn)'
if vien[0] != vien[-1]:
    vien.append(vien[0])
tam = [sum(p[0] for p in vien[:-1]) / (len(vien) - 1), sum(p[1] for p in vien[:-1]) / (len(vien) - 1)]
# diện tích (m²) theo công thức shoelace trên mặt phẳng địa phương
kx = 111320 * math.cos(math.radians(tam[1]))
xy = [((p[0] - tam[0]) * kx, (p[1] - tam[1]) * 110574) for p in vien]
area = abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(xy, xy[1:]))) / 2
print(f'ranh giới {a.ten}: {nguon} · {len(vien)} điểm · ≈ {area / 1e4:.1f} ha (đo trên OSM, chưa phải số chính thức)', file=sys.stderr)

# tiện ích — MỘT truy vấn Overpass cho mọi loại (gửi 7 truy vấn riêng dễ bị 502 / quá giờ), phân loại trên máy
import re as _re
def _khop(sel, tags):
    for k, op, v in _re.findall(r'\["([^"]+)"(=|~)"([^"]+)"\]', sel):
        t = tags.get(k)
        if t is None or (op == '=' and t != v) or (op == '~' and not _re.search(v, t)):
            return False
    return True
diem, chon = [], []
r_m = int(a.tien_ich * 1000)
loais = a.loai.split(',')
q = '[out:json][timeout:170];(' + ''.join(f'nwr{LOAI[lo][1]}["name"](around:{r_m},{tam[1]},{tam[0]});' for lo in loais) + ');out center tags;'
els = overpass(q)['elements']
for lo in loais:
    nhan, sel = LOAI[lo]
    seen, items = set(), []
    for e in els:
        if not _khop(sel, e.get('tags', {})):
            continue
        c = (e.get('lon'), e.get('lat')) if e['type'] == 'node' else (e['center']['lon'], e['center']['lat'])
        n = e['tags'].get('name:vi') or e['tags']['name']
        if n in seen:
            continue
        seen.add(n)
        items.append((dist(c, tam), n, c))
    items.sort()
    for j, (d, n, c) in enumerate(items[:4]):
        diem.append({'id': f'{lo}-{j + 1}', 'ten': n, 'phu': f'{nhan} · {d / 1000:.1f} km', 'lon': round(c[0], 6), 'lat': round(c[1], 6), 'loai': lo, 'km': round(d / 1000, 2)})
    if items:
        chon.append(diem[-min(4, len(items))])

# mốc xa (trung tâm, sân bay…)
for j, m in enumerate(a.moc):
    ten, phu, ll = (m.split('|') + ['', ''])[:3]
    lat, lon = [float(v) for v in ll.split(',')]
    diem.append({'id': f'moc-{j + 1}', 'ten': ten, 'phu': phu, 'lon': lon, 'lat': lat, 'loai': 'moc', 'km': round(dist((lon, lat), tam) / 1000, 2)})
LOAI['moc'] = ('Mốc', '')
# đường lái xe (OSRM, miễn phí, không cần khoá)
if a.chon:
    ids = a.chon.split(',')
    chon = [p for p in diem if p['id'] in ids]
else:
    chon = sorted(chon, key=lambda x: x['km'])[:a.duong]
chon += [p for p in diem if p['loai'] == 'moc' and p not in chon]
duong = []
for p in chon:
    try:
        u = f"https://router.project-osrm.org/route/v1/driving/{tam[0]},{tam[1]};{p['lon']},{p['lat']}?overview=full&geometries=geojson"
        rt = get(u)['routes'][0]
        phut = round(rt['duration'] / 60)
        p['phut'] = phut
        p['phu'] = f"{p['phu'] or LOAI[p['loai']][0]} · ≈ {phut} phút lái xe" if p['loai'] == 'moc' else f"{LOAI[p['loai']][0]} · ≈ {phut} phút lái xe"
        duong.append({'id': 'duong-' + p['id'], 'line': [[round(x, 6), round(y, 6)] for x, y in rt['geometry']['coordinates']], 'km': round(rt['distance'] / 1000, 1), 'phut': phut})
        time.sleep(1)
    except Exception as e:
        print(f"⚠ OSRM lỗi cho {p['ten']}: {e}", file=sys.stderr)

print('\nTiện ích (id · tên · loại · km chim bay · phút lái xe):', file=sys.stderr)
for p in diem:
    print(f"  {p['id']:<12} {p['ten'][:44]:<44} {p['km']:>5} km  {str(p.get('phut', '')) + ' ph' if p.get('phut') else ''}", file=sys.stderr)
out = {'vung': [{'id': 'du-an', 'ten': a.ten, 'phu': a.phu, 'vien': [[round(x, 6), round(y, 6)] for x, y in vien], 'ha_osm': round(area / 1e4, 1), 'nguon': nguon}],
       'diem': diem, 'duong': duong,
       'vong': [{'id': 'vong', 'tam': [round(tam[0], 6), round(tam[1], 6)], 'km': [float(x) for x in a.vong.split(',')]}] if a.vong else []}
s = json.dumps(out, ensure_ascii=False)
if a.ra:
    open(a.ra, 'w', encoding='utf-8').write(s)
    print('ghi', a.ra, file=sys.stderr)
else:
    print(s)

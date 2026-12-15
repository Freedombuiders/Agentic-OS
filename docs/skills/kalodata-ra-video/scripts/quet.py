"""Gộp các file bảng xếp hạng video của Kalodata, bỏ trùng, tính GPM, xếp theo ROAS.

python -I quet.py rank-*.json [--ra tong-hop.json] [--roas 2.5] [--min-dt 40] [--top 30]

Đầu vào: kết quả `kalo video rank ... --json` (mỗi file là một danh sách video).
Đầu ra: tong-hop.json (đủ cột, thêm `gpm` và `_src`) và bảng in ra màn hình:
video thắng (ROAS >= ngưỡng và doanh thu >= --min-dt triệu đồng), xếp ROAS giảm dần.
Không lọc doanh thu thì đầu bảng toàn video vài trăm view có ROAS 20 (số trần của Kalodata), vô nghĩa.
`ad_revenue_ratio` = 80 cũng là số trần, đừng dùng để tính doanh thu tự nhiên.
"""
import argparse, json, os, sys
sys.stdout.reconfigure(encoding="utf-8")

ap = argparse.ArgumentParser()
ap.add_argument("files", nargs="+")
ap.add_argument("--ra", default="tong-hop.json")
ap.add_argument("--roas", type=float, default=2.5, help="ngưỡng ROAS quảng cáo coi là video thắng")
ap.add_argument("--min-dt", type=float, default=40, help="doanh thu tối thiểu, triệu đồng")
ap.add_argument("--top", type=int, default=30)
a = ap.parse_args()

gop = {}
for f in a.files:
    try:
        d = json.load(open(f, encoding="utf-8"))
    except Exception as e:  # file lỗi (hết lượt, sai key) thì bỏ qua, báo ra
        print("bỏ", f, e)
        continue
    rows = d if isinstance(d, list) else d.get("rows", [])
    for v in rows:
        vid = str(v.get("video_id"))
        if not vid or vid in gop:
            continue
        v["_src"] = os.path.basename(f)
        v["gpm"] = round(v["revenue"] / v["views"] * 1000) if v.get("views") else 0
        gop[vid] = v

ds = list(gop.values())
json.dump(ds, open(a.ra, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
kenh = {v.get("belonged_creator_handle") for v in ds}
print(f"{len(ds)} video, {len(kenh)} kênh -> {a.ra}\n")

thang = sorted([v for v in ds if (v.get("ads_roas") or 0) >= a.roas and v.get("revenue", 0) >= a.min_dt * 1e6], key=lambda v: -v["ads_roas"])
print(f"Video thắng (ROAS >= {a.roas}, doanh thu >= {a.min_dt:g} tr): {len(thang)}")
print(f"{'ROAS':>5} {'Doanh thu':>10} {'View':>9} {'%view ads':>9} {'%DT ads':>7} {'GPM':>8}  kênh / video")
for v in thang[: a.top]:
    print(f"{v['ads_roas']:>5.2f} {v['revenue']/1e6:>8.0f}tr {v['views']/1e3:>8.0f}k {v.get('ad_view_ratio',0):>8.0f}% "
          f"{v.get('ad_revenue_ratio',0):>6.0f}% {v['gpm']:>8,}  @{v.get('belonged_creator_handle')} {v['video_id']}")

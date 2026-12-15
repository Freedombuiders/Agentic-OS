"""Cắt một tờ nhiều tư thế (nền trắng) thành từng ảnh vuông 1024 × 1024, đáy người chạm đáy khung.

Chạy:  uv run -q --with pillow --with numpy --with scipy python3 cat-to.py <tờ.png> <thư mục bộ> <tên 1> <tên 2> …
Tên xếp theo thứ tự: hàng trên trái → phải, rồi hàng dưới trái → phải. Số tư thế trên tờ phải bằng số tên.
Ra: <bộ>/<tên>-goc.png + hệ số phóng từng tư thế trong <bộ>/cat.json (để mọi tư thế hiện cùng cỡ đầu).
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

to = np.asarray(Image.open(sys.argv[1]).convert("RGB")).astype(int)
BO = Path(sys.argv[2]).expanduser(); BO.mkdir(parents=True, exist_ok=True)
ten = sys.argv[3:]
cat = json.loads((BO / "cat.json").read_text()) if (BO / "cat.json").exists() else {}
ve = ndimage.binary_dilation(to.min(axis=2) <= 236, iterations=2)    # điểm có vẽ (không phải nền trắng)
nhan, n = ndimage.label(ve)
co = ndimage.sum(ve, nhan, range(1, n + 1))
lon = [i + 1 for i, c in enumerate(co) if c > co.max() * 0.2]        # bỏ vết bẩn nhỏ
hop = [ndimage.find_objects((nhan == i).astype(int))[0] for i in lon]
hop = [(s[1].start, s[0].start, s[1].stop, s[0].stop) for s in hop]
H = to.shape[0]
hop.sort(key=lambda b: (b[3] > H * 0.55, b[0]))      # hàng trên rồi hàng dưới, trái sang phải
assert len(hop) == len(ten), f"thấy {len(hop)} cụm, cần {len(ten)} (hai tư thế dính nhau, hoặc tờ có vết lạ)"
for t, (x0, y0, x1, y1) in zip(ten, hop):
    o = Image.fromarray(to[y0:y1, x0:x1].astype(np.uint8))
    s = min(1000 / o.width, 1000 / o.height)
    o = o.resize((round(o.width * s), round(o.height * s)), Image.LANCZOS)
    k = Image.new("RGB", (1024, 1024), "white")
    k.paste(o, ((1024 - o.width) // 2, 1024 - o.height))
    k.save(BO / f"{t}-goc.png")
    cat[t] = round(s, 3)
    print(t, (x0, y0, x1, y1), "phóng", round(s, 3))
(BO / "cat.json").write_text(json.dumps(cat, ensure_ascii=False, indent=1))

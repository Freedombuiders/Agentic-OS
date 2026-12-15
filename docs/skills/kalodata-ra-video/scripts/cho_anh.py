"""Chờ ảnh 79AI xong rồi tải về: python -I cho_anh.py <id_base> ra.png"""
import sys, time, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.stdout.reconfigure(encoding="utf-8")
from may79 import creds, post, API, tai_url
tok, dom = creds(); idb, out = sys.argv[1], sys.argv[2]
t0 = time.time()
while time.time() - t0 < 900:
    d = post(f"{API}/jobs/{idb}?media=image", {"access_token": tok, "domain": dom}); d = d.get("data", d)
    st = d.get("status", "")
    if "SUCCESS" in st:
        url = d.get("result_url") or d.get("download_url") or d.get("url")
        print("url", url); print(tai_url(url, out)); break
    if "FAIL" in st or "ERROR" in st: sys.exit(f"lỗi {st} {d}")
    time.sleep(10)
print(int(time.time()-t0), "s")

"""Đọc trang chủ → các <link rel=icon / apple-touch-icon> → tải bản to nhất về thư mục ra."""
import re, sys, urllib.request, urllib.parse, pathlib
ra = pathlib.Path(sys.argv[1])
SITES = dict(a.split("=", 1) for a in sys.argv[2:])
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130 Safari/537.36"}
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20).read()
for ten, url in SITES.items():
    try:
        html = get(url).decode("utf-8", "ignore")
    except Exception as e:
        print(ten, "LỖI trang", e); continue
    cands = []
    for tag in re.findall(r"<link[^>]+>", html, re.I):
        rel = re.search(r'rel=["\']([^"\']+)', tag, re.I); href = re.search(r'href=["\']([^"\']+)', tag, re.I)
        if not rel or not href or "icon" not in rel.group(1).lower(): continue
        sz = re.search(r'sizes=["\'](\d+)x', tag, re.I)
        h = urllib.parse.urljoin(url, href.group(1).replace("&amp;", "&"))
        score = (1000 if h.lower().split("?")[0].endswith(".svg") else 0) + (int(sz.group(1)) if sz else (180 if "apple" in rel.group(1).lower() else 32))
        cands.append((score, h))
    cands.sort(reverse=True)
    for score, h in cands[:3]:
        try:
            b = get(h)
            ext = ".svg" if (b[:200].lstrip().startswith(b"<svg") or b"<svg" in b[:400]) else ".png" if b[:4] == b"\x89PNG" else ".ico" if b[:4] == b"\x00\x00\x01\x00" else ".bin"
            f = ra / f"{ten}{ext}"; f.write_bytes(b)
            print(ten, ext, len(b), h); break
        except Exception as e:
            print(ten, "lỗi tải", h, e)
    else:
        print(ten, "không có icon", len(cands))

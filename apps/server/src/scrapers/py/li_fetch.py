"""Tải HTML trang khách LinkedIn bằng curl_cffi (giả TLS của Chrome/Safari), không cần mở trình duyệt.

stdin: {"url": "...", "timeout": 30}
stdout: một JSON {"status": 200, "finalUrl": "...", "html": "...", "impersonate": "chrome"}
        hoặc {"blocked": true, "status": 999, "finalUrl": "..."} khi LinkedIn đòi đăng nhập.
curl_cffi: https://github.com/lexiforest/curl_cffi (MIT).
"""
import json
import re
import sys

from curl_cffi import requests

HEADERS = {"Referer": "https://www.google.com/", "Accept-Language": "en-US,en;q=0.9"}
BLOCKED = re.compile(r"authwall|/login|/uas/login|checkpoint", re.I)


def fetch(url: str, timeout: float) -> dict:
    last = {"blocked": True, "status": None, "finalUrl": url}
    # vào từ Google thì LinkedIn cho xem trang khách; chrome bị chặn thì thử safari
    for imp in ("chrome", "safari"):
        r = requests.get(url, impersonate=imp, headers=HEADERS, timeout=timeout, allow_redirects=True)
        final = str(r.url)
        if r.status_code == 999 or BLOCKED.search(final):
            last = {"blocked": True, "status": r.status_code, "finalUrl": final}
            continue
        return {"status": r.status_code, "finalUrl": final, "html": r.text, "impersonate": imp}
    return last


def main() -> None:
    req = json.loads(sys.stdin.read() or "{}")
    try:
        out = fetch(req["url"], float(req.get("timeout") or 30))
    except Exception as e:  # mạng lỗi, hết giờ…
        out = {"error": f"{type(e).__name__}: {e}"[:300]}
    sys.stdout.write(json.dumps(out))


if __name__ == "__main__":
    main()

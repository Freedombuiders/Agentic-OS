"""Phần 79ai/Gommo mà MCP không làm: tải file lên, chờ job video rồi tải về (kèm khung cuối), tải một URL.

python -I may79.py upload a.jpg b.png            -> in "file<TAB>url"
python -I may79.py cho <id_base> c1.mp4 [--phut 90]  -> chờ job, lưu c1.mp4 + c1_end.jpg (khung cuối để nối clip sau)
python -I may79.py tai <url> ra.png              -> tải một file (ảnh Nano Banana xong, ...), thử lại khi CDN chưa có

Token: biến môi trường GOMMO_TOKEN + GOMMO_DOMAIN, hoặc file ~/.config/gommo/token (dòng 1 token, dòng 2 domain).
Không in token ra màn hình.
"""
import argparse, json, mimetypes, os, sys, time, urllib.parse, urllib.request, uuid

API = "https://v2.api.gommo.net/ai"
UA = "Mozilla/5.0"
TOKEN_FILE = os.path.expanduser("~/.config/gommo/token")


def creds():
    tok, dom = os.environ.get("GOMMO_TOKEN"), os.environ.get("GOMMO_DOMAIN")
    if not tok and os.path.exists(TOKEN_FILE):
        lines = [l.strip() for l in open(TOKEN_FILE, encoding="utf-8") if l.strip()]
        tok, dom = lines[0], (lines[1] if len(lines) > 1 else dom)
    if not tok or not dom:
        sys.exit(f"Thiếu token 79ai: đặt GOMMO_TOKEN/GOMMO_DOMAIN hoặc ghi vào {TOKEN_FILE}")
    return tok, dom


def post(url, fields, file_path=None):
    tok = fields["access_token"]
    if file_path is None:
        body, ctype = urllib.parse.urlencode(fields).encode(), "application/x-www-form-urlencoded"
    else:
        b = uuid.uuid4().hex
        parts = [f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode() for k, v in fields.items()]
        mt = mimetypes.guess_type(file_path)[0] or "application/octet-stream"
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="{os.path.basename(file_path)}"\r\n'
                     f"Content-Type: {mt}\r\n\r\n".encode())
        parts += [open(file_path, "rb").read(), f"\r\n--{b}--\r\n".encode()]
        body, ctype = b"".join(parts), f"multipart/form-data; boundary={b}"
    req = urllib.request.Request(url, data=body, headers={"Authorization": "Bearer " + tok, "Content-Type": ctype, "User-Agent": UA})
    return json.loads(urllib.request.urlopen(req, timeout=120).read())


def tai_url(url, out, thu=40, nghi=10):
    for i in range(thu):
        try:
            data = urllib.request.urlopen(urllib.request.Request(f"{url}?t={time.time_ns()}", headers={"User-Agent": UA}), timeout=120).read()
            if len(data) > 10000:
                open(out, "wb").write(data)
                return len(data)
        except Exception:
            pass
        time.sleep(nghi)
    sys.exit(f"Không tải được {url}")


def upload(a):
    tok, dom = creds()
    for f in a.files:
        d = post(f"{API}/upload/image", {"access_token": tok, "domain": dom, "project_id": "default"}, f)
        print(f"{f}\t{d['data']['url']}" if d.get("success") else f"{f}\tLỖI: {d.get('message')}", flush=True)


def cho(a):
    tok, dom = creds()
    t0, last = time.time(), ""
    while time.time() - t0 < a.phut * 60:
        try:
            d = post(f"{API}/jobs/{a.id_base}?media=video", {"access_token": tok, "domain": dom})
            d = d.get("data", d)
            st = d.get("status", "")
        except Exception as e:
            st, d = f"lỗi mạng {e}", {}
        if st != last:
            print(f"{int(time.time() - t0)}s {st}", flush=True)
            last = st
        if "SUCCESS" in st or "COMPLETE" in st:
            url = d.get("result_url") or d.get("download_url")
            n = tai_url(url, a.out)
            end = url.split("?")[0].rsplit(".", 1)[0] + "_end.jpg"
            tai_url(end, a.out.rsplit(".", 1)[0] + "_end.jpg")
            print(f"đã lưu {a.out} ({n / 1e6:.1f} MB) và khung cuối; mất {int(time.time() - t0)}s")
            print(f"khung cuối (ảnh đầu cho clip sau): {end}")
            return
        if "FAIL" in st or "ERROR" in st:
            sys.exit(f"Job lỗi: {st} {d.get('message')}")
        time.sleep(20)
    sys.exit(f"Quá {a.phut} phút job chưa xong. Chạy lại lệnh cho để chờ tiếp (job vẫn chạy trên server).")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser()
    sp = p.add_subparsers(dest="cmd", required=True)
    u = sp.add_parser("upload"); u.add_argument("files", nargs="+"); u.set_defaults(fn=upload)
    c = sp.add_parser("cho"); c.add_argument("id_base"); c.add_argument("out"); c.add_argument("--phut", type=float, default=90); c.set_defaults(fn=cho)
    t = sp.add_parser("tai"); t.add_argument("url"); t.add_argument("out")
    t.set_defaults(fn=lambda a: print("đã lưu", a.out, tai_url(a.url, a.out), "byte"))
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()

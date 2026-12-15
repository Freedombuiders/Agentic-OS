"""Tải video gốc từ Kalodata để giải mã. Link ký hạn khoảng 5 phút và bị giới hạn tần suất, nên lấy link
từng video ngay trước khi tải, lỗi thì chờ 12 giây rồi thử lại (tối đa 6 lần).

python -I tai_video.py <kalo.py> <id> [<id>...] [--ra videos]

Mỗi lần lấy link tốn điểm Kalodata: không chạy lại cho id đã có file (script tự bỏ qua).
Viết bằng Python thay vì vòng lặp shell: lần đầu chạy bằng bash trên Windows, ký tự xuống dòng CRLF làm id
sai nên vòng lặp lấy link mãi không xong (mất khoảng 21 điểm).
"""
import argparse, json, os, subprocess, sys, time, urllib.request
sys.stdout.reconfigure(encoding="utf-8")

ap = argparse.ArgumentParser()
ap.add_argument("kalo")
ap.add_argument("ids", nargs="+")
ap.add_argument("--ra", default="videos")
a = ap.parse_args()
os.makedirs(a.ra, exist_ok=True)

for vid in (i.strip() for i in a.ids):
    out = os.path.join(a.ra, f"{vid}.mp4")
    if os.path.exists(out) and os.path.getsize(out) > 100_000:
        print(vid, "đã có")
        continue
    for lan in range(1, 7):
        r = subprocess.run([sys.executable, a.kalo, "video", "url", vid, "--json"], capture_output=True, text=True, encoding="utf-8")
        try:
            url = json.loads(r.stdout)["rows"][0]["video_url"]
            urllib.request.urlretrieve(url, out)
            if os.path.getsize(out) > 100_000:
                print(vid, "xong", os.path.getsize(out) // 1024, "KB")
                break
        except Exception as e:
            print(vid, f"lần {lan} lỗi:", (r.stdout or str(e))[:120].replace("\n", " "))
        time.sleep(12)
    else:
        print(vid, "BỎ sau 6 lần")

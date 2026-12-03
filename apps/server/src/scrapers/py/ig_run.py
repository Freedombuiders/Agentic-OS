#!/usr/bin/env python3
"""Cào Instagram công khai (không đăng nhập) bằng instaloader dùng như thư viện.
Vào: JSON ở stdin {url, resultsLimit, newerThan, olderThan}. Ra: một object JSON ở stdout."""
import contextlib
import json
import re
import sys
from urllib.parse import urlparse

RESERVED = {"p", "reel", "reels", "tv", "explore", "accounts", "stories", "direct", "about"}
SCAN_EXTRA = 5


class BadUrl(Exception):
    pass


class Blocked(Exception):
    pass


def parse_username(url):
    s = url.strip()
    if s.startswith("@"):
        s = s[1:]
        if re.fullmatch(r"[A-Za-z0-9._]{1,30}", s):
            return s
    u = urlparse(s if "//" in s else "https://" + s)
    host = (u.hostname or "").lower()
    if not (host == "instagram.com" or host.endswith(".instagram.com") or host == "instagr.am"):
        if "/" not in s and re.fullmatch(r"[A-Za-z0-9._]{1,30}", s):
            return s
        raise BadUrl("Link không phải Instagram")
    parts = [p for p in u.path.split("/") if p]
    if not parts or parts[0].lower() in RESERVED:
        raise BadUrl("Chỉ nhận link trang cá nhân (instagram.com/<tên>), không nhận bài lẻ")
    if not re.fullmatch(r"[A-Za-z0-9._]{1,30}", parts[0]):
        raise BadUrl("Tên tài khoản không hợp lệ")
    return parts[0]


def post_to_item(p, page_url, name, followers):
    """p: instaloader.Post hoặc đối tượng có cùng thuộc tính."""
    is_video = bool(p.is_video)
    kind = "reel" if is_video else "p"
    ts = int(p.date_utc.replace(tzinfo=__import__("datetime").timezone.utc).timestamp() * 1000)
    media = [{"type": "video" if is_video else "photo",
              "url": (getattr(p, "video_url", None) if is_video else p.url),
              "thumbnail": p.url}]
    dur = getattr(p, "video_duration", None) if is_video else None
    return {
        "postId": p.shortcode,
        "url": "https://www.instagram.com/%s/%s/" % (kind, p.shortcode),
        "pageName": name or None, "pageUrl": page_url,
        "text": p.caption if isinstance(p.caption, str) and p.caption.strip() else None,
        "timestamp": ts,
        "likes": p.likes if isinstance(p.likes, int) and p.likes >= 0 else None,
        "comments": p.comments if isinstance(p.comments, int) else None,
        "shares": None, "viewsCount": None, "reactions": None,
        "isVideo": is_video, "durationS": float(dur) if dur else None,
        "media": media, "pageFollowers": followers,
    }


def select_posts(posts, limit, newer, older):
    """Lấy tối đa limit bài trong cửa sổ; bài ghim (đầu danh sách, lệch thứ tự) không làm dừng sớm.
    Dừng khi đã quét quá cửa sổ thêm SCAN_EXTRA bài cũ sau khi đã qua phần ghim."""
    out, old_run, seen_in_window = [], 0, False
    for i, it in enumerate(posts):
        ts = it["timestamp"]
        if older is not None and ts >= older:
            continue
        if newer is not None and ts <= newer:
            if i < 3 and not seen_in_window:
                continue  # có thể là bài ghim
            old_run += 1
            if old_run >= SCAN_EXTRA:
                break
            continue
        seen_in_window = True
        out.append(it)
        if len(out) >= limit:
            break
    out.sort(key=lambda x: x["timestamp"], reverse=True)
    return out


def scrape(req):
    user = parse_username(req["url"])
    limit = int(req.get("resultsLimit") or 30)
    newer, older = req.get("newerThan"), req.get("olderThan")
    page_url = "https://www.instagram.com/%s/" % user
    with contextlib.redirect_stdout(sys.stderr):
        import instaloader
        from instaloader import exceptions as ex
        L = instaloader.Instaloader(download_pictures=False, download_videos=False,
                                    download_video_thumbnails=False, download_geotags=False,
                                    download_comments=False, save_metadata=False,
                                    compress_json=False, post_metadata_txt_pattern="",
                                    quiet=True, max_connection_attempts=1)
        try:
            prof = instaloader.Profile.from_username(L.context, user)
            if prof.is_private:
                raise BadUrl("Tài khoản riêng tư, không đọc được bài")
            name, followers = prof.full_name, prof.followers
            items, budget = [], limit + SCAN_EXTRA + 5 + 20
            for n, p in enumerate(prof.get_posts()):
                items.append(post_to_item(p, page_url, name, followers))
                if n + 1 >= 200 or len(select_posts(items, limit, newer, older)) >= limit:
                    break
                if n + 1 >= budget and len(items) > 3 and newer is not None and items[-1]["timestamp"] <= newer:
                    break
        except ex.ProfileNotExistsException:
            raise BadUrl("Không tìm thấy tài khoản Instagram này")
        except (ex.QueryReturnedBadRequestException, ex.TooManyRequestsException, ex.LoginRequiredException,
                ex.ConnectionException) as e:
            raise Blocked(str(e))
    return {"items": select_posts(items, limit, newer, older), "warnings": [
        "Instagram không công khai lượt xem khi chưa đăng nhập: viewsCount để trống."]}


def main():
    try:
        out = scrape(json.load(sys.stdin))
    except BadUrl as e:
        out = {"error": str(e), "code": "BAD_URL"}
    except Blocked as e:
        out = {"error": str(e), "code": "BLOCKED"}
    except Exception as e:  # noqa: BLE001
        out = {"error": "%s: %s" % (type(e).__name__, e), "code": "FAILED"}
    sys.stdout.write(json.dumps(out, ensure_ascii=False, allow_nan=False))
    sys.stdout.flush()


if __name__ == "__main__":
    main()

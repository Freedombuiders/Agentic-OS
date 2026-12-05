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
# Chờ tối đa bấy nhiêu giây khi bị giới hạn tốc độ; quá thì báo BLOCKED.
MAX_WAIT_S = 30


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


def _node_get(p, *paths):
    """Đọc số liệu có sẵn trong trang danh sách bài (p._node), KHÔNG gọi thêm request.
    Thuộc tính như p.video_url, p.video_duration, p.likes sẽ tải metadata riêng cho từng bài khi node thiếu,
    làm lượt quét chậm (~2 giây/bài) và dễ bị Instagram giới hạn tốc độ. Đối tượng giả (không có _node) đọc thuộc tính."""
    node = getattr(p, "_node", None)
    if not isinstance(node, dict):
        return None
    for path in paths:
        d = node
        for k in path:
            d = d.get(k) if isinstance(d, dict) else None
            if d is None:
                break
        if d is not None:
            return d
    return None


def post_to_item(p, page_url, name, followers):
    """p: instaloader.Post hoặc đối tượng có cùng thuộc tính."""
    has_node = isinstance(getattr(p, "_node", None), dict)
    is_video = bool(p.is_video)
    kind = "reel" if is_video else "p"
    ts = int(p.date_utc.replace(tzinfo=__import__("datetime").timezone.utc).timestamp() * 1000)
    if has_node:
        thumb = _node_get(p, ("display_url",), ("thumbnail_src",), ("display_src",))
        video_url = _node_get(p, ("video_url",)) if is_video else None
        dur = _node_get(p, ("video_duration",)) if is_video else None
        likes = _node_get(p, ("edge_media_preview_like", "count"), ("edge_liked_by", "count"), ("like_count",))
        comments = _node_get(p, ("edge_media_to_comment", "count"), ("comment_count",))
        views = _node_get(p, ("video_view_count",)) if is_video else None
    else:
        thumb = p.url
        video_url = getattr(p, "video_url", None) if is_video else None
        dur = getattr(p, "video_duration", None) if is_video else None
        likes, comments, views = p.likes, p.comments, None
    media = [{"type": "video" if is_video else "photo", "url": video_url if is_video else thumb, "thumbnail": thumb}]
    return {
        "postId": p.shortcode,
        "url": "https://www.instagram.com/%s/%s/" % (kind, p.shortcode),
        "pageName": name or None, "pageUrl": page_url,
        "text": p.caption if isinstance(p.caption, str) and p.caption.strip() else None,
        "timestamp": ts,
        "likes": likes if isinstance(likes, int) and likes >= 0 else None,
        "comments": comments if isinstance(comments, int) and comments >= 0 else None,
        "shares": None, "viewsCount": views if isinstance(views, int) and views > 0 else None, "reactions": None,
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
    warnings = ["Instagram không công khai lượt xem khi chưa đăng nhập: viewsCount để trống."]
    with contextlib.redirect_stdout(sys.stderr):
        import instaloader
        from instaloader import exceptions as ex
        class FailFast(instaloader.RateController):
            """Instagram trả 429 thì instaloader tự ngủ tới hơn 10 phút: báo BLOCKED ngay để AIOS ghi lỗi, lần quét sau thử lại."""
            def sleep(self, secs):
                if secs > MAX_WAIT_S:
                    raise Blocked("Instagram đang giới hạn tốc độ (bắt chờ %d giây)" % secs)
                super().sleep(secs)

        L = instaloader.Instaloader(download_pictures=False, download_videos=False,
                                    download_video_thumbnails=False, download_geotags=False,
                                    download_comments=False, save_metadata=False,
                                    compress_json=False, post_metadata_txt_pattern="",
                                    quiet=True, max_connection_attempts=1,
                                    rate_controller=lambda ctx: FailFast(ctx))
        try:
            prof = instaloader.Profile.from_username(L.context, user)
            if prof.is_private:
                raise BadUrl("Tài khoản riêng tư, không đọc được bài")
            name, followers = prof.full_name, prof.followers
            items, budget = [], limit + SCAN_EXTRA + 5 + 20
            try:
                for n, p in enumerate(prof.get_posts()):
                    items.append(post_to_item(p, page_url, name, followers))
                    if n + 1 >= 200 or len(select_posts(items, limit, newer, older)) >= limit:
                        break
                    if n + 1 >= budget and len(items) > 3 and newer is not None and items[-1]["timestamp"] <= newer:
                        break
                    # đã qua mốc newerThan: SCAN_EXTRA bài cũ liền nhau (sau phần ghim) thì dừng, không lật thêm trang
                    if newer is not None and len(items) > 3 + SCAN_EXTRA and all(x["timestamp"] <= newer for x in items[-SCAN_EXTRA:]):
                        break
            except (Blocked, ex.QueryReturnedBadRequestException, ex.TooManyRequestsException, ex.ConnectionException) as e:
                # bị chặn giữa chừng: giữ các bài đã lấy, lần quét sau lấy tiếp bài mới
                if not items:
                    raise Blocked(str(e))
                warnings.append("Instagram chặn giữa chừng, mới lấy được %d bài: %s" % (len(items), e))
        except ex.ProfileNotExistsException:
            raise BadUrl("Không tìm thấy tài khoản Instagram này")
        except (ex.QueryReturnedBadRequestException, ex.TooManyRequestsException, ex.LoginRequiredException,
                ex.ConnectionException) as e:
            raise Blocked(str(e))
    return {"items": select_posts(items, limit, newer, older), "warnings": warnings}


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

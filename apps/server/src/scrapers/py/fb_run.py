#!/usr/bin/env python3
"""Cào Facebook trang công khai bằng fb-graphql-scraper (vendor) + tab Reels.
Vào: JSON ở stdin {url, resultsLimit, newerThan, olderThan, includeReels}.
Ra: một object JSON ở stdout {items, warnings}. Mọi thứ khác đi stderr."""
import contextlib
import json
import math
import os
import re
import sys
import time
from urllib.parse import parse_qs, urlparse

DAY_MS = 86400 * 1000
REACTION_KEYS = {
    "like": "like", "love": "love", "haha": "haha", "wow": "wow",
    "sad": "sad", "angry": "angry", "care": "care", "sorry": "sad",
}


class BadUrl(Exception):
    pass


def parse_handle(url):
    """Lấy handle hoặc id số của trang từ các dạng link Facebook."""
    u = urlparse(url.strip() if "//" in url else "https://" + url.strip())
    host = (u.hostname or "").lower()
    if not (host == "facebook.com" or host.endswith(".facebook.com") or host == "fb.com"):
        raise BadUrl("Link không phải Facebook")
    parts = [p for p in u.path.split("/") if p]
    if not parts:
        raise BadUrl("Link thiếu tên trang")
    if parts[0] == "profile.php":
        pid = parse_qs(u.query).get("id", [""])[0]
        if not pid.isdigit():
            raise BadUrl("Link profile.php thiếu id")
        return pid
    if parts[0] == "people" and len(parts) >= 3 and parts[2].isdigit():
        return parts[2]
    if parts[0] in ("groups", "watch", "reel", "share", "login", "permalink.php", "story.php"):
        raise BadUrl("Chỉ nhận link trang/hồ sơ, không nhận nhóm hoặc bài lẻ")
    return parts[0]


def parse_count(v):
    """'3.3K' -> 3300, '1,2 Tr' không hỗ trợ; trả None nếu không hiểu."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return int(v)
    m = re.fullmatch(r"\s*([\d.,]+)\s*([KkMmBb]?)\s*", str(v))
    if not m:
        return None
    num = m.group(1).replace(",", "")
    try:
        n = float(num)
    except ValueError:
        return None
    mult = {"": 1, "k": 1e3, "m": 1e6, "b": 1e9}[m.group(2).lower()]
    return int(round(n * mult))


def _walk(o):
    stack = [o]
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            yield cur
            stack.extend(cur.values())
        elif isinstance(cur, list):
            stack.extend(cur)


def parse_reels(html):
    """Đọc các node Story có short_form_video_context trong JSON nhúng của trang /reels/."""
    out, seen = [], set()
    for block in re.findall(r'<script type="application/json"[^>]*>(.*?)</script>', html, re.S):
        if "short_form_video_context" not in block:
            continue
        try:
            data = json.loads(block)
        except ValueError:
            continue
        for node in _walk(data):
            ctx = node.get("short_form_video_context")
            if not isinstance(ctx, dict):
                continue
            video = ctx.get("video") or {}
            vid = str(video.get("id") or "")
            if not vid or vid in seen:
                continue
            seen.add(vid)
            pv = ctx.get("playback_video") or {}
            legacy = pv.get("videoDeliveryLegacyFields") or {}
            thumb = (pv.get("thumbnailImage") or {}).get("uri") or video.get("first_frame_thumbnail")
            dur = pv.get("length_in_second")
            if dur is None and video.get("playable_duration_in_ms"):
                dur = video["playable_duration_in_ms"] / 1000
            ct = node.get("creation_time")
            out.append({
                "id": vid,
                "text": ((node.get("message") or {}).get("text")),
                "creation_time": int(ct) if ct else None,
                "views": parse_count(ctx.get("play_count_reduced")),
                "thumbnail": thumb,
                "video_url": legacy.get("browser_native_hd_url") or legacy.get("browser_native_sd_url"),
                "duration_s": float(dur) if dur else None,
                "owner_name": (ctx.get("video_owner") or {}).get("name"),
            })
    return out


def _int(v):
    try:
        if v is None or (isinstance(v, float) and math.isnan(v)):
            return None
        return int(v)
    except (TypeError, ValueError):
        return None


def _str(v):
    """pandas hay trả NaN thay vì None: chỉ giữ chuỗi thật."""
    return v if isinstance(v, str) and v.strip() else None


def map_reactions(sub):
    if not isinstance(sub, dict):
        return None
    out = {}
    for k, v in sub.items():
        key = REACTION_KEYS.get(str(k).strip().lower())
        n = _int(v)
        if key and n is not None:
            out[key] = out.get(key, 0) + n
    return out or None


def post_to_item(r, page_url, handle):
    t = _int(r.get("time"))
    ts = t * 1000 if t else None
    owner = r.get("owing_profile") if isinstance(r.get("owing_profile"), dict) else {}
    views = _int(r.get("video_view_count"))
    return {
        "postId": str(r.get("post_id")),
        "url": r.get("post_url"),
        "pageName": _str(owner.get("name")),
        "pageUrl": page_url,
        "text": _str(r.get("context")),
        "timestamp": ts,
        "likes": _int(r.get("reaction_count.count")),
        "comments": _int(r.get("comment_rendering_instance.comments.total_count")),
        "shares": _int(r.get("share_count.count")),
        "viewsCount": views,
        "reactions": map_reactions(r.get("sub_reactions")),
        "isVideo": views is not None,
        "durationS": None,
        "media": [],
    }


def reel_to_item(r, page_url, page_name):
    url = "https://www.facebook.com/reel/" + r["id"]
    t = r["creation_time"]
    media = [{"type": "video", "url": r.get("video_url"), "thumbnail": r.get("thumbnail")}]
    return {
        "postId": r["id"], "url": url, "pageName": r.get("owner_name") or page_name,
        "pageUrl": page_url, "text": r.get("text"),
        "timestamp": t * 1000 if t else None,
        "likes": None, "comments": None, "shares": None,
        "viewsCount": r.get("views"), "reactions": None,
        "isVideo": True, "durationS": r.get("duration_s"), "media": media,
    }


def merge_items(posts, reels, limit, newer, older):
    """Gộp, bỏ trùng, lọc mốc, mới nhất trước, cắt limit nhưng giữ reel trong khoảng thời gian."""
    def ok(i):
        ts = i["timestamp"]
        if ts is None:
            return True
        return (newer is None or ts > newer) and (older is None or ts < older)

    by_id = {}
    for i in posts:
        by_id[i["postId"]] = i
    for i in reels:
        old = by_id.get(i["postId"])
        if old:  # reel trùng bài: bổ sung số liệu còn thiếu cho bài
            for k, v in i.items():
                if old.get(k) in (None, [], "") and v not in (None, [], ""):
                    old[k] = v
            old["isVideo"] = True
        else:
            by_id[i["postId"]] = i
    reel_ids = {i["postId"] for i in reels}
    items = [i for i in by_id.values() if ok(i)]
    items.sort(key=lambda i: i["timestamp"] or 0, reverse=True)
    keep = [i for i in items if i["postId"] in reel_ids]
    rest = [i for i in items if i["postId"] not in reel_ids]
    room = max(limit - len(keep), 0)
    chosen = keep + rest[:room]
    chosen.sort(key=lambda i: i["timestamp"] or 0, reverse=True)
    return chosen


def scrape(req):
    # PYTHONPATH do facebook.ts đặt; chạy tay thì tự thêm vendor
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../../../vendor/fb-graphql-scraper"))
    handle = parse_handle(req["url"])
    limit = int(req.get("resultsLimit") or 30)
    newer, older = req.get("newerThan"), req.get("olderThan")
    days = math.ceil((time.time() * 1000 - newer) / DAY_MS) if newer else 30
    days = max(days, 1)
    page_url = "https://www.facebook.com/" + (handle if not handle.isdigit() else "profile.php?id=" + handle)
    warnings, posts, reels = [], [], []
    with contextlib.redirect_stdout(sys.stderr):
        from fb_graphql_scraper.facebook_graphql_scraper import FacebookGraphqlScraper
        spider = FacebookGraphqlScraper(driver_path=None, open_browser=False)
        driver = spider.page_optional.driver
        try:
            try:
                res = spider.get_user_posts(fb_username_or_userid=handle, days_limit=days,
                                            display_progress=False, max_posts=limit)
                posts = [post_to_item(r, page_url, handle) for r in res.get("data", [])]
            except RuntimeError as e:
                if not req.get("includeReels"):
                    raise
                warnings.append("Không đọc được bài đăng: %s" % e)
            if req.get("includeReels"):
                try:
                    driver.get("https://www.facebook.com/%s/reels/?locale=en_us" % (
                        handle if not handle.isdigit() else "profile.php?id=%s&sk=reels_tab" % handle))
                    html = ""
                    for _ in range(6):
                        time.sleep(2)
                        html = driver.page_source
                        if "short_form_video_context" in html:
                            break
                    reels = [reel_to_item(r, page_url, None) for r in parse_reels(html)]
                    if not reels:
                        warnings.append("Tab Reels không có reel nào hiện ra")
                except Exception as e:  # noqa: BLE001
                    warnings.append("Lỗi đọc tab Reels: %s" % e)
        finally:
            try:
                driver.quit()
            except Exception:  # noqa: BLE001
                pass
    if reels and any(i.get("viewsCount") for i in reels):
        warnings.append("Lượt xem reel là số làm tròn của Facebook (vd 3.3K).")
    return {"items": merge_items(posts, reels, limit, newer, older), "warnings": warnings,
            "rawPosts": len(posts), "rawReels": len(reels)}


def main():
    try:
        out = scrape(json.load(sys.stdin))
        code = 0
    except BadUrl as e:
        out, code = {"error": str(e), "code": "BAD_URL"}, 0
    except Exception as e:  # noqa: BLE001
        out, code = {"error": "%s: %s" % (type(e).__name__, e), "code": "FAILED"}, 0
    sys.stdout.write(json.dumps(out, ensure_ascii=False, allow_nan=False))
    sys.stdout.flush()
    sys.exit(code)


if __name__ == "__main__":
    main()

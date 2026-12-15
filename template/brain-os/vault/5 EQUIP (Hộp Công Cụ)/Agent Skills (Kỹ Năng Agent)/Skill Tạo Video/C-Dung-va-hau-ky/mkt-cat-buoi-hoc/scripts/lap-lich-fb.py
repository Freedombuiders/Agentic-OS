#!/usr/bin/env python3
"""Lập lịch đăng Facebook: mỗi ngày N video, giờ NGẪU NHIÊN trong giờ vàng, tự né bài đã hẹn sẵn trên cùng fanpage.

Dùng: lap-lich-fb.py <project>
Đọc nguon/cau-hinh.json → dang: {
  socialAccountId  (Rocket list_social_accounts — workspace đổi thì mã đổi),
  bat_dau "YYYY-MM-DD", khung [["07:00","08:40"], ["19:30","21:20"]] (sáng · tối; giờ vàng Facebook VN),
  thu_tu [số video…], cta "dòng kêu gọi", hashtag "#…", cach_bai_phut 75 (né bài đã hẹn), seed }
và clip[].caption = {"mo": câu mở, "than": 2 dòng giá trị} (Hoàng duyệt trước khi hẹn).
Ra: nguon/lich-dang-fb.json · nguon/lich-dang-fb.md
"""
import json, random, subprocess, sys, datetime as dt
from pathlib import Path

P = Path(sys.argv[1]).expanduser().resolve()
C = json.loads((P / "nguon/cau-hinh.json").read_text())
D = C["dang"]
R = Path.home() / "Developer/GitHub/tony-brain/.claude/skills/reel-motion-video/scripts/rocket-mcp.py"
TZ = dt.timezone(dt.timedelta(hours=7))
random.seed(D.get("seed", 1311))


def da_hen(tu, den):
    """bài đã hẹn trên fanpage trong khoảng (để né giờ)."""
    out, cur = [], None
    for _ in range(60):
        a = {"status": "scheduled", "from": tu.isoformat(), "to": den.isoformat(), "order": "scheduledAsc", "limit": 1,
             "socialAccountId": D["socialAccountId"]}
        if cur: a["cursor"] = cur
        r = subprocess.run(["python3", "-I", str(R), "call", "list_posts", json.dumps(a)], capture_output=True, text=True)
        if r.returncode:
            sys.exit("Rocket lỗi: " + (r.stdout + r.stderr)[:300])
        j = json.loads(json.loads(r.stdout)["content"][0]["text"])
        out += [dt.datetime.fromisoformat(i["scheduledAt"].replace("Z", "+00:00")).astimezone(TZ) for i in j.get("items", [])]
        cur = j.get("nextCursor")
        if not cur: break
    return out


clips = {c["so"]: c for c in C["clip"]}
thu = D.get("thu_tu") or sorted(clips)
khung = D.get("khung", [["07:00", "08:40"], ["19:30", "21:20"]])
start = dt.date.fromisoformat(D["bat_dau"])
so_ngay = -(-len(thu) // len(khung))
co = da_hen(dt.datetime.combine(start, dt.time(0), TZ), dt.datetime.combine(start + dt.timedelta(days=so_ngay + 1), dt.time(0), TZ))
cach = dt.timedelta(minutes=D.get("cach_bai_phut", 75))
phut = lambda s: int(s[:2]) * 60 + int(s[3:])
L, k = [], 0
for d in range(so_ngay):
    day = start + dt.timedelta(days=d)
    for lo, hi in khung:
        if k >= len(thu): break
        for _ in range(200):
            m = random.randint(phut(lo), phut(hi))
            t = dt.datetime.combine(day, dt.time(m // 60, m % 60), TZ)
            if all(abs(t - x) >= cach for x in co + [dt.datetime.fromisoformat(y["scheduledAt"]) for y in L]):
                break
        else:
            print(f"⚠ ngày {day} khung {lo}–{hi}: không né được bài đã hẹn, giữ {t:%H:%M}")
        c = clips[thu[k]]; k += 1
        cap = c.get("caption") or {}
        text = "\n\n".join(x for x in [cap.get("mo", c["tieu_de"]), cap.get("than", ""), D.get("cta", ""), D.get("hashtag", "")] if x)
        L.append({"thu_tu": k, "so": c["so"], "scheduledAt": t.isoformat(), "title": c["ten"][:100],
                  "file": str(Path(D["thu_muc_video"]) / f"{c['so']:02d} — {c['ten']}.mp4"), "baseText": text})
json.dump(L, open(P / "nguon/lich-dang-fb.json", "w"), ensure_ascii=False, indent=1)
THU = ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ Nhật"]
md = [f"# Lịch đăng Facebook — {len(L)} video", "", f"Fanpage socialAccountId `{D['socialAccountId']}` · đã né {len(co)} bài hẹn sẵn (cách ≥ {cach.seconds // 60} phút).", ""]
for x in L:
    t = dt.datetime.fromisoformat(x["scheduledAt"])
    md += [f"## {x['thu_tu']:02d} · {THU[t.weekday()]} {t:%d/%m %H:%M} · video #{x['so']:02d}", "", "```", x["baseText"], "```", ""]
    print(f"{THU[t.weekday()]:9s} {t:%d/%m %H:%M}  #{x['so']:02d}  {x['title'][:60]}")
(P / "nguon/lich-dang-fb.md").write_text("\n".join(md))
for x in co:
    print(f"  (bài có sẵn {x:%d/%m %H:%M})")

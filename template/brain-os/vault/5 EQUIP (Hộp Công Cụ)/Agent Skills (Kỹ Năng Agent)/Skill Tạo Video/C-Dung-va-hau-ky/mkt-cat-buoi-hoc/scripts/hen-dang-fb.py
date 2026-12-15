#!/usr/bin/env python3
"""Hẹn đăng các video ngắn lên fanpage qua Rocket (rocketconnector), theo nguon/lich-dang-fb.json.
  hen-dang-fb.py <project> kiem   → tải video lên Rocket (fileId, ≤ 200 MB) + schedule_post confirm=false (chỉ kiểm)
  hen-dang-fb.py <project> hen    → gọi lại cùng requestKey với confirm=true — CHỈ khi Hoàng đã duyệt caption + lịch
Facebook: postType "video" (không "reel"), caption ở baseText, settings.title = tên video. Bài có giờ đã qua → bỏ qua.
Kết quả: nguon/lich-dang-fb-ketqua.json (fileId, requestKey, postId). Sau "hen" đọc lại: caption + title phải có trong post.
"""
import json, subprocess, sys, datetime as dt
from pathlib import Path

P = Path(sys.argv[1]).expanduser().resolve()
che_do = sys.argv[2]
C = json.loads((P / "nguon/cau-hinh.json").read_text())
ACC = C["dang"]["socialAccountId"]
R = Path.home() / "Developer/GitHub/tony-brain/.claude/skills/reel-motion-video/scripts/rocket-mcp.py"
L = json.loads((P / "nguon/lich-dang-fb.json").read_text())
KQ = P / "nguon/lich-dang-fb-ketqua.json"
kq = json.loads(KQ.read_text()) if KQ.exists() else {}
khoa = C["dang"].get("khoa_yeu_cau", P.name[:20])


def rocket(*a):
    r = subprocess.run(["python3", "-I", str(R), *a], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stdout + r.stderr)
    return r.stdout


now = dt.datetime.now(dt.timezone(dt.timedelta(hours=7)))
for x in L:
    k = str(x["so"])
    t = dt.datetime.fromisoformat(x["scheduledAt"])
    if t <= now + dt.timedelta(minutes=10):
        print(f"⚠ #{k} giờ {t:%d/%m %H:%M} đã qua — bỏ qua (chạy lại lap-lich-fb.py với bat_dau mới)")
        continue
    rec = kq.setdefault(k, {"requestKey": f"{khoa}-{k}-{t:%m%d%H%M}"})
    if "fileId" not in rec:
        out = rocket("upload", x["file"], "video/mp4")
        rec["fileId"] = out.split("fileId", 1)[1].split()[0]
        print(f"#{k} tải lên xong · fileId {rec['fileId']}")
    args = {"requestKey": rec["requestKey"], "confirm": che_do == "hen", "baseText": x["baseText"],
            "targets": [{"socialAccountId": ACC, "postType": "video", "settings": {"title": x["title"]}}],
            "mediaFileIds": [rec["fileId"]], "timezone": "Asia/Ho_Chi_Minh", "scheduledAt": x["scheduledAt"]}
    out = rocket("call", "schedule_post", json.dumps(args, ensure_ascii=False))
    rec["ket_qua_" + che_do] = out[:1500]
    try:
        d = json.loads(json.loads(out)["content"][0]["text"])
    except Exception:
        d = {}
    p = d.get("post") or {}
    if che_do == "hen":
        rec["postId"] = p.get("id")
        ok = (p.get("baseText") or "")[:30] == x["baseText"][:30]
        print(f"#{k} hẹn {t:%d/%m %H:%M} · post {p.get('id')} · {p.get('status')} · caption {'OK' if ok else 'SAI/TRỐNG → update_post'}")
    else:
        print(f"#{k} kiểm {t:%d/%m %H:%M} · issues {d.get('issues')}")
    KQ.write_text(json.dumps(kq, ensure_ascii=False, indent=1))

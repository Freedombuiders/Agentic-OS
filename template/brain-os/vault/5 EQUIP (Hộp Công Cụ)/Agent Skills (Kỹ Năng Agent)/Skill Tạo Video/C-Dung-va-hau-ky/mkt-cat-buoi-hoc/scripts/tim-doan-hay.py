#!/usr/bin/env python3
"""Tìm đoạn hay + đoạn nên bỏ trong một buổi học / Zoom / livestream dài (đọc lời whisper, khoảng lặng, năng lượng giọng,
và — nếu có — người nói theo ô webcam + độ thay đổi màn hình).

Dùng: tim-doan-hay.py <project> [--video]
Đọc: nguon/segs.json · nguon/silence.txt · nguon/audio16k.wav · nguon/cau-hinh.json (src, o_webcam, chu_tri)
Ra:  nguon/doan-hay.md (để AI và Hoàng đọc) · nguon/doan-hay.json

Đây là bộ lọc ứng viên, không phải quyết định: mốc giờ whisper trễ ~1 s, AI phải nghe kiểm bằng ngat-hoi.py trước khi cắt.
Logic chi tiết: references/tim-doan-hay.md.
"""
import json, re, subprocess, sys, wave
from pathlib import Path
import numpy as np

P = Path(sys.argv[1]).expanduser().resolve()
CH = json.loads((P / "nguon/cau-hinh.json").read_text()) if (P / "nguon/cau-hinh.json").exists() else {}
SEGS = json.loads((P / "nguon/segs.json").read_text())

# ───────── từ khoá theo loại cảnh (chữ thường, có dấu; whisper hay viết sai nên có vài biến thể)
LOAI = {
    "cau_dat": (3.0, [r"không phải\b.*\bmà\b", r"cái khó", r"quan trọng nhất", r"cực kỳ quan trọng", r"sai lầm", r"\bđừng\b",
                       r"bí quyết", r"thực ra", r"sự thật", r"nếu không\b", r"chẳng ai", r"chả ai", r"không ai", r"thay vì",
                       r"chỉ cần", r"gần như", r"bắt buộc", r"nguyên tắc", r"bài học", r"điểm chung", r"tóm lại", r"luôn luôn",
                       r"before", r"trước khi", r"thay đổi", r"không thể"]),
    "so_lieu": (2.5, [r"\d+[,.]?\d*\s*(triệu|tỷ|nghìn|ngàn|k\b|đô|usd|\$|%|phần trăm|lượt|người dùng|user|lần|tuổi|nhân sự)",
                      r"(triệu|tỷ) đô", r"doanh thu", r"lợi nhuận", r"kiếm được", r"gọi vốn"]),
    "cau_chuyen": (2.0, [r"câu chuyện", r"\bcase\b", r"cây study", r"ví dụ như", r"bạn này", r"anh này", r"chị này", r"founder",
                         r"hồi (đó|xưa|trước)", r"ngày xưa", r"năm \d{4}", r"\d+ tuổi", r"từng\b"]),
    "khung_buoc": (1.5, [r"\d+ (bước|cách|nguyên tắc|nguyên lý|yếu tố|sai lầm|con đường|công cụ|rủi ro|thị trường)",
                         r"bước (số|thứ) ?\d", r"thứ nhất", r"đầu tiên là", r"công thức", r"quy trình", r"framework"]),
    "demo": (1.2, [r"câu lệnh", r"\bprompt", r"chat ?gpt", r"claude", r"codex", r"bấm vào", r"mở ra", r"ra rồi", r"kết quả",
                   r"thiết kế", r"màn hình", r"canvas", r"thực hành"]),
    "feedback": (3.0, [r"hay quá", r"đẹp quá", r"\bwow\b", r"không ngờ", r"không nghĩ là", r"nhanh như vậy", r"cảm ơn thầy",
                       r"cảm ơn anh", r"thích quá", r"trời ơi", r"đẹp phết", r"đẹp lắm", r"hình hài", r"bất ngờ", r"mê quá",
                       r"em làm được", r"chị làm được", r"ra được rồi", r"dễ thật"]),
    "hoi_dap": (1.5, [r"cho em hỏi", r"cho chị hỏi", r"thầy ơi", r"anh ơi", r"câu hỏi", r"tại sao", r"làm sao để"]),
}
# đoạn thủ tục / chờ — trừ điểm, gom thành ứng viên bỏ
THU_TUC = [r"nghe (thấy|rõ)", r"bật (cam|mic|camera)", r"comment", r"còm men", r"có mẹ số", r"chờ (một|em|chút)", r"đợi (một|em|chút)",
           r"nghỉ \d+ phút", r"chụp ảnh", r"share màn hình", r"chia sẻ màn hình", r"cấp quyền", r"link (zoom|trong)", r"điểm danh",
           r"vào (phòng|zoom)", r"waiting room", r"rớt mạng", r"bị lag", r"giờ mọi người đi làm", r"bye bye", r"tạm biệt"]
AO_GIAC = [r"hãy subscribe", r"ghiền mì gõ", r"la la school", r"lalaschool", r"cảm ơn các bạn đã theo dõi", r"đăng ký kênh"]
CHUYEN = [r"bây giờ chúng ta (sẽ|cùng)", r"tiếp theo", r"phần tiếp", r"chuyển sang", r"quay (sang|lại)", r"đầu tiên", r"bước số",
          r"phần (đầu tiên|thứ)", r"đi vào phần", r"rồi nhé", r"như vậy là"]


def hit(pats, t):
    return sum(1 for p in pats if re.search(p, t))


def lang():
    s = (P / "nguon/silence.txt").read_text().splitlines()
    out, st = [], None
    for l in s:
        m = re.search(r"silence_start: ([\d.]+)", l)
        if m: st = float(m.group(1))
        m = re.search(r"silence_end: ([\d.]+)", l)
        if m and st is not None: out.append((st, float(m.group(1)))); st = None
    return out


LANG = lang()
TONG = max(b for a, b, t in SEGS)

# ───────── năng lượng giọng từng đoạn
w = wave.open(str(P / "nguon/audio16k.wav")); sr = w.getframerate()
x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
hop = sr // 2
rms = 20 * np.log10(np.sqrt((x[: len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1)) + 1e-9)   # mỗi 0,5 s
voiced = rms[rms > -45]
MED = float(np.median(voiced)) if len(voiced) else -25.0


def nang(a, b):
    r = rms[int(a * 2): max(int(b * 2), int(a * 2) + 1)]
    r = r[r > -45]
    return float(r.mean() - MED) if len(r) else -10.0


# ───────── (tuỳ) người nói theo ô webcam + màn hình đổi — chỉ đọc khung khoá
NGUOI, MAN = {}, {}
if "--video" in sys.argv and CH.get("src"):
    ow = CH.get("o_ten") or CH.get("o_webcam")   # [x, y, w, h] dải tên người nói trong ô webcam (ổn định hơn mặt)
    fc = "[0:v]scale=32:18,format=gray[s]" if not ow else \
        f"[0:v]split=2[a][b];[a]crop={ow[2]}:{ow[3]}:{ow[0]}:{ow[1]},scale=30:6,format=gray[w];[b]scale=32:18,format=gray[s]"
    outs = ["-map", "[s]", "-fps_mode", "passthrough", "-f", "rawvideo", str(P / "nguon/.kf-man.raw")]
    if ow: outs += ["-map", "[w]", "-fps_mode", "passthrough", "-f", "rawvideo", str(P / "nguon/.kf-cam.raw")]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-skip_frame", "nokey", "-i", CH["src"], "-an", "-filter_complex", fc, *outs], check=True)
    ts = [float(v) for v in subprocess.check_output(["ffprobe", "-v", "error", "-skip_frame", "nokey", "-select_streams", "v",
                                                      "-show_entries", "frame=pts_time", "-of", "csv=p=0", CH["src"]], text=True).split()]
    man = np.frombuffer((P / "nguon/.kf-man.raw").read_bytes(), dtype=np.uint8).reshape(-1, 18 * 32).astype(np.float32)
    n = min(len(ts), len(man))
    d = np.r_[0, np.abs(np.diff(man[:n], axis=0)).mean(1)]
    MAN = {ts[i]: float(d[i]) for i in range(n)}
    if ow:
        cam = np.frombuffer((P / "nguon/.kf-cam.raw").read_bytes(), dtype=np.uint8).reshape(-1, 180).astype(np.float32)[:n]
        cam = (cam - cam.mean(1, keepdims=True)) / (cam.std(1, keepdims=True) + 1)
        # gom cụm tham lam theo khoảng cách → cụm lớn nhất = người dạy (chủ trì)
        tam, nhan = [], []
        for v in cam:
            dist = [np.linalg.norm(v - c) for c in tam]
            if dist and min(dist) < CH.get("nguong_nguoi", 5.0):
                k = int(np.argmin(dist)); tam[k] = tam[k] * 0.9 + v * 0.1
            else:
                tam.append(v.copy()); k = len(tam) - 1
            nhan.append(k)
        chu = max(set(nhan), key=nhan.count)
        NGUOI = {ts[i]: (nhan[i] == chu) for i in range(n)}


def chu_tri(a, b):
    """True = người dạy đang ở ô webcam, False = người khác, None = không rõ."""
    v = [NGUOI[t] for t in NGUOI if a - 5 <= t <= b + 5]
    return None if not v else (sum(v) / len(v) >= 0.5)


def man_doi(a, b):
    v = [MAN[t] for t in MAN if a - 5 <= t <= b + 5]
    return max(v) if v else 0.0


# ───────── chấm từng đoạn lời
rows = []
for i, (a, b, t) in enumerate(SEGS):
    tl = t.lower()
    ao = hit(AO_GIAC, tl) > 0
    diem, loai = {}, None
    for k, (wt, pats) in LOAI.items():
        h = hit(pats, tl)
        if h: diem[k] = wt * min(h, 2)
    tt = hit(THU_TUC, tl)
    e = nang(a, b)
    s = sum(diem.values()) + max(min(e, 6), -6) * 0.25 - tt * 2.0 - (8 if ao else 0)
    ct = chu_tri(a, b)
    if "feedback" in diem:
        if ct is False:
            s += 2.0
        elif ct is True:       # người dạy đọc bình luận / khen học viên — không phải feedback
            s -= diem.pop("feedback") * 0.8
    loai = max(diem, key=diem.get) if diem else None
    rows.append({"i": i, "a": a, "b": b, "text": t, "diem": round(s, 2), "loai": loai, "thu_tuc": tt, "ao": ao, "nang": round(e, 1),
                 "chu_tri": ct})

# ───────── câu đắt (5–14 s) cho hook / câu mở
cau = []
for r in rows:
    if r["ao"] or r["diem"] < 2.5 or r["b"] - r["a"] < 2.5:
        continue
    cau.append(r)
cau.sort(key=lambda r: -r["diem"])
chon = []
for r in cau:
    if all(abs(r["a"] - c["a"]) > 25 for c in chon):
        chon.append(r)
    if len(chon) >= 30:
        break

# ───────── đoạn nên bỏ
bo = []
for a, b in LANG:
    if b - a >= 20:
        bo.append({"a": a, "b": b, "ly_do": f"im lặng {b - a:.0f} s (chờ / nghỉ / màn trống)"})
run = [r for r in rows if r["ao"]]
for r in run:
    bo.append({"a": r["a"], "b": r["b"], "ly_do": "whisper ảo giác (thường là im lặng / nhạc chờ)"})
win = 90
for r in rows:
    near = [q for q in rows if r["a"] <= q["a"] < r["a"] + win]
    if sum(q["thu_tuc"] for q in near) >= 3 and not any(q["loai"] in ("cau_dat", "so_lieu") and q["diem"] > 5 for q in near):
        bo.append({"a": r["a"], "b": min(r["a"] + win, near[-1]["b"]), "ly_do": "thủ tục: nghe rõ không / bật cam / comment / chờ"})
# Ô webcam chỉ là GỢI Ý người nói: Zoom tự nhảy sang thành viên mở mic (kể cả tiếng ồn) → không dùng để đề xuất bỏ đoạn.
# gộp đoạn bỏ chồng nhau
bo.sort(key=lambda z: z["a"])
gop = []
for z in bo:
    if gop and z["a"] <= gop[-1]["b"] + 5:
        gop[-1]["b"] = max(gop[-1]["b"], z["b"])
        if z["ly_do"] not in gop[-1]["ly_do"]:
            gop[-1]["ly_do"] += " · " + z["ly_do"]
    else:
        gop.append(dict(z))


def bi_bo(a, b):
    return sum(max(0, min(b, z["b"]) - max(a, z["a"])) for z in gop)


def uoc_dai(a, b):
    """thời lượng sau khi rút khoảng lặng > 1 s còn ~0,42 s và bỏ đoạn thừa."""
    lg = sum(max(0, min(b, y) - max(a, x)) - 0.42 for x, y in LANG if y - x > 1.0 and y > a and x < b)
    return max(0, (b - a) - max(lg, 0) - bi_bo(a, b))


# ───────── đoạn 3–6 phút cho video ngắn YouTube
ranh = [0.0]
LANG_DAI = [(x, y) for x, y in LANG if y - x >= 1.8]
for i, r in enumerate(rows):
    # whisper không để hở giữa các đoạn → khoảng nghỉ lấy từ silencedetect (mốc whisper trễ ~1 s nên xét ±2 s)
    nghi = max([y - x for x, y in LANG_DAI if r["a"] - 2.5 <= y <= r["a"] + 1.5] or [0])
    if (hit(CHUYEN, r["text"].lower()) and nghi >= 0.8) or nghi >= 2.5:
        ranh.append(r["a"])
ranh.append(TONG)
ranh = sorted(set(ranh))
khoi = [(ranh[i], ranh[i + 1]) for i in range(len(ranh) - 1)]
de = []
for i in range(len(khoi)):
    a = khoi[i][0]
    for j in range(i, len(khoi)):
        b = khoi[j][1]
        d = uoc_dai(a, b)
        if d > 6.2 * 60 or b - a > 11 * 60:
            break
        if d >= 3.0 * 60 and bi_bo(a, b) / (b - a) < 0.25:
            rr = [r for r in rows if a <= r["a"] < b and not r["ao"]]
            if not rr:
                continue
            top = sorted(rr, key=lambda r: -r["diem"])[:4]
            tt = sum(r["thu_tuc"] for r in rr) / max(len(rr), 1)
            bo_ti = bi_bo(a, b) / (b - a)
            dem = {}
            for r in rr:
                if r["loai"]: dem[r["loai"]] = dem.get(r["loai"], 0) + r["diem"]
            s = sum(r["diem"] for r in top) / 4 + 0.15 * sum(max(r["diem"], 0) for r in rr) / max(len(rr), 1) * 10 - tt * 4 - bo_ti * 10
            de.append({"a": a, "b": b, "dai": d, "diem": round(s, 2), "loai": max(dem, key=dem.get) if dem else "khác",
                       "cau_mo": top[0], "mo_dau": rr[0]["text"][:90], "ket": rr[-1]["text"][-90:]})
de.sort(key=lambda z: -z["diem"])
clip = []
for z in de:
    if all(z["b"] <= c["a"] + 15 or z["a"] >= c["b"] - 15 for c in clip):
        clip.append(z)
    if len(clip) >= 16:
        break
clip.sort(key=lambda z: z["a"])


def ts(t):
    t = int(t); return f"{t // 3600}:{t % 3600 // 60:02d}:{t % 60:02d}"


TEN = {"cau_dat": "câu đắt", "so_lieu": "con số", "cau_chuyen": "câu chuyện/case", "khung_buoc": "khung/N bước", "demo": "demo/thực hành",
       "feedback": "feedback học viên", "hoi_dap": "hỏi–đáp", None: "—", "khác": "khác"}
L = [f"# Đoạn hay & đoạn nên bỏ — {P.name}", "",
     "Ứng viên do `tim-doan-hay.py` chấm (lời whisper + năng lượng giọng" + (" + người nói ô webcam + màn hình đổi" if NGUOI or MAN else "") + ").",
     "Mốc whisper trễ khoảng 1 giây → nghe kiểm bằng `ngat-hoi.py` trước khi cắt. Logic: `references/tim-doan-hay.md`.", "",
     f"## 1 · Câu đắt cho hook / câu mở ({len(chon)})", "", "| Giờ gốc | Điểm | Loại | Người nói | Lời (whisper) |", "|---|---|---|---|---|"]
for r in chon:
    ng = {True: "người dạy", False: "**khách**", None: "?"}[r["chu_tri"]]
    L.append(f"| {ts(r['a'])}–{ts(r['b'])} | {r['diem']} | {TEN[r['loai']]} | {ng} | {r['text'][:110]} |")
fb = [r for r in rows if r["loai"] == "feedback" and not r["ao"]]
L += ["", f"## 2 · Feedback / khen của học viên, khách ({len(fb)})", "", "| Giờ gốc | Người nói | Lời |", "|---|---|---|"]
for r in fb[:25]:
    L.append(f"| {ts(r['a'])} | {({True: 'người dạy', False: '**khách**', None: '?'})[r['chu_tri']]} | {r['text'][:120]} |")
L += ["", f"## 3 · Đoạn 3–6 phút đề xuất cho video ngắn ({len(clip)})", "",
      "| # | Giờ gốc | Ước dài | Điểm | Loại | Câu mở gợi ý | Mở đầu … kết |", "|---|---|---|---|---|---|---|"]
for k, z in enumerate(clip, 1):
    L.append(f"| {k} | {ts(z['a'])}–{ts(z['b'])} | {z['dai'] / 60:.1f}′ | {z['diem']} | {TEN[z['loai']]} | "
             f"{ts(z['cau_mo']['a'])} {z['cau_mo']['text'][:60]} | {z['mo_dau'][:45]} … {z['ket'][-45:]} |")
L += ["", f"## 4 · Đoạn nên bỏ ({len(gop)})", "", "| Từ | Đến | Dài | Lý do |", "|---|---|---|---|"]
for z in gop:
    L.append(f"| {ts(z['a'])} | {ts(z['b'])} | {(z['b'] - z['a']) / 60:.1f}′ | {z['ly_do']} |")
(P / "nguon/doan-hay.md").write_text("\n".join(L) + "\n")
json.dump({"cau_dat": chon, "feedback": fb, "clip": clip, "bo": gop, "nang_trung_vi_db": MED},
          open(P / "nguon/doan-hay.json", "w"), ensure_ascii=False, indent=1, default=float)
print(f"câu đắt {len(chon)} · feedback {len(fb)} · đoạn 3–6′ {len(clip)} · đoạn bỏ {len(gop)} → nguon/doan-hay.md")

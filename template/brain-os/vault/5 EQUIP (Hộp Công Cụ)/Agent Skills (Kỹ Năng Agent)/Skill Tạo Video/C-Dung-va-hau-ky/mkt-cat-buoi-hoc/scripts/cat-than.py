#!/usr/bin/env python3
"""Tính các đoạn giữ lại của thân video → nguon/giu.json.

Dùng: cat-than.py <project>
Đọc nguon/cau-hinh.json:
  giu_lon      [[vào, ra, "lý do bỏ đoạn đứng TRƯỚC phần này"], …]  — phần GIỮ (giây gốc); giữa các phần là đoạn bỏ
  cuoi_ly_do   lý do bỏ đoạn cuối (sau phần giữ cuối)
  lang_toi_thieu  khoảng lặng dài hơn mức này thì rút (mặc định 1.0 s)
  giu_lang     [[vào, ra], …] — khoảng KHÔNG rút lặng (đoạn demo im lặng mà màn hình đang chạy); dung-than/dung-clip lót nhạc ở đây
Mốc giữ lớn tự bám vào khoảng lặng gần nhất (±1,6 s). Mọi mốc tròn theo khung hình để hình và tiếng dài bằng nhau.
Làm module: `moi(P, giây_gốc)` đổi giờ gốc → giờ trong thân video.
"""
import json, re, sys
from pathlib import Path

DE_LAI_DAU, DE_LAI_CUOI = 0.20, 0.22


def doc_lang(P):
    out, st = [], None
    for l in (P / "nguon/silence.txt").read_text().splitlines():
        m = re.search(r"silence_start: ([\d.]+)", l)
        if m: st = float(m.group(1))
        m = re.search(r"silence_end: ([\d.]+)", l)
        if m and st is not None: out.append((st, float(m.group(1)))); st = None
    return out


def bam(t, lang, xa=1.6):
    best = None
    for a, b in lang:
        if a - xa <= t <= b + xa:
            g = min(max(t, a), b)
            if best is None or abs(g - t) < best[0]:
                best = (abs(g - t), a, b)
    if not best:
        return t, False
    _, a, b = best
    if a <= t <= b:
        return t, True
    return ((a + b) / 2 if b - a < 0.6 else (a + 0.15 if t < a else b - 0.15)), True


def main(P):
    C = json.loads((P / "nguon/cau-hinh.json").read_text())
    FPS = C.get("fps", 30)
    lmin = C.get("lang_toi_thieu", 1.0)
    giu_lang = C.get("giu_lang", [])
    lang = doc_lang(P)
    khung = lambda t: round(t * FPS) / FPS
    giu, cb = [], []
    for a, b, *_ in C["giu_lon"]:
        a2, oka = bam(a, lang)
        b2, okb = bam(b, lang)
        if not oka: cb.append(f"mốc vào {a} không gần khoảng lặng → nghe kiểm bằng ngat-hoi.py")
        if not okb: cb.append(f"mốc ra {b} không gần khoảng lặng → nghe kiểm bằng ngat-hoi.py")
        cur = a2
        for s, e in lang:
            if e <= a2 or s >= b2:
                continue
            s2, e2 = max(s, a2), min(e, b2)
            if e2 - s2 < lmin or any(x <= s2 and e2 <= y for x, y in giu_lang):
                continue
            if s2 + DE_LAI_DAU > cur:
                giu.append([cur, s2 + DE_LAI_DAU])
            cur = max(cur, e2 - DE_LAI_CUOI)
        if b2 > cur:
            giu.append([cur, b2])
    g2 = []
    for a, b in giu:
        a, b = khung(a), khung(b)
        if b - a < 2 / FPS:
            continue
        if g2 and a - g2[-1][1] < 1.5 / FPS:
            g2[-1][1] = b
        else:
            g2.append([a, b])
    tong = sum(b - a for a, b in g2)
    json.dump({"fps": FPS, "giu": g2, "tong": round(tong, 3),
               "cat_lon": [{"ly_do": (x[2] if len(x) > 2 else ""), "giu_tu": x[0], "giu_den": x[1]} for x in C["giu_lon"]]
               + [{"ly_do": C.get("cuoi_ly_do", "")}]}, open(P / "nguon/giu.json", "w"), ensure_ascii=False, indent=1)
    print(f"{len(g2)} đoạn giữ · tổng {tong / 60:.1f} phút ({tong:.1f} s)")
    for c in cb:
        print("⚠", c)


def moi(P, t_goc, g=None):
    g = g or json.loads((Path(P) / "nguon/giu.json").read_text())["giu"]
    acc = 0.0
    for a, b in g:
        if t_goc < a:
            return acc
        if t_goc <= b:
            return acc + t_goc - a
        acc += b - a
    return acc


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser().resolve())

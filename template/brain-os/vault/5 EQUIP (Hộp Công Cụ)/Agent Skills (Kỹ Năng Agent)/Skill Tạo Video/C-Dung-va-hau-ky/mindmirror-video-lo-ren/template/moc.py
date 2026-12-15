"""seg.json (Whisper, mốc từng chữ) + loi.txt (lời đã sửa chính tả, mỗi dòng = 1 đoạn của seg.json)
→ timing.json: lines (câu + mốc từng chữ) và caps (cụm phụ đề ≤5 chữ, ngắt ở dấu câu).
Chạy từ thư mục dự án: python3 moc.py"""
import json, sys
from pathlib import Path
W = Path(__file__).parent
seg = json.loads((W / "seg.json").read_text())
TOTAL = json.loads((W / "du-an.json").read_text())["total"]
LOI = [l.strip() for l in (W / "loi.txt").read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]
if len(LOI) != len(seg):
    sys.exit(f"loi.txt có {len(LOI)} dòng nhưng seg.json có {len(seg)} đoạn — mỗi dòng phải ứng đúng một đoạn")
lines = []
for txt, sg in zip(LOI, seg):
    # dòng bắt đầu bằng "+" = đoạn Whisper này nối tiếp câu trước (Whisper hay cắt đôi một câu)
    noi = txt.startswith("+"); txt = txt.lstrip("+ ").strip()
    # chiếu chữ đã sửa lên mốc Whisper theo tỉ lệ vị trí trong đoạn
    ww = sg["words"]; toks = txt.split(); n, m = len(toks), len(ww)
    words = []
    for k, tk in enumerate(toks):
        a = ww[min(m - 1, int(k * m / n))]
        j = int((k + 1) * m / n) - 1 if int((k + 1) * m / n) > int(k * m / n) else int(k * m / n)
        b = ww[min(m - 1, j)]
        words.append({"w": tk, "s": round(a["start"], 3), "e": round(max(b["end"], a["start"] + 0.08), 3)})
    if noi and lines:
        L = lines[-1]; L["txt"] += " " + txt; L["words"] += words; L["e"] = round(min(sg["end"], TOTAL - 0.1), 3)
    else:
        lines.append({"txt": txt, "s": round(sg["start"], 3), "e": round(min(sg["end"], TOTAL - 0.1), 3), "words": words})
caps = []
for li, l in enumerate(lines):
    cur = []
    for k, w in enumerate(l["words"]):
        cur.append(w)
        if len(cur) >= 5 or w["w"][-1] in ",.?!—" or (len(cur) >= 3 and k + 1 < len(l["words"]) and l["words"][k + 1]["w"] == "—"):
            caps.append({"li": li, "words": cur}); cur = []
    if cur: caps.append({"li": li, "words": cur})
for i, c in enumerate(caps):
    c["s"] = c["words"][0]["s"] - 0.05
    nxt = caps[i + 1]["words"][0]["s"] - 0.05 if i + 1 < len(caps) else TOTAL - 0.1
    c["e"] = min(nxt, c["words"][-1]["e"] + 0.6)
json.dump({"total": TOTAL, "lines": lines, "caps": caps}, open(W / "timing.json", "w"), ensure_ascii=False, indent=1)
print(len(lines), "câu,", len(caps), "cụm phụ đề")
for i, l in enumerate(lines): print(f'{i:2d} {l["s"]:6.2f} {l["e"]:6.2f} {l["txt"][:60]}')

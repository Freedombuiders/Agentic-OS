"""Giải mã sâu 1 video mẫu: cắt cảnh, lời theo chữ (bỏ đoạn bịa khi chỉ có nhạc), nhịp, lưới khung.
python -I giai_ma.py <mp4>... -> giai-ma/<id>.json, giai-ma/luoi-<id>.jpg (1 khung/giây), giai-ma/hook-<id>.jpg (3 s đầu, 4 khung/giây)"""
import json, os, re, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.makedirs("giai-ma", exist_ok=True)
from kiem import khung, ghep, do_dai
from chep import chep

def cat_canh(f):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-vf", "select='gt(scene,0.28)',showinfo", "-an", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="ignore")
    return [round(float(x), 2) for x in re.findall(r"pts_time:([\d.]+)", r.stderr)]

def am(f):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-af", "ebur128", "-f", "null", "-"],
                       capture_output=True, text=True, encoding="utf-8", errors="ignore")
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
    return float(m[-1]) if m else None

for f in sys.argv[1:]:
    vid = os.path.basename(f).split(".")[0]
    info = do_dai(f)
    dur = float(info["format"]["duration"])
    st = [s for s in info["streams"] if s.get("width")][0]
    cuts = cat_canh(f)
    loi = chep(f, luu=False)
    # Whisper bịa câu khi chỉ có nhạc: bỏ câu quen thuộc kiểu "subscribe", "Ghiền Mì Gõ"
    loi = [s for s in loi if not re.search(r"subscribe|Ghiền Mì Gõ|đăng ký kênh|like và", s["text"], re.I)]
    so_chu = sum(len(s["words"]) for s in loi)
    noi = sum(s["e"] - s["s"] for s in loi)
    out = {"id": vid, "dur": round(dur, 2), "size": [st["width"], st["height"]], "lufs": am(f),
           "cuts": cuts, "so_canh": len(cuts) + 1, "giay_moi_canh": round(dur / (len(cuts) + 1), 2),
           "chu_moi_giay": round(so_chu / noi, 2) if noi else 0, "loi_bat_dau": loi[0]["s"] if loi else None,
           "loi": [[s["s"], s["e"], s["text"]] for s in loi]}
    json.dump(out, open(f"giai-ma/{vid}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    ghep(khung(f, [i + 0.0 for i in range(int(dur))], rong=216), 10, f"giai-ma/luoi-{vid}.jpg")
    ghep(khung(f, [i / 4 for i in range(12)], rong=270), 6, f"giai-ma/hook-{vid}.jpg")
    print(vid, "xong", out["dur"], "s", out["so_canh"], "cảnh", flush=True)

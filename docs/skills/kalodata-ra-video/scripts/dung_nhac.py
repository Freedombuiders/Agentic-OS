"""Dựng video KHÔNG LỜI: nối clip, bỏ tiếng gốc, thêm nhạc, chữ to kiểu TikTok, chuẩn -14 LUFS, 1080×1920.

python -I dung_nhac.py cau-hinh.json
cau-hinh.json:
{"ra": "out.mp4", "fps": 24, "nhac": "nhac.mp3", "nhac_tu": 0, "tieng_goc": 0.15,
 "clips": [{"file": "c1.mp4", "tu": 0.3, "den": 7.8}, ...],
 "chu": [{"tu": 0.2, "den": 3.6, "dong": ["dòng 1", "dòng 2"], "vang": ["từ tô vàng"]}, ...]}
Mốc "chu" tính trên video thành phẩm. Mỗi dòng tối đa 18 ký tự. tieng_goc: âm lượng tiếng gốc của clip (0 = bỏ hẳn).
"""
import json, os, subprocess, sys, unicodedata

FONTS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "fonts")
MAX_KT = 18
VANG = "&H4FC7F5&"


def chay(cmd):
    subprocess.run(cmd, check=True)


def gio(t):
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def tao_ass(chu):
    head = ("[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n\n[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\n"
            "Style: C,Be Vietnam Pro SemiBold,98,&H00FFFFFF,&H00000000,&H80000000,1,1,8,2,8,50,50,320\n\n"
            "[Events]\nFormat: Layer, Start, End, Style, Text\n")
    ev = []
    for c in chu:
        dong = []
        for d in c["dong"]:
            d = unicodedata.normalize("NFC", d)
            for v in c.get("vang", []):
                d = d.replace(v, "{\\c" + VANG + "}" + v + "{\\c&HFFFFFF&}")
            dong.append(d)
        hieu_ung = "{\\fad(120,150)\\fscx92\\fscy92\\t(0,160,\\fscx100\\fscy100)}"
        if "y" in c:  # tâm chữ theo tỉ lệ chiều cao khung (0..1), khi chữ mặc định sẽ đè mặt người
            hieu_ung = "{\\an5\\pos(540," + str(round(c["y"] * 1920)) + ")}" + hieu_ung
        ev.append(f"Dialogue: 0,{gio(c['tu'])},{gio(c['den'])},C,{hieu_ung}" + "\\N".join(dong))
    return head + "\n".join(ev) + "\n"


def do_am(file):
    """Chuẩn -14 LUFS hai lượt (chép từ dung.py)."""
    e = subprocess.run(["ffmpeg", "-hide_banner", "-i", file, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    m = json.loads(e[e.rindex("{"):e.rindex("}") + 1])
    return (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
            f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,"
            "aresample=48000")


def main():
    cfg = json.load(open(sys.argv[1], encoding="utf-8"))
    dai = [d for c in cfg["chu"] for d in c["dong"] if len(unicodedata.normalize("NFC", d)) > MAX_KT]
    if dai:
        sys.exit(f"dòng chữ quá {MAX_KT} ký tự, ngắt lại: {dai}")
    fps = cfg.get("fps", 24)
    tam = "_tam_" + os.path.splitext(os.path.basename(cfg["ra"]))[0]
    os.makedirs(tam, exist_ok=True)
    parts, t = [], 0.0
    for i, c in enumerate(cfg["clips"]):
        p = os.path.join(tam, f"p{i}.mp4")
        chay(["ffmpeg", "-v", "error", "-y", "-ss", str(c["tu"]), "-to", str(c["den"]), "-i", c["file"],
              "-vf", f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps={fps}",
              "-af", "aresample=48000", "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-c:a", "aac", p])
        parts.append(p)
        t += c["den"] - c["tu"]
    with open(os.path.join(tam, "ds.txt"), "w", encoding="utf-8") as f:
        f.writelines(f"file '{os.path.abspath(p)}'\n" for p in parts)
    noi = os.path.join(tam, "noi.mp4")
    chay(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", os.path.join(tam, "ds.txt"), "-c", "copy", noi])
    ass = os.path.join(tam, "chu.ass")
    open(ass, "w", encoding="utf-8").write(tao_ass(cfg["chu"]))
    g = cfg.get("tieng_goc", 0.15)
    mix = (f"[0:a]volume={g}[g];[1:a]atrim=0:{t:.2f},afade=t=in:d=0.3,afade=t=out:st={max(t - 1.2, 0):.2f}:d=1.2[n];"
           f"[g][n]amix=inputs=2:normalize=0[a]")
    # Trộn ra WAV trước rồi chuẩn -14 LUFS hai lượt (đo rồi chỉnh tuyến tính) như dung.py: một lượt loudnorm
    # cho V4 ra -14.8 LUFS, đỉnh +0.1 dBFS (14/12/2026).
    wav = os.path.join(tam, "tron.wav")
    chay(["ffmpeg", "-v", "error", "-y", "-i", noi, "-ss", str(cfg.get("nhac_tu", 0)), "-i", cfg["nhac"],
          "-filter_complex", mix, "-map", "[a]", "-t", f"{t:.2f}", wav])
    ass_f = ass.replace("\\", "/")  # đường dẫn tương đối, như dung.py (ổ đĩa "C:" làm hỏng bộ lọc)
    font_f = FONTS.replace("\\", "/").replace(":", "\\:")
    chay(["ffmpeg", "-v", "error", "-y", "-i", noi, "-i", wav,
          "-filter_complex", f"[0:v]ass={ass_f}:fontsdir='{font_f}'[v];[1:a]{do_am(wav)},alimiter=limit=0.82:level=false:attack=3:release=60[a]",
          "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-t", f"{t:.2f}", cfg["ra"]])
    print("xong", cfg["ra"], f"{t:.2f}s")


if __name__ == "__main__":
    main()

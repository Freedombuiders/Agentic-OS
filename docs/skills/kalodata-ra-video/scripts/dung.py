"""Dựng video "hai chị em AI": cắt + nối clip, phụ đề hiện từng chữ theo giọng, chuẩn -14 LUFS.

python -I dung.py cau-hinh.json
cau-hinh.json:
{"ra": "out.mp4", "fps": 24,
 "clips": [{"file": "c1.mp4", "tu": 0.5, "den": 9.4, "cau": ["câu A|ngắt dòng ở dấu |", "câu B"]}, ...],
 "tu_khoa": ["che bụng", "bình luận 01"],
 "chen": [{"file": "b1.mp4", "tu": 0, "den": 3.4, "luc": 1.1}]}   # tuỳ chọn: hình cảnh B đè lên từ giây "luc", tiếng gốc chạy liền
Mốc giờ từng chữ lấy từ Whisper, chữ hiển thị lấy từ kịch bản. Mỗi đoạn giữa hai dấu | tối đa MAX_KT ký tự.
Chạy bằng Python có faster-whisper + opencv (venv ~/.venvs/u40-asr).
"""
import difflib, json, os, re, shutil, subprocess, sys, unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from chep import chep  # noqa: E402

FONTS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "fonts")
GIU_CUOI = 0.45  # giây tối thiểu chữ cuối dòng còn trên màn hình
MAX_KT = 22       # ký tự tối đa một dòng
Y_TAM = 1395      # tâm dòng phụ đề (72,7% chiều cao, như video mẫu)
VANG = "&H4FC7F5&"  # #F5C74F dạng BGR của ASS


def chay(cmd):
    subprocess.run(cmd, check=True)


def chuan(w):
    w = unicodedata.normalize("NFD", w.lower())
    w = "".join(c for c in w if unicodedata.category(c) != "Mn").replace("đ", "d")
    return re.sub(r"[^a-z0-9]", "", w)


def can_tu(kb_words, asr_words):
    """Gán mốc giờ cho từng chữ kịch bản theo chữ Whisper; chữ không khớp thì nội suy."""
    a = [chuan(w) for w in kb_words]
    b = [chuan(w["w"]) for w in asr_words]
    t = [None] * len(a)
    for blk in difflib.SequenceMatcher(None, a, b, autojunk=False).get_matching_blocks():
        for k in range(blk.size):
            t[blk.a + k] = (asr_words[blk.b + k]["s"], asr_words[blk.b + k]["e"])
    # nội suy chỗ trống
    known = [i for i, x in enumerate(t) if x]
    for i in range(len(t)):
        if t[i]:
            continue
        L = max([k for k in known if k < i], default=None)
        R = min([k for k in known if k > i], default=None)
        if L is not None and R is not None:
            s0, s1 = t[L][1], t[R][0]
            f = (i - L) / (R - L)
            st = s0 + (s1 - s0) * f
        elif L is not None:
            st = t[L][1] + 0.25 * (i - L)
        else:
            st = max(t[R][0] - 0.25 * (R - i), 0)
        t[i] = (st, st + 0.2)
    return t


def nhom_dong(words, times, cau_id):
    """Gom chữ thành dòng ≤ MAX_KT ký tự, không vượt ranh giới câu."""
    out, cur = [], []
    for i, w in enumerate(words):
        if cur and (cau_id[i] != cau_id[cur[-1]] or len(" ".join(words[j] for j in cur + [i])) > MAX_KT):
            out.append(cur); cur = []
        cur.append(i)
    if cur:
        out.append(cur)
    return out


def thong_ke(file, t0, t1, n=6):
    """Trung bình và độ lệch chuẩn từng kênh RGB trên n khung trong [t0, t1]."""
    import cv2, numpy as np
    cap, px = cv2.VideoCapture(file), []
    for k in range(n):
        cap.set(cv2.CAP_PROP_POS_MSEC, (t0 + (t1 - t0) * k / max(n - 1, 1)) * 1000)
        ok, im = cap.read()
        if ok:
            px.append(im[:, :, ::-1].reshape(-1, 3)[::7].astype(float))
    px = np.concatenate(px)
    return px.mean(0), px.std(0)


def can_mau(clips):
    """AI tạo clip sau từ khung cuối clip trước nhưng màu trôi dần (ngả xanh, sáng lên).
    Cân từng clip để đầu clip khớp màu cuối clip trước (đã cân). Trả về bộ lọc lutrgb cho từng clip."""
    loc, m_truoc, s_truoc = [], None, None
    for c in clips:
        m_dau, s_dau = thong_ke(c["file"], c["tu"], c["tu"] + 0.5)
        m_cuoi, s_cuoi = thong_ke(c["file"], c["den"] - 0.5, c["den"])
        if m_truoc is None:
            k, m_src, m_dst = [1.0] * 3, m_dau, m_dau
            loc.append("")
        else:
            k = [min(max(s_truoc[j] / s_dau[j], 0.92), 1.08) for j in range(3)]
            m_src, m_dst = m_dau, m_truoc
            loc.append("lutrgb=" + ":".join(
                f"{ch}='clip((val-{m_src[j]:.2f})*{k[j]:.4f}+{m_dst[j]:.2f},0,255)'" for j, ch in enumerate("rgb")) + ",")
        # màu cuối clip này sau khi cân, làm đích cho clip sau
        m_truoc = [(m_cuoi[j] - m_src[j]) * k[j] + m_dst[j] for j in range(3)]
        s_truoc = [s_cuoi[j] * k[j] for j in range(3)]
    return loc


def ts(t):
    t = max(t, 0)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def la_tu_khoa(words, tu_khoa):
    """Đánh dấu chữ thuộc cụm từ khoá."""
    flag = [False] * len(words)
    n = [chuan(w) for w in words]
    for k in tu_khoa:
        kk = [chuan(x) for x in unicodedata.normalize("NFC", k).split()]
        for i in range(len(n) - len(kk) + 1):
            if n[i:i + len(kk)] == kk:
                for j in range(i, i + len(kk)):
                    flag[j] = True
    return flag


def tao_ass(words, times, cau_id, tu_khoa, tong):
    head = f"""[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Be Vietnam Pro SemiBold,70,&H00FFFFFF,&H00FFFFFF,&H30000000,&H90000000,0,0,0,0,100,100,0,0,1,5,2.5,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    kw = la_tu_khoa(words, tu_khoa)
    dong = nhom_dong(words, times, cau_id)
    # chữ cuối mỗi dòng hiện đủ GIU_CUOI giây (giọng đọc nhanh làm "02" chỉ thoáng qua): lùi dòng sau nếu cần
    times = list(times)
    for g, g2 in zip(dong, dong[1:]):
        som = times[g[-1]][0] + GIU_CUOI
        for i in g2:
            if times[i][0] >= som:
                break
            times[i] = (som, max(times[i][1], som + 0.1))
            som += 0.08
    ev = []
    for gi, g in enumerate(dong):
        start = times[g[0]][0] - 0.06
        end_g = min(times[g[-1]][1] + 0.35, tong)
        if gi + 1 < len(dong):  # tắt hẳn trước khi dòng sau hiện, kể cả khi mốc Whisper chồng nhau
            end_g = min(end_g, times[dong[gi + 1][0]][0] - 0.07)
        end_g = max(end_g, max(times[i][0] for i in g) + 0.05)
        # các mốc: mỗi chữ hiện ra đúng lúc được nói
        moc = [max(times[i][0] - 0.06, start) for i in g] + [end_g]
        for k in range(len(g)):
            a, b = moc[k], moc[k + 1]
            if b - a < 0.02:
                continue
            parts = []
            for j, i in enumerate(g):
                chu = words[i].rstrip(".,") if i == g[-1] else words[i]  # bỏ dấu chấm/phẩy cuối dòng
                mau = f"\\c{VANG}" if kw[i] else "\\c&HFFFFFF&"
                if j < k:
                    parts.append(f"{{{mau}\\alpha&H00&}}{chu}")
                elif j == k:
                    parts.append(f"{{{mau}\\alpha&HFF&\\t(0,110,\\alpha&H00&)}}{chu}")
                else:
                    parts.append(f"{{\\alpha&HFF&}}{chu}")
            ev.append(f"Dialogue: 0,{ts(a)},{ts(b)},Sub,,0,0,0,,{{\\an5\\pos(540,{Y_TAM})\\blur2.5}}" + " ".join(parts))
    return head + "\n".join(ev) + "\n"


def do_am(file):
    """Chuẩn -14 LUFS hai lượt: đo trước rồi chỉnh tuyến tính (một lượt hay hụt ~1 LU với clip ngắn)."""
    e = subprocess.run(["ffmpeg", "-hide_banner", "-i", file, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    m = json.loads(e[e.rindex("{"):e.rindex("}") + 1])
    return (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
            f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,"
            "aresample=48000")


def main():
    sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
    cfg = json.load(open(sys.argv[1], encoding="utf-8"))
    dai = [d for c in cfg["clips"] for cau in c["cau"] for d in unicodedata.normalize("NFC", cau).split("|") if len(d.strip()) > MAX_KT]
    if dai:  # dòng dài sẽ bị cắt tự động, sinh chữ mồ côi: bắt chia lại trước khi dựng
        sys.exit(f"Dòng phụ đề quá {MAX_KT} ký tự, chia lại bằng dấu |: {dai}")
    fps = cfg.get("fps", 24)
    tam = "_tam_" + os.path.splitext(os.path.basename(cfg["ra"]))[0]
    os.makedirs(tam, exist_ok=True)
    parts, t = [], 0.0
    loc_mau = can_mau(cfg["clips"]) if cfg.get("can_mau", True) else [""] * len(cfg["clips"])
    for i, c in enumerate(cfg["clips"]):
        p = f"{tam}/p{i}.mkv"
        chay(["ffmpeg", "-v", "error", "-y", "-ss", str(c["tu"]), "-to", str(c["den"]), "-i", c["file"],
              "-vf", f"{loc_mau[i]}scale=1080:1920:flags=lanczos:force_original_aspect_ratio=increase,crop=1080:1920,fps={fps},format=yuv420p",
              "-af", "aresample=48000,afade=t=in:d=0.03", "-c:v", "libx264", "-crf", "14", "-preset", "fast",
              "-c:a", "pcm_s16le", p])
        parts.append(p); t += c["den"] - c["tu"]
    noi = f"{tam}/noi.mkv"
    with open(f"{tam}/ds.txt", "w", encoding="utf-8") as f:
        f.writelines(f"file '{os.path.basename(p)}'\n" for p in parts)
    chay(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{tam}/ds.txt", "-c", "copy", noi])
    if cfg.get("chen"):  # cảnh B: thay hình từ giây "luc" (theo thành phẩm), tiếng của clip chính chạy liền
        # Cắt hình thành từng đoạn (chính / B) tính bằng số khung rồi nối; overlay nhiều lớp từng treo ffmpeg (framesync).
        n_tong, doan, cur = round(t * fps), [], 0
        for c in sorted(cfg["chen"], key=lambda c: c["luc"]):
            a = round(c["luc"] * fps)
            n = min(round((c["den"] - c["tu"]) * fps), n_tong - a)
            if a > cur:
                doan.append((noi, cur / fps, a - cur))
            doan.append((c["file"], c["tu"], n))
            cur = a + n
        if cur < n_tong:
            doan.append((noi, cur / fps, n_tong - cur))
        vs = []
        for k, (f, a, n) in enumerate(doan):
            v = f"{tam}/v{k}.mkv"
            chay(["ffmpeg", "-v", "error", "-y", "-ss", f"{a:.3f}", "-i", f, "-an", "-frames:v", str(n),
                  "-vf", f"scale=1080:1920:flags=lanczos:force_original_aspect_ratio=increase,crop=1080:1920,fps={fps},format=yuv420p",
                  "-c:v", "libx264", "-crf", "14", "-preset", "fast", v])
            vs.append(v)
        with open(f"{tam}/ds2.txt", "w", encoding="utf-8") as f:
            f.writelines(f"file '{os.path.basename(v)}'\n" for v in vs)
        hinh, noi2 = f"{tam}/hinh.mkv", f"{tam}/noi2.mkv"
        chay(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{tam}/ds2.txt", "-c", "copy", hinh])
        chay(["ffmpeg", "-v", "error", "-y", "-i", hinh, "-i", noi, "-map", "0:v", "-map", "1:a", "-c", "copy", noi2])
        noi = noi2
    # mốc giờ từng chữ
    asr = chep(noi)
    asr_words = [w for s in asr for w in s["words"] if w["w"].strip()]
    words, cau_id = [], []
    for ci, c in enumerate(cfg["clips"]):
        for si, cau in enumerate(c["cau"]):
            for di, doan in enumerate(unicodedata.normalize("NFC", cau).split("|")):  # "|" = ngắt dòng
                for w in doan.split():
                    words.append(w); cau_id.append((ci, si, di))
    times = can_tu(words, asr_words)
    with open(f"{tam}/go.ass", "w", encoding="utf-8") as f:
        f.write(tao_ass(words, times, cau_id, cfg.get("tu_khoa", []), t))
    json.dump([{"w": w, "s": round(a, 2), "e": round(b, 2)} for w, (a, b) in zip(words, times)],
              open(f"{tam}/moc-chu.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    ass = f"{tam}/go.ass".replace("\\", "/")
    fdir = FONTS.replace("\\", "/").replace(":", "\\:")
    chay(["ffmpeg", "-v", "error", "-y", "-i", noi, "-vf", f"ass={ass}:fontsdir='{fdir}'",
          "-af", do_am(noi),
          "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", cfg["ra"]])
    shutil.rmtree(tam, ignore_errors=True)
    print("xong", cfg["ra"], f"{t:.2f}s")


if __name__ == "__main__":
    main()

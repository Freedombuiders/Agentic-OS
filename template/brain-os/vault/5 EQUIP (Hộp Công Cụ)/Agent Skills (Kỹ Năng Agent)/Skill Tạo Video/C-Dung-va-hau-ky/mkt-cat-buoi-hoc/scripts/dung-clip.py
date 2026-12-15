#!/usr/bin/env python3
"""Cắt video ngắn 3–6 phút (16:9, YouTube / Facebook) từ buổi học.

Mỗi video: CÂU MỞ (câu đắt nhất trong chính đoạn) → chớp trắng + tiếng vút → NỘI DUNG (khoảng lặng đã rút như thân)
→ đoạn kết 3 giây. Thanh tiêu đề hiện từ 0,3 s tới hết câu mở + 3 s. Nhạc nền tự thêm theo luật (references/nhac-nen.md):
  nhac "mo"    — nhạc nhấn dưới câu mở, tắt dần sau cú chớp (mặc định cho bài giảng, demo có lời)
  nhac "nen"   — nhạc lót cả video ~ −20 dB dưới giọng, tự hạ khi có lời (câu chuyện, feedback, có đoạn demo im lặng)
  nhac "khong" — không nhạc;  "auto" (mặc định) = "nen" nếu loai ∈ {cau_chuyen, feedback} hoặc đoạn có giu_lang, còn lại "mo"

Dùng: dung-clip.py <project> <thư mục tạm> <thư mục ra> [số video …]
Đọc nguon/cau-hinh.json → clip: [{so, ten, tieu_de, loai, nhac, cau_mo: [[vào, ra]…], noi_dung: [[vào, ra]…]}]
  mốc noi_dung là số → bám khoảng lặng ≥ 0,8 s gần nhất (±8 s); chuỗi "=giây" → mốc đã nghe kiểm, giữ nguyên.
  nhan_tieu_de · nhac {mo, nen} (đường dẫn trong project) · outro (mặc định đoạn kết 16:9 trên Drive)
Ra: <thư mục ra>/NN — <ten>.mp4 · nguon/clip-ngan.json
"""
import json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

P = Path(sys.argv[1]).expanduser().resolve()
C = json.loads((P / "nguon/cau-hinh.json").read_text())
SRC = C["src"]
FPS = C.get("fps", 30)
OUTRO = C.get("outro") or ("/Users/TEN-MAY-CUA-BAN/Library/CloudStorage/GoogleDrive-EMAIL-CUA-BAN/My Drive/Hoang Video/"
                           "00 Dùng chung/TH_YouTube_Outro-Theo-Doi_16x9_v01_20261030.mp4")
G = json.loads((P / "nguon/giu.json").read_text())["giu"]
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
WHOOSH = P / "assets/sfx/whoosh-cinematic.mp3"
NHAN = C.get("nhan_tieu_de", "TONY HOANG<i>/</i>AI &amp; GROWTH")


def lang():
    out, st = [], None
    for l in (P / "nguon/silence.txt").read_text().splitlines():
        m = re.search(r"silence_start: ([\d.]+)", l)
        if m: st = float(m.group(1))
        m = re.search(r"silence_end: ([\d.]+)", l)
        if m and st is not None: out.append((st, float(m.group(1)))); st = None
    return out


LANG = lang()
khung = lambda t: round(t * FPS) / FPS


def bam_lang(t, xa=8.0):
    best = None
    for a, b in LANG:
        if b - a >= 0.8:
            m = (a + b) / 2
            if abs(m - t) <= xa and (best is None or abs(m - t) < abs(best - t)):
                best = m
    return best if best is not None else t


def doan_noi_dung(spans):
    out = []
    for a, b in spans:
        a = float(a[1:]) if isinstance(a, str) else bam_lang(a)
        b = float(b[1:]) if isinstance(b, str) else bam_lang(b)
        for x, y in G:
            x2, y2 = max(x, a), min(y, b)
            if y2 - x2 >= 2 / FPS:
                out.append([khung(x2), khung(y2)])
    return out


def font_dir():
    for d in [P / "assets/fonts", Path.home() / "Developer/GitHub/tony-brain/_ASSETS/Attachments/Brand/Tony Hoang/04-fonts"]:
        if (d / "BeVietnamPro-Bold.ttf").exists():
            return d
    sys.exit("thiếu font Be Vietnam Pro trong assets/fonts")


def the_tieu_de(td, png):
    f = font_dir().as_uri()
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{{font-family:BVP;src:url('{f}/BeVietnamPro-Bold.ttf');font-weight:700}}
@font-face{{font-family:BVP;src:url('{f}/BeVietnamPro-ExtraBold.ttf');font-weight:800}}
html,body{{margin:0;width:1920px;height:1080px;background:transparent;overflow:hidden}}
.the{{position:absolute;left:48px;bottom:56px;max-width:1500px;border-radius:20px;overflow:hidden;box-shadow:0 16px 44px rgba(10,8,30,.5);display:flex}}
.vach{{width:16px;background:#6F00FF}} .chu{{background:rgba(19,22,40,.95);padding:20px 34px 24px 28px}}
.nhan{{font:700 19px/1 BVP;letter-spacing:.16em;color:#C9A7FF;margin-bottom:12px;white-space:nowrap}}
.nhan i{{font-style:normal;color:#8d8fa3;margin:0 .45em}} .td{{font:800 50px/1.18 BVP;color:#fff}}
</style></head><body><div class="the"><div class="vach"></div><div class="chu">
<div class="nhan">{NHAN}</div><div class="td">{td}</div></div></div></body></html>"""
    h = Path(tempfile.mkdtemp()) / "t.html"
    h.write_text(html)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1920,1080",
                    "--default-background-color=00000000", f"--screenshot={png}", h.as_uri()], check=True, capture_output=True)


def nhom_doan(ranges, toi_da=45):
    out, cur = [], []
    for r in ranges:
        if cur and (r[0] < cur[-1][1] or len(cur) >= toi_da or r[0] - cur[-1][1] > 600):
            out.append(cur); cur = []
        cur.append(r)
    if cur: out.append(cur)
    return out


def ma_nhom(k, grp, tmp):
    gs, ge = grp[0][0], grp[-1][1]
    sel = "+".join(f"between(n\\,{round((a - gs) * FPS)}\\,{round((b - gs) * FPS) - 1})" for a, b in grp)
    fg = tmp / f"n{k:02d}.txt"
    fg.write_text(f"[0:v]select='{sel}',setpts=N/{FPS}/TB,format=yuv420p[v];"
                  f"[0:a]aresample=48000,asetnsamples=n={48000 // FPS}:p=0,aselect='{sel}',asetpts=N/SR/TB[a]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{gs:.4f}", "-t", f"{ge - gs + 0.5:.4f}", "-i", SRC,
                    "-/filter_complex", str(fg), "-map", "[v]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "15",
                    "-r", str(FPS), "-pix_fmt", "yuv420p", "-an", str(tmp / f"n{k:02d}.mp4"),
                    "-map", "[a]", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(tmp / f"n{k:02d}.wav")], check=True)


def loudnorm():
    j = json.loads((P / "nguon/loudnorm-do.json").read_text())
    return (f"highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
            f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,aresample=48000")


def kieu_nhac(c, nd):
    k = c.get("nhac", "auto")
    if k != "auto":
        return k
    co_lang = any(x < b and a < y for a, b in C.get("giu_lang", []) for x, y in nd)
    return "nen" if c.get("loai") in ("cau_chuyen", "feedback") or co_lang else "mo"


def dung(c, tam, ra_dir):
    so, ten, td = c["so"], c["ten"], c["tieu_de"]
    tmp = Path(tam) / f"c{so:02d}"
    tmp.mkdir(parents=True, exist_ok=True)
    mo_r = [[khung(a), khung(b)] for a, b in c["cau_mo"]]
    nd_r = doan_noi_dung(c["noi_dung"])
    t_mo = sum(b - a for a, b in mo_r)
    groups = [[r] for r in mo_r] + nhom_doan(nd_r)     # mỗi mảnh câu mở một nhóm cho chắc thứ tự
    for k, g in enumerate(groups):
        ma_nhom(k, g, tmp)
    for kind in ("v", "a"):
        ext = "mp4" if kind == "v" else "wav"
        (tmp / f"{kind}.txt").write_text("".join(f"file '{tmp / f'n{k:02d}.{ext}'}'\n" for k in range(len(groups))))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(tmp / f"{kind}.txt"), "-c", "copy",
                        str(tmp / f"{kind}.{ext}")], check=True)
    png = tmp / "tieu-de.png"
    the_tieu_de(td, png)
    d = t_mo + sum(b - a for a, b in nd_r)
    hien = t_mo + 3.0
    nk = kieu_nhac(c, nd_r)
    nhac = C.get("nhac", {})
    src_nhac = nhac.get("nen" if nk == "nen" else "mo")
    if nk != "khong" and not (src_nhac and (P / src_nhac).exists()):
        print(f"⚠ #{so}: thiếu tệp nhạc '{src_nhac}' → bỏ nhạc"); nk = "khong"
    f = (f"[0:v]fps={FPS},settb=1/{FPS}[v0];"
         f"[2:v]format=rgba,fade=in:st=0:d=0.35:alpha=1,fade=out:st={hien - 0.45:.3f}:d=0.45:alpha=1,setpts=PTS+0.3/TB[tt];"
         f"[v0][tt]overlay=0:0:eof_action=pass:format=auto[v1];"
         f"color=white:s=1920x1080:r={FPS}:d=0.5,format=rgba,fade=in:st=0:d=0.06:alpha=1,fade=out:st=0.08:d=0.32:alpha=1,"
         f"setpts=PTS+{max(t_mo - 0.06, 0):.3f}/TB[fl];[v1][fl]overlay=0:0:eof_action=pass:format=auto,fps={FPS},settb=1/{FPS},format=yuv420p[v2];"
         f"[4:v]fps={FPS},scale=1920:1080,setsar=1,format=yuv420p,settb=1/{FPS}[vo];"
         f"[v2][vo]xfade=transition=fade:duration=0.3:offset={d - 0.3:.3f}[v];"
         f"[1:a]{loudnorm()}[a0];[3:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.35,adelay={int(max(t_mo - 0.25, 0) * 1000)}:all=1[wh];")
    ins = ["-i", str(tmp / "v.mp4"), "-i", str(tmp / "a.wav"), "-loop", "1", "-framerate", str(FPS), "-t", f"{hien:.3f}", "-i", str(png),
           "-i", str(WHOOSH), "-i", OUTRO]
    if nk == "khong":
        f += "[a0][wh]amix=inputs=2:normalize=0:duration=first[a1];"
    else:
        ins += ["-stream_loop", "-1", "-i", str(P / src_nhac)]
        if nk == "mo":   # nhấn dưới câu mở, tắt dần 1,2 s sau cú chớp
            vol = f"0.80*clip(({t_mo + 1.2:.2f}-t)/1.2\\,0\\,1)"
        else:            # lót cả video, mạnh hơn ở câu mở, tắt dần 2 s trước đoạn kết
            vol = f"(0.17+0.58*clip(({t_mo + 1.0:.2f}-t)/1.0\\,0\\,1))*clip(({d - 0.5:.2f}-t)/2.0\\,0\\,1)"
        f += (f"[a0]asplit=2[vo1][key];[5:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{d:.3f},afade=t=in:d=0.4,"
              f"volume='{vol}':eval=frame[m0];[m0][key]sidechaincompress=threshold=0.05:ratio=3:attack=20:release=400[m];"
              f"[vo1][wh][m]amix=inputs=3:normalize=0:duration=first[a1];")
    f += "[4:a]aresample=48000,aformat=channel_layouts=stereo[ao];[a1][ao]acrossfade=d=0.3[a]"
    ra = Path(ra_dir) / f"{so:02d} — {ten}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", f, "-map", "[v]", "-map", "[a]",
                    "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-pix_fmt", "yuv420p", "-g", "60",
                    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", str(ra)], check=True)
    dur = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(ra)]))
    print(f"{so:02d} xong · câu mở {t_mo:.1f}s · nhạc {nk} · tệp {dur / 60:.2f} phút · {ra.name}", flush=True)
    return {"so": so, "ten": ten, "tieu_de": td, "nhac": nk, "cau_mo": mo_r, "noi_dung_goc": c["noi_dung"], "doan": len(nd_r), "dai": round(dur, 2)}


if __name__ == "__main__":
    tam, ra_dir = sys.argv[2], sys.argv[3]
    Path(ra_dir).mkdir(parents=True, exist_ok=True)
    chon = {int(x) for x in sys.argv[4:]} or {c["so"] for c in C["clip"]}
    with ThreadPoolExecutor(3) as ex:
        kq = list(ex.map(lambda c: dung(c, tam, ra_dir), [c for c in C["clip"] if c["so"] in chon]))
    f = P / "nguon/clip-ngan.json"
    old = [x for x in json.loads(f.read_text()) if x["so"] not in chon] if f.exists() else []
    json.dump(sorted(old + kq, key=lambda x: x["so"]), open(f, "w"), ensure_ascii=False, indent=1)

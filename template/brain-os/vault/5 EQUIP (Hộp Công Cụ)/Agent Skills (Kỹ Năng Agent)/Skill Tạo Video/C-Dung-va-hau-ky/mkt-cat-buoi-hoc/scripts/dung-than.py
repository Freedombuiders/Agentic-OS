#!/usr/bin/env python3
"""Dựng thân video dài: cắt theo nguon/giu.json + thẻ chương + chuẩn âm −16 LUFS (+ nhạc lót ở đoạn demo im lặng).

Dùng: dung-than.py <project> <thư mục tạm> <ra.mp4> [--nhom 0,1]   (--nhom: dựng thử vài nhóm)
ffmpeg không đọc nổi biểu thức select > ~100 đoạn ("Cannot allocate memory") → chia nhóm ≤ 45 đoạn, mỗi nhóm một lệnh -ss,
chọn theo SỐ THỨ TỰ KHUNG (n) cho cả hình lẫn tiếng (asetnsamples = 1 khung) → hình = tiếng = tính toán, không lệch.
4 lệnh song song, rồi nối hình (concat copy) + nối WAV + chuẩn âm một lượt. Thẻ chương không vắt qua ranh giới nhóm.
"""
import json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import import_module
moi = import_module("cat-than").moi

P = Path(sys.argv[1]).expanduser().resolve()
tmp = Path(sys.argv[2]); tmp.mkdir(parents=True, exist_ok=True)
ra = sys.argv[3]
C = json.loads((P / "nguon/cau-hinh.json").read_text())
SRC = C["src"]
G = json.loads((P / "nguon/giu.json").read_text())
FPS = G["fps"]
CH = json.loads((P / "nguon/chuong.json").read_text()) if (P / "nguon/chuong.json").exists() else []
HIEN, MAX = 5.5, 45
chi = {int(x) for x in sys.argv[sys.argv.index("--nhom") + 1].split(",")} if "--nhom" in sys.argv else None

giu = G["giu"]
moi0, acc = [], 0.0
for a, b in giu:
    moi0.append(acc); acc += b - a
TONG = acc
trong_the = lambda t: any(c["moi"] - 0.2 < t < c["moi"] + HIEN + 0.2 for c in CH)
nhom, cur = [], []
for i in range(len(giu)):
    cur.append(i)
    if len(cur) >= MAX and i + 1 < len(giu) and not trong_the(moi0[i + 1]):
        nhom.append(cur); cur = []
if cur: nhom.append(cur)


def loudnorm():
    f = P / "nguon/loudnorm-do.json"
    if not f.exists():
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", SRC, "-vn", "-af",
                            "highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"],
                           capture_output=True, text=True).stderr
        f.write_text("{" + r.rsplit("{", 1)[1].split("}")[0] + "}\n")
    j = json.loads(f.read_text())
    return (f"highpass=f=70,loudnorm=I=-16:TP=-1.5:LRA=11:measured_I={j['input_i']}:measured_TP={j['input_tp']}:"
            f"measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true,aresample=48000")


def dung(k):
    ids = nhom[k]
    gs, ge = giu[ids[0]][0], giu[ids[-1]][1]
    m0 = moi0[ids[0]]
    m1 = m0 + sum(giu[i][1] - giu[i][0] for i in ids)
    sel = "+".join(f"between(n\\,{round((giu[i][0] - gs) * FPS)}\\,{round((giu[i][1] - gs) * FPS) - 1})" for i in ids)
    f = [f"[0:v]select='{sel}',setpts=N/{FPS}/TB,format=yuv420p[v0]",
         f"[0:a]aresample=48000,asetnsamples=n={48000 // FPS}:p=0,aselect='{sel}',asetpts=N/SR/TB[a]"]
    inputs = ["-ss", f"{gs:.4f}", "-t", f"{ge - gs + 0.5:.4f}", "-i", SRC]
    cv, j = "v0", 0
    for c in CH:
        t0 = c["moi"] + (0.6 if c["so"] == 1 else 0.0)
        if not (m0 <= t0 < m1):
            continue
        j += 1
        inputs += ["-loop", "1", "-framerate", str(FPS), "-t", str(HIEN), "-i", str(P / c["png"])]
        f.append(f"[{j}:v]format=rgba,fade=in:st=0:d=0.35:alpha=1,fade=out:st={HIEN - 0.45}:d=0.45:alpha=1,setpts=PTS+{t0 - m0:.3f}/TB[c{j}]")
        f.append(f"[{cv}][c{j}]overlay=0:0:eof_action=pass:format=auto[w{j}]")
        cv = f"w{j}"
    f.append(f"[{cv}]null[vout]")
    fg = tmp / f"n{k:02d}.txt"
    fg.write_text(";\n".join(f))
    nv, na = tmp / f"n{k:02d}.mp4", tmp / f"n{k:02d}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-/filter_complex", str(fg),
                    "-map", "[vout]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-r", str(FPS), "-g", "60",
                    "-pix_fmt", "yuv420p", "-an", str(nv), "-map", "[a]", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", str(na)], check=True)
    dur = lambda x: float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(x)]))
    print(f"nhóm {k:02d}: {len(ids)} đoạn · cần {m1 - m0:.3f}s · hình {dur(nv):.3f} · tiếng {dur(na):.3f}", flush=True)


ks = [k for k in range(len(nhom)) if chi is None or k in chi]
print(f"{len(nhom)} nhóm, dựng {len(ks)}", flush=True)
with ThreadPoolExecutor(4) as ex:
    list(ex.map(dung, ks))
(tmp / "v.txt").write_text("".join(f"file '{tmp / f'n{k:02d}.mp4'}'\n" for k in ks))
(tmp / "a.txt").write_text("".join(f"file '{tmp / f'n{k:02d}.wav'}'\n" for k in ks))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(tmp / "v.txt"), "-c", "copy", str(tmp / "v.mp4")], check=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(tmp / "a.txt"), "-c", "copy", str(tmp / "a.wav")], check=True)

# nhạc lót ở đoạn demo im lặng (giu_lang) — chỉ khi dựng đủ
lot = [(moi(P, a, giu), moi(P, b, giu)) for a, b in C.get("giu_lang", [])] if chi is None else []
nhac = C.get("nhac", {}).get("nen")
if lot and nhac:
    env = "+".join(f"clip((t-{a:.2f})/0.8\\,0\\,1)*clip(({b:.2f}-t)/0.8\\,0\\,1)" for a, b in lot)
    af = (f"[0:a]{loudnorm()}[v];[1:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:{TONG:.3f},"
          f"volume='0.16*({env})':eval=frame[m];[v][m]amix=inputs=2:normalize=0:duration=first[a]")
    cmd = ["ffmpeg", "-v", "error", "-y", "-i", str(tmp / "a.wav"), "-stream_loop", "-1", "-i", str(P / nhac), "-filter_complex", af,
           "-map", "[a]", "-ar", "48000", str(tmp / "a2.wav")]
    subprocess.run(cmd, check=True)
    am, LNF = tmp / "a2.wav", "anull"
else:
    am, LNF = tmp / "a.wav", loudnorm()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp / "v.mp4"), "-i", str(am), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
                "-af", LNF, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", "-shortest", ra], check=True)
print("xong", ra)

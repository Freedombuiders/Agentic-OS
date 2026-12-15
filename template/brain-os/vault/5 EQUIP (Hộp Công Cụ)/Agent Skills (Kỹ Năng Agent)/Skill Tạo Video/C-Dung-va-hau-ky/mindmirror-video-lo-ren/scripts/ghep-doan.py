"""Ghép nhiều đoạn quay iPhone thành một bản thô: tự dò khoảng lặng đầu/đuôi mỗi đoạn, cắt, tăng tốc giọng nói (giữ cao độ),
chuyển HDR→SDR, làm mờ 12 ms ở mỗi điểm nối tiếng. Thứ tự = thứ tự tên file.
Chạy: python3 ghep-doan.py <thư-mục-đoạn> <file-ra.mp4> [tốc-độ=1.15] [--eq "gamma=1.05:contrast=1.02:saturation=1.04"]
--eq: làm sáng thêm sau tonemap khi phòng tối / áo tối (video 3, 28/10/2026). Đoạn SDR sẵn thì không tonemap.
Ra kèm <file-ra>.json: mốc nối (giây trên bản thô đã tăng tốc) để biết đoạn nào nằm đâu."""
import json, re, subprocess, sys
from pathlib import Path
args = [a for a in sys.argv[1:]]
EQ = args.pop(args.index("--eq") + 1) if "--eq" in args else ""
if "--eq" in args: args.remove("--eq")
src, out = Path(args[0]), Path(args[1]); SP = float(args[2]) if len(args) > 2 else 1.15
TM_HDR = "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,eq=contrast=1.04:saturation=1.06"
def tm(f):
    trc = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer", "-of", "csv=p=0", str(f)], capture_output=True, text=True).stdout.strip()
    base = TM_HDR if trc in ("arib-std-b67", "smpte2084") else "format=yuv420p"
    return base + (f",eq={EQ}" if EQ else "")
clips = sorted(p for p in src.iterdir() if p.suffix.lower() in (".mov", ".mp4"))
# chỉnh tay điểm cắt (vd. bỏ câu nói vấp ở đầu đoạn): cat-tay.json cạnh file ra, {"IMG_8022": {"vao": 3.2}}
TAY_F = out.parent / "cat-tay.json"
TAY = json.loads(TAY_F.read_text()) if TAY_F.exists() else {}

def bien(f):
    # khoảng lặng ≥0,35 s dưới −38 dB; vào = hết khoảng lặng đầu − 0,30 s (giọng vào nhẹ, ngưỡng bắt chậm), ra = đầu khoảng lặng cuối + 0,25 s
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)], capture_output=True, text=True).stdout)
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(f), "-vn", "-af", "silencedetect=n=-38dB:d=0.35", "-f", "null", "-"], capture_output=True, text=True).stderr
    st = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]; en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
    a = 0.0
    while st and st[0] < 0.05 and en:            # gộp các khoảng lặng nối nhau ở đầu (cách nhau < 0,25 s)
        a = en.pop(0); st.pop(0)
        if st and st[0] - a < 0.25: continue
        break
    b = st[-1] if st and st[-1] > a + 1 else d
    return max(0, a - 0.30), min(d, b + 0.25), d

inp, fl, cc, moc, t = [], [], "", [], 0.0
for i, f in enumerate(clips):
    a, b, d = bien(f); a = TAY.get(f.stem, {}).get("vao", a); b = TAY.get(f.stem, {}).get("ra", b)
    inp += ["-i", str(f)]; dd = (b - a) / SP
    fl.append(f"[{i}:v]trim={a:.3f}:{b:.3f},setpts=(PTS-STARTPTS)/{SP},{tm(f)},fps=30[v{i}]")
    fl.append(f"[{i}:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,aresample=48000,atempo={SP},afade=t=in:d=0.012,afade=t=out:st={max(0, dd-0.012):.3f}:d=0.012[a{i}]")
    cc += f"[v{i}][a{i}]"; moc.append({"clip": f.stem, "vao": round(a, 3), "ra": round(b, 3), "bat_dau": round(t, 3), "ket_thuc": round(t + dd, 3)}); t += dd
fl.append(f"{cc}concat=n={len(clips)}:v=1:a=1[v][a]")
subprocess.run(["ffmpeg", "-v", "error", "-y", *inp, "-filter_complex", ";".join(fl), "-map", "[v]", "-map", "[a]",
                "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", str(out)], check=True)
json.dump({"toc_do": SP, "doan": moc}, open(out.with_suffix(".json"), "w"), ensure_ascii=False, indent=1)
for m in moc: print(f'{m["clip"]}  cắt {m["vao"]:5.2f}–{m["ra"]:5.2f}  →  {m["bat_dau"]:6.2f}–{m["ket_thuc"]:6.2f}')
print(f"tổng {t:.2f}s (tốc độ ×{SP})")

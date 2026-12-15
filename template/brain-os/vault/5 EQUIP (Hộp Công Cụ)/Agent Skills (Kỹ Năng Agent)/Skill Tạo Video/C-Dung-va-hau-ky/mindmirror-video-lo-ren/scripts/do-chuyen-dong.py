"""Tìm cử chỉ bật/tắt máy ở đầu và cuối mỗi đoạn quay (tay vươn tới điện thoại rồi rút về) bằng độ chuyển động từng khung.
Chạy: python3 do-chuyen-dong.py <thư-mục-đoạn> <words-doan.json> [cat-tay-goi-y.json]
Với mỗi đoạn: đo khác biệt giữa hai khung liên tiếp (ảnh xám 90×160, 30 khung/giây) trong 3 s đầu và 3 s cuối,
lấy mức "đang nói bình thường" = trung vị phần giữa đoạn. Khung vượt 2,2× mức đó là cử chỉ lớn.
Gợi ý: vào = khi chuyển động lặng xuống sau cử chỉ đầu (nhưng không quá chữ đầu − 0,05 s),
ra = trước khi cử chỉ cuối bắt đầu (nhưng không trước chữ cuối + 0,12 s). Nếu cử chỉ đè lên lời thì báo để xử lý bằng hình."""
import json, subprocess, sys
from pathlib import Path
import numpy as np

src = Path(sys.argv[1]); W = json.loads(Path(sys.argv[2]).read_text())
out = Path(sys.argv[3]) if len(sys.argv) > 3 else None
FPS, w, h = 30, 90, 160

def doc(f, ss=None, t=None):
    cmd = ["ffmpeg", "-v", "error"] + (["-ss", f"{ss:.3f}"] if ss is not None else []) + ["-i", str(f)] + (["-t", f"{t:.3f}"] if t else []) + \
          ["-vf", f"fps={FPS},scale={w}:{h},format=gray", "-f", "rawvideo", "-"]
    b = subprocess.run(cmd, capture_output=True).stdout
    return np.frombuffer(b, np.uint8).reshape(-1, h, w).astype(np.float32)

def nang(fr):
    return np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2)) if len(fr) > 1 else np.zeros(1)

goi_y = {}
for f in sorted(p for p in src.iterdir() if p.suffix.lower() in (".mov", ".mp4")):
    ws = W.get(f.stem) or []
    if not ws: continue
    d = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)], capture_output=True, text=True).stdout)
    w0, w1 = ws[0]["s"], ws[-1]["e"]
    giua = nang(doc(f, max(0, w0 + 1), max(1, min(4, w1 - w0 - 2))))
    nen = float(np.median(giua)) if len(giua) else 1.0
    nguong = max(2.2 * nen, nen + 1.5)
    dau = nang(doc(f, 0, min(3, d))); cuoi_ss = max(0, d - 3); cuoi = nang(doc(f, cuoi_ss, None))
    # đầu: khung cuối cùng còn vượt ngưỡng trong cửa sổ trước chữ đầu + 0,6 s
    lon_dau = [i / FPS for i, v in enumerate(dau) if v > nguong and i / FPS < w0 + 0.6]
    het_dau = (lon_dau[-1] + 2 / FPS) if lon_dau else None
    # cuối: khung đầu tiên vượt ngưỡng sau chữ cuối − 0,6 s
    lon_cuoi = [cuoi_ss + i / FPS for i, v in enumerate(cuoi) if v > nguong and cuoi_ss + i / FPS > w1 - 0.6]
    bat_cuoi = (lon_cuoi[0] - 1 / FPS) if lon_cuoi else None
    g = {}
    note = []
    if het_dau is not None:
        if het_dau <= w0 - 0.05: g["vao"] = round(max(het_dau, w0 - 0.35), 2)
        else: g["vao"] = round(w0 - 0.05, 2); note.append(f"cử chỉ đầu kéo tới {het_dau:.2f}s, đè lên chữ đầu ({w0:.2f}s)")
    if bat_cuoi is not None:
        if bat_cuoi >= w1 + 0.12: g["ra"] = round(min(bat_cuoi, w1 + 0.4), 2)
        else: g["ra"] = round(w1 + 0.12, 2); note.append(f"cử chỉ cuối bắt đầu {bat_cuoi:.2f}s, trước chữ cuối xong ({w1:.2f}s)")
    if note: g["canh_bao"] = "; ".join(note)
    goi_y[f.stem] = g
    print(f"{f.stem}: lời {w0:5.2f}–{w1:5.2f}  nền {nen:4.1f}  cử chỉ đầu tới {het_dau if het_dau is None else round(het_dau,2)}  cử chỉ cuối từ {bat_cuoi if bat_cuoi is None else round(bat_cuoi,2)}  → {g}")
if out: out.write_text(json.dumps(goi_y, ensure_ascii=False, indent=1))

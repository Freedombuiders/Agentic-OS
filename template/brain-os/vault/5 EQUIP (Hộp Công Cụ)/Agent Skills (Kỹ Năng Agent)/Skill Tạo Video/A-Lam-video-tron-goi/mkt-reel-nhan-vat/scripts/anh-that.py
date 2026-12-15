"""Người dẫn ẢNH THẬT — hai bước quanh khop.py khi bộ dáng cắt từ tờ ảnh chụp (cat-to.py) hoặc ảnh kho.

1) Trước khop.py — tách nền bằng rembg (tóc mịn hơn ngưỡng trắng), làm sạch nền ảnh gốc:
   uv run -q --python 3.12 --with rembg --with onnxruntime --with pillow --with numpy \
       python3 anh-that.py tach <bộ> <thư mục tách>
   Ra: <tách>/<tư thế>.png (RGBA) · <bộ>/<tư thế>-goc.png thành người trên nền trắng tinh.

2) Sau khop.py — thay thân bằng bản tách nền (khử viền trắng ở sợi tóc) + đặt cat.json theo bề ngang mặt:
   uv run -q --with pillow --with numpy --with 'opencv-python-headless<5' \
       python3 anh-that.py than <bộ> <thư mục tách> [--giong-nhau soc=buon …]
   Hệ số = KH / s, s = min(0,72, 230 / bề ngang mặt) (mặt đo bằng Haar; khai tay trong <bộ>/mat.json nếu sai).
   --giong-nhau a=b: dáng a lấy hệ số của dáng b (cùng tờ, cùng cỡ) — dùng khi tay áp má làm Haar đo mặt to quá.
Rồi chạy mem-mep.py <bộ>.
"""
import argparse
import json
from pathlib import Path
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("buoc", choices=["tach", "than"])
ap.add_argument("bo"); ap.add_argument("tach")
ap.add_argument("--giong-nhau", nargs="*", default=[])
a = ap.parse_args()
BO, TACH = Path(a.bo).expanduser(), Path(a.tach).expanduser()

if a.buoc == "tach":
    from rembg import remove, new_session
    TACH.mkdir(parents=True, exist_ok=True)
    s = new_session("birefnet-portrait")
    for f in sorted(BO.glob("*-goc.png")):
        t = f.name[:-len("-goc.png")]
        im = Image.open(f).convert("RGB")
        al = np.asarray(remove(im, session=s, only_mask=True)).astype(np.float32) / 255
        al[-3:, :] = np.maximum(al[-3:, :], al[-4:-3, :])      # đáy là đường cắt ngực
        rgb = np.asarray(im).astype(np.float32)
        Image.fromarray(np.dstack([rgb, al * 255]).astype(np.uint8)).save(TACH / f"{t}.png")
        g = rgb * al[..., None] + 255 * (1 - al[..., None])
        Image.fromarray(g.clip(0, 255).astype(np.uint8)).save(f)
        print(f"{t}: tách nền xong")
else:
    import cv2
    KH = 1.1676 * 0.88
    mat = json.loads((BO / "mat.json").read_text()) if (BO / "mat.json").exists() else {}
    hc = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    cat = {}
    for f in sorted(TACH.glob("*.png")):
        t = f.stem
        im = np.asarray(Image.open(f).convert("RGBA")).astype(np.float32)
        al = im[..., 3:] / 255
        c = np.where(al > 0.05, (im[..., :3] - (1 - al) * 255) / np.maximum(al, 0.05), im[..., :3])   # khử viền trắng
        Image.fromarray(np.dstack([c.clip(0, 255), im[..., 3]]).astype(np.uint8)).save(BO / f"{t}.png")
        if t in mat:
            fw = mat[t][2] - mat[t][0]
        else:
            g = cv2.cvtColor(np.asarray(Image.open(BO / f"{t}-goc.png").convert("RGB")), cv2.COLOR_RGB2GRAY)
            m = hc.detectMultiScale(g, 1.1, 5, minSize=(120, 120))
            fw = max(m, key=lambda r: r[2])[2] if len(m) else 300
        cat[t] = round(KH / min(0.72, 230 / fw), 3)
        print(f"{t}: mặt {fw} px · hệ số {cat[t]}")
    for cap in a.giong_nhau:
        x, y = cap.split("=")
        cat[x] = cat[y]
        print(f"{x}: lấy hệ số của {y} ({cat[y]})")
    (BO / "cat.json").write_text(json.dumps(cat, indent=1))

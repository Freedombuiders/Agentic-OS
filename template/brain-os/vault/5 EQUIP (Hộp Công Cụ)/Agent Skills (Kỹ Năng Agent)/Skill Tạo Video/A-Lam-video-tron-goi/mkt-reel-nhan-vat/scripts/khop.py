"""Ảnh gốc từng tư thế + ảnh AI sửa (miệng / mắt) → thân nền trong + miếng vá chỉ vùng miệng, vùng mắt.

Chạy:  uv run -q --with pillow --with numpy --with scipy --with opencv-python-headless python3 khop.py --bo <thư mục bộ> --sua <thư mục ảnh sửa> [--tu-the a,b]
       ảnh thật: thêm --anh-that và dùng --with 'opencv-python-headless<5' (bộ nhận diện mặt Haar)

Trong <bộ>: <tư thế>-goc.png (cắt bằng cat-to.py) · cat.json.   Ảnh sửa: <sua>/<tư thế>-<dạng>.png, vd chi-len-mieng-he.png, chi-len-mat-nham.png
Ra trong <bộ>: <tư thế>.png (thân, nền trong) · <tư thế>-<dạng>.png (miếng vá RGBA, mép mờ theo đúng vùng đổi)
               · vung.json (toạ độ từng miếng vá + "_neo" = tâm miệng từng tư thế).
AI vẽ lại cả ảnh dù chỉ xin sửa miệng → mỗi ảnh sửa được khớp (affine, ECC) về ảnh gốc trước, rồi chỉ lấy vùng khác nhau.
--tu-the: chỉ làm lại các tư thế này; tư thế khác giữ nguyên (đọc vung.json cũ).
"""
import argparse
import json
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

ap = argparse.ArgumentParser()
ap.add_argument("--bo", required=True); ap.add_argument("--sua", required=True); ap.add_argument("--tu-the")
ap.add_argument("--anh-that", action="store_true", help="người dẫn là ảnh chụp: tìm mặt bằng bộ nhận diện khuôn mặt OpenCV thay cho màu da")
A = ap.parse_args()
NV, CX = Path(A.bo).expanduser(), Path(A.sua).expanduser()
MIENG = ["mieng-dong", "mieng-he", "mieng-mo", "mieng-tron", "mieng-rang", "mieng-chu", "mieng-rang-moi", "mieng-luoi"]
MAT = ["mat-nham"]
# Màu da để tìm mặt (R, G, B: thấp < màu < cao). Đúng cho da vàng sáng; da đậm hay rất trắng thì lấy màu má
# trên ảnh -goc.png rồi nới mỗi kênh ± 40. Dấu hiệu sai: dòng "mặt (…)" in ra không trùm khuôn mặt.
DA_MAT = dict(r=(200, 256), g=(140, 225), b=(100, 200))
DEP = 14   # px nới quanh vùng khác
MO = 9     # px mép mờ


def doc(p):
    im = Image.open(p).convert("RGB")
    if im.size != (1024, 1024):
        im = im.resize((1024, 1024), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


def khop(goc, bien):
    """Khớp ảnh sửa về ảnh gốc bằng ECC affine trên ảnh xám thu nhỏ."""
    g = cv2.cvtColor(goc.astype(np.uint8), cv2.COLOR_RGB2GRAY)
    b = cv2.cvtColor(bien.astype(np.uint8), cv2.COLOR_RGB2GRAY)
    w = np.eye(2, 3, dtype=np.float32)
    s = 0.5
    gs, bs = cv2.resize(g, None, fx=s, fy=s), cv2.resize(b, None, fx=s, fy=s)
    try:
        _, w = cv2.findTransformECC(gs, bs, w, cv2.MOTION_AFFINE,
                                    (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    except cv2.error:
        pass
    w[:, 2] /= s
    out = cv2.warpAffine(bien, w, (1024, 1024), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP,
                         borderMode=cv2.BORDER_REPLICATE)
    return out, w


def vung_khac(goc, bien, mat_na):
    """Các cụm khác nhau rõ (bỏ nét lệch 1–2 px) trong vùng mặt → (hộp, mặt nạ alpha mềm 0–1)."""
    d = np.abs(goc - bien).max(axis=2)
    d = ndimage.gaussian_filter(d, 2) * mat_na
    m = ndimage.binary_opening(d > 38, iterations=3)
    nhan, n = ndimage.label(m)
    if n == 0:
        return None, None
    co = ndimage.sum(m, nhan, range(1, n + 1))
    giu = [i + 1 for i, c in enumerate(co) if c >= max(120, co.max() * 0.15)]
    m = np.isin(nhan, giu)
    m = ndimage.binary_fill_holes(ndimage.binary_dilation(ndimage.binary_closing(m, iterations=6), iterations=DEP))
    a = np.clip(ndimage.gaussian_filter(m.astype(np.float32), MO / 2) * 1.6 - 0.3, 0, 1)
    ys, xs = np.where(a > 0.004)
    if len(xs) == 0:          # đổi quá nhỏ (vd miệng khép giống hệt ảnh gốc) → không cần miếng vá
        return None, None
    return [int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1], a


def nen_trong(rgb):
    """Nền trắng nối với mép ảnh → trong suốt; viền chống răng cưa tách khỏi trắng."""
    mn = rgb.min(axis=2)
    trang = mn > 232
    nhan, _ = ndimage.label(trang)
    mep = set(np.unique(np.concatenate([nhan[0], nhan[-1], nhan[:, 0], nhan[:, -1]]))) - {0}
    nen = np.isin(nhan, list(mep))
    nen[-1, :] = False  # đáy là đường cắt ngực, không phải nền
    a = np.where(nen, 0.0, 1.0)
    vien = ndimage.binary_dilation(nen, iterations=2) & ~nen
    av = np.clip((255 - mn) / 150.0, 0, 1)
    a = np.where(vien, av, a)
    c = np.where(a[..., None] > 0.02, (rgb - (1 - a[..., None]) * 255) / np.maximum(a[..., None], 0.02), 0)
    return np.dstack([np.clip(c, 0, 255), a * 255]).astype(np.uint8)


def mieng_va(goc, bien, hop, a):
    """Miếng vá RGBA trong hộp: alpha theo đúng vùng đổi; màu da chỉnh theo dải da ở mép vùng."""
    x0, y0, x1, y1 = hop
    g, b, a = goc[y0:y1, x0:x1], bien[y0:y1, x0:x1].copy(), a[y0:y1, x0:x1]
    da = (g[..., 0] > 190) & (g[..., 1] > 130) & (g[..., 2] > 90) & (g.min(axis=2) < 232)
    dai = (a > 0.05) & (a < 0.7) & da                    # dải da nơi miếng vá hoà vào ảnh gốc
    if dai.sum() > 200:
        b += np.clip(g[dai].mean(axis=0) - b[dai].mean(axis=0), -25, 25)
    return np.dstack([np.clip(b, 0, 255), a * 255]).astype(np.uint8)


def cua(tt, k):
    """Khoá k trong vung.json là của tư thế tt (không nhầm "dien-thoai" với "dien-thoai-wow")."""
    return k.startswith(tt + "-") and k[len(tt) + 1:].split("-")[0] in ("mieng", "mat")


TAT_CA = sorted(f.name[:-len("-goc.png")] for f in NV.glob("*-goc.png"))
TU_THE = A.tu_the.split(",") if A.tu_the else TAT_CA
vung = json.loads((NV / "vung.json").read_text()) if (NV / "vung.json").exists() else {}
vung.setdefault("_neo", {})
for tt in TU_THE:
    for k in [k for k in vung if cua(tt, k)]:
        del vung[k]                      # làm lại tư thế này từ đầu
        (NV / f"{k}.png").unlink(missing_ok=True)
    goc = doc(NV / f"{tt}-goc.png")
    Image.fromarray(nen_trong(goc)).save(NV / f"{tt}.png")
    # vùng mặt: mọi thay đổi phải nằm trong đây (bỏ tay, áo)
    R, G, B = goc[..., 0], goc[..., 1], goc[..., 2]
    da = ((DA_MAT["r"][0] < R) & (R < DA_MAT["r"][1]) & (DA_MAT["g"][0] < G) & (G < DA_MAT["g"][1])
          & (DA_MAT["b"][0] < B) & (B < DA_MAT["b"][1]))
    nhan, n = ndimage.label(ndimage.binary_closing(da, iterations=4))
    co = ndimage.sum(da, nhan, range(1, n + 1))
    # mặt = cụm da lớn có nhiều "lỗ" nhất bên trong (mắt, lông mày, miệng) — tay cũng là da nhưng gần như không có lỗ;
    # tay giơ cao có thể cao hơn mặt, tay chỉ / tay đặt lên ngực có thể gần giữa hình hơn mặt
    lon = [i + 1 for i, c in enumerate(co) if c > co.max() * 0.25]
    mat = max(lon, key=lambda i: ndimage.binary_fill_holes(nhan == i).sum() - (nhan == i).sum())
    ys, xs = np.where(nhan == mat)
    fx0, fy0, fx1, fy1 = xs.min(), ys.min(), xs.max(), ys.max()
    # cổ áo mở (polo, sơ mi) → da mặt nối liền da cổ, ô mặt dài xuống tận cổ, vùng tìm miệng bị đẩy xuống dưới môi.
    # Mặt (không tính tóc) cao cỡ 1,2 lần bề ngang → cắt phần thừa.
    if fy1 - fy0 > 1.2 * (fx1 - fx0):
        fy1 = fy0 + int(1.2 * (fx1 - fx0))
    # tay chống cằm / xoa gáy dính vào da mặt → ô mặt sai, "không thấy vùng đổi" hoặc mắt nhắm chỉ một bên.
    # Khai tay trong <bộ>/mat.json: {"<tư thế>": [x0, y0, x1, y1]} — trán tới cằm, má tới má, khung 1024.
    tay = json.loads((NV / "mat.json").read_text()) if (NV / "mat.json").exists() else {}
    if tt in tay:
        fx0, fy0, fx1, fy1 = tay[tt]
    elif A.anh_that:
        # ảnh chụp: tay, vest màu kem cũng giống màu da → dùng bộ nhận diện khuôn mặt (Haar) — ô từ lông mày tới cằm
        if not hasattr(cv2, "CascadeClassifier"):
            sys.exit("--anh-that cần OpenCV 4.x: chạy với --with 'opencv-python-headless<5'")
        xam = cv2.cvtColor(goc.astype(np.uint8), cv2.COLOR_RGB2GRAY)
        hc = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
        mats = [m for m in hc.detectMultiScale(xam, 1.08, 6, minSize=(100, 100))]
        if mats:
            x, y, w, h = max(mats, key=lambda m: m[2] * m[3])
            fx0, fy0, fx1, fy1 = int(x - 0.08 * w), int(y - 0.12 * h), int(x + 1.08 * w), int(y + 1.05 * h)
        else:
            print("  không nhận diện được mặt — dùng màu da (khai tay trong mat.json nếu sai)")
    mat_na = np.zeros((1024, 1024), np.float32)
    mat_na[fy0:fy1, fx0:fx1] = 1
    print(tt, "mặt", (int(fx0), int(fy0), int(fx1), int(fy1)))

    bien = {}
    for st in MIENG + MAT:
        f = CX / f"{tt}-{st}.png"
        if not f.exists():
            print("  thiếu", f.name)
            continue
        bien[st], w = khop(goc, doc(f))
        print(f"  {st}: dời {w[0, 2]:+.1f},{w[1, 2]:+.1f} px · co {w[0, 0]:.3f}")

    for nhom in (MIENG, MAT):
        for st in nhom:
            if st not in bien:
                continue
            # miệng chỉ ở nửa dưới mặt (cho phép cằm hạ xuống), mắt ở khoảng giữa trên
            na = mat_na.copy()
            gy = fy0 + (fy1 - fy0) * (0.55 if nhom is MIENG else 0.12)   # mắt từ 12 % (đầu nghiêng: hai mắt lệch độ cao — 31/10 Genie)
            ly = min(1024, fy1 + 40) if nhom is MIENG else fy0 + (fy1 - fy0) * 0.62
            if nhom is MIENG:
                na[fy1:int(ly), fx0:fx1] = 1
            na[: int(gy)], na[int(ly):] = 0, 0
            hop, a = vung_khac(goc, bien[st], na)
            if hop is None:
                print("  không thấy vùng đổi:", st)
                continue
            Image.fromarray(mieng_va(goc, bien[st], hop, a)).save(NV / f"{tt}-{st}.png")
            vung[f"{tt}-{st}"] = hop
            print(f"  {st}: hộp {hop}")
    # neo = tâm miệng (hộp miệng khép): dùng để đặt các tư thế cùng một chỗ và vẽ nét cảm xúc quanh đầu
    hs = [vung[k] for k in (f"{tt}-mieng-dong", f"{tt}-mieng-he", f"{tt}-mieng-tron") if k in vung]
    if hs:
        h = hs[0]
        vung["_neo"][tt] = [(h[0] + h[2]) / 2, (h[1] + h[3]) / 2]

(NV / "vung.json").write_text(json.dumps(vung, indent=1))
print("ghi", NV / "vung.json")

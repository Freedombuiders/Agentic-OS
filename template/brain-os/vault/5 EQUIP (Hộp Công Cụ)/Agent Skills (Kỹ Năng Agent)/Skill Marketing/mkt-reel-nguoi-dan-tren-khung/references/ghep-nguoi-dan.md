# Ghép Tony tách nền lên khung (Python)

Venv có sẵn numpy, pillow, opencv-headless, rembg + onnxruntime (bản ở scratchpad phiên 03/12 có thể đã bị dọn → `python3 -m venv venv && venv/bin/pip install numpy pillow opencv-python-headless rembg onnxruntime`). Mô hình `u2net_human_seg` tự tải về `~/.rembg/models/` (176 MB, một lần).

Đầu vào: `graphics.mp4` (HyperFrames, vùng người dẫn để trống), `tony_timeline.mp4` (clip Flow đã nối theo đoạn, 720x1280, cùng 30 fps và cùng độ dài), `presenter.json`:
```json
{"fps":30, "segments":[{"t0":0,"t1":2.8,"type":"S","clip":1}, {"t0":2.8,"t1":3.9,"type":"F","clip":1}, ...],
 "box":[[0,105,1700,330,1920],[0.37,105,1335,975,1920]]}   // [t,x0,y0,x1,y1] nội suy tuyến tính
```

```python
import os, json, numpy as np
from PIL import Image, ImageDraw
from rembg import new_session, remove
W, H = 1080, 1920
SEL, WHITE = (18, 138, 251), (255, 255, 255)
TS = 0.81; TW, TH = int(1080*TS), int(1920*TS); TOX = (W-TW)//2; HEAD_Y = 1140
sess = new_session('u2net_human_seg'); os.makedirs('masks', exist_ok=True)

def head_top(tony640_mask):           # đo 1 lần cho mỗi clip, lấy trung vị vài khung
    ys = np.nonzero(tony640_mask > 128)[0]; return ys.min()

def mask(tony, i):
    p = f'masks/{i:05d}.png'
    if os.path.exists(p): return Image.open(p)
    m = remove(Image.fromarray(tony).resize((360, 640)), session=sess, only_mask=True)
    m.save(p); return m

def frame_S(bg, tony, i, top640, box):
    img = Image.fromarray(bg)
    oy = HEAD_Y - int(top640 * 3 * TS)
    tim = Image.fromarray(tony).resize((TW, TH), Image.LANCZOS)
    if box:
        x0, y0, x1, y1 = box
        fill = Image.new('RGB', (x1-x0, y1-y0), tuple(int(v) for v in tony[5:60, 5:60].reshape(-1, 3).mean(0)))
        fill.paste(tim, (TOX-x0, oy-y0)); img.paste(fill, (x0, y0))
        d = ImageDraw.Draw(img); d.rectangle((x0, y0, x1, y1+10), outline=SEL, width=5)
        hs = max(5, min(9, (x1-x0)//60))
        for hx, hy in [(x0,y0),(x1,y0),((x0+x1)//2,y0),(x0,(y0+y1)//2),(x1,(y0+y1)//2)]:
            d.rectangle((hx-hs, hy-hs, hx+hs, hy+hs), fill=WHITE, outline=SEL, width=3)
    img.paste(tim, (TOX, oy), mask(tony, i).resize((TW, TH), Image.BILINEAR))
    return img

def frame_F(tony, Z=1.35, AY=500):
    im = Image.fromarray(tony).resize((int(W*Z), int(H*Z)), Image.LANCZOS)
    ox, oy = (im.width-W)//2, int(AY*Z-AY); return im.crop((ox, oy, ox+W, oy+H))
```

- Phụ đề khung S nằm ở y 1062, trên đỉnh đầu → để HyperFrames vẽ sẵn trong `graphics.mp4` là được. Phụ đề khung F phải vẽ **sau** khi ghép (đè lên mặt) → hoặc xuất lớp phụ đề F riêng có alpha (PNG sequence) từ HyperFrames, hoặc vẽ bằng PIL như bản v7 (`compose.py` ở `video-editor/reel-en-Dgc2pEQAIr2/work/`).
- Đọc khung bằng ffmpeg rawvideo pipe tuần tự, ghi ra ffmpeg libx264 crf 18, rồi trộn tiếng ở bước xuất.
- Số đo: 1325 khung, 408 khung cần mặt nạ → render ≈ 1 phút 42 giây trên máy (M-series, rembg CPU).

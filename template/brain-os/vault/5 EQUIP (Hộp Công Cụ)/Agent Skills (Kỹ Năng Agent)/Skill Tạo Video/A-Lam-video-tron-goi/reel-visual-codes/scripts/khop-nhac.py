# Chấm bài nhạc nào và giây bắt đầu nào khớp nhất các điểm cắt của reel (onset mạnh trong ±35 ms quanh mỗi cú cắt).
#   uv run --with numpy python khop-nhac.py <file.flux.npy> …   (chạy do-nhip.py trước)
# Điểm cắt mặc định = 15 sự kiện của mẫu Cindie (references/nhip.md). Chỉ có ý nghĩa khi nền tảng cho chọn giây bắt đầu;
# Meta Business Suite (30/11/2026) không cho, nên khi đó chỉ dùng "score tại start 0" để xếp hạng bài.
import sys
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view

CUTS = np.array([0.767, 0.933, 1.667, 2.3, 2.8, 2.967, 4.067, 5.1, 5.967, 6.167, 7.2, 8.033, 8.733, 8.933, 9.5])
res = []
for fn in sys.argv[1:]:
    t, f = np.load(fn)
    hop = t[1] - t[0]
    f = np.maximum(f, 0); f = f / (f.std() + 1e-9)
    w = int(round(0.035 / hop))
    fm = sliding_window_view(np.r_[np.zeros(w), f, np.zeros(w)], 2 * w + 1).max(1)
    idx = (CUTS / hop).round().astype(int)
    offs = np.arange(0, max(1, len(f) - idx[-1] - 1))
    sc = np.array([fm[o + idx].mean() for o in offs])
    b = int(np.argmax(sc))
    res.append((sc[b], b * hop, sc[0], fn.removesuffix(".flux.npy")))
print("điểm tốt nhất | giây bắt đầu | điểm tại 0 s | file")
for best, start, s0, name in sorted(res, reverse=True):
    print(f"{best:13.2f} | {start:12.2f} | {s0:12.2f} | {name}")

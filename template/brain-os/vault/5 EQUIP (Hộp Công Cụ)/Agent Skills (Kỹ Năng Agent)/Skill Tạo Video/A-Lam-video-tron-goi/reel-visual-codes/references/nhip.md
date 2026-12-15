# Nhịp và điểm cắt (đo trên reel Cindie, 30 fps)

Đo bằng chênh lệch giữa các khung liên tiếp và spectral flux (FFT 1024, bước 256). Tempo nhạc mẫu (Runaway, Kanye West) khoảng 87,6 BPM. 7 cú cắt cứng lệch onset mạnh gần nhất từ -21 đến +50 ms, trung bình 27 ms, tức chưa tới 1 khung. Cindie cắt theo kick chứ không bám lưới đều.

| Vòng | Bắt đầu gõ | Bấm gửi | Ảnh hiện trong chat | **Toàn màn hình** | Kết thúc |
|---|---|---|---|---|---|
| 1 | 0 (0,000 s) | 23 (0,767) | 28 (0,933) | **50 (1,667)** | 69 |
| 2 | 69 (2,300) | 84 (2,800) | 89 (2,967) | **122 (4,067)** | 153 |
| 3 | 153 (5,100) | 179 (5,967) | 185 (6,167) | **216 (7,200)** | 241 |
| 4 | 241 (8,033) | 262 (8,733) | 268 (8,933) | **285 (9,500)** | 308 (10,267) |

- Các vòng dài khác nhau: 2,30 / 2,80 / 2,93 / 2,23 s. Vòng cuối ngắn nhất rồi cắt cụt cho video tự lặp.
- Nhạc gốc gần như im trong 0–1,0 s, rồi drop mạnh ở **1,01 s**, ngay sau khi ảnh drone hiện trong chat. Nếu nền tảng cho chọn giây bắt đầu, kéo sao cho drop rơi vào 1,01 s.
- Số khung nằm trong `mau-build/render.py` (`FRAMES`). Đổi số khung thì phải đo lại toàn bộ.
- Bảng đo chi tiết: `~/Github/freedom_os/docs/crew/research/cindie-reel-1410681634463306/reel-genie-v1/timing.md`.

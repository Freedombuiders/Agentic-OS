# Học từ video tin ra mắt model AI (rea-video, 2026-11-22)

Nguồn phân tích: 3 video công khai ≤720p về ra mắt model AI (GPT-6.1 Terra 32s, Claude Opus 5.5 20s, GPT-6.2 Astra/Sol 119s). Phân tích bằng rea-video (pin 86486c6, offline, không VLM). Video tải về đã xoá. Báo cáo: `data/video-learn/rea/<id>/` (mã tTuk4pGnT0A, 1f13Bl1sYkw, C1zYX5jwqq4).

## Số đo
| video | dài | số cảnh | cắt/phút | cảnh TB | giọng | nhạc |
|---|---|---|---|---|---|---|
| tTuk4pGnT0A | 31,5s | 7 | 11 | 4,5s | 2 giọng, vào ở 7,5s | ~103 BPM, nghi nhạc thư viện |
| 1f13Bl1sYkw | 20s | 33 | ~96 | 0,6s | TTS | ~112 BPM, nghi nhạc AI |
| C1zYX5jwqq4 | 118,7s | 57 | ~29 | 2,1s | TTS, 5 giọng | chưa xác định |

## Nguyên tắc
1. **Nhịp cắt phụ thuộc độ dài và loại cảnh; cảnh demo giữ lâu hơn B-roll.** Bằng chứng: 20s cắt 0,6s/cảnh; 119s cắt 2,1s/cảnh; 31s có demo màn hình giữ 4,5s/cảnh (tT, cảnh 3 và 4 dài 4,7 đến 5s). Áp dụng khi: reel tin model của Tony. Mặc định B-roll 1,5 đến 2,5s, cảnh thao tác/kết quả ≥4s. Không áp dụng khi: clip siêu ngắn kiểu teaser ≤20s.
2. **Mỗi chữ then chốt hiện cùng một âm nhỏ.** Bằng chứng: tT có 2/4 SFX trùng lúc chữ hiện (ding ở 9,2s, click ở 11,2s); 1f13 có 6 SFX trùng chữ/sticker. Áp dụng khi: có chữ nhấn trên hình. Không áp dụng khi: video chỉ lời kể liên tục.
3. **Một họ chuyển cảnh nhất quán, ngắn.** Bằng chứng: tT có 5/6 điểm cắt dùng fade hoặc wipe 0,2 đến 0,8s. Áp dụng khi: video có chương mục rõ.
4. **Nhạc trải xuyên cảnh, không cần canh cắt theo beat.** Bằng chứng: tT 0% điểm cắt rơi vào beat (ngẫu nhiên khoảng 19%), nhạc chạy 78% độ dài, nền không đổi tại điểm cắt. Áp dụng khi: demo/giới thiệu; không áp dụng khi: MV hoặc reel nhảy theo nhạc.
5. **Demo model ra mắt theo chuỗi đầu vào, thao tác, kết quả, vật thật.** Bằng chứng: tT từ 8,8s đến 28s đi ảnh tĩnh, màn hình thao tác, mô hình 3D, rồi vật thể trong tay. Áp dụng khi: giới thiệu khả năng mới của model.
6. **Gộp cảnh cùng bối cảnh vào một lần tạo AI để giảm chi phí.** Bằng chứng: C1 có 38 cảnh AI nhưng chỉ cần 12 đơn vị tạo. Áp dụng khi: lập plan Google Flow/Veo, tính chi phí trước khi xin duyệt.
7. **Không mở đầu bằng 7 đến 8 giây không lời.** Bằng chứng: tT giọng đầu tiên ở 7,5s, cảnh 1 dài 8,8s gần như chỉ hình và một chữ. Đây là ví dụ nên tránh cho reel Tony: lời hook trong 3 giây đầu.

## Chưa chắc
- Không chạy VLM: phân loại cảnh thật/AI/code tin cậy 51 đến 65%; ba cảnh trong tT dưới 60%.
- OCR chữ tiếng Anh đọc sai một số ký tự; không dùng làm nội dung.
- Nguồn nhạc (thư viện hay AI) chỉ là suy đoán.
- Mẫu nhỏ (3 video, một nền tảng), coi là điểm xuất phát, không phải luật cứng.

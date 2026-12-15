---
name: mkt-long-tieng-concept-thang
description: Việt hóa video có sẵn bằng giọng clone chính chủ và toàn bộ nhận diện Trương Cảnh Thắng — Thắng AI, rồi QC và chuẩn bị nội dung riêng cho Facebook Thang AI Maker, Instagram @thangaimaker và YouTube Shorts @thangaimaker. Dùng khi người dùng gửi link/video và nói “làm cho Thắng”, “giọng Thắng”, “concept Thắng”, “lồng tiếng Thắng AI”, hoặc yêu cầu phân biệt video Thắng với Tony Trieu, Trọng Docon, Genie và các thầy/KOL khác.
---

# MKT lồng tiếng Concept Thắng

Tạo video theo quy trình `mkt-long-tieng`, nhưng khóa KOL là **Trương Cảnh Thắng — Thắng AI**. Không dùng giọng, avatar, outro, CTA hay tài khoản của KOL khác.

## Nạp cấu hình bắt buộc

1. Đọc toàn bộ `~/.codex/skills/mkt-long-tieng/SKILL.md` và `references/kinh-nghiem.md` của skill đó.
2. Đọc `references/thang-brand.md` của skill này.
3. Đọc cấu hình runtime tại `~/Github/freedom_os/kol-reel/kol/thangaimaker/kol.json` và `thuong-hieu.md`; runtime mới hơn tài nguyên đóng gói.
4. Kiểm tra mẫu giọng `~/Github/freedom_os/kol-reel/kol/thangaimaker/giong-mau/thang-58s.wav`. Nếu thiếu, dùng `assets/thang-58s.wav` và báo rõ nguồn dự phòng.

## Cổng đầu vào

- Cần một link hoặc file video nguồn cụ thể. Nếu người dùng chưa đưa nguồn và không cho phép tự chọn, chỉ hỏi đúng link/video nguồn.
- Ghi nguyên văn lệnh của người dùng vào `nguon/hook.md` và báo rủi ro Content ID/Rights Manager khi dùng hình nguồn.
- Chỉ dùng mẫu giọng Thắng khi yêu cầu đến từ chủ tài khoản hoặc đã có sự đồng ý rõ ràng. Mẫu hiện tại do chính chủ cung cấp ngày 01/12/2026.

## Giọng Thắng

- Dùng VieNeu cục bộ, không dùng Nam Minh, Hải Đăng hoặc giọng của Tony/Trọng/Genie.
- Tạo giọng bằng:

```bash
~/.local/vieneu/.venv/bin/python -I scripts/clone-thang-voice.py <loi-thoai.txt> <ra.wav>
```

- Tạo một lượt cho toàn bài khi có thể, rồi tách/đặt đúng mốc câu như quy trình gốc.
- Máy nghe lại toàn bộ bằng Whisper. Thiếu chữ, đổi nghĩa hoặc đọc sai tên riêng thì tạo lại đoạn đó; không chữa bằng phụ đề khác lời.
- Giữ cách nói của Thắng: xưng **mình**, gọi **bạn**, rõ ràng, gần gũi, thực hành; không bịa trải nghiệm hay hứa kết quả.

## Nhận diện khóa cứng

- Nhãn: `THẮNG AI / FREEDOM BUILDERS`.
- Màu Ink `#141210`, Freedom Orange `#FA4616`; font Be Vietnam Pro.
- Dùng avatar Thắng và outro Thắng từ thư mục KOL; tài nguyên đóng gói trong `assets/` chỉ là dự phòng.
- Không đổi khuôn mặt, không crop mất trán, cằm hoặc vai. Nguồn không vừa 9:16 thì dùng `fit-blur` hoặc chia khung.
- Xóa logo, watermark, tên kênh và phụ đề in sẵn của trang đăng lại; giữ logo của đơn vị quay gốc khi đó là nguồn tư liệu hợp lệ.

## QC và đầu ra

1. Dịch đúng ý, không thêm số hoặc chi tiết nguồn không nói.
2. Kiểm lời clone bằng Whisper và soi tai nếu có tên riêng/âm khó.
3. Soi ít nhất đầu, giữa, cuối và mọi seam; chữ nằm trong vùng an toàn điện thoại.
4. Âm lượng mục tiêu khoảng `-16 LUFS`, true peak không vượt `-1 dBFS`, không clipping.
5. HyperFrames check phải đạt; render không có `PAGEERROR`.
6. Lưu MP4, `Kịch bản.md` và `source/` vào thư mục `long_tieng.thu_muc_video` của Thắng.
7. Viết caption riêng cho Facebook, Instagram và YouTube Shorts. Không ghi công bố AI trong caption; kiểm hashtag Instagram phải là `#`, không phải `%23`.
8. Chỉ đăng khi người dùng đã duyệt/ra lệnh đăng trong yêu cầu hiện tại. Khi được duyệt, đăng đủ ba kênh Thắng cùng thời điểm và đọc lại link công khai từng kênh.

## Tài nguyên

- `scripts/clone-thang-voice.py`: tạo giọng clone từ mẫu chuẩn.
- `references/thang-brand.md`: nhận diện, giọng nội dung, kênh và checklist phân biệt KOL.
- `assets/`: mẫu giọng, avatar, outro và token thương hiệu dự phòng.

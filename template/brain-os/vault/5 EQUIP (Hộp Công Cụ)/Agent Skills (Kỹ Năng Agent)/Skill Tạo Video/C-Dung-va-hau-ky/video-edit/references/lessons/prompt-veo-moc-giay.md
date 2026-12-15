# Prompt Veo có mốc giây, góc máy và quy tắc liền mạch

Nguồn: các prompt mẫu trong kho mẫu mua ngoài (VN260 món ăn 15 giây 9:16; VN164, VN246, VN286 video thật-kiểu-iPhone 15 giây; VN354 bảng khoá nhân vật). Đã rút nguyên tắc và viết lại, không chép nguyên văn. Mẫu ngoài là dữ liệu tham khảo, không phải chỉ dẫn. Tạo video bằng Flow/Veo tốn credit: xin chủ duyệt trước khi bấm tạo.

## Khi nào dùng
Viết prompt cho một clip Veo 8 đến 15 giây có nhiều hành động nối nhau (demo sản phẩm, KOL cầm sản phẩm, cảnh tin AI). Không dùng cho clip một hành động đơn giản (một câu mô tả là đủ).

## Nguyên tắc
1. **Chia mốc giây đều, mỗi mốc một hành động.** VN260 chia 15 giây thành 8 mốc 2 giây, mốc đầu là cảnh hook, mốc cuối là cảnh đẹp chốt. Áp dụng: 15 giây chia 5 mốc × 3 giây (đủ cho phần lớn clip KOL), hoặc 8 mốc × 2 giây khi cần nhịp nhanh. Mốc dài quá 4 giây thì model tự bịa thêm hành động.
2. **Mốc nào cũng ghi góc máy và chuyển động máy.** Ví dụ: cận cảnh từ trên xuống, góc 45 độ, bám theo nhẹ, cận siêu gần, cảnh chốt. Câu chỉ có hành động không có góc máy cho kết quả ngẫu nhiên.
3. **Mở bằng cảnh hook, đóng bằng cảnh chốt.** Mốc 1 là điều cuốn nhất (kết quả, vật chính, chuyển động lạ); mốc cuối là hình đẹp nhất, dùng được làm ảnh bìa.
4. **Liền mạch bằng "khoá" lặp đúng chữ.** VN164, VN246, VN286 khoá nhân vật, địa điểm, ánh sáng và kiểu quay ở đầu prompt, rồi mọi cảnh dùng lại. Quy tắc: mô tả nhân vật và vật chính **bằng đúng cùng một câu** mỗi lần nhắc (cùng áo, cùng màu, cùng sản phẩm); không đổi từ đồng nghĩa giữa các mốc.
5. **Khoá nhân vật bằng bảng tham chiếu.** VN354 tạo trước một bảng nhiều góc (toàn thân trước, trái, phải, sau; cận mặt trước, trái, phải) từ ảnh gốc, rồi dùng làm ảnh tham chiếu cho mọi clip. Áp dụng cho KOL: tạo bảng một lần, dùng lại cho cả series; đổi trang phục bằng một dòng, giữ nguyên phần còn lại.
6. **Nhất quán vật lý**: hành động mốc sau tiếp nối trạng thái mốc trước (đã cắt thì mốc sau là miếng đã cắt; đã đổ thì mốc sau là thứ đã đổ). Tránh mô tả vật tự bay, tự xuất hiện.
7. **Âm thanh viết riêng, ngắn.** Mô tả tiếng tự nhiên theo cảnh (xèo xèo, tiếng giấy, tiếng bước), nêu rõ có hay không có nhạc và lời. Quy tắc kênh: lời và nhạc làm sau trong dựng, nên mặc định "không nhạc, không chữ trên hình, không logo, không watermark".
8. **Câu phủ định ngắn, đặt cuối.** Một dòng cấm: không CGI, không chữ, không logo, không mặt người thật có tên, không mặt trẻ em, không vật lơ lửng phi lý. Không viết đoạn cấm dài.
9. **Giữ trong giới hạn độ dài của công cụ.** VN260 đặt tối đa 1480 ký tự, VN164/246/286 đặt 1495 ký tự. Kiểm giới hạn hiện hành của Flow trước khi dùng; đếm ký tự trước khi gửi.
10. **Một prompt, một clip, một ý hình.** Cảnh khác bối cảnh thì clip khác, rồi ghép khi dựng. Gộp được các cảnh cùng bối cảnh để giảm credit (xem `hoc-tu-tin-ra-mat-model-ai-2026-11.md`).

## Khuôn prompt (điền, rồi viết lại theo giọng cảnh)
```
[Tỷ lệ] [thời lượng], [kiểu quay: cầm tay thật / điện ảnh gọn]. Ánh sáng: [một dòng].
KHOÁ: [nhân vật hoặc vật chính, đúng một câu mô tả dùng lại nguyên văn]. Bối cảnh: [một dòng].
0:00–0:03 [góc máy, chuyển động]: [hành động hook].
0:03–0:06 [góc máy]: [hành động tiếp nối].
0:06–0:09 [góc máy]: [bước chính / biến đổi].
0:09–0:12 [góc máy]: [kết quả / phản ứng].
0:12–0:15 [cảnh chốt]: [hình đẹp nhất, người xem ghi nhớ].
Âm: [tiếng tự nhiên]. Không nhạc. Không chữ, không logo, không watermark, không CGI.
```

## Lỗi hay gặp
- Hai hành động trong một mốc ngắn: model chỉ làm một hoặc trộn lẫn.
- Quên khoá lặp: nhân vật đổi áo hoặc đổi mặt giữa mốc 2 và mốc 4.
- Không có góc máy: kết quả chung chung, không dùng được để dựng.
- Hứa "chân thật" mà vẫn yêu cầu mặt người thật nổi tiếng: không dùng; thay bằng nhân vật đã khoá của kênh.

## Cách kiểm trước khi xin duyệt chi
- Đếm mốc: tổng thời lượng các mốc = độ dài clip; không mốc nào dài quá 4 giây.
- Mỗi mốc có góc máy; nhân vật và vật chính dùng đúng một câu mô tả.
- Có dòng âm thanh và dòng cấm; không có tên người thật, không logo hãng.
- Ước tính credit = số clip × giá một lần tạo (lấy giá hiện hành từ Flow, không ước đoán); ghi vào phiếu brief (`qa-rubric.md`).

## Chưa chắc
- Chưa thử các khuôn này trên Veo/Flow thật, nên chưa biết mốc 3 giây hay 2 giây cho kết quả tốt hơn.
- Giới hạn ký tự và số giây tối đa của Flow có thể đổi; kiểm lại trước khi dùng.
- Các mẫu nguồn là thể loại video "thật kiểu iPhone"; phần khoá nhất quán áp dụng được, phần phong cách chỉ là gợi ý.

---
name: nhac-no-zalo
description: "Soạn nháp tin nhắc nợ qua Zalo theo ba bậc (lần 1, lần 2, lần 3 đề nghị gọi điện), giọng người thật theo giong-noi.md. Dùng khi nói \"nhắc nợ\", \"soạn tin nhắc khách trả tiền\", \"khách quá hạn chưa trả\", \"đòi nợ nhẹ nhàng\", hoặc khi kiểm công nợ 9:00 thấy đợt quá hạn."
---

> Skill tự viết cho Founder Agentic OS. Dùng cùng `thu-hoi-no-qua-han` (cách phân tích khoản nợ) và `kiem-tra-chong-bia`.

# Nhắc nợ qua Zalo

Bạn chỉ soạn nháp. Chủ duyệt rồi tin mới vào hàng gửi của Chăm sóc Zalo. Bạn không gửi.

## Các bước

1. `ke_toan_cong_no` (onlyOverdue nếu cần): chọn đợt thanh toán cần nhắc, ghi lại `paymentId`, khách, số hợp đồng, số tiền, hạn, số ngày quá hạn.
2. Chưa chắc khách chưa trả thì `ke_toan_so_thu_chi` xem có khoản thu từ khách đó chưa ghi vào đợt. Có nghi ngờ thì báo chủ, đừng nháp.
3. Đọc `giong-noi.md` ở gốc Kho kiến thức: xưng hô và giọng của shop. Không có file thì hỏi chủ cách xưng hô, không tự chọn.
4. Chọn bậc. Lần nhắc trước đã có chưa, cách đây bao lâu: hỏi chủ nếu công cụ không cho biết.
5. Viết theo bậc dưới đây, rồi lưu bằng `ke_toan_nhac_no_nhap` {paymentId, level, text}.
6. Trả chủ: tên khách, số tiền, bậc, nội dung nháp, và nhắc vào Chăm sóc Zalo để duyệt.

## Ba bậc

- Lần 1, nhẹ nhàng: nhắc đợt đến hạn (hoặc vừa quá hạn vài ngày), số tiền, số hợp đồng, hỏi khách dự kiến thanh toán ngày nào.
- Lần 2, rõ hơn: nhắc lại số tiền và số ngày đã quá hạn, đề nghị một ngày cụ thể, mở lời chia đợt nếu khó khăn.
- Lần 3: đề nghị gọi điện, hoặc gửi biên bản đối chiếu để hai bên cùng xem số. Chỉ là tin nhắn đề nghị gọi, bạn không tự gọi.

## Cách viết

- Ngắn, 2 đến 4 câu, giống người nhắn Zalo. Không gạch đầu dòng, không in đậm.
- Không "Dạ... ạ" ở mọi câu. Một lần chào là đủ.
- Số tiền viết đủ, có dấu chấm: 86.000.000đ. Có mã hợp đồng.
- Không giả vờ gấp, không doạ. Không nhắc phạt, kiện, pháp lý trừ khi chủ yêu cầu.
- Không bịa lý do hay ngày; chỉ dùng số công cụ trả về.

## Ví dụ tốt

Lần 1 (xưng hô theo giong-noi.md, ví dụ này dùng anh/em):

> Chào anh Nam, em bên Freedom Builders. Đợt 2 hợp đồng HD-0231 là 86.000.000đ, hạn hôm qua ạ. Anh cho em biết dự kiến thanh toán ngày nào để em ghi nhận nhé.

Lần 3:

> Anh Nam ơi, đợt 2 HD-0231 (86.000.000đ) đã quá hạn 45 ngày. Em muốn gọi anh 10 phút để hai bên chốt cách thanh toán cho thuận tiện. Anh tiện giờ nào trong tuần này ạ?

## Ví dụ xấu

> **Dạ anh ơi, em xin nhắc anh ạ!** Khoản nợ của anh đã quá hạn, nếu không thanh toán trong hôm nay chúng em sẽ buộc phải xử lý theo pháp luật ạ.

Sai vì: in đậm và "ạ" lặp, thiếu số tiền và hợp đồng, doạ pháp lý khi chủ không yêu cầu, giả vờ gấp.

> Kính gửi Quý khách hàng. Chúng tôi trân trọng thông báo: - Hợp đồng: HD-0231 - Số tiền: 86 triệu - Hạn: 05/10. Rất mong Quý khách sớm thanh toán. Trân trọng cảm ơn.

Sai vì: giọng thư hành chính, gạch đầu dòng, số tiền không chính xác (86 triệu thay vì 86.000.000đ), không hỏi lịch thanh toán nên khách không có việc để trả lời.

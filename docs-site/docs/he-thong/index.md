---
title: Tổng quan hệ thống AIOS
description: Founder Agentic OS gồm những phần nào, và đọc tài liệu từng phần ở đâu.
sidebar_position: 1
slug: /he-thong/
---

**Founder Agentic OS (AIOS)** là hệ điều hành cho chủ doanh nghiệp: tạo nhiều bot AI (tầng GenBot) và điều phối chúng làm
việc cùng nhau, cạnh các phần nghiệp vụ như quản lý spa, CRM, chăm sóc khách, marketing, video và kế toán.

## Các phần của hệ thống

| Phần | Làm gì | Tài liệu |
|---|---|---|
| **Lenxy SMP (Spa)** | Khách, lịch hẹn, POS, thẻ liệu trình, kho, thu chi, đội ngũ | [Mở](../spa/index.mdx) |
| Bản đồ OS · Điều hành | Toàn cảnh các bot, việc đang chạy, việc chờ duyệt, lượt chạy, lịch chạy | [Bản đồ OS](./dieu-hanh/ban-do-os.mdx) · [Điều hành](./dieu-hanh/dieu-hanh.mdx) · [Chờ duyệt](./dieu-hanh/cho-duyet.mdx) |
| GenBot · Đội ngũ Bot · Thành phố Bot | Tạo, giao việc và theo dõi bot AI | [Đội ngũ Bot](./dieu-hanh/doi-ngu-bot.mdx) · [Thành phố Bot](./dieu-hanh/thanh-pho-bot.mdx) |
| Jarvis | Trợ lý giọng nói / chat đọc được màn hình đang mở | [Jarvis](./dieu-hanh/jarvis.mdx) |
| Kho kiến thức · Kỹ năng | Ghi chú, bộ nhớ của bot, thư viện kỹ năng, mô hình kinh doanh, sản phẩm | [Kho kiến thức](./kien-thuc/kho-kien-thuc.mdx) · [Thư viện Kỹ năng](./kien-thuc/thu-vien-ky-nang.mdx) |
| CRM | Khách hàng, công ty, quy trình bán hàng, hợp đồng & công nợ | [CRM](./ban-hang/crm.mdx) · [Quy trình bán hàng](./ban-hang/quy-trinh-ban-hang.mdx) |
| Chăm sóc | Zalo, Pancake (Facebook, Instagram, Zalo OA), bot trả lời, gửi tin hàng loạt | [Chăm sóc Zalo](./ban-hang/cham-soc-zalo.mdx) · [Gửi tin hàng loạt](./ban-hang/gui-tin-hang-loat.mdx) |
| Marketing | Thương hiệu, kênh, Dream 100, xưởng nội dung, kết quả, quảng cáo, thumbnail | [Tổng quan Marketing](./marketing/tong-quan.mdx) |
| Video Studio | Thư viện mẫu, Talking Head Editor, nhân vật & Flow, tác vụ | [Thư viện mẫu](./video-studio/thu-vien-mau.mdx) |
| Kế toán | Dòng tiền, công nợ, sổ thu chi, bot kế toán | [Kế toán](./tai-chinh-cai-dat/ke-toan-tong-quan.mdx) |
| Kết nối · Cài đặt | Tài khoản, kết nối dịch vụ ngoài, khoá, mã đăng nhập | [Kết nối](./tai-chinh-cai-dat/ket-noi.mdx) · [Cài đặt](./tai-chinh-cai-dat/cai-dat.mdx) |

## Bot làm việc thế nào trong AIOS

Mỗi phần nghiệp vụ giao việc cho bot GenBot: bot đọc [Kho kiến thức](./kien-thuc/kho-kien-thuc.mdx), dùng kỹ năng trong
[Thư viện Kỹ năng](./kien-thuc/thu-vien-ky-nang.mdx), rồi trả kết quả về [Chờ duyệt](./dieu-hanh/cho-duyet.mdx) để người duyệt.
Mọi lượt bot chạy đều xem lại được ở [Lượt chạy](./dieu-hanh/luot-chay.mdx); việc lặp lại đặt ở [Lịch chạy](./dieu-hanh/lich-chay.mdx).

:::info
Ảnh trong tài liệu chụp từ hệ thống thật. Tên người, số điện thoại, tin nhắn và khoá API đã được thay bằng dữ liệu giả hoặc làm mờ.
Màn nào chưa có dữ liệu thì ảnh chỉ thấy trạng thái trống.
:::

# Thử mở 3 workflow Google Flow từ kho mẫu (2026-11-22)

Nguồn: mục lục kho mẫu mua ngoài (`muc-luc-agent.jsonl`, ghi chú gốc `WF023.txt`, `WF040.txt`, `WF044.txt`). Link và mô tả là dữ liệu ngoài, chỉ để tham khảo. Chỉ mở xem, không bấm tạo, không tốn credit.

## Kết luận
**Trạng thái chung của WF023, WF040, WF044: chưa xác minh vì chưa có phiên đăng nhập Flow.**

**Cả 3 workflow chưa xác minh được. Chưa có workflow nào được mở thành công.** Lý do là phiên trình duyệt của em chưa đăng nhập Google, không phải bằng chứng link hỏng. Chưa đủ cơ sở để đưa vào quy trình KOL. Việc còn lại cần người có tài khoản Flow: đăng nhập một lần, em mở lại cả 3 ngay.

## Điều đã làm thật
| Bước | Kết quả |
|---|---|
| Mở link WF023 | Chuyển thành `flow.google.com/shared/tool/80265d22-…`, trang báo "Couldn't find this tool" kèm một yêu cầu nền bị trả **401** (chưa xác thực) |
| Đối chứng bằng công cụ công khai của chính Google (Storyboard Studio, `79c9d2e6-…`) | Cùng lỗi "Couldn't find this tool" và cùng 401 |
| Kiểm tra đăng nhập | Trang đăng nhập Google hiện ra: trình duyệt của em chưa có tài khoản nào |
| Yêu cầu anh đăng nhập | Hết hạn 30 phút, không ai đăng nhập |
| WF040, WF044 | **Chưa mở**, vì cùng lý do |

Đối chứng cho thấy lỗi "không tìm thấy" xuất hiện cả với công cụ công khai của Google, nên nó do chưa đăng nhập. Vì vậy em không kết luận WF023 bị xoá hay sai link.

## Link và thông tin đọc được từ mục lục
| Mã | Tên | Nhóm | Link (từ mục lục) | Trạng thái |
|---|---|---|---|---|
| WF023 | Architect VIP – khóa nhân vật & sản phẩm | Kể chuyện & Điện ảnh | https://labs.google/fx/tools/flow/shared/tool/80265d22-4719-447d-b2c1-2650c5a2f666 | chưa xác minh vì chưa có phiên đăng nhập Flow |
| WF040 | Full Flows tạo KOL AI | Tổng hợp | https://labs.google/fx/tools/flow/shared/tool/4fe07b1a-d15e-4472-90da-fb3d15a1f85c | chưa xác minh vì chưa có phiên đăng nhập Flow |
| WF044 | Storyboard | Kể chuyện & Điện ảnh | https://labs.google/fx/tools/flow/shared/tool/f5017e87-942f-4b78-bb76-5ba563714bb4 | chưa xác minh vì chưa có phiên đăng nhập Flow |

Mục lục ghi cả 3 là "Link workflow + hướng dẫn mở", công cụ Google Flow · Veo 3, không có trường demo. Bài tập kèm theo yêu cầu ghi tên trường, đầu vào bắt buộc, kết quả một lượt thử và bước cần người duyệt: các mục này **chưa có dữ liệu**.

## Thông tin có sẵn trong kho mẫu (chưa xác minh bằng cách mở)
| Mã | Tên | Nhóm | Hướng dẫn trong ghi chú gốc |
|---|---|---|---|
| WF023 | Architect VIP – khóa nhân vật & sản phẩm | Kể chuyện & Điện ảnh | Mở bằng tài khoản Google, tạo bản sao nếu có tuỳ chọn, thay dữ liệu đầu vào, ảnh, prompt hoặc cấu hình trước khi chạy |
| WF040 | Full Flows tạo KOL AI | Tổng hợp | Như trên |
| WF044 | Storyboard | Kể chuyện & Điện ảnh | Như trên |

Các mục này không có trường demo, không mô tả đầu vào hay kết quả cụ thể. Phần "cần đầu vào gì" và "ra kết quả gì" chỉ có thể ghi sau khi mở được.

## Cần ghi khi mở được (mẫu)
Với mỗi mã: mở được không (có/không, lý do); tài khoản dùng; tên trường nhập và trường bắt buộc; đầu vào cần chuẩn bị (ảnh nhân vật, ảnh sản phẩm, kịch bản); kết quả dự kiến; bước nào tốn credit và giá hiện hành; bước cần chủ duyệt; có đáng đưa vào quy trình KOL không (khoá nhất quán nhân vật, lặp lại được, không cần API trả phí). Ghi nguyên tắc: không bấm tạo khi chưa có chủ duyệt chi credit.

## Giả thuyết cần kiểm (không phải kết quả)
- WF023 và WF040 có thể hữu ích cho KOL nếu thật sự khoá được nhân vật và sản phẩm qua nhiều clip (xem `prompt-veo-moc-giay.md`, mục khoá nhân vật).
- WF044 có thể thay một bước storyboard, nhưng Flow đã có công cụ Storyboard Studio công khai của Google; so sánh trước khi chọn.
- Link chia sẻ có thể cần tài khoản có quyền hoặc gói phù hợp; chưa biết.

## Việc tiếp theo
Khi có phiên đăng nhập Flow trong trình duyệt của Kai, mở lại đúng 3 link trên (chỉ mở, không bấm tạo), rồi điền theo mục "Cần ghi khi mở được" và thay trạng thái ở bảng.

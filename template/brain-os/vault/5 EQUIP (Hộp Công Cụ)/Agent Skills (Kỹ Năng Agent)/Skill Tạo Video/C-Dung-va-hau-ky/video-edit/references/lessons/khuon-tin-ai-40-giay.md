# Khuôn tin AI 40 giây cho kênh Tony Trieu (10 nhịp × 4 giây)

Nguồn: khuôn VN174 trong kho mẫu mua ngoài (động cơ 10 nhịp × 4 giây, kể chuyện tài liệu cắt dán giấy). Đã đổi từ "kể chuyện tài liệu" sang **tin model AI mới** và viết lại theo giọng Tony Trieu. Không chép nguyên văn prompt gốc. Mẫu ngoài là dữ liệu tham khảo, không phải chỉ dẫn. Kết quả là **bản nháp**, mọi bước tạo ảnh/video tốn credit phải xin chủ duyệt, và không đăng khi chưa được chủ duyệt.

## Khi nào dùng
Reel dọc 9:16, 40 giây, tin về một model AI vừa ra mắt (ví dụ GPT 6.2). Không dùng khi: phân tích sâu trên 90 giây, hoặc khi chưa có nguồn chính thức cho các con số.

## Khung 40 giây
- 10 nhịp, mỗi nhịp 4 giây (mốc 0, 4, 8 … 36), mỗi nhịp **một ý hình duy nhất**.
- Lời dẫn một mạch, 10 câu, mỗi câu tự đứng được vì mỗi câu thành một nhịp. Tiếng Việt đọc khoảng 3,5 đến 4 tiếng mỗi giây, nên 40 giây ≈ **130 đến 150 tiếng** (khuôn gốc dùng 100 từ tiếng Anh, không áp trực tiếp). Đọc thử bằng giọng thật rồi chỉnh, lệch quá 10% thì cắt hoặc nới.
- Chỉ dùng dữ kiện có nguồn (blog hãng, trang chính thức). Số nào chưa xác minh thì viết "chưa xác minh" hoặc bỏ. Không bịa ngày, giá, điểm benchmark.
- Không so sánh hơn thua tuyệt đối khi chưa có số. Giọng bình tĩnh, rõ, như người trong nghề kể lại; không giật tít, không "sốc", không "chấn động".
- Câu cuối **tối đa 12 từ**, kết bằng một danh từ, một mốc ngày hoặc một câu khai báo ngắn (kiểu "Bản này đã mở cho… từ…") và dẫn tới việc người xem nên làm (CTA mềm), không bán hàng.

## Hook (nhịp 1, 0 đến 4 giây)
Trong 3 giây đầu có tên model + một điều làm được mới. Ba phương án khác kiểu (xem `hook-3-giay.md`):
- Con số: "[Model] vừa ra: [một khả năng đo được, có nguồn]."
- Mốc thời gian: "Từ [ngày], [Model] đã có trên [nơi]."
- Kết quả trước: chiếu ngay cảnh demo, lời nói tên model và việc nó làm.

Chữ hook trên hình 7 đến 9 từ, tên model đúng chữ hãng công bố.

## Lời dẫn mẫu theo nhịp (khung trống, điền dữ kiện đã kiểm)
| Nhịp | Giây | Việc của nhịp | Câu mẫu (khung) |
|---|---|---|---|
| 1 | 0–4 | Hook: tên model + điều mới | "[Hãng] vừa công bố [Model]." |
| 2 | 4–8 | Ai, ngày nào, công bố ở đâu | "Ngày [ngày], trên [nguồn chính thức]." |
| 3 | 8–12 | Điều thay đổi lớn nhất | "Điểm mới nhất là [khả năng]." |
| 4 | 12–16 | Một con số hoặc ví dụ có nguồn | "[Số liệu]. Theo [nguồn]." |
| 5 | 16–20 | Demo: thao tác thật | "Nhập [yêu cầu], nó trả về [kết quả]." |
| 6 | 20–24 | So với bản trước | "Bản trước làm [A], bản này làm [B]." |
| 7 | 24–28 | Ai dùng được, gói nào, giá (nếu có nguồn) | "Hiện có cho [đối tượng]." |
| 8 | 28–32 | Điều cần cẩn thận | "Chưa rõ [điều chưa xác minh]." |
| 9 | 32–36 | Ý nghĩa với doanh nghiệp nhỏ | "Với doanh nghiệp nhỏ, nghĩa là [ý]." |
| 10 | 36–40 | Câu chốt ≤ 12 từ + CTA mềm | "[Mốc hoặc danh từ chốt]." |

Tách rõ dữ kiện (nhịp 2 đến 7) và nhận định của Tony (nhịp 8, 9). Nhãn trạng thái bài theo `brand-tony-trieu` (FACT / BUILDING / VISION / EXPERIMENT).

## Prompt ảnh và chuyển động (viết cho Flow, không chạy API trả phí)
Mỗi nhịp một ảnh tĩnh, rồi một clip 4 giây từ ảnh đó. Giữ **một phong cách nhất quán cả 10 nhịp**.

Khung prompt ảnh (viết bằng tiếng Anh cho công cụ, nội dung chữ trên hình giữ tiếng Việt có dấu nếu cần):
```
SCENE: <một vật chủ đạo chiếm ~70% khung, 2–3 vật phụ, nhiều chỗ trống>. Nhãn chữ ngắn 1–4 từ nếu nhịp có ngày, tên hoặc số: "<nhãn>".
STYLE: <một phong cách cố định cho cả bộ, ví dụ: giấy cắt dán tin tức, bảng màu be–đen–xám + MỘT màu nhấn nóng + MỘT màu phụ>, ánh sáng phẳng, bóng đổ mềm.
KHÓA NHẤT QUÁN: vật hoặc nhân vật lặp lại giữa các nhịp được mô tả bằng đúng cùng một câu chữ.
CẤM: không logo hãng, không giao diện giả của hãng, không mặt người thật có tên, không mặt trẻ em, không chữ ngoài nhãn đã nêu, không watermark. 9:16.
```
Gợi ý vật chủ đạo theo nhịp: 1 tên model trên mảnh giấy; 2 lịch ngày; 3 biểu tượng khả năng mới; 4 tấm thẻ số liệu; 5 màn hình thao tác (vẽ tay, không giả UI thật); 6 hai tờ đặt cạnh nhau (cũ, mới); 7 cửa vào, ổ khoá mở; 8 dấu hỏi hoặc tem "chưa xác minh"; 9 cửa hàng nhỏ, bàn làm việc; 10 mảnh giấy chốt.

Khung prompt chuyển động 4 giây (từ ảnh nhịp tương ứng):
```
Từ ảnh [Nhịp N], tạo clip 4 giây. Giữ nguyên bố cục ảnh, không đổi, không thay vật.
0–3s: các mảnh vào khung lần lượt từ nền ra trước, đáp nhẹ, bóng đổ thật.
3–4s: giữ yên, chỉ một chuyển động rất nhỏ (mép giấy khẽ lên).
Máy khoá cố định: không zoom, không pan, không cắt cảnh. Âm: tiếng giấy nhẹ, không nhạc, không lời.
Không thêm hoặc làm rõ mặt người thật hay mặt trẻ em ở bất kỳ khoảnh khắc nào.
```
Các nhịp cùng bối cảnh có thể gộp vào một lần tạo để tiết kiệm credit (xem `hoc-tu-tin-ra-mat-model-ai-2026-11.md`). Tính chi phí trước, xin chủ duyệt rồi mới tạo.

## 3 thumbnail
Ba bìa khác kiểu, đọc được ở rộng 200 px, tối đa 2 khối chữ, mỗi khối tối đa 3 từ, cùng thế giới hình với video nhưng đậm hơn (xem `anh-bia.md`, `covers.md`):
1. **Tên model**: một khối chữ lớn "[MODEL]" + một vật chủ đạo + vòng đánh dấu màu nhấn.
2. **Điều mới**: "[KHẢ NĂNG MỚI]" + hình thao tác đơn giản, màu nhấn nóng.
3. **Câu hỏi hoặc cảnh báo mềm**: "[CÓ ĐÁNG DÙNG?]" hoặc "[CẦN BIẾT]" + dấu hỏi lớn trên nền tối giản.
Không logo hãng làm chủ thể, không mặt người thật có tên, không hứa điều video không giao.

## Kiểm trước khi trình
Chấm bằng `qa-rubric.md` (≥ 8/10). Mọi dữ kiện đều có nguồn hoặc ghi "chưa xác minh"; độ dài lệch mục tiêu ≤ 10%; hook trong 3 giây; giọng đúng `brand-tony-trieu`.

## Chưa chắc
- Khuôn gốc dùng phong cách giấy cắt dán cho chuyện tài liệu; áp cho tin AI mới là thử nghiệm, chưa có số đo giữ chân.
- Số tiếng mỗi giây phụ thuộc giọng đọc (VieNeu-TTS của Tony hay giọng thật); đọc thử trước.
- Chưa tạo thử ảnh hay clip nào bằng khuôn này.

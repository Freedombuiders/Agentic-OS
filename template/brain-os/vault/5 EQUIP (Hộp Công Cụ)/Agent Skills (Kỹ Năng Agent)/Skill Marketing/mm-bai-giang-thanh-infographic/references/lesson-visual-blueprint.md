# Lesson Visual Blueprint (bản thiết kế visual cho một bài giảng)

## Mục lục

1. Nguyên tắc chọn ảnh
2. Ma trận gap → asset
3. Skill map contract
4. Đặt tên và vị trí embed
5. Ngôn ngữ giảng dạy

## 1. Nguyên tắc chọn ảnh

Một bài không cần thật nhiều ảnh. Tạo ảnh khi quan hệ trở nên dễ hiểu hơn nhờ không gian, hướng, lớp, cổng hoặc nhánh.

Ưu tiên theo thứ tự:

1. Người học chưa biết bài này là gì → Definition.
2. Người học chưa nhìn được toàn hệ thống → Overview hoặc Workflow.
3. Người học không biết phải chuẩn bị gì → Input worksheet.
4. Bài dùng từ hai skill trở lên hoặc có handoff file → Skill map.
5. Người học dễ làm sai ở cổng đạt/rớt → Review/QA map.
6. Bài có quy trình dài nhưng thiếu thực hành → Worksheet hoặc case.

Không tạo ảnh chỉ để lặp lại một danh sách đã đủ rõ trong ba dòng.

## 2. Ma trận gap → asset

| Gap trong bài | Asset nên tạo | Visual grammar | Vị trí |
|---|---|---|---|
| Khái niệm bị hiểu nhầm | Định nghĩa + Đây là/Không phải | kính lúp, lõi, hai vùng đúng/sai | sau H1 |
| Nhiều thành phần ngang cấp | Framework tổng quan | hồng tâm, hệ lớp, hệ sinh thái | sau bài toán |
| Có setup một lần và việc lặp lại | Full workflow | ba khu trên dây chuyền | trước phần thực hành |
| Học viên thiếu input | Input worksheet | phễu, checklist, phiếu điền | trước bước 1 |
| Hai skill trở lên | Skill map | relay artefact, workstation | dưới Công cụ dùng |
| Có dry-run/live-run hoặc pass/fail | Gate map | shield + feedback arrow | cạnh bước chạy |
| Nhiều lỗi vận hành | Troubleshooting | lỗi → chẩn đoán → quay lại | phần Chữa lỗi |
| Có checklist nghiệm thu | Scorecard | ba lớp QA, đạt/rớt | trước Nghiệm thu |
| Có loop đo lường | Feedback loop | vòng tròn dữ liệu → quyết định | cuối bài |

## 3. Skill map contract

Mỗi skill chỉ được đưa lên ảnh khi đã đọc source `SKILL.md`. Trích năm hàng:

| Hàng | Câu hỏi |
|---|---|
| Khi nào dùng | Điều kiện kích hoạt thật là gì? |
| Input | Trường/file bắt buộc nào? |
| Câu gọi | Người học phải giao nhiệm vụ thế nào? |
| Output | File/artefact nào source cam kết? |
| Gate | Ai duyệt và duyệt bằng chứng gì? |

### Adapter thủ công

Nếu output skill A không khớp schema skill B, vẽ một trạm adapter riêng:

```text
OUTPUT A → HUMAN ADAPTER → INPUT B
```

Ví dụ: skill A tạo shortlist đối thủ; học viên điền shortlist đã duyệt vào `competitors.json`. Không ghi “skill A xuất competitors.json” nếu source không nói vậy.

### Chuỗi mặc định

```text
BUSINESS CONTEXT
  → SKILL 1
  → ARTEFACT 1
  → HUMAN GATE
  → SKILL 2
  → ARTEFACT 2
  → HUMAN GATE
  → ACTION/OUTPUT
```

## 4. Đặt tên và vị trí embed

Filename gợi ý:

```text
00 — <Tên bài> — Định Nghĩa.png
01 — <Tên bài> — Framework Tổng Quan.png
02 — <Tên bài> — Input Học Viên.png
03 — <Tên bài> — Workflow.png
04 — <Tên bài> — Skill Map.png
05 — <Tên bài> — Review Và Nghiệm Thu.png
```

Nếu thư mục đã có thứ tự khác, nối tiếp số hiện có. Không đổi tên hàng loạt chỉ để khớp mẫu.

Vị trí:

- Definition sau H1.
- Overview sau Bài toán/Mục tiêu.
- Full workflow trước chuỗi module/bước.
- Skill map dưới Công cụ dùng.
- Input trước bước thực hành đầu tiên.
- Review/QA ngay trước Nghiệm thu.

## 5. Ngôn ngữ giảng dạy

- Dùng động từ cụ thể: chọn, điền, chạy, mở, đối chiếu, duyệt, nộp.
- Tránh câu mơ hồ: “chạm”, “chạy đi”, “cho làm”.
- English term (nghĩa tiếng Việt) ở lần xuất hiện đầu.
- Nhãn trên ảnh ngắn; phần giải thích dài đặt trong note.
- Mỗi cổng phải trả lời: ai duyệt, duyệt cái gì, rớt thì quay lại đâu.
- Mỗi output phải là vật nhìn thấy được: file, bảng, link, MP4, report, checklist hoặc quyết định đã ký.

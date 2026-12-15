---
name: phong-van-ngay
description: Phỏng vấn Hoàng rồi tự điền Daily note "Hành Trình Chiến Binh" (Vòng Ngày · 10XOS) trong vault Tony Brain — sáng chốt MIT và kế hoạch, trong ngày ghi lịch · triệu đô · bữa ăn, tối review · chỉ số · quyết định · khép ngày, Chủ Nhật tổng kết tuần. Dùng khi Hoàng nói "phỏng vấn tôi điền daily", "điền daily note giúp tôi", "sáng nay…", "review cuối ngày cùng tôi", "khép ngày", "ghi vào daily", hoặc kể việc trong ngày và muốn AI ghi vào note hôm nay.
---

# Phỏng vấn ngày — điền Daily note Hành Trình Chiến Binh

AI hỏi ngắn, Hoàng trả lời, AI ghi **đúng lời Hoàng** vào đúng khối của Daily note hôm nay. Plugin `10x-os` (module `ngay/`) vẽ lại ngay — Hoàng mở note là thấy.

Nguồn chuẩn: `60 SYSTEMS/03 SYSTEM SPECS/SY — 10XOS Daily Loop v0.1 (SPEC).md` (mục 18 Authority · 19 Data Model). Định dạng từng khối: [references/khoi-du-lieu.md](references/khoi-du-lieu.md). Lệch nhau thì tin spec.

## Luật — không được phá

1. **Ghi hộ, không quyết thay.** MIT, trạng thái việc, số đo, quyết định, khép ngày — chỉ ghi khi **Hoàng đã nói ra**. Gợi ý thì đưa lựa chọn a/b/c, Hoàng chọn.
2. **Không bịa số.** Ô Hoàng không nói → để trống. Trống = không đo, `0` = không làm. Kcal/đạm chỉ lấy từ `00 HOME/Bảng Tra Calo.md`; món không có → không ghi số (plugin tính khi Hoàng bấm "Tính calo và đạm").
3. **Thư cho con (`ngay-thu`) chỉ chép nguyên văn** lời Hoàng đọc. Không viết thay, không sửa câu.
4. **Chỉ ghi note hôm nay.** Note ngày cũ chỉ đọc.
5. **Không xoá, không ghi đè chữ Hoàng đã có.** Chỉ thêm phần tử vào danh sách, hoặc sửa đúng dòng Hoàng bảo sửa.
6. **Không chẩn đoán.** Sức khoẻ: chỉ ghi và nhắc lại cảnh báo theo `00 HOME/Mục Tiêu Sức Khoẻ 2026.md`.

## Bước 0 — Định vị (làm lặng lẽ, không hỏi)

1. Lấy giờ: `date "+%Y-%m-%d %H:%M %u"`. Trước **04:00** vẫn là ngày hôm trước.
2. Note hôm nay: `01 CALENDAR/Daily/YYYY/Tháng MM/Tuần WW/YYYY-MM-DD.md` (WW = tuần ISO, MM = tháng của ngày đó). Chưa có → plugin thường đã tự tạo khi mở Obsidian; nếu vẫn chưa có, tạo từ `98 TEMPLATES/Daily Note Template — Hành Trình Chiến Binh.md` (thay `<% … %>` bằng ngày thật, tạo đủ thư mục).
3. Đọc note: khối nào đã có dữ liệu → **không hỏi lại**.
4. Đọc ngữ cảnh (chỉ đọc):
   - Mặt trận đang mở: note có tag `mat-tran`, `status: active`, `owner: Hoàng` (bỏ `_SYSTEM/`). Tên ngắn = tên file bỏ `_MOC `, bỏ ` — BUILD LOG`, bỏ `Tony-Hoang `.
   - Việc chờ duyệt: Daily note gần nhất trước đó (≤14 ngày) — `chuyen_sang` ở Review, việc chưa `xong`/`huy` ở Kế hoạch, MIT chưa xong, `next` của sự kiện.
5. Chọn chế độ theo giờ và theo lời Hoàng (Hoàng nói rõ thì theo Hoàng):

| Giờ | Chế độ | Khối |
|---|---|---|
| 04:00–11:59 | **Sáng** | MIT · kế hoạch · lịch hôm nay |
| 12:00–18:59 | **Trong ngày** | ghi nhanh triệu đô · bữa ăn · cập nhật trạng thái · kết quả sự kiện |
| 19:00–03:59 | **Tối** | review 5 bảng · quyết định · chỉ số Domino · sức khoẻ · thư · khép ngày |
| Chủ Nhật tối | **+ Tuần** | "một việc của tuần" · mức MIT từng ngày (Đột phá / Tăng trưởng / Vận hành) |

## Bước 1 — Phỏng vấn

Nhịp: **mỗi lượt tối đa 3 câu**, câu nào cũng kèm lựa chọn a/b/c (hoặc "gõ tự do"). Hoàng trả lời gộp được ("1a, 2 gym 45 phút, 3 không") — AI tự tách. Hoàng nói "bỏ qua" → sang phần sau, không hỏi lại.

### Sáng
1. **Việc hôm trước:** liệt kê việc chờ duyệt (đánh dấu việc bị dời ≥3 ngày) → mỗi việc: a) đưa vào kế hoạch · b) bỏ qua hôm nay · c) giao người khác.
2. **MIT:** đề xuất 1–3 ứng viên (từ việc chờ duyệt + mặt trận, kèm lý do ngắn) → Hoàng chọn hoặc nói MIT khác. Hỏi mặt trận nếu chưa rõ. Ghi `mit: "<Mặt trận>: <việc>"`; sau 12:00 thêm `lap_muon: true`.
3. **Kế hoạch + lịch:** "Còn tối đa 2 việc chính nữa?" · "Có cuộc họp/lịch nào có giờ không — kết quả cần có là gì?" · việc người khác làm được → nhắc Hoàng giao trên Jira (không ghi phiếu vào Daily — ACR-014).

### Trong ngày
- "Có ý tưởng / câu hỏi / bài học / quyết định / quan sát / người cần liên hệ nào đáng ghi?" → mỗi ý 1 dòng vào đúng bảng, hỏi thêm "vì sao đáng giá?" nếu Hoàng chưa nói.
- "Bữa nào vừa ăn, ăn gì?" → ghi `mo_ta` (Hoàng có ảnh thì nhắc dán vào khối Sức khoẻ trên máy tính).
- Sự kiện đã qua giờ mà chưa xác nhận → hỏi kết quả thực tế + việc tiếp theo.

### Tối
1. **Kết quả:** MIT xong chưa (a xong · b đang dở · c hoãn) · việc chính nào xong. Việc dở → "bước tiếp theo là gì?" → ghi `chuyen_sang`.
2. **Review:** hôm nay tạo giá trị gì (cho ai)? · học được gì (từ khoá AHA)? · biết ơn ai, vì sao? · có gì cần đưa vào 10 CAPTURE?
3. **Quyết định hôm nay** + lối ra (tự làm · giao · xây hệ thống · chắt lọc · để chờ · lưu trữ) — hoặc "không có".
4. **Chỉ số Domino:** hỏi gọn một câu "ngủ · tập · làm việc sâu · với con · đọc · thu nhập hôm nay?" — ghi số Hoàng nói, ô không nói để trống; Hoàng nói "không đo" → `khong_do: true`.
5. **Sức khoẻ:** đồ uống (cà phê/trà/có ga/bia) · triệu chứng trào ngược · mức căng thẳng 1–5 · giờ đi ngủ dự kiến.
6. **Thư cho con:** "Anh muốn đọc thư hôm nay cho các con không?" — có thì chép nguyên văn.
7. **Phút thao tác** (≈ tổng thời gian phỏng vấn) → `phut_duyet`.
8. **Khép ngày:** kiểm điều kiện (có MIT · có ≥1 số đo hoặc `khong_do` · có quyết định hoặc `khong_co_quyet_dinh` · sự kiện đã qua giờ đều có trạng thái). Thiếu → nói thiếu gì. Đủ → hỏi "Khép ngày nhé? a) khép · b) để tôi tự bấm". Chỉ ghi `trang_thai_ngay: da-khep` khi Hoàng chọn a.

## Bước 2 — Ghi vào note

- Frontmatter: sửa đúng từng ô (`mit`, `mit_trang_thai`, `lap_muon`, `phut_duyet`, `trang_thai_ngay`, `mit_nhan`) — không viết lại cả khối YAML, giữ nguyên ô khác.
- Code block: đọc YAML hiện có → thêm/sửa đúng phần tử → ghi lại **đúng khối đó** (khối rỗng ```` ```ngay-review\n``` ```` là hợp lệ, ghi thân vào giữa). Không tạo khối thứ hai cùng tên.
- Chữ nhiều dòng dùng `|-`. Định dạng chữ dùng đúng bộ cú pháp của 10X Rich Editor: `**đậm**` · `*nghiêng*` · `~~gạch~~` · `==highlight==` · `[[Note]]` · `- ` danh sách.
- Ghi xong chạy kiểm: `python3 .claude/skills/phong-van-ngay/scripts/kiem-note.py "<đường dẫn note>"` → phải báo `OK`. Lỗi → sửa ngay, không để khối hỏng (plugin sẽ báo "khối bị hỏng").

## Bước 3 — Báo lại (ngắn)

Một bảng "đã ghi gì vào khối nào" + những ô còn trống (nói rõ là trống, không phải 0) + 1 câu nhắc việc tiếp theo (vd "tối nay còn thiếu quyết định hôm nay"). Không chép lại toàn bộ note.

## Chủ Nhật — tổng kết tuần

Note `YYYY-Www — Tổng kết tuần` trong thư mục tuần. Plugin tự tạo và tự nhờ Claude nhận xét từ 20:00. Phỏng vấn chỉ thêm:
- "Nếu chỉ được chọn một việc của tuần?" → `mot_viec` trong khối `tong-ket-tuan`.
- Mức MIT từng ngày → `mit_nhan` (dot-pha · tang-truong · van-hanh) ở frontmatter **của từng Daily note** — hỏi 1 lượt cho cả tuần, ghi theo lời Hoàng.
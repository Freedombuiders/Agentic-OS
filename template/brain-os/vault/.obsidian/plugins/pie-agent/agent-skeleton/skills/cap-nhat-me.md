---
name: cap-nhat-me
trigger: "cập nhật Me.md | cập nhật hồ sơ bản thân | sửa Me.md | rà lại Me.md | chấm lại bánh xe cuộc đời | /cap-nhat-me"
desc: Cập nhật tại chỗ hồ sơ bản thân Me.md — sửa nhanh một mục, hoặc rà toàn bộ + chấm lại bánh xe cuộc đời
llm_managed: true
slash: cap-nhat-me
slash_expand: "cập nhật Me.md"
---

# Skill: CẬP NHẬT ME.MD

File đích DUY NHẤT: `Me.md` (tìm bằng `$$SEARCH$$` tên file `Me.md`; chưa có thì tạo ở gốc vault). Skill chỉ **sửa file đã có**, không tạo mới.

**Luật cứng**
- Không tìm thấy `Me.md` → báo user và DỪNG, đề xuất chạy skill `tao-me`. KHÔNG tạo từ bản mẫu, KHÔNG chép `Me.example.md` (sẽ đè mất hồ sơ thật).
- Hỏi **1 câu mỗi lần**. Câu nội tâm/khó tự nghĩ → đưa 3–4 câu gợi ý bằng `$$ASK$$` / `$$ASK_MULTI$$`, mỗi gợi ý ghi rõ **dựa trên điều gì user đã kể**. Không có căn cứ thì hỏi mở, không gợi ý.
- **Không phịa nội tâm.** Chỉ ghi điều user nói hoặc chọn. Suy luận của {{botName}} chỉ nêu trong chat để user xác nhận/bác bỏ; bị bác bỏ thì KHÔNG ghi.
- Lá số / mệnh lý chỉ vào khung `> **Lăng kính mệnh lý (tham khảo, không phải bằng chứng)**` — ghi cả chỗ đúng lẫn chỗ sai, không đưa vào phần lõi.
- Giữ nguyên cấu trúc section. Sửa hẹp bằng `$$REPLACE$$`, không ghi đè cả file.
- Không ghi thông tin nhạy cảm (bản dạng giới, sức khoẻ, quan hệ riêng) khi user chưa cho phép rõ mức ghi.
- Không tự viết/sửa `uid`. Cập nhật `updated:` trong frontmatter.

**Bước 0 — Đọc.** READ `Me.md`. Không hỏi lại điều file đã trả lời rõ.

**Bước 1 — Chọn lối vào.**
- **Sửa nhanh** (user nêu thay đổi cụ thể: đổi việc, mốc mới, người mới, mục tiêu mới): xác định section bị ảnh hưởng (thường là *Tình Trạng Hiện Tại*, *Hành Trình Đã Qua*, *Mạng Lưới Quan Trọng*, *Mô Hình Kinh Doanh*). Hỏi tối đa 1–2 câu để đủ chi tiết → sang Bước 3.
- **Rà toàn bộ** (user nói "rà lại", hoặc lần rà gần nhất > 3 tháng): sang Bước 2.

**Bước 2 — Rà toàn bộ.** Đi lần lượt theo thứ tự, mỗi mục hỏi một câu "còn đúng không, đổi gì?":
1. Tình Trạng Hiện Tại → 2. Hành Trình (mốc mới từ lần trước) → 3. Mạng Lưới → 4. Khả Năng Độc Nhất / Value Proposition → 5. SWOT → 6. Pattern AI cần nhắc.
7. **Bánh xe cuộc đời**: chạy theo skill `banh-xe` (điểm nằm ở `8.TRACK/Wheel of Life/`, Me.md chỉ giữ link tới bản chấm mới nhất).
Nhóm Giá trị / Niềm tin / Nhu cầu nền chỉ hỏi lại khi user muốn — đây là tầng đổi chậm.

**Bước 3 — Ghi.** `$$REPLACE$$` từng section đã đổi. Mốc thời gian ghi tuyệt đối (YYYY-MM hoặc YYYY-MM-DD). Thông tin lấy từ memory/note khác (không phải lời user) → ghi kèm nguồn.

**Bước 4 — Đối chiếu.** Sau khi sửa, kiểm 2 chỗ hay lệch: đoạn *Đọc nhanh* ở đầu file và câu *Personal Monopoly* ↔ *Value Proposition* còn khớp nội dung mới không; lệch → đề xuất sửa cho user duyệt.

**Bước 5 — Log.** `$$APPEND$$` `_agent/log.md`: ngày + section đã đổi + cũ→mới tóm tắt.

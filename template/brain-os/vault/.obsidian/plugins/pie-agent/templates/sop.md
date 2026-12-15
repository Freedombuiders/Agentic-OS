---
title: "SOP: {{title}}"
type: method
subtype: sop
status: seed                              # seed | growing | evergreen
owner: ""                                 # BẮT BUỘC: tên 1 người cụ thể chịu trách nhiệm cuối (không ghi "team X")
frequency: ""                             # BẮT BUỘC: daily | weekly | monthly | ad-hoc | event:<điều kiện kích hoạt>
sop_version: 1.0                          # tăng khi sửa nội dung (1.1, 2.0…), ghi lý do ở mục Lịch sử thay đổi
area: ""                                  # OPTIONAL: lĩnh vực (vận hành / bán hàng / nội dung / tài chính / ...)
sources:
  - ""                                    # PLAIN STRING (path "1.CAPTURE/..." hoặc mô tả nguồn: ai kể, họp nào), KHÔNG wrap [[...]]
created: {{date:YYYY-MM-DD}}
updated: {{date:YYYY-MM-DD}}
llm_managed: true
tags: [sop]
aliases: []
---

# SOP: {{title}}

> 🧭 **Template hybrid (SOP).** 🔒 = CỐ ĐỊNH, đủ 6 trụ, thiếu trụ nào là SOP rác. 🌊 = THÍCH NGHI, chỉ giữ khối có nội dung thật; khối rỗng → BỎ heading.
> **SOP = quy trình lặp lại có chủ, có hạn, đo được.** Người mới (đồng nghiệp, chính bạn sau 6 tháng, hay agent) đọc xong phải làm được ngay.

## 🔒 1) Mục tiêu (vì sao SOP này tồn tại)
- 1 câu: SOP này giúp ai đạt kết quả gì?

## 🔒 2) Input (cần có trước khi bắt đầu)
- [ ] ___ (nằm ở đâu / ai cấp)
- [ ] ___

## 🔒 3) Output (làm xong có gì, để ở đâu)
- Sản phẩm: ___
- Nơi lưu: ___

## 🔒 4) Ràng buộc & điều kiện chuyển bước
- Ràng buộc (thời hạn, quyền, ngân sách, thứ tự bắt buộc): ___
- Chỉ sang bước kế khi: ___

## 🔒 5) Các bước (Steps)
> Mỗi bước 1 hành động, ghi ai làm + thời gian dự kiến. Bước nào cần giải thích dài thì tách bước con hoặc thêm ví dụ.

| # | Việc cần làm | Ai làm | Thời gian |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |

## 🔒 6) Failure mode (lỗi có thể xảy ra) & Definition of Done
### Failure mode
| Bước | Dấu hiệu lỗi | Xử lý / phục hồi |
|---|---|---|
| | | |

### Definition of Done (đo lường được, không ghi "làm tốt", "đầy đủ")
- [ ] ___
- [ ] ___

## 🔒 Khi nào escalate
- Gặp ___ thì báo ___ qua ___ trong ___.

---
🌊 **VÙNG THÍCH NGHI** — chỉ giữ khối có nội dung thật.
---

## Ví dụ chạy thật 🌊
- Lần chạy: ___ → Kết quả: ___ → Điều chỉnh: ___

## Checklist nhanh 🌊
- [ ] 

## Công cụ hỗ trợ 🌊
- ___ (link / lệnh / mẫu)

## Liên kết 🌊
> Theo nhóm quan hệ trong 7-nhom-quan-he-note (cùng folder template); chỉ ghi nhóm có thật, ít nhất 1.
- 

## Lịch sử thay đổi 🌊
| Phiên bản | Ngày | Ai sửa | Đổi gì |
|---|---|---|---|
| 1.0 | {{date:YYYY-MM-DD}} | | Bản đầu |

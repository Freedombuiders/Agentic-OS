---
type: system
system_id: SYS-000          # SYS-001, SYS-002… (không trùng)
system_name: "{{title}}"
parent_system: ""           # "‹System cha›" nếu là hệ con
purpose: ""                 # Hệ thống này sinh ra để làm gì
problem_solved: ""          # Một câu: giải quyết vấn đề nào
vấn_đề: ""                 # "‹P001 - …›" — Problem Card trong 0 COMPASS/05 Problems
owner: ""                   # Người chịu trách nhiệm (người hoặc bot)
status: Idea                # Idea | Discovery | Designing | Approved | Building | Testing | Active | Improving | Archived
cấp: 2                      # 1 Ecosystem/OS · 2 System · 3 Subsystem · 4 Module · 5 Workflow · 6 Process · 7 Step · 8 Tool
impact: 0                   # 1–5: thay đổi kết quả bao nhiêu?
bottleneck: 0               # 1–5: có đang chặn việc khác?
unlock: 0                   # 1–5: có mở đường cho hệ thống khác?
urgency: 0                  # 1–5: có cần ngay bây giờ?
readiness: 0                # 1–5: đã đủ dữ liệu và hiểu biết?
dependencies: []            # ["‹SYS-…›"] hệ thống cần có trước
blocks: []                  # ["‹SYS-…›"] hệ thống đang chờ hệ này
current_bottleneck: ""      # Điểm nghẽn hiện tại
architecture_link: ""       # "‹Bản đồ kiến trúc›" trong 02 System Maps
system_spec_link: ""        # "‹System Spec - …›" trong 03 System Specs
created: {{date}}
---

# {{title}}

> [!info] Registry chỉ nói: *Tôi biết nó tồn tại*
> MỌI SYSTEM PHẢI ĐƯỢC ĐĂNG KÝ TRƯỚC KHI ĐƯỢC BUILD. Chi tiết thiết kế để ở System Spec.

## Mục đích
<!-- 1–3 câu: hệ thống này tạo ra kết quả gì, cho ai -->

## Vấn đề giải quyết
<!-- Liên kết Problem Card và mô tả ngắn khoảng cách hiện tại -->

## Priority (Impact + Bottleneck + Unlock + Urgency + Readiness)
<!-- Ghi lý do chấm điểm từng mục; tổng tối đa 25, xem cột Priority trong System Registry -->

## Ghi chú trạng thái
<!-- Ngày đổi trạng thái + lý do -->

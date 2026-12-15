---
title: ""
type: goal
measure: ""                 # accumulate | level | habit | limit | milestone | binary | rollup
dimension: ""               # "[[10-tai-chinh]]" — chiều bánh xe chính
parent: ""                  # "[[goal-cha]]" — tuỳ chọn
weight: 1                   # trọng số khi là goal con của rollup
status: active              # active | paused | done | dropped
start: {{date:YYYY-MM-DD}}
deadline: ""                # YYYY-MM-DD, tuỳ chọn
# --- trường riêng theo measure (xoá nhóm không dùng) ---
# accumulate: target, current, unit
# level:      baseline, target, current, unit
# habit:      per_period, period (day|week|month)
# limit:      max, period (day|week|month)
target: ""
current: ""
baseline: ""
unit: ""
per_period: ""
max: ""
period: ""
last_checkin: ""          # trợ lý ghi ngày check-in gần nhất (sửa dòng này, không thêm dòng mới)
# --- do $$GOAL_CALC$$ tính — KHÔNG sửa tay ---
progress: ""
expected: ""
pace: ""
streak: ""
breaches: ""
quarter: ""
created: {{date:YYYY-MM-DD}}
updated: {{date:YYYY-MM-DD}}
llm_managed: true
tags: [goal]
---

## Vì sao

## Định nghĩa "xong"

## Bài cuối lộ trình
<!-- chỉ goal có learn_path: 1 đoạn đề + ≥ 3 tiêu chí `- [ ]` kiểm được bằng mắt trên sản phẩm; goal khác xoá mục này -->

## Mốc
<!-- milestone: - [ ] mốc kiểm chứng được (weight: 1) -->

## Kế hoạch theo kỳ

## Mục tiêu con
<!-- rollup: các goal có parent trỏ về note này hiện ở backlink -->

## Nhật ký
<!-- - YYYY-MM-DD · giá trị hoặc mốc · ghi chú -->

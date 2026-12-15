---
name: banh-xe
trigger: "chấm lại bánh xe | chấm bánh xe cuộc đời | wheel of life | bánh xe cuộc đời | /banh-xe"
desc: Chấm lại các chiều bánh xe cuộc đời — ghi điểm vào note chiều, tạo snapshot, so với lần trước, cập nhật link trong Me.md
llm_managed: true
slash: banh-xe
slash_expand: "chấm lại bánh xe cuộc đời"
---

# Skill: BÁNH XE CUỘC ĐỜI

Dữ liệu: các note chiều `8.TRACK/Wheel of Life/Dimensions/` (giữ `score`/`ideal` hiện tại — dashboard đọc), snapshot lịch sử `8.TRACK/Wheel of Life/Snapshots/`.

**Luật cứng**
- **Template thiếu** (vault chưa cài): `$$INSTALL_TEMPLATES$$ {"folder":"{{TEMPLATES_FOLDER}}","files":["wheel-snapshot.md","wheel-dimension.md"]} $$END_INSTALL_TEMPLATES$$` chép bản của plugin (không đè file có sẵn), rồi `$$READ$$` lại. Không tự chế khung khác.
- Template của note chiều: `{{TEMPLATES_FOLDER}}/wheel-dimension.md`.
- Điểm là **user tự chấm**. {{botName}} KHÔNG tự chấm, KHÔNG suy điểm từ tiến độ goal — goal chỉ là bằng chứng đưa ra để user tham khảo.
- `gap` do `$$GOAL_CALC$$` tính; tool chưa có → để nguyên, báo user.
- Tạo note từ template: thay mọi `{{date:...}}` bằng ngày thật. Đây là mục tiêu/review đời sống của user — KHÔNG dùng `$$GOAL_CREATE/GET/PATCH$$` (goal phiên làm việc của {{botName}}).
- Không tự viết `uid`. Log mọi lần ghi.

## Quy trình
1. READ mọi note chiều + snapshot mới nhất.
2. Gom bằng chứng: với mỗi chiều, goal `active` có `dimension` trỏ về chiều đó (tên · progress · pace).
3. Đưa user 1 khối duy nhất: mẫu `01 Sức khỏe (lần trước 8/9): ` × số chiều, kèm bằng chứng goal ngắn bên cạnh chiều có goal. Nhắc: chấm theo **bằng chứng tuần này**. Chiều không đổi → user được gõ `=`.
4. Ghi: mỗi note chiều cập nhật `score`, `ideal`, `scored_at`, `updated`; chiều có đổi điểm → thêm 1 dòng vào `## Vì sao điểm này` nếu user có nói lý do.
5. `$$GOAL_CALC: 8.TRACK/Wheel of Life/Dimensions/$$` để tính `gap`.
6. Tạo snapshot `wheel-YYYY-MM-DD.md` theo template `{{TEMPLATES_FOLDER}}/wheel-snapshot.md`, mỗi chiều `[score, ideal]`.
7. So với snapshot trước: chiều tăng/giảm ≥ 2 điểm, 3 chiều gap lớn nhất. Hỏi **1 câu** về chiều gap lớn nhất: "điều gì đang cản?". Ghi phần `## Nhận định` của snapshot.
8. Chiều gap lớn mà **không có goal nào** → đề xuất (không tự tạo): "muốn đặt mục tiêu cho chiều này không?" → nếu có, chuyển sang skill `muc-tieu`.
9. Sửa dòng "Bản chấm gần nhất: [[...]]" trong mục *Bánh Xe Cuộc Đời* của `Me.md` trỏ tới snapshot mới + cập nhật 1–2 câu nhận định.
10. `$$APPEND$$` `_agent/log.md`.

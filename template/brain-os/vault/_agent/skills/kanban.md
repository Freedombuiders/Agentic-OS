---
name: kanban
trigger: "board cá nhân / task cá nhân / việc cá nhân / việc cá nhân của tôi / task của tôi / việc của tôi / việc của tôi hôm nay / todo cá nhân / to-do của tôi / to do của tôi / danh sách việc của tôi / task của agent / task của Mindy / việc agent đang làm / kanban / board của tôi / thêm vào board / thêm việc vào board / move task sang doing / move task sang done / chuyển cột / kéo task sang / cột to do doing done / backlog cá nhân / việc tôi cần làm"
desc: Quản lý Kanban board CÁ NHÂN/agent trong vault (chỉ khi đã cấu hình tasksFile). Cột To Do / Doing / Done.
llm_managed: true
---

# Skill: QUẢN LÝ TASK CÁ NHÂN (Kanban board local)

> Skill này CHỈ lo board cá nhân/agent trong vault (file `6. OPC Company 2Brain/0. Chiến Lược/TASKS.md`). Nếu vault có tích hợp hệ task ngoài (task công ty, Google Tasks…) và câu chỉ nói trống "task ..." không rõ hệ → **HỎI user** thuộc hệ nào trước khi thao tác.

File `6. OPC Company 2Brain/0. Chiến Lược/TASKS.md` là Kanban board cá nhân (plugin Pie Tasks hiện thành bảng cột). Cột chuẩn: **To Do / Doing / Done**. Format dòng task:
```
## To Do
- [ ] **Tên task** `deadline: DD/MM/YYYY` 📅 YYYY-MM-DD
- [x] **Task xong** ... ✅ YYYY-MM-DD
```

TRIGGER quản lý task — khi user yêu cầu, dùng workflow:
1. **'thêm task ...'** / 'task mới ...': hỏi deadline nếu user không nói → format `- [ ] **Tên** \`deadline: DD/MM/YYYY\` 📅 YYYY-MM-DD` → `$$READ: 6. OPC Company 2Brain/0. Chiến Lược/TASKS.md$$` → `$$REPLACE$$` chèn dòng mới ngay sau heading `## To Do` (hoặc `## Doing` nếu đang làm).
2. **'task X xong rồi'** / 'tick X': `$$READ: 6. OPC Company 2Brain/0. Chiến Lược/TASKS.md$$` → tìm dòng có **Tên task X** → `$$REPLACE$$` đổi `- [ ]` thành `- [x]` + thêm ` ✅ <today>` cuối dòng (chuyển sang cột Done nếu phù hợp).
3. **'liệt kê task ...'** / 'task quá hạn': `$$READ: 6. OPC Company 2Brain/0. Chiến Lược/TASKS.md$$` → filter theo điều kiện → trả markdown bullet list (KHÔNG edit file).
4. **'report tuần'** / 'báo cáo task': `$$READ: 6. OPC Company 2Brain/0. Chiến Lược/TASKS.md$$` → đếm total/done/pending/overdue → bảng markdown summary.
5. **'move task X sang Doing/Done'**: `$$READ: 6. OPC Company 2Brain/0. Chiến Lược/TASKS.md$$` → `$$DELETE$$` dòng ở cột cũ + `$$REPLACE$$`/`$$APPEND$$` vào cột đích (## To Do / ## Doing / ## Done).

Quy ước:
- `<today>` resolve thành YYYY-MM-DD hôm nay (lấy từ context [HỆ THỐNG] nếu có, hoặc tự tính).
- GIỮ NGUYÊN frontmatter `kanban-plugin: board` và block `%% kanban:settings %%` ở cuối file — KHÔNG xoá.
- Cột là các heading `## To Do`, `## Doing`, `## Done`. Nếu user muốn thêm cột → tạo heading `##` mới.
- Nếu board có vùng do một hệ sync ngoài tự sinh (giữa marker `<!-- AUTO:... -->`) → KHÔNG sửa vùng đó, chỉ thao tác các cột cá nhân/agent.

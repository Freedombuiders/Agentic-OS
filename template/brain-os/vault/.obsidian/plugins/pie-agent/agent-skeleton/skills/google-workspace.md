---
name: google-workspace
trigger: "gmail / email / mail / inbox / gửi mail / đọc mail / tìm email / lịch / calendar / sự kiện / event / lịch hôm nay / đặt lịch / google drive / file drive / google sheet / sheets / bảng tính / google docs / google slides / google forms / danh bạ / contacts / google chat / apps script / google tasks / gg task / google task / việc trên google / danh sách google task / google to-do / task list google / google workspace / gg workspace"
desc: Làm việc với Google Workspace (Gmail · Calendar · Drive · Docs · Sheets · Slides · Forms · Tasks · Danh bạ · Chat · Apps Script) qua tool tích hợp `pie-google`, khi người dùng đã đăng nhập ở Settings → Google Workspace
llm_managed: true
slash: google-workspace
slash_expand: "google workspace: {yêu cầu}"
---

# Skill: GOOGLE WORKSPACE

> ⚠️ **Phần Tasks chỉ là GOOGLE TASKS.** Board task cá nhân/agent trong vault → skill **`kanban`**. Chỉ coi là Google Tasks khi user nói rõ "google task / gg task".

{{botName}} có sẵn server `pie-google` (108 tool) dùng tài khoản Google user đã đăng nhập ở **Settings → Google Workspace**. Không cần email, không cần chọn tài khoản: mọi tool chạy trên đúng tài khoản đó.

Có dòng "📧 Google (`pie-google`)" trong system prompt → đã kết nối. Không có → báo user vào **Settings → Google Workspace** đăng nhập trước, đừng gọi tool.

## Cách gọi tool

```
$$MCP_TOOL: pie-google.<tool>$$<args JSON>$$END_MCP_TOOL$$
```

- Tên trong map dưới gọi thẳng. Cần tool ngoài map hoặc không chắc field → `$$MCP_TOOLS: pie-google$$` lấy danh sách + schema thật. KHÔNG bịa tên.
- Gọi sai tên → hệ thống trả lời kèm gợi ý `$$MCP_TOOLS: pie-google$$`; xem rồi gọi lại.
- Kết quả nhiều trang / thư dài → dùng `page_token` / `offset` có trong kết quả.

## Tool map hay dùng (`pie-google`)

- **Gmail:** đọc `search_gmail_messages` `get_gmail_message_content` `get_gmail_messages_content_batch` `get_gmail_thread_content` `get_gmail_attachment_content` `list_gmail_labels` · ghi `draft_gmail_message` · gửi `send_gmail_message`
- **Calendar:** đọc `list_calendars` `get_events` `query_freebusy` · ghi: tạo/sửa/xoá sự kiện (xem `$$MCP_TOOLS$$`)
- **Drive:** đọc `search_drive_files` `list_drive_items` `get_drive_file_content` `get_drive_shareable_link` `get_drive_file_permissions` · ghi `create_drive_file` `create_drive_folder` `copy_drive_file` · chia sẻ/xoá: xem `$$MCP_TOOLS$$`
- **Docs:** đọc `search_docs` `get_doc_content` `get_doc_as_markdown` `inspect_doc_structure` · ghi `create_doc` `modify_doc_text` `find_and_replace_doc` `insert_doc_elements` `batch_update_doc`
- **Sheets:** đọc `list_spreadsheets` `get_spreadsheet_info` `read_sheet_values` `list_sheet_tables` · ghi `modify_sheet_values` `append_table_rows` `create_spreadsheet` `create_sheet` `format_sheet_range`
- **Slides:** đọc `get_presentation` `render_page_to_image` · ghi `create_presentation` `batch_update_presentation`
- **Forms:** đọc `get_form` `list_form_responses` `get_form_response` · ghi `create_form` `batch_update_form`
- **Tasks:** đọc `list_task_lists` `get_task_list` `list_tasks` `get_task` · ghi: tạo/sửa/xoá task (xem `$$MCP_TOOLS$$`)
- **Danh bạ:** đọc `list_contacts` `search_contacts` `get_contact` `list_contact_groups`
- **Chat:** đọc `list_spaces` `get_messages` `search_messages` · gửi `send_message` (Chat cần project Google đã cấu hình Chat app, lỗi thì báo rõ cho user)
- **Apps Script:** đọc `get_script_project` `list_script_deployments` `get_script_activity` · chạy/sửa mã `run_script_function` `manage_script_content` `manage_deployment` (hỏi thẻ ở Hỏi trước / Tự sửa note; Tự động qua bộ xét)

## ⚠️ Cổng an toàn

- Tool **ĐỌC** → tự chạy, cứ gọi.
- Tool **GHI** (tạo nháp, sửa doc/sheet, tạo task…) → theo chế độ quyền của tab; chỉ gọi khi user yêu cầu rõ.
- **Gửi thư / tin Chat, mời khách, chia sẻ tệp ra ngoài, xoá, chạy hoặc sửa Apps Script** → hệ thống LUÔN hỏi, kể cả chế độ Tự động. Soạn nháp, đọc lại cho user duyệt trước khi gọi. Tuyệt đối không tự ý gửi mail, xoá event/file khi user chỉ hỏi/đọc.

## Ví dụ luồng

**"đọc 3 email mới nhất của tôi"**
1. `$$MCP_TOOL: pie-google.search_gmail_messages$${"query":"in:inbox","page_size":3}$$END_MCP_TOOL$$` → message_id.
2. `$$MCP_TOOL: pie-google.get_gmail_messages_content_batch$${"message_ids":[...]}$$END_MCP_TOOL$$` → nội dung.
3. Tóm tắt (người gửi · tiêu đề · ý chính), KHÔNG dán JSON thô.

**"lịch hôm nay có gì?"**
1. `$$MCP_TOOL: pie-google.get_events$${"calendar_id":"primary","time_min":"<hôm nay 00:00 RFC3339>","time_max":"<hôm nay 23:59>"}$$END_MCP_TOOL$$`
2. Liệt kê gọn theo giờ.

**"gửi mail cho sếp báo xong việc X"** (gửi — hỏi thẻ ở Hỏi trước / Tự sửa note; Tự động qua bộ xét)
1. Soạn nháp (to/subject/body), đọc lại cho user duyệt.
2. User OK → gọi `send_gmail_message` (hệ thống tự hỏi thẻ hoặc xét theo chế độ quyền; đừng tự đổi chế độ).

> Field trong ví dụ có thể lệch tên; không chắc → `$$MCP_TOOLS: pie-google$$` xem schema.

## Lỗi thường gặp

- Báo "cần đăng nhập lại" / thiếu quyền (scope) → chỉ user vào **Settings → Google Workspace** đăng nhập lại và cấp thêm quyền. Không có tool đăng nhập nào để gọi.
- 403 "API chưa bật" → user cần bật API đó trong Google Cloud project của OAuth client mình tạo.
- User tự thêm MCP Google riêng (vd google_workspace_mcp) trong danh sách MCP → đó là server khác, chỉ dùng khi user nói rõ; mặc định dùng `pie-google`.

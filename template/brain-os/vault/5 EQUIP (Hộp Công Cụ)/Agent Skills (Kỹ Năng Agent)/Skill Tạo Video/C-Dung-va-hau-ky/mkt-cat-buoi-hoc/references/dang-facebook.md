# Đăng Facebook qua Rocket + trả lời tự động khi bình luận chữ khoá

Chỉ làm khi Hoàng bảo đăng. Caption phải được Hoàng duyệt (hỏi a / b / c) trước lượt `hen`. Giọng văn theo `Giọng Văn — Tony Hoang.md`:
- Xưng **Tony**, gọi **anh chị**; trả lời riêng một người thì "anh/chị" hoặc `{{first_name}}`.
- Facebook tối đa 2 emoji.
- Không ghi công video mẫu.

Hoàng viết CTA "mình gửi bạn…" thì báo một dòng là đã đổi sang "Tony gửi anh chị…".

## 0 · Kiểm 3 thứ trước

```bash
R=~/Developer/GitHub/tony-brain/.claude/skills/reel-motion-video/scripts/rocket-mcp.py
python3 -I $R list | head -3                         # 401 "Invalid or revoked" → Hoàng tạo khoá mới (aios.rocketai.dev)
python3 -I $R call list_social_accounts '{}'         # lấy socialAccountId fanpage — workspace mới thì mã mới
curl -sL -o /dev/null -w "%{http_code}\n" https://<link CTA>   # 404 → chưa gửi link này cho ai
```

- **Khoá Rocket** nằm ở mục `rocketconnector` của **cả hai** tệp cấu hình: hồ sơ Orca `…/claude-profiles/<id>/home/.claude.json` và `~/.claude.json`.
- Hoàng dán khoá trong chat thì AI thay vào cả hai, kèm bản sao `.bak-…`. Không in khoá ra.
- **Mã fanpage (13/11/2026):** Tony Hoang AI For Business Growth `SOCIAL_ACCOUNT_ID` (page_id `PAGE_ID`) · BIM Speed `SOCIAL_ACCOUNT_ID`. Bảng trong skill `reel-motion-video` còn mã workspace cũ.

## 1 · Lịch

- `lap-lich-fb.py <P>`: mỗi ngày N video, giờ **ngẫu nhiên** trong giờ vàng: sáng 7:00–8:40, tối 19:30–21:20.
  - Hoàng nói "1 sáng 1 chiều" thì vẫn đề xuất tối 19:30–21:20 (giờ vàng Facebook ở Việt Nam), và nói rõ.
  - Script hỏi Rocket các bài đã hẹn trên cùng fanpage (`list_posts status=scheduled order=scheduledAsc`) để **né ±75 phút**. Phiên khác có thể đã hẹn mỗi ngày 1 video trích lời CEO.
- Thứ tự đăng: video mạnh nhất trước (case có số, câu đắt), video có mặt thành viên sau cùng.

## 2 · Hẹn

```bash
python3 -I $K/scripts/hen-dang-fb.py <P> kiem     # tải lên (≤ 200 MB/tệp) + confirm=false → issues phải là []
python3 -I $K/scripts/hen-dang-fb.py <P> hen      # chỉ khi Hoàng đã duyệt → đọc lại: caption + title trong post
```

- Facebook dùng `postType: "video"`, không dùng `reel`: Reels API từ chối.
- Caption đặt ở `baseText`. `settings.title` là tên video.
- Lượt kiểm trả `{"dryRun":true,"issues":[]}`, không trả lại caption. Đừng dựa vào lượt này để kiểm chữ.
- `list_posts`: `order` chỉ nhận `createdDesc` hoặc `scheduledAsc`. `rocket-mcp.py` cắt đầu ra ở 6.000 ký tự, nên lấy `limit: 1` rồi đi tiếp bằng `cursor`.

## 3 · Trả lời tự động khi bình luận chữ khoá

1. Đọc mẫu có sẵn: `list_comment_automations`, rồi `get_comment_automation <id>` để lấy link nhóm Zalo và câu chữ đã dùng.
2. `create_comment_automation` với `isActive: false`, gồm:
   - `post: {type: "published", value: [], pageIds: ["<page_id>"]}` (mọi bài đã đăng của fanpage, kể cả bài hẹn khi lên).
   - `includeKeywords: {type: "contain", value: ["app", "áp"]}`.
   - `publicReply` dạng text, có 3 biến thể `{{first_name}}`.
   - `privateReply` dạng text, kèm tối đa 3 nút URL (nhãn ≤ 20 ký tự).
   - `options`: `replyOncePerUserPerPost`, `likeUserComment`, `ignoreCommentReplies`.
   - `replyAfter`: 5 giây.
   - `idempotencyKey`.
3. Bật bằng `set_comment_automation_active`. Lượt thử bỏ qua luật đang tắt.
4. `test_comment_automation {message: "cho xin app", postId: <bài mới nhất>}`: luật mới phải nằm trong `wouldAnswer`.
5. **Thử luôn trên các bài cũ có luật chữ khoá giống.** Buổi 12/11: bài Famiu (11/11) có luật "app" riêng → cả hai luật cùng trả lời, người bình luận nhận 2 câu công khai.
   - Rocket không có ô loại trừ bài. Báo Hoàng a / b / c: (a) script nền thêm từng bài mới vào luật `postIds` · (b) chấp nhận trùng ở bài cũ · (c) tắt luật cũ.
6. Link CTA còn 404 thì nút chỉ dẫn vào nhóm Zalo. Khi trang chạy thì `update_comment_automation` thêm nút "Xem playbook".

## 4 · Sau giờ đăng

- `get_post <postId>` lấy `permalink` và trạng thái từng tài khoản. Chưa có thì nói "chưa xác nhận được".
- Bình luận đến khi chưa có luật thì dùng `private_reply_to_comment`: mỗi bình luận được 1 lần, trong vòng 7 ngày.

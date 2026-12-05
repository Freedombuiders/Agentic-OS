# Storyboard Video (chỉ qua bot GenBot `oanh-flow-video`, không có màn hình)

Video ngắn nhiều cảnh làm bằng Google Flow, theo cách làm tập 01 Sơn Toàn Cầu (04/12/2026): **mỗi cảnh minh hoạ đúng
cụm từ đang được nói** (như kênh mẫu Tiến Nga: ~50% cảnh là cận cảnh minh hoạ, cắt đúng từ khoá), lập storyboard và
**vẽ tờ storyboard bằng Codex để chủ duyệt trong chat trước khi tiêu credit**, rồi tạo từng clip 15 s bằng Flow Omni 1.2 Flash với tờ
storyboard làm ảnh tham chiếu thứ 3, tự kiểm, sửa lỗi lúc dựng.

Kiểu dữ liệu, hằng số, đồng hồ âm tiết: `packages/shared/src/storyboard.ts` (nguồn chuẩn, đọc trước).
Bản làm tay gốc (tham chiếu khi viết code, đừng sửa): `~/Developer/GitHub/tony-brain/_ASSETS/Videos/Chi Oanh Son Toan Cau 01 son don Tet 2026-12-04/`
— `lap_storyboard.py` (kịch bản → mốc giây), `storyboard/ve_storyboard.py` (prompt tờ storyboard), `make_scenes_v3.py`
(prompt Flow), `kiem_clip.py` (kiểm clip), `dung_phim_v4.py` + `dung_phim.py` (dựng), `storyboard.json`, `flow-scenes-v3.json`.

## Bài học phải giữ trong code

1. Flow nói ~3,8 âm tiết/giây, không chừa chỗ trống. Clip 15 s tối đa 57 âm tiết (`syllableCap`), quá là mất chữ cuối.
2. Một cụm lời = một cảnh, 1–3 s. Cảnh minh hoạ (`insert`) không mặt, tiếng nói tiếp. Mốc giây chia theo âm tiết (`timeClip`).
3. Tờ storyboard làm ảnh tham chiếu 3 (sau 2 nhân vật `asset:`) làm cú cắt thật lệch ≤ 0,1 s so với kế hoạch. Nhưng Flow
   đôi khi chép tờ giấy: khung đầu là trang storyboard, hoặc ô chữ kiểu storyboard ở đáy khung. Prompt phải nói rõ (xem
   `make_scenes_v3.py` › board) và kiểm khung đầu + đáy khung; sửa bằng `fixes.cover` / `fixes.crops` lúc dựng.
4. Panel tờ storyboard 9:16, lưới 4 cột khi ≥ 7 cảnh. Chỉ số khung nhỏ, không chữ khác.
5. `codex exec` phải có stdin đóng (`stdin: 'ignore'`), nếu không nó treo chờ "Reading additional input from stdin".
6. Flow: tối đa 3 reference; việc > 45 s trả task_id (dùng `wait`). Đóng cửa sổ Chrome Flow giữa chừng làm việc hỏng: hỏng
   lúc gõ prompt thì chưa tốn credit; trước khi tạo lại luôn xem lưới Flow (`assets`) để không trả tiền 2 lần.
7. Dựng: cắt clip sát lời bằng whisper; chữ luật đổi ở cú cắt thật gần mốc nhất (±0,6 s); logo góc phải dưới; -14 LUFS.
   Phụ đề làm sau cùng bằng `flow captions` với chữ đã sửa (máy nghe sai "phồng rộp", "Giêng", "Zalo").

## Dữ liệu

- Bảng `storyboard_jobs` (migration `046_storyboard.sql`): id `sb_<12 hex>`, title, brief_json, step, doc_json, is_template,
  script_approved_at, storyboard_approved_at, final_file, captioned_file, captions_text, task_id, error, created_at, updated_at.
- Bảng `storyboard_clips` (PK job_id + clip_id): sheet_status, sheet_file, sheet_error, approved_at, gen_status, flow_job_id,
  video_file, credits, gen_error, check_json, verdict, bot_note, fixes_json, updated_at.
- File: `data/storyboard/<jobId>/` → `sheets/C1.png`, `check/C1-*.jpg`, `render/` (part-*.mp4, words.json), `final.mp4`.
  Video Flow tải về `data/flow/out/storyboard-<jobId>/scene-NN.mp4` (project Flow = `storyboard-<jobId>`).
- Bài học tích luỹ: `data/storyboard/kinh-nghiem.md` (bot đọc mỗi việc, ghi thêm sau mỗi việc; lần đầu chép từ
  `apps/server/src/storyboard/skill/kinh-nghiem.md`).
- Việc mẫu: tập 01 Sơn Toàn Cầu nạp thành việc `is_template=1` (script `npm run storyboard:seed`), bot học theo.

## API (mount `/api/storyboard`)

| Method | Path | Việc |
|---|---|---|
| GET | `/status` | `StoryboardStatus` |
| PUT | `/bot` `{botId}` | chọn bot (settings `storyboard.bot_id`), bật Acts as me, cài skill |
| POST | `/bot/setup` | tạo/dùng lại bot GenBot `oanh-flow-video`, ghi SOUL, cài skill, liên kết |
| GET | `/jobs` | `StoryboardJobSummary[]` (mẫu ở cuối) |
| POST | `/jobs` `StoryboardBrief` | tạo việc, giao bot viết kịch bản + storyboard (agent_tasks kind `storyboard`) |
| GET | `/jobs/:id` | `StoryboardJob` |
| PUT | `/jobs/:id/doc` `StoryboardDoc` | chủ sửa kịch bản (chỉ khi chưa duyệt storyboard) |
| POST | `/jobs/:id/approve-script` | khoá kịch bản → step `storyboard`, AIOS tự vẽ mọi tờ (Codex, tối đa 2 cùng lúc) |
| POST | `/jobs/:id/clips/:clipId/redraw` `{note?}` | vẽ lại tờ của 1 clip (bỏ duyệt clip đó) |
| POST | `/jobs/:id/clips/:clipId/approve` | duyệt tờ của 1 clip; đủ hết → storyboard_approved_at, step `generate` |
| POST | `/jobs/:id/clips/:clipId/generate` | tạo clip trên Flow (CHỈ khi clip đã duyệt + storyboard đã duyệt) |
| PUT | `/jobs/:id/clips/:clipId/fixes` `StoryboardFixes` | lưu cách sửa lúc dựng |
| POST | `/jobs/:id/render` | dựng phim → final.mp4, step `edit` |
| POST | `/jobs/:id/captions` `{text, style, color?}` | đốt phụ đề (flow captions) → captioned |
| POST | `/jobs/:id/follow-up` `{message}` | nhắn bot trong luồng của việc |
| GET | `/jobs/:id/file?path=` | phục vụ ảnh/video trong `data/storyboard/<id>` hoặc `data/flow/out/storyboard-<id>` (chặn đường dẫn khác) |
| DELETE | `/jobs/:id` | xoá việc (không xoá việc mẫu) |

Chạy nền (không chặn request): vẽ tờ, theo dõi Flow (`wait` lặp tới done/failed, rồi tự chạy kiểm clip), dựng.
Khởi động lại server: việc đang `drawing`/`running` được tiếp tục theo dõi hoặc đánh lỗi rõ ràng.

## Công cụ MCP "aios" cho bot (`apps/server/src/storyboard/tools.ts`)

- `storyboard_job_get {jobId}`: brief, doc, timings (trần âm tiết), trạng thái từng clip + check + khung ảnh, việc mẫu
  (doc + đường dẫn tờ storyboard + phim), đường dẫn skill + kinh-nghiem.md, nhân vật từ Thư viện (ảnh, look, giọng, flowAsset).
- `storyboard_save {jobId, doc}`: ghi kịch bản/storyboard (chưa duyệt). Trả timings + cảnh báo clip quá trần. Duyệt bằng `storyboard_approve` sau khi anh Hoàng đồng ý trong chat.
- `storyboard_draw {jobId, clipIds?, note?}`: AIOS vẽ tờ (sau khi kịch bản được duyệt), trả trạng thái; `storyboard_wait` để chờ.
- `storyboard_generate {jobId, clipId}`: như route generate, cùng cổng duyệt. Từ chối rõ lý do nếu chưa duyệt.
- `storyboard_wait {jobId, clipId?}`: chờ ≤ 40 s rồi trả trạng thái tờ/clip (+ check khi xong).
- `storyboard_report {jobId, clipId, verdict, note, issues?, fixes?}`: bot ghi nhận xét sau khi xem khung (Read ảnh), đề xuất sửa.
- `storyboard_render {jobId}`: dựng phim khi mọi clip có video.
- `storyboard_list {}`: danh sách việc. `storyboard_create {brief}`: bot tạo việc khi anh giao trong chat (không giao lại cho chính nó).
- `storyboard_approve {jobId, what:"script"|"clips", clipIds?, ownerQuote}`: ghi lời đồng ý của anh Hoàng trong chat (chỉ khi anh nói rõ).
- `storyboard_captions {jobId, text, style, color?}`: đốt phụ đề với chữ anh đã đồng ý.

## Python (`apps/server/src/storyboard/py/`, chạy bằng `~/.venvs/media/bin/python`, in JSON ra stdout)

- `check_clip.py --clip <mp4> --plan <plan.json> --out <dir>` — plan: `{duration, plannedCuts[], mids[], expected, lastWords[]}`.
  Trả `{cuts, heard, syllables, rate, startsAt, gaps, frames[], firstFrame, words[], issues[]}`; issues tự động:
  `missing_words` (thiếu đuôi lời → fix `endAfter` = chữ cuối nghe đủ), `gap` (lặng > 0,6 s), `cut_drift` (cú cắt lệch > 0,5 s).
  Lỗi hình (tờ giấy, ô chữ) do bot xem khung rồi ghi bằng `storyboard_report`.
- `render.py --spec <spec.json>` — spec: `{clips:[{file, endAfter, cover, crops, overlays:[{at,text}]}], logo, out, workDir,
  loudness:-14, size:"720x1280"}`. Trả `{out, duration, words}`. Chữ vàng #FFE14D viền đen Arial Bold, y=150; logo
  `W-w-24, H-h-150` (logo null → huy hiệu tạm từ tên brand).

## Làm việc bằng chat (không có màn hình)

04/12/2026 anh Hoàng bỏ màn `/storyboard-video` (giao diện chán, dùng bot hợp lý hơn). Mọi việc làm trong chat GenBot với bot
`oanh-flow-video`: anh giao video → bot `storyboard_create` → viết kịch bản, gửi bản gọn trong chat → anh đồng ý →
`storyboard_approve {what:"script", ownerQuote}` → AIOS vẽ tờ, bot gửi ảnh bằng `attach_file` → anh đồng ý →
`storyboard_approve {what:"clips"}` → tạo C1 thử, gửi clip → các clip còn lại → dựng, gửi phim → phụ đề.
`ownerQuote` (nguyên văn lời anh) ghi vào log server để tra lại ai duyệt gì. Các route HTTP ở trên vẫn giữ cho bot và script.
Skill cài trong GenBot không nạp lại được khi trùng tên: `POST /bot/setup` chép đè `SKILL.md` vào
`~/.genbot/workspaces/<botId>/skills/storyboard-video/` (chỉ khi GenBot cùng máy).

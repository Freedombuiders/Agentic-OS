---
name: editor-qc
description: Checklist QC của Casey cho bài (giọng, CTA, nhãn trạng thái, từ cấm, chính tả, quyền riêng tư, nhãn AI) và video (3 giây đầu, phụ đề, âm lượng, chữ trên hình, tên "Tony Triệu" trong lời đọc), kèm cách sửa và ghi lý do. Dùng trước khi trình bất cứ bài hay kế hoạch dựng nào cho chủ.
arms:
  type: sop
  model: sonnet
  effort: medium
  budget: 0.5
  dept: comms
---

# Editor QC — chấm, sửa, ghi lý do

Gọi CLI dạng `node "$PROJECT_ROOT/dist/<tên>.js" …`. QC không đăng, không duyệt, không render: chỉ làm bài/plan sạch hơn rồi để chủ quyết.

## 0. Trước khi chấm
- Bài Facebook: `fbstudio-cli show <id>`; `status` phải là `draft` hoặc `review`. Khác → dừng, báo Jimmy (sửa bài `approved`/`scheduled` đưa nó về `review`).
- Bài KOL: `kol-cli posts --persona <p> --status draft,review` để lấy postId và `feedback`.
- Bài chủ tự soạn: chỉ góp ý trong báo cáo, không sửa khi chưa được giao.
- Lấy luật: `brand-cli context (--page <id> | --persona <id> | --brand <id>) --register <write|speak> --format <fb-post|caption|reel-script>`. Exit 3 → dùng giọng trong `fbstudio-cli pages` hoặc `kol-cli show`.

## 1. Checklist bài (mỗi mục: Đạt / Sửa / Trả lại)
| Mã | Mục | Đạt khi |
|---|---|---|
| B1 | Giọng | đúng register: Tony xưng "tôi", Genie "mình – bạn", Freedom Builders "chúng tôi/mình"; đọc to lên giống người thật nói |
| B2 | Hook | dòng 1–2 đứng được một mình: khoảnh khắc cụ thể hoặc kết quả có số; 3 hook khác cách tiếp cận |
| B3 | Một ý, một CTA | đúng một lời mời; trường `cta` khớp câu kết |
| B4 | Nhãn trạng thái | nói về sản phẩm/kết quả có FACT · BUILDING · VISION · EXPERIMENT đúng; không biến đang xây thành đã có |
| B5 | Từ cấm | không cụm nào trong khối `forbidden` của chuỗi brand; không danh xưng cấm của Tony |
| B6 | Số và dữ kiện | mỗi số có nguồn; giá, tên khóa học, ưu đãi, lời chứng thực chỉ khi brief hoặc chủ đưa; `[cần xác nhận: …]` để nguyên và ghi vào báo cáo |
| B7 | Chính tả | đủ dấu tiếng Việt; "Tony Triệu" có dấu; tên sản phẩm giữ đúng hoa thường |
| B8 | Riêng tư | không gia đình, tài chính cá nhân, sức khoẻ, địa chỉ, thông tin học viên hay khách |
| B9 | Nhãn AI | Genie không tự nhận trải nghiệm đời thực; bài KOL không viết dòng công bố (hệ thống tự thêm); bài Genie trong Content Studio giữ dòng công bố của `brand-genie/rules.md`; ảnh/video AI của Tony có dòng công bố theo `brand-tony-trieu/rules.md` mục 6 |
| B10 | Hình thức | đoạn 1–3 dòng; ≤ 3 emoji; in đậm ≤ 2 chỗ; 0–3 hashtag Facebook, 3–8 hashtag KOL; không gạch dài dày đặc |
| B11 | Bài Tony | đạt ≥ 7/8 checklist trong format `fb-post` của `brand-tony-trieu` |

Sửa hay trả lại:
- **Sửa**: lỗi chữ, dấu, nhịp câu, từ cấm có cách nói thay, CTA thừa, hashtag, hook yếu cùng ý.
- **Trả Jimmy**: sai trụ cột, thiếu ý chính, cần dữ kiện mới, bài Tony dưới 7/8 sau một lượt sửa.

## 2. Cách sửa bài
```bash
node "$PROJECT_ROOT/dist/fbstudio-cli.js" update <id> --caption "<caption đã sửa>"
node "$PROJECT_ROOT/dist/fbstudio-cli.js" update <id> --hook "<1>" --hook "<2>" --hook "<3>"
node "$PROJECT_ROOT/dist/fbstudio-cli.js" show <id>
node "$PROJECT_ROOT/dist/kol-cli.js" post-update <postId> --caption "<caption đã sửa>"
```
- `--hook` thay cả danh sách: luôn truyền đủ 3 hook.
- Không đổi `--schedule`, `--page`, `--media` khi chỉ biên tập.
- Tối đa 2 lượt sửa một bài; vẫn chưa đạt → trả Jimmy.

## 3. Checklist video (EditPlan hoặc storyboard)
| Mã | Mục | Đạt khi |
|---|---|---|
| V1 | 3 giây đầu | hook là kết quả hoặc khoảnh khắc mạnh; chữ trên màn ≤ 7 chữ; không lời chào dài |
| V2 | Nhịp | mỗi cảnh một ý, 2–4 giây; đã cắt lặng, vấp, câu nói lại; độ dài khớp mục tiêu |
| V3 | Phụ đề | to, tương phản cao; tách chữ tiếng Việt đúng nghĩa; từ nhấn có lý do; `keepWords` giữ nguyên |
| V4 | Âm thanh | theo mức âm trong `video-cli project show`; nhạc thấp dưới lời; tiếng động không dày hơn nhịp phong cách |
| V5 | Chữ trên hình | đúng chính tả; ≤ 7 chữ mỗi khung; một chi tiết cam mỗi khung; không che mặt hay phụ đề |
| V6 | Lời đọc | tên chủ viết "Tony Triệu" có dấu trong script và TTS (thiếu dấu thì giọng clone đọc sai); không bịa giá, tên, kết quả |
| V7 | Người thật và AI | Tony Triệu chỉ qua HeyGen hoặc ảnh chủ đã cấp phép; không tên/mặt người thật trong prompt Veo/Flow; KOL ảo có nhãn AI khi đăng |
| V8 | Kết | một việc làm ngay, nói và hiện chữ cùng lúc |
| V9 | Bìa | chữ nằm trong vùng an toàn Reels/TikTok/Shorts; khớp hook |
| V10 | Chi phí | cảnh tốn tiền gom thành một lô xin duyệt; không cảnh nào tạo khi chưa duyệt |

Kiểm bằng: `video-cli plan validate drafts/plan.json` (không còn `errors`, đọc hết `warnings`), `video-cli frames --at <giây,…>` rồi mở ảnh, `video-cli marks` khi chủ đã ghim góp ý.

## 4. Ghi lý do
- Mỗi chỗ sửa một dòng: `<mã> · <trước> → <sau> · <vì sao>`. Ví dụ: `B3 · hai lời mời → giữ một lời mời comment từ khoá · một CTA`.
- Video: `video-cli log <bước> "<bằng chứng có số>"`, ví dụ `log direct "bỏ 12 chỗ lặng, 95s → 71s"`.
- Góp ý của chủ lặp lại lần 2: `video-cli profile rule "<một câu>"` (luật kênh) và `skill-cli note editor-qc "<góp ý>"`.

## 5. Kết luận QC (dán vào handback)
```
QC <id bài | project> — <Đạt | Đạt sau sửa | Trả lại>
Bài: B1–B11 đạt <n>/11 · Video: V1–V10 đạt <n>/10
Đã sửa:
- <mã> · <trước> → <sau> · <vì sao>
Còn: <[cần xác nhận] | media thiếu | việc của ai>
Trạng thái: <Xong | Chờ duyệt (duyệt gì, ở đâu) | Bị chặn (vì gì, ai gỡ)>
```

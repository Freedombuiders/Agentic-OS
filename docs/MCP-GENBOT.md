# MCP "aios": GenBot hiểu Founder Agentic OS (bắt đầu từ Marketing)

Ngày: 01/12/2026. Người quyết: Hoàng.

## Vấn đề

GenBot tạo nội dung và đăng qua cổng brand của AIOS (`brand_publish`, xem `docs/BRAND-PUBLISHING.md`) nhưng AIOS không biết bài đó dùng hook gì, loại kịch bản gì,
ý tưởng lấy từ đâu, bản thảo nằm ở thư mục nào. Module "Học từ bài đăng" có số đo từng bài (ghi chú `bai-dang` trong
Kho kiến thức) nhưng các khoá ý đồ (`mo_dau`, `kieu_hook`, `tru_cot`…) thường trống, nên vòng học không biết *vì sao* bài tốt hay dở.

## Cách làm

AIOS tự phục vụ một MCP server tên `aios` (HTTP, `http://127.0.0.1:4480/api/mcp`) và tự đăng ký nó vào GenBot
(`POST {GenBot UI}/api/mcp/servers`, dùng chung cho mọi bot). Bot nào trong GenBot cũng thấy các công cụ `mcp__aios__*`:

| Công cụ | Việc |
|---|---|
| `system_map` | Bản đồ hệ thống: các module, dữ liệu nằm đâu, quy trình tạo → đăng → ghi → học |
| `marketing_taxonomy` | Mã kiểu hook, công thức, trụ cột, 4A, loại kịch bản, định dạng (đọc đè từ `marketing/phan-loai-hook.md`) |
| `marketing_channels` | Kênh đang bật, id kênh, kênh nào đăng được |
| `content_learnings` | Trước khi viết: ER trung vị theo loại kịch bản / kiểu hook / trụ cột / 4A + bài học đã kiểm chứng |
| `content_score_draft` | Chấm bản nháp theo bài học đã kiểm chứng (dùng bộ chấm của Học từ bài đăng) |
| `dream_hooks`, `dream_ideas` | Kho hook và ý tưởng của Dream 100 |
| `content_create` | **Bắt buộc** khi tạo nội dung: lưu ý đồ + viết ghi chú bản thảo vào Kho kiến thức |
| `content_update` | Đổi trạng thái; sau khi đăng/lên lịch thì gửi `externalPostId`, `permalink` |
| `content_list`, `content_get` | Xem lại nội dung đã tạo và kết quả |

### Danh sách đầy đủ (97 công cụ, cập nhật 04/12/2026)

Nguồn sự thật là `apps/server/src/mcp/tools.ts` (mô tả từng công cụ là thứ bot đọc để biết khi nào dùng). Bảng trên là nhóm Nội dung gốc; các nhóm còn lại:

| Nhóm | Công cụ |
|---|---|
| Brand, nhân vật, video | `marketing_workspace`, `video_context`, `video_brief_create`, `video_brief_get`, `marketing_channels` |
| Kênh (nhiều kênh) | `channels_list` (mã kênh, brand, chủ đề, mức tự động, số ngày bài còn), `channel_brief {channelId}` (hồ sơ kênh + nhân vật/giọng + baseline; gọi trước khi viết cho một kênh) |
| Kho nội dung Kane | `kane_guide`, `kane_formats_list`, `kane_format_get`, `kane_format_upsert`, `kane_gsb_add`, `kane_hypothesis_add`, `kane_idea_create`, `kane_job_get`, `kane_job_update`, `kane_publication_set`, `kane_task_done` |
| Audit & quảng cáo | `content_audit_get` (scope mine / brand:<id> / all / mã kênh), `ads_overview`, `ads_propose` |
| Đăng bài | `instagram_accounts`, `instagram_post`, `instagram_post_status`, `linkedin_accounts`, `linkedin_post`, `linkedin_delete_post`. Có `kaneJobId` thì máy chủ tự kiểm việc đã duyệt; `ownerApproved` một mình không đủ |
| Video Studio | `studio_job_get`, `studio_job_update`, `studio_jobs_list`, `studio_templates`, `studio_template_get`, `flow_voice_presets`, `cast_list`, `cast_save` |
| Thumbnail & Storyboard | `thumbnail_job_get`, `thumbnail_generate`, `thumbnail_wait`, `storyboard_job_get`, `storyboard_save`, `storyboard_draw`, `storyboard_generate`, `storyboard_wait`, `storyboard_report`, `storyboard_render`, `storyboard_list`, `storyboard_create`, `storyboard_approve`, `storyboard_captions` |
| Kế toán | `ke_toan_huong_dan`, `ke_toan_tong_quan`, `ke_toan_dong_tien`, `ke_toan_cong_no`, `ke_toan_so_thu_chi`, `ke_toan_rui_ro`, `ke_toan_nhac_no_nhap` |
| Jarvis | `jarvis_brief`, `jarvis_care`, `jarvis_sales`, `jarvis_content`, `jarvis_tasks`, `jarvis_bots`, `jarvis_delegate`, `ui_open_page`, `ui_read_screen` |
| Bộ nhớ & Kho kiến thức | `bo_nho`, `nho`, `quen`, `kien_thuc_tim`, `kien_thuc_doc`, `kien_thuc_ghi`, `bmc_doc`, `bmc_ghi` |
| Kết nối | `ket_noi_danh_sach`, `ket_noi_them` |
| Khác | `dream_hooks`, `dream_ideas`, `content_audit_get`, `system_map` |

Quy trình một bot nội dung làm:

```
content_learnings ─► (dream_hooks / dream_ideas) ─► viết ─► content_score_draft
   ─► content_create (ý đồ đầy đủ, status ready)
   ─► brands_list ─► brand_targets {brandId} (kênh nào của brand, đăng qua đường nào)
   ─► brand_publish {brandId, channelIds, contentId, ownerApproved:true}
      (AIOS gọi Rocket AI / Composio bằng khoá của mình rồi tự ghi content_update; bot KHÔNG gọi
       rocket_ai__publish_page_post / schedule_post: hub AIOS chặn các công cụ đăng thẳng)
   ... Marketing đồng bộ bài từ Rocket → Học từ bài đăng tạo ghi chú bai-dang + số đo
   ─► AIOS ghép nội dung ↔ bài (externalPostId) và chép ý đồ vào ghi chú bai-dang (chỉ điền khoá trống)
   ─► content_learnings lần sau đã có số theo ý đồ
```

## Tra cứu Spa qua MCP của chủ

Gọi `system_map {"area":"spa"}` để chọn công cụ. `spa_report` dùng chung cách tính với giao diện báo cáo Spa. Ví dụ dưới đây lấy doanh thu từ ngày 1 đến hết ngày 15 tháng 12.

```json
{"kind":"revenue","from":"2026-12-01","to":"2026-12-15"}
```

Các loại báo cáo còn lại gồm `debt`, `service`, `product`, `commission`, `customer`, `sources`, `marketing` và `cards`. Chỉ báo cáo hoa hồng nhận thêm `staffId`.

Để đối chiếu từng giao dịch, gọi `data_catalog {"area":"spa","q":"order"}` rồi chọn trường trong `data_read`. Ví dụ sau lấy 10 đơn gần nhất.

```json
{"dataset":"spa_order","fields":["id","code","ordered_at","status","total","paid","debt"],"orderBy":"ordered_at","limit":10}
```

Dùng `id` của đơn để lọc `order_id` trong `spa_order_line` và `spa_payment`. MCP chỉ đọc Spa. Danh mục loại trừ bệnh án, ảnh khách, giấy tờ tuỳ thân, tài khoản ngân hàng và dữ liệu đăng nhập. Chủ thực hiện các thao tác như thu tiền hoặc trừ buổi trên giao diện.

## Dữ liệu

Bảng `mkt_content` (migration `023_mkt_content.sql`): một dòng một nội dung. Schema chung ở `packages/shared/src/content.ts`.

Ghi chú bản thảo: `<thư mục Học>/noi-dung/ban-thao/<YYYY-MM-DD>-<slug>.md` (thư mục = cài đặt `learn.folder`; chưa chọn thì
chỉ lưu SQLite và công cụ trả lời rõ "chưa chọn thư mục Kho kiến thức"). Frontmatter:

```yaml
loai: ban-thao
noi_dung_id: c_…
tieu_de: …
trang_thai: draft|ready|scheduled|published|discarded
hook: "câu hook thật"
kieu_hook: con-so          # mã hookTypes
mo_dau: con-so             # chỉ khi mã nằm trong 5 mã mo_dau của Học
cong_thuc: hook-1-kinh-dien
loai_kich_ban: huong-dan
tru_cot: "Tái cấu trúc trước, AI hoá sau"   # nhãn trụ cột (Học nhóm theo chuỗi)
dinh_dang_4a: actionable
dinh_dang: video-ngan
cta: …
doi_tuong: …
gia_thuyet: …
nguon: { kind: dream-idea, ref: "12", url: … }
kenh: [facebook:123]
tao_boi: bot:linh-kich-ban
tao_luc: 2026-12-01T10:00:00+07:00
ma_bai: …   # khi đã đăng
link: …
```

Thân: `# tiêu đề`, khối máy quản lý `<!-- aios:begin noi-dung -->…<!-- aios:end noi-dung -->` chứa chữ bài/kịch bản
(cập nhật chỉ thay trong khối), rồi `## Ghi chú` của chủ.

Khi ghép được bài đã đăng, ghi chú `bai-dang` (do Học tạo ở `noi-dung/bai/`) được điền các khoá còn trống:
`kieu_hook`, `mo_dau`, `cong_thuc`, `loai_kich_ban`, `tru_cot`, `dinh_dang_4a`, `hook`, `noi_dung_id`, `ban_thao: "[[noi-dung/ban-thao/…]]"`.
Khoá chủ đã gõ không bị ghi đè.

## Loại kịch bản mặc định (`scriptTypes`)

`huong-dan` Hướng dẫn / cách làm · `ke-chuyen` Kể chuyện · `phan-tich` Phân tích / giải thích · `danh-sach` Danh sách / top N ·
`case-study` Case study / kết quả thật · `quan-diem` Quan điểm / tranh luận · `hau-truong` Hậu trường · `so-sanh` Review / so sánh ·
`re-short` Làm lại từ video chuyên gia · `hoi-dap` Hỏi đáp / trả lời bình luận · `ban-hang` Bán hàng / ưu đãi · `khac` Khác.
Chủ thêm/đổi nhãn bằng khoá `scriptTypes` trong `marketing/phan-loai-hook.md`.

## An toàn

- `/api/mcp` chỉ nhận `Authorization: Bearer <mcp.token>` (sinh ngẫu nhiên, lưu bảng `settings`, chỉ gửi cho GenBot trên máy này).
  Từ chối request có header `Origin` không phải loopback (chống DNS rebinding). Server vẫn chỉ bind `127.0.0.1`.
- MCP không đăng bài, không xoá dữ liệu Marketing. Chỉ đọc + ghi bảng `mkt_content` và ghi chú dưới `noi-dung/ban-thao/`.
- Nội dung bot gửi là dữ liệu: không chạy, không chèn vào prompt khác.

## API cho giao diện

- `GET /api/content?status&scriptType&hookType&q&limit` → `{ items: ContentItem[] }`
- `GET /api/content/:id` → `{ item }` · `POST /api/content` (chủ) · `PATCH /api/content/:id` · `DELETE /api/content/:id`
- `GET /api/content/learnings?days&moc` → `{ learnings: ContentLearnings }`
- `GET /api/content/taxonomy` → `{ taxonomy: ContentTaxonomy }`
- `GET /api/mcp-link` → `{ status: McpLinkStatus }` · `POST /api/mcp-link` (đăng ký lại) · `PUT /api/mcp-link {autoRegister}`

## Sau Marketing

Cùng khung công cụ cho Sales (CRM: khách, deal, việc), Chăm sóc Zalo (nháp), Kho kiến thức (đọc/ghi ghi chú theo quyền bot).

## Nguồn thương hiệu và nhân vật cho video (02/12/2026)

Thiết lập tại `/marketing/setup`, chuẩn bị sản xuất tại `/marketing/video`. Nguồn chuẩn là Markdown trong kho Brain được chọn, mặc định `data/brain`:

- `marketing/ho-so.md`: thuộc tính `ho_so` lưu thương hiệu, gán kênh, thư viện nhân vật, diện mạo và giọng đọc. Một brand có nhiều nhân vật; một nhân vật có thể dùng cho nhiều brand.
- `marketing/video/v-<uuid>.md`: yêu cầu và kịch bản, bản chụp cấu hình cùng nội dung nguồn và hash lúc tạo. Kịch bản trong khối `video-script` ở thân note là dữ liệu có thể sửa trong Brain. Bản cũ có `input.script` vẫn đọc được.
- `marketing/tai-nguyen/`: tệp ảnh/âm thanh/video người dùng tải lên. Ảnh và note ở kho khác có thể tham chiếu trực tiếp bằng `{folderId,path,label}`.

Công cụ mới:

| Công cụ | Khi dùng |
|---|---|
| `marketing_workspace {folderId?}` | Lấy danh sách brand, kênh được gán, nhân vật và các mã diện mạo/giọng. Giữ `folderId` trả về cho những bước sau |
| `video_context {folderId,brandId,channelId?,personaId?,lookId?,voiceId?,aspect?}` | Lấy nguồn đúng brand trước khi viết hoặc sản xuất. `personaId: null` chủ động không dùng người dẫn; bỏ khoá này thì lấy mặc định của brand |
| `video_brief_create {...selection,title,goal,durationS?,script?}` | Lưu bản chuẩn bị chờ chủ duyệt vào Brain; trả `id`, `folderId`, `path` |
| `video_brief_get {folderId,id}` | Tiếp tục sản xuất bằng bản nguồn đã lưu, không theo bộ lọc hiện tại trên giao diện |

Kênh và nhân vật phải thuộc brand. Diện mạo/giọng phải thuộc nhân vật đã chọn. Giọng văn, nhận diện, CTA và nguồn theo brand; ảnh, diện mạo và voice ID theo nhân vật. Cấu hình chưa đủ được báo ở `warnings`; không tự đoán mã avatar hoặc giọng. Các công cụ này không gọi TTS, render hay đăng bài.

REST đặt dưới `/api/marketing/workspace`: `GET /`, `PUT /storage`, `POST|PUT /brands[/:id]`, `POST|PUT /personas[/:id]`, `POST /import-tony`, `GET|POST /asset`, `POST /video/context`, `GET|POST /video/briefs`, `GET /video/briefs/:id`, `POST /video/briefs/:id/content`.

Ghi hồ sơ cần `{folderId,expectHash,brand|persona}` để chặn ghi đè bản đã thay đổi. Chuyển kịch bản vào Kho nội dung cần hash của bản chuẩn bị, giữ `source.ref` và `assets` trỏ về `brain://<folderId>/<path>`; gọi lại cùng bản trả nội dung đã có. Không có bảng SQL chứa bản nguồn brand/nhân vật.

# Đánh giá AIOS × GenBot cho hệ thống tăng trưởng đa kênh

Ngày: 04/12/2026. Phạm vi: working tree hiện tại, gồm cả thay đổi chưa commit.

## Kết luận

AIOS đã có nền tảng thật cho nghiên cứu → ý tưởng → viết → dựng → duyệt → đăng → đo → học. Việc cần ưu tiên là thống nhất dữ liệu, ngữ cảnh và quyền điều khiển giữa các module. Thêm bot hoặc thêm màn hình độc lập trước khi làm việc này sẽ tiếp tục tăng độ rối.

Mô hình nên có ba lớp trách nhiệm:

1. **Giao diện công việc:** chủ và nhân viên xem mục tiêu, chọn kênh, duyệt bản cụ thể, theo dõi tiến độ và kết quả.
2. **AIOS backend:** giữ dữ liệu chuẩn; kiểm quyền; đóng băng brief; điều phối bước; quyết định được đăng gì, lên đâu, lúc nào; ghi nhận kết quả và bài học.
3. **GenBot:** thực thi công việc bằng agent, skill và công cụ. Nhận task có mã, lấy ngữ cảnh được cấp, trả sản phẩm có cấu trúc và cập nhật tiến độ.

AIOS không chỉ là lớp trang trí cho GenBot. Nó là nơi biến năng lực của bot thành quy trình vận hành có thể giao cho cả đội và đo hiệu quả.

## Phạm vi và bằng chứng kiểm tra

- Kiểm kê 1.054 đường dẫn trong `apps`, `packages`, `docs`; đọc kiến trúc, route, schema, migration và đi sâu các luồng marketing/agent liên quan yêu cầu.
- Đọc các nhóm GenBot bridge, MCP, agent-tasks, auth, Brain, brand/persona/video brief, Dream/Kane, Studio, Bluewind, publishing, metrics, learn/audit và UI tương ứng.
- Không khẳng định đã đọc từng dòng của toàn bộ repo, `vendor` hoặc source runtime độc lập của GenBot. Repo này cung cấp AIOS và phần tích hợp GenBot; kết luận về GenBot giới hạn ở hợp đồng API được AIOS sử dụng.
- `npm run typecheck`: đạt cho server, web, shared.
- 10 bộ test trọng tâm: **121 test đạt** — GenBot client, Kane, schedule, Kane video, workspace, learn, MCP, Content Audit, LinkedIn, Instagram publishing.
- Ba kiểm tra bổ sung trên SQLite trong bộ nhớ và thư mục tạm: đổi working → approved khi script rỗng; sửa script vẫn giữ approved; hai publication Facebook cùng job thay thế nhau. Không gọi dịch vụ đăng thật.
- Chưa load test 50 kênh, chưa kiểm tra UI bằng trình duyệt, chưa xác minh quyền đăng và token của các tài khoản thật. Những nhận xét UI là đánh giá từ cấu trúc và mã màn hình.

## 1. Hai hệ thống đang phối hợp thế nào?

```mermaid
flowchart LR
  U[Người dùng] --> W[React web app]
  W --> A[AIOS API và logic nghiệp vụ]
  A --> D[(SQLite / Brain / tài sản)]
  A -->|Bot API: giao việc| G[GenBot agent + skill]
  G -->|MCP aios: đọc ngữ cảnh / cập nhật| A
  G --> V[Render / TTS / công cụ media]
  A --> P[Connector đăng và lấy số liệu]
  G --> X[Công cụ ngoài do bot được cấp]
  G -->|SSE trạng thái bot| A
```

Các kết nối có thật:

| Nhiệm vụ | Source hiện tại | Ý nghĩa |
|---|---|---|
| Giao việc, tiếp tục chat | `genbot/client.ts`, `agent-tasks/service.ts` | Bot API, mã task và thread |
| Theo dõi hoạt động | `genbot/activity.ts` | SSE và ảnh chụp trạng thái GenBot; không đồng nghĩa sản phẩm đã hoàn tất |
| Đọc/ghi dữ liệu từ bot | `mcp/routes.ts`, `mcp/protocol.ts`, `mcp/tools.ts` | MCP `aios` có schema và handler |
| Hồ sơ brand, người dẫn, giọng | `marketing/workspace/store.ts`, `video.ts` | Brain catalog, hash chống ghi đè, snapshot video brief |
| Sản xuất nội dung | `kane/jobs.ts`, `messages.ts`, `video.ts` | Viết, review, tự chuyển sang Studio, nhận video về |
| Đăng và lịch | `kane/schedule.ts`, `linkedin`, `marketing/instagram/publish.ts` | Có scheduler và adapter riêng, mức hoàn thiện khác nhau theo nền tảng |
| Học nội dung | `learn`, `marketing/audit`, `mcp/learnings.ts` | Có bài học, thử nghiệm, phân tích theo kênh và công thức thắng |

Luồng chuẩn có thể giữ: người chọn ý tưởng → backend tạo Kane job → bot viết → bot kiểm → Studio dựng → người duyệt → publisher đăng → thu số liệu → cập nhật playbook. Tuy nhiên, các liên kết hiện nay chưa tạo thành một hồ sơ nội dung và một cơ chế quyền thống nhất.

**Lưu ý đối chiếu tài liệu:** `docs/KIEN-TRUC.md` mô tả ghi task rồi gửi GenBot, nhưng `dispatchAgentTask` thực tế gọi `sendToBot` trước, sau đó mới `INSERT agent_tasks`. Khi thiết kế phục hồi sau lỗi phải căn cứ mã đang chạy.

## 2. Những điểm đã có và nên giữ

- `mkt_channels` đã biểu diễn nhiều kênh có external ID, trạng thái, khả năng đăng và đồng bộ. Không cần xây danh sách kênh từ đầu.
- Brand đã có audience, positioning, pillars, voice, rules, CTA, màu, logo, nguồn Brain và liên kết nhiều channel ID. Persona có diện mạo, giọng và mặc định theo ngôn ngữ.
- `videoContext` kiểm kênh/nhân vật thuộc brand; `createVideoBrief` đã chụp context và hash nguồn. Đây là nền tốt để mở rộng thành brief cho mọi loại nội dung.
- Kane đã có reviewer riêng, sửa lại có giới hạn, bước chờ người, trạng thái từng bước, lịch đăng và nhắc mốc đo.
- Studio đã báo kết quả trở lại Kane qua `onStudioJobDone`; không phải mọi module đều đang rời rạc.
- Instagram đã có chọn account khi nhiều tài khoản, trạng thái xử lý và fingerprint chống đăng trùng trong một khoảng thời gian. Nên tận dụng khi tạo publisher chung.
- Content Audit đã tính mức nền theo kênh, phân biệt video/static, có xử lý tuổi bài, gắn cờ ước lượng và thống kê giảm ảnh hưởng nhóm ít mẫu. Giữ lõi này, nhưng không coi mọi ước lượng là số đo thực hoặc quan hệ nhân quả.
- Zalo Care đã có `requestId`, revision và outbox. Có thể học lại các mẫu triển khai này cho duyệt và đăng content.
- Bluewind đã tổ chức đội bot theo vai, bối cảnh department, product lock và QC. Nên tổng quát hóa thành cấu hình/template thay vì tạo một module code mới cho mỗi khách hàng.

## 3. Các khoảng trống quan trọng, theo bằng chứng

### P0 — Đăng theo nền tảng chưa đáp ứng nhiều kênh trên cùng nền tảng

`migrations/030_kane.sql:98` đặt khóa publication là `(job_id, platform)`. `kaneDispatchSchema` nhận `platforms`, không nhận danh sách đích đăng cụ thể. `setPublication` upsert trên cùng khóa này.

Đã tái hiện: ghi Page A rồi Page B cho cùng job Facebook, kết quả chỉ còn Page B. Đây là giới hạn chắc chắn của mô hình hiện tại, không phải dự đoán về hiệu năng.

`mkt_content` lại chỉ giữ một `post_id`, `external_post_id`, `channel_id`, `permalink`; danh sách `channels` cho phép cả tên nền tảng và channel ID, tối đa 10 mục. Nó chưa phải quan hệ 1 nội dung → nhiều biến thể → nhiều lần đăng.

**Sửa:** tạo publication có ID riêng, liên kết variant và `channel_id` thật. Một job có thể có nhiều publication cùng platform. Mỗi publication có caption, asset, lịch, trạng thái, external ID, kết quả độc lập.

### P0 — Duyệt chưa gắn với phiên bản được phép xuất bản

`kane/jobs.ts:185` có kiểm trạng thái tại `approveJob`, nhưng `patchJob` ở dòng 226 cho ghi stage trực tiếp. UI kéo cột và nút mũi tên dùng PATCH này.

Đã tái hiện qua router thử: job working, script rỗng, score null vẫn được PATCH sang approved với HTTP 200. Sau đó sửa script, stage vẫn approved.

Tool LinkedIn/Instagram dùng `ownerApproved: true` do bên gọi cung cấp; handler chưa xác thực một bản ghi duyệt gắn với hash nội dung, tài khoản và người có quyền duyệt. Đây là cơ chế dựa vào bot tuân thủ hướng dẫn, chưa đủ cho phân quyền đội nhóm.

**Sửa:** command chuyển trạng thái tập trung; lưu approval gồm actor, revision/hash, channel, asset hash, caption, lịch hoặc phạm vi lịch được duyệt. Thay đổi phần thuộc phạm vi duyệt thì thu hồi hiệu lực duyệt. Auto-approve dùng policy ID, phiên bản policy và ngân sách đã cho phép, có cùng audit trail.

### P0 — Phạm vi khách hàng/đội và danh tính bot chưa đủ

Auth hiện có `admin | member` (`auth/types.ts:3`), policy chủ yếu chặn theo endpoint. Chưa thấy mô hình membership/permission theo brand/kênh trong các bảng marketing chính.

MCP dùng token chung; `Tool.run` nhận ServerContext và arguments, chưa có principal theo run. Brain có ACL theo bot nhưng một số tool nhận tên bot là argument tùy chọn; bot không xác định được mặc định có thể đọc các folder. Đây không phải ranh giới cô lập giữa khách hàng.

**Sửa:** user/agent principal phải được xác thực từ session hoặc credential, truyền tới service; lọc tài nguyên ở backend và storage. Không tin `tenantId`, tên bot hoặc bộ lọc UI do client tự khai.

Nếu GenBot hiện chỉ hỗ trợ MCP connection dùng chung, cần broker/proxy cấp quyền theo run hoặc thêm khả năng truyền danh tính đã xác thực ở GenBot. Không thể giải quyết chỉ bằng lời dặn trong SOUL. Trước khi có cô lập đã kiểm chứng, nên dùng instance/dữ liệu/credential riêng cho khách hàng độc lập.

### P1 — Ngữ cảnh brand có sẵn nhưng chưa đi xuyên suốt

Kane cho phép bỏ brandId và nhờ bot tự chọn. Studio nhận brand/persona dưới dạng lựa chọn tùy chọn. Luồng Kane → Studio hiện truyền `folderId: undefined`, không giữ đầy đủ `channelId`, persona/look/voice hoặc snapshot brief.

Kane còn cắt `job.script.slice(0, 4000)` tại `kane/video.ts:55`; schema Studio cũng giới hạn content 4.000 ký tự. Script dài được lưu ở Kane nhưng đầu vào dựng có thể mất phần sau.

**Sửa:** mỗi production run bắt buộc có context snapshot/brief revision. Gửi reference tới tài liệu đầy đủ, không chép cắt kịch bản thành trường mô tả ngắn. Thiếu context trả việc về trạng thái `needs_input` trước khi tiêu credit.

### P1 — Hàng đợi và phục hồi chưa thống nhất

`dispatchAgentTask` gọi bot trước khi ghi task. Nếu tiến trình dừng giữa hai bước, bot có thể đang làm nhưng AIOS chưa có record tương ứng. Client dùng giới hạn 10 lượt/phút mỗi bot trong bộ nhớ; đây là giới hạn của adapter hiện tại, không phải kết quả benchmark năng lực GenBot.

Kane có retry/claim cho lịch đăng, nhưng chưa có cơ chế dùng chung cho toàn workflow: outbox, lease, heartbeat, retry theo loại lỗi, reconcile công việc sau restart, chống worker cũ cập nhật bản mới.

**Sửa:** lưu run + outbox trong một transaction, worker nhận lease rồi dispatch, correlation ID cố định. Khi mất phản hồi không rõ bot đã nhận hay chưa, tra cứu/reconcile trước khi gửi lại. Nếu Bot API chưa hỗ trợ idempotency/lookup theo correlation thì cần mở rộng hợp đồng GenBot hoặc giữ trạng thái cần kiểm tra; không hứa “exactly once”.

### P1 — Vòng học có nhiều định nghĩa thành công khác nhau

- `rankedBaseline` ở `kane/jobs.ts:371` lấy các job đã ranked toàn cục; `totalD7` cộng views của nhiều platform. Khi trộn 50 kênh khác chủ đề/quy mô, kết quả không còn là mức nền riêng của kênh.
- `content_learnings` nhận days/mốc, chưa nhận brand/channel; `learn.folder` là cấu hình chung. `learn/sync.ts:39` đồng bộ note bài đăng bằng truy vấn Facebook.
- YouTube/Instagram đã có collector số liệu riêng; không nên kết luận toàn hệ thống chỉ đo Facebook. Điểm chưa hoàn chỉnh là nối số liệu đó vào cùng learning contract.
- `marketing/analysis/taxonomy.ts` có trụ mặc định của Tony; `analysis/run.ts` nhận diện Tony bằng tên kênh. Logic này cần thành cấu hình brand.
- Content Audit tiến bộ hơn nhưng có growth prior và fallback gộp nguồn; phải tách số thật/ước lượng và không tự áp kết luận khác nền tảng.

**Sửa:** một metric snapshot và một hệ thống đánh giá chung theo channel, format, tuổi bài, mục tiêu, organic/paid. Lesson luôn có phạm vi, bằng chứng, số mẫu, độ tin cậy, phiên bản và ngày xét lại.

### P1 — Bề mặt đăng bài chưa đồng đều

Trong implementation đã đọc: LinkedIn hỗ trợ bài chữ cá nhân; Instagram có Reel/ảnh/story; Kane hướng dẫn bot dùng công cụ ngoài cho các nền tảng khác. Có collector YouTube không đồng nghĩa có pipeline upload YouTube tương đương.

Một số trường hợp không lấy được mã bài đang dùng URL profile/recent activity để ghi posted. Nên có `verification_pending` hoặc `unknown`, không coi URL trang cá nhân là bằng chứng đã xác minh một bài cụ thể.

**Sửa:** adapter contract chung `capabilities`, `validate`, `publish`, `getStatus`, `reconcile`, `metrics`; hiển thị khả năng thật theo từng account và media. Tách trạng thái đã nhận yêu cầu, đang xử lý, đã xác minh đăng và chưa rõ kết quả. Khi một đích đăng lỗi, không chạy lại các đích đã thành công.

### P2 — Giao diện tổ chức theo module nhiều hơn theo việc

Menu có Content, Studio, Thumbnail, Bluewind, Brand setup; Social và Learn nằm ở đường dẫn riêng. Người dùng phải hiểu nhiều tên hệ thống để hoàn thành một nội dung.

Board hiện lấy toàn bộ job, không có phân trang/phạm vi brand-kênh-đội ở API board. Card chủ yếu hiển thị nền tảng; không đủ thông tin cho vận hành 50 tài khoản. Approvals gom được nhiều nguồn, nhưng nội dung chỉ xem đoạn script ngắn và chuyển qua trang khác.

**Sửa:** giữ backend module, tổ chức UI theo hành trình công việc và một Content Detail thống nhất.

## 4. Mô hình dữ liệu đích

```text
Workspace (khách hàng / doanh nghiệp)
  ├─ Membership + Team + ResourceGrant
  ├─ Brand → BrandVersion → ChannelProfile
  ├─ Product / Offer / Persona / Asset
  ├─ Campaign + Goal + KPI
  └─ ResearchEvidence → Idea → ContentItem
                              ├─ BriefRevision + ContextSnapshot
                              ├─ ContentRevision + ArtifactVersion
                              ├─ WorkflowRun → StepRun → AgentTask
                              └─ ContentVariant
                                   └─ Publication (channel cụ thể)
                                        ├─ Approval / PolicyDecision
                                        ├─ PublishAttempt / ProviderReceipt
                                        └─ MetricSnapshot
  Experiment → scoped Lesson → PlaybookVersion → brief kế tiếp
```

Phân biệt các đối tượng:

- **Brand:** lời hứa, giọng văn, khách hàng mục tiêu, nhận diện.
- **Channel profile:** tài khoản thật + chủ đề riêng + audience/locale + mục tiêu + lịch + người phụ trách + credential binding + khả năng đăng/đo.
- **Content item:** ý tưởng/thông điệp gốc; không nhất thiết là một file.
- **Variant:** bản thích nghi cho định dạng và kênh: video, caption, thumbnail, CTA, ngôn ngữ.
- **Publication:** một ý định đăng cụ thể lên một channel với phiên bản đã chọn. Retry giữ nguyên publication; đăng lại có chủ đích tạo publication mới.
- **Run:** lần thực thi để tạo/cải thiện sản phẩm; trạng thái bot không thay cho trạng thái nội dung.

Một thương hiệu có thể có nhiều kênh khác chủ đề. Channel override được audience, pillar mix, nhịp đăng và giọng phù hợp nền tảng; luật sản phẩm và thông tin cấm không bị override tùy ý. Nếu lời hứa/khách hàng/nhận diện khác hẳn, tạo brand riêng.

Với một máy chạy một doanh nghiệp, SQLite WAL vẫn có thể là lựa chọn hợp lý; số “50 kênh” tự nó chưa buộc đổi database. Ưu tiên schema, index, pagination, queue và đo tải. Chỉ chuyển sang PostgreSQL khi cần nhiều worker/máy, nhiều người ghi đồng thời hoặc dịch vụ nhiều khách hàng. Media lớn tách khỏi DB; record giữ URI, checksum và version.

Brain tiếp tục phù hợp cho tài liệu và playbook. Dữ liệu vận hành cần query/ACL như membership, channel binding, publication, approval nên có bảng chuẩn. Nếu giữ catalog trong Markdown, phải xác định một nguồn chuẩn và cơ chế projection/version rõ ràng; tránh hai nơi cùng ghi brand độc lập.

## 5. Bot nhận brand và yêu cầu ở đâu?

Backend có một dịch vụ `resolveContentContext`, dùng cho cả UI lẫn MCP:

```json
{
  "runId": "run_demo",
  "contentId": "content_demo",
  "briefRevision": 3,
  "workspaceId": "workspace_demo",
  "brandVersion": "brand-v7",
  "channelProfileVersion": "channel-v2",
  "campaignId": "campaign_demo",
  "goal": {"kind": "qualified_leads", "ctaRef": "offer-v2"},
  "sources": [{"ref": "brain://...", "hash": "sha256:..."}],
  "persona": {"id": "presenter", "lookVersion": "v2", "voiceId": "voice-id"},
  "deliverable": {"kind": "short_video", "aspect": "9:16", "durationS": 45},
  "playbookVersion": "playbook-v5",
  "skillVersions": {"script": "2.1", "render": "1.4"},
  "constraints": {"requiresFinalApproval": true, "budgetLimit": 100},
  "outputSchemaVersion": "1"
}
```

Ví dụ schema đề xuất, không phải API đã tồn tại. Budget phải có đơn vị tiền/credit rõ ràng trong implementation. Không đưa API key vào packet.

Ngữ cảnh hợp nhất theo thứ tự: luật bắt buộc của workspace → brand version → channel profile → campaign/offer → brief cụ thể. Brief được override lựa chọn sáng tạo; không được nới quyền, thay giá sản phẩm hoặc vượt ngân sách. Ghi nguồn của mỗi lựa chọn để người dùng biết vì sao bot dùng giọng/màu/CTA đó.

Mỗi bước gọi `job_context_get(runId)` lấy snapshot được cấp. Đầu ra có artifact ID, checksum, content revision, báo cáo QC, nguồn đã dùng, chi phí và trạng thái. UI nhận cùng dữ liệu này. Không phụ thuộc trí nhớ cuộc chat để biết brand nào.

## 6. Tổ chức agent và skill

**Dùng chung năng lực, tách ngữ cảnh và quyền.** Không mặc định tạo 50 bộ bot và sao chép 50 bản SKILL.md.

| Vai | Trách nhiệm | Hướng tận dụng |
|---|---|---|
| Growth Planner | Chuyển mục tiêu thành kế hoạch, phân bổ content và thử nghiệm | Mở rộng strategist; planner đề xuất, backend thực thi quy tắc |
| Research Scout | Gom nguồn thị trường, đối thủ, câu hỏi khách hàng, outlier | Dream + scrapers |
| Insight / Idea Strategist | Gắn nguồn với audience, funnel, topic và giả thuyết | Kane formats/ideas |
| Writer | Script, bài chữ, carousel outline; nguồn và CTA | Kane writer |
| Producer | Render, voice, edit, ảnh, thumbnail; trả artifact | Studio/Flow/Storyboard/Thumbnail |
| Reviewer / QA | Kiểm brand, dữ kiện/nguồn, nội dung và chất lượng file thực tế | Reviewer riêng + QC tự động; không chỉ chấm script |
| Channel Adapter | Tạo caption, cover, hook, CTA phù hợp từng kênh | Vai mới rõ ràng; tránh chép nguyên bài lên mọi nơi |
| Publisher Operator | Chuẩn bị đích đăng, xử lý ngoại lệ | Agent hỗ trợ; connector/backend giữ quyền gửi thật |
| Analyst / Experiment Designer | Đo, phân tích thắng/thua, đề xuất lần thử kế tiếp | Hợp nhất learn + audit |

Đây là các vai logic, không bắt buộc chín tiến trình/bot luôn chạy. Một bot có thể làm nhiều vai ở quy mô nhỏ. Reviewer cần độc lập với writer khi dùng kết quả review để tự động xuất bản.

Các tầng skill:

1. Skill chung có version: research, script, review, repurpose, rendering.
2. Template theo ngành: tri thức, sản phẩm, bất động sản…
3. Brand/channel policy là dữ liệu, không nhân bản skill.
4. Workflow recipe: điều kiện vào/ra, bước nào cần người, retry, ngân sách.

Skill manifest nên khai báo input/output schema, required tools, khả năng tiêu tiền/đăng ngoài, resource needs, timeout, version và bộ ví dụ đánh giá. SOUL định vai và giới hạn; skill định cách làm; task packet định làm cho ai và theo yêu cầu nào.

Memory tách workspace → brand → channel → run. Chỉ chuyển bài học giữa brand khi có quyết định chia sẻ; bài học dùng lại giữ nguồn và điều kiện áp dụng. Bot riêng theo khách hàng cần thiết khi runtime chưa cô lập memory/tool đủ tốt; bot riêng từng kênh chỉ khi quyền hoặc phong cách đòi hỏi và lợi ích vượt chi phí quản lý.

## 7. Trải nghiệm đề xuất

Thanh phạm vi chung: **Workspace → Brand → Nhóm kênh/kênh → Chiến dịch**. Phạm vi nằm trong URL, truy vấn API và quyền backend. Một view “Tất cả kênh” dành cho người quản lý có quyền.

| Màn hình | Người dùng cần làm | Tận dụng / phát triển |
|---|---|---|
| Hôm nay | Biết việc cần duyệt, bài sắp đăng, kênh lỗi, mục tiêu hụt | Nâng Mission Control; nút xử lý ngay và người phụ trách |
| Thương hiệu & Kênh | Quản lý 50 kênh theo nhóm, chủ đề, owner, khả năng kết nối | Mở rộng setup/channels; bulk edit có preview, tìm kiếm, saved views |
| Nghiên cứu & Kế hoạch | Từ nguồn → insight → ý tưởng → lịch chiến dịch | Hợp nhất trải nghiệm Dream/Formats/Ideas; thêm campaign planner |
| Sản xuất | Điều hành Kanban/List theo đội, deadline, lỗi, chi phí | Nâng board; lọc server, phân trang, WIP limit và swimlane |
| Duyệt | Xem file/caption/kênh/giờ, so bản cũ, góp ý đúng đoạn | Nâng Approvals thành Review Center; lưu revision được duyệt |
| Lịch đăng | Xem tuần/tháng với từng kênh; phát hiện chồng lịch và lỗi | Nâng Calendar; publication là đơn vị lịch |
| Hiệu quả & Học | So sánh đúng nhóm, nhận đề xuất giữ/sửa/dừng/thử | Gom Results, Social, Audit, Learn thành các tab cùng phạm vi |

**Content Detail thống nhất** là màn quan trọng nhất: Brief → Nguồn → Kịch bản → Thành phẩm → Biến thể kênh → Duyệt/Đăng → Kết quả → Lịch sử. Mở từ Idea, Board, Calendar hay Report đều vào cùng content ID. Bot chat ở drawer bên cạnh, tự mang context; không bắt người dùng chuyển sang danh sách bot rồi giải thích lại.

Board 6 trạng thái nghiệp vụ gọn: Đề xuất → Đang sản xuất → Cần duyệt → Đã lên lịch → Đã đăng → Đã đánh giá. Bước nghiên cứu/viết/dựng/QC nằm trong card hoặc detail; `blocked/needs_input` là trạng thái ngoại lệ nổi bật. Card hiện brand, tên kênh thật, owner, hạn, thumbnail và publication progress như “3/5 kênh đã đăng”. Không tạo 50 cột cho 50 kênh.

Studio thành công cụ chọn cách sản xuất bên trong content, vẫn giữ trang riêng cho chuyên viên. “Kane”, “Flow”, tên engine/model nằm trong cài đặt nâng cao; nhãn chính nói việc người dùng muốn làm. Bluewind thành workspace/template ngành với cùng navigation.

Onboarding ngắn: mục tiêu kinh doanh → brand/audience → kết nối và phân nhóm kênh → chọn nguồn/giọng/tài sản → cấp quyền đội → tạo thử một nội dung → xem kết quả. Hiển thị readiness từng kênh: đã có brand, có người duyệt, đăng được loại gì, đo được gì, lỗi nào cần sửa.

Ba mức tự động theo channel/campaign: chỉ đề xuất; tự sản xuất sau khi duyệt ý tưởng; tự lên lịch/đăng trong policy đã cấp. Người dùng xem rõ policy và có nút dừng chiến dịch/hàng đợi. Điểm AI cao đơn lẻ không đủ để mở quyền tự đăng.

## 8. Learning loop tạo ra tăng trưởng

```text
Mục tiêu → Giả thuyết → Nội dung/biến thể → Đăng
  → Số đo cùng mốc → So với nhóm phù hợp → Bài học có bằng chứng
  → Thử lại → Duyệt cập nhật playbook → Brief kế tiếp áp dụng
```

- Gắn mục tiêu trước khi sản xuất: nhận biết, nuôi tin tưởng, lead, chuyển đổi, chăm sóc. Chọn một primary KPI và vài chỉ số giải thích.
- “Win” phụ thuộc mục tiêu: video nhiều views nhưng ít lead phù hợp có thể thắng về reach và thua về chuyển đổi. Không cộng views + leads thành một điểm tùy ý.
- So trong cùng kênh hoặc cohort được giải thích: media/format, tuổi bài, thị trường, organic/paid. Cross-channel dùng uplift đã chuẩn hóa và giữ cỡ mẫu, không xếp hàng bằng tổng lượt xem thô.
- Metric thiếu là null/unsupported, không là zero. Ghi nguồn, captured time, age và trạng thái actual/estimated. Không đổi ước lượng 7 ngày thành số đo 7 ngày thật.
- Bài học có trạng thái: quan sát → giả thuyết → đang thử → có hỗ trợ bằng chứng → đang áp dụng → suy giảm/ngừng dùng. Phân tích tương quan không chứng minh hook gây ra kết quả.
- Lưu cả thất bại, yếu tố nhiễu, chất lượng creative và feedback của người duyệt. Mỗi content khai báo lesson IDs đã áp dụng để lần sau kiểm tra lesson có hiệu quả thật không.
- Giữ phần ngân sách khám phá ý tưởng mới; tỷ lệ khai thác/thử nghiệm là cấu hình theo độ trưởng thành kênh. Tránh sao chép một bài viral vô hạn.
- Gắn UTM/campaign/content/publication với CRM khi có dữ liệu; nói rõ mức attribution quan sát được, không quy toàn bộ doanh thu cho bài cuối cùng.

Research cũng cần học: nguồn nào thường sinh ý tưởng được duyệt và nội dung hiệu quả; giảm nguồn chỉ có nhiều view nhưng không phù hợp audience. Kết hợp comment/inbox, sales objections, sản phẩm và dữ liệu tìm kiếm, ngoài theo dõi đối thủ.

## 9. Các phần code cần phát triển

Đề xuất bổ sung domain service trong monorepo hiện tại, không cần chia microservice ngay:

| Phần | Công việc chính | Điểm tích hợp |
|---|---|---|
| `growth/context` | Context resolver, snapshot, brand/channel policy, nguồn và hash | workspace/video, Kane, Studio, MCP |
| `growth/content` | Content aggregate, revisions, variants, artifact lineage | mkt_content, Kane/Studio jobs |
| `growth/permissions` | Workspace membership, resource grants, agent principal | auth, MCP, Brain, connectors |
| `growth/workflow` | Transition rules, runs/steps, outbox, lease, recovery | agent-tasks, schedule, Studio callback |
| `growth/approvals` | Duyệt revision, policy auto-approval, invalidation | Approvals, publisher tools |
| `growth/publishing` | Publication, capabilities, attempts, idempotency, reconcile | Instagram, LinkedIn, Rocket, các adapter sau |
| `growth/measurement` | Collector contract, snapshot, định nghĩa metric | insights/youtube/instagram/channel |
| `growth/experiments` | Cohort, hypothesis, lesson scope, playbook version | audit, learn, ideas |
| `growth/campaigns` | Mục tiêu, plan, quota nội dung, budget và attribution | CRM, calendar, planner |

Tên thư mục là gợi ý tổ chức, không phải yêu cầu viết lại toàn bộ các service đã có. HTTP và MCP nên gọi cùng domain command để không có hai luật duyệt khác nhau. Giai đoạn đầu dùng facade bên ngoài Kane/Studio và migrate từng phần.

Hợp đồng cần kiểm với GenBot: correlation/idempotency dispatch; lookup task theo correlation; signed identity của bot/run khi gọi MCP; heartbeat; cancel acknowledgment; artifact result schema; usage/cost. Những phần runtime chưa có phải trở thành hạng mục tích hợp rõ ràng, không ngầm giả định đã hỗ trợ.

## 10. Lộ trình theo điều kiện nghiệm thu

### Giai đoạn 1 — Củng cố một luồng đầu cuối

Sửa chuyển trạng thái; duyệt đúng revision; context snapshot bắt buộc; bỏ cắt script; khóa đúng channel; tạo publication riêng; ngăn worker cũ ghi đè. Thêm test regression cho ba trường hợp đã tái hiện.

**Nghiệm thu:** một ý tưởng → script → video → duyệt → đăng lên hai Page cùng nền tảng giữ đủ hai receipt; sửa caption/file làm duyệt hết hiệu lực; không dùng nhầm brand.

### Giai đoạn 2 — Pilot nhiều kênh với một đội

Channel profiles, campaign, role/resource permission, queue/outbox, deadline/budget, retry/reconcile, content detail và review center. Pilot khoảng 5 kênh thuộc 2 brand, có ít nhất hai kênh cùng nền tảng.

**Nghiệm thu:** đổi người làm không mất context; member không mở được kênh ngoài phạm vi; timeout/restart không tự đăng lặp; một kênh lỗi không chặn toàn bộ chiến dịch. Kiểm thử bằng adapter giả trước, sau đó canary tài khoản thật được phép.

### Giai đoạn 3 — Vòng học thống nhất

Nối đủ collector đã có với publication; một bộ metric/cohort/lesson; nâng Results/Audit/Learn; đưa bài học vào context cho nội dung mới. Thêm dữ liệu lead/CRM khi tracking cho phép.

**Nghiệm thu:** truy từ lesson → bài làm bằng chứng → số đo → nội dung nguồn; bài mới cho biết đã áp lesson nào; số liệu brand A không tự tác động playbook brand B.

### Giai đoạn 4 — Mở tới 50 kênh

Bulk setup, saved views, pagination, fair scheduling, per-account rate limit, hàng đợi media riêng, monitoring/backup, triển khai luôn chạy. Tăng 5 → 15 → 50 sau mỗi vòng đo.

Ví dụ lập kế hoạch tải, không phải benchmark: 50 kênh × 2 publication/ngày = 100 publication/ngày. Nếu một asset dùng cho 3 kênh thì khoảng 34 asset/ngày; số render, lượt sửa và runtime bot còn phụ thuộc định dạng. Dùng công thức tải này để đo CPU/GPU/credit và năng lực duyệt thật, không suy từ số kênh.

**Nghiệm thu:** toàn bộ kênh có owner, quyền, capability và health rõ; lịch đến hạn được xử lý hoặc báo ngoại lệ; không mất publication khi restart; theo dõi queue wait, on-time rate, verified publish rate, chi phí/content đạt, thời gian người duyệt và KPI kinh doanh. Chưa có benchmark nên không cam kết số ngày hoặc công suất cụ thể.

## 11. Chiến lược migrate

1. Thêm bảng/index và façade mới; giữ link/ID cũ qua bảng ánh xạ.
2. Backfill brand/channel từ binding chắc chắn. Publication cũ chỉ có tên account mà không xác định được channel phải vào danh sách cần ánh xạ; không tự đoán tài khoản.
3. Chuyển publisher và approval sang command mới trước; giữ adapter tương thích cho MCP cũ nhưng áp cùng quyền.
4. Chuyển UI từng màn và chạy đối chiếu read model; tránh dual-write không có transaction/reconciliation.
5. Snapshot playbook/context cho job đang chạy; chỉ job mới dùng cấu hình mới trừ khi người dùng chủ động rebase.
6. Loại bỏ trường aggregate mơ hồ sau khi dữ liệu cũ và truy vấn mới đã kiểm chứng.

## 12. Khả năng nền tảng phải được xác minh

Kiến trúc 50 kênh cần capability theo tài khoản. Không thể coi kết nối thành công là chắc chắn được đăng công khai hoặc đo mọi metric.

- TikTok Direct Post yêu cầu cấu hình/quyền phù hợp và tài liệu nêu giới hạn private với client chưa audit: [TikTok Direct Post](https://developers.tiktok.com/docs/en/content-posting-api-get-started). Cần kiểm eligibility cho chính mô hình sản phẩm trước khi cam kết adapter tự động.
- YouTube có hạn ngạch và yêu cầu vận hành API; đọc cấu hình/quota thực tế của project: [YouTube quota and compliance](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits). Không hardcode giả định quota hoặc chính sách từ tài liệu cũ vào sản phẩm.

Các nhận định về mức hỗ trợ LinkedIn/Instagram phía trên mô tả **code trong repo**, không khẳng định đó là toàn bộ khả năng API của nền tảng.

## Quyết định nên chốt khi bắt đầu phát triển

Lát cắt đầu tiên: **Brand/Channel context → một Content Detail → approval theo revision → publication theo từng kênh → metric quay về cùng content**. Dùng lại Dream, Kane, Studio, Audit và các bot hiện có. Sau khi lát cắt chạy ổn, mở campaign planner, quyền đội và tự động hóa theo policy. Đây là nền để thêm nhiều kênh mà người dùng vẫn thấy một công việc nhất quán.

## Trạng thái triển khai (2026-12-04)

Đã làm Đợt 0–1 và phần giao diện của Đợt 2–3. Chi tiết dùng: `docs/CHANNELS.md`, `docs/CONTENT-KANE.md` mục "Nhiều kênh", `docs/MCP-GENBOT.md`.

| Khoảng trống | Đã làm |
|---|---|
| P0 đăng theo nền tảng | `kane_publications` khoá `(job_id, channel_id)`, mỗi kênh một hook/caption/khung giờ/số đo (migration 048). Dòng cũ nhận kênh giả `unassigned:<platform>`. |
| P0 duyệt không gắn phiên bản | Duyệt lưu `approved_hash` (kịch bản + video + hook/caption từng kênh). Sửa sau khi duyệt thì về Chờ duyệt. Đăng (lịch, `instagram_post`, `linkedin_post`) kiểm mã băm phía server. Chỉ cho các bước chuyển hợp lệ. |
| P0 danh tính kênh | Bỏ quy ước tên "Tony Hoang": kênh "của mình" = kênh thuộc brand trong hồ sơ Brain. Audit có phạm vi `brand:<id>`. |
| P1 ngữ cảnh brand | Giao việc bắt buộc brand + kênh. Gói bối cảnh 5 lớp đóng băng lúc giao (`job_bundle_get`). Video nhận đủ kịch bản (≤ 20.000 ký tự) và mặc định của kênh. |
| P1 hàng đợi | `agent_tasks` ghi sổ `queued` trước khi gửi; GenBot báo giới hạn tốc độ thì thử lại sau 20 giây (tối đa 10 lần). Trạng thái việc tự đóng theo đối tượng gốc. |
| P1 định nghĩa thành công | Một mức nền mỗi kênh (`kane/ranking.ts`: trung vị 7 ngày của 30 bài gần nhất, cần ≥ 5). Gold ≥ 3×. Dùng chung cho Channels, Growth, xếp hạng bài. |
| P2 giao diện | Màn mới Channels, hồ sơ kênh, Lịch theo kênh, Growth & Learning, Review gộp một hộp. Thanh phạm vi brand/kênh/người dùng chung qua địa chỉ trang. |

Chưa làm: phân quyền theo đội/khách hàng (P0 thứ ba, phần token MCP riêng từng bot), bảng Kanban dạng làn theo kênh, lịch dạng tháng, tab Queue trong hồ sơ kênh (đang dẫn sang Production).

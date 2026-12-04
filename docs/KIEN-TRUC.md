# Kiến trúc Founder Agentic OS (AIOS) và GenBot

Ngày: 04/12/2026. Ảnh chụp kiến trúc theo mã trên nhánh `t28-experts`. Chi tiết từng phần nằm ở các tài liệu được dẫn trong bài.

Một câu: **AIOS là bộ não và màn hình của chủ; GenBot là đội bot làm việc.** AIOS giữ dữ liệu (SQLite + Kho kiến thức markdown),
giao việc cho bot qua Bot API, và mở cho bot một cửa MCP tên `aios` để bot đọc/ghi dữ liệu đó. Bot không có đường tắt nào
khác vào dữ liệu của AIOS.

## 1. Tổng quan

```mermaid
flowchart TB
  chu(["👤 Chủ / nhân viên"])

  subgraph may["Máy của chủ (macOS)"]
    direction LR
    subgraph aios["AIOS — monorepo"]
      direction TB
      web["apps/web<br/>React 19 + Vite + shadcn<br/>:5273 (dev)"]
      server["apps/server<br/>Hono, Node 22<br/>127.0.0.1:4480"]
      shared["packages/shared<br/>zod schema + kiểu dùng chung"]
      web -->|"/api/*"| server
      shared -.-> web
      shared -.-> server
    end

    subgraph store["Dữ liệu"]
      db[("data/aios.db<br/>SQLite")]
      brain[("Kho kiến thức<br/>thư mục markdown 00–99")]
      files[("data/studio, flow-templates,<br/>viral-prompts…")]
    end

    subgraph gb["GenBot (cổng 8799)"]
      gbcore["GenBot server / app desktop<br/>dữ liệu ~/.genbot"]
      bots["Các bot<br/>CEO, marketing, video-studio*,<br/>thumbnail, business-model,<br/>Jarvis, 4 bot kế toán…"]
      gbcore --- bots
    end

    subgraph vendor["vendor/ (mã bên thứ ba)"]
      lum["lumreels<br/>dựng video mẫu"]
      ghost["ghost-editor<br/>Talking Head Editor"]
      flowmcp["flow-mcp<br/>Google Flow qua Chrome"]
      fbg["fb-graphql-scraper"]
    end

    local["Dịch vụ trên máy<br/>VieNeu :8000 · Codex CLI ·<br/>ffmpeg · whisper · Chrome"]
  end

  subgraph cloud["Dịch vụ ngoài"]
    composio["Composio<br/>FB · IG · YouTube · LinkedIn ·<br/>Meta Ads · Gmail · GA"]
    rocket["Rocket AI MCP<br/>trang, bài, inbox"]
    zalo["Zalo (zca-js)"]
    ai["Gemini · OpenAI · ElevenLabs"]
    mcpx["MCP bên ngoài<br/>Notion, Linear, GitHub, TopView…"]
    social["LinkedIn · Facebook · YouTube ·<br/>TikTok · Instagram (scrape)"]
  end

  chu --> web
  chu -.->|"chat / gọi thoại"| gbcore
  server --> db & brain & files
  server <==>|"Bot API · MCP aios · SSE"| gbcore
  server --> composio & rocket & zalo & ai & mcpx & social
  bots --> vendor
  bots --> local
  server --> vendor
```

- Web nhúng GenBot bằng iframe (màn Agents, Jarvis) và gọi server qua `/api/*`. Bản build: server phục vụ luôn `apps/web/dist`, một cổng 4480.
- GenBot do AIOS bật nếu chưa chạy (`genbot serve` headless), dùng chung `~/.genbot` với app desktop (`apps/server/src/genbot/supervisor.ts`).

## 2. Bên trong server

Mỗi tính năng là một thư mục `apps/server/src/<tên>/` có router `/api/<tên>` riêng; tính năng có việc nền thì có thêm `feature.ts`
(bật lần lượt trong `main.ts`, tắt ngược lại khi nhận SIGTERM).

```mermaid
flowchart TB
  req(["HTTP /api/*"]) --> auth["auth<br/>classify → originCheck → guard<br/>GB-SSO hoặc mã đăng nhập"]

  auth --> ws & mk & sa & fi & sys

  subgraph ws["Workspace"]
    mc["mission-control"]
    gbm["genbot<br/>bots · activity · routines · supervisor"]
    at["agent-tasks<br/>giao việc + theo dõi"]
    brainm["brain<br/>Kho kiến thức, bộ nhớ"]
    biz["business<br/>Business Model Canvas"]
    jar["jarvis<br/>gọi thoại realtime"]
  end

  subgraph mk["Marketing"]
    kane["kane<br/>Dream100 → Format → Ý tưởng → Sản xuất → Kết quả"]
    dream["dream<br/>Dream 100, clone video"]
    mkt["marketing<br/>kênh, bài, ads, insights,<br/>youtube, instagram, audit"]
    learn["learn<br/>Học từ bài đăng"]
    studio["studio<br/>Video Studio"]
    flow["flow<br/>Google Flow"]
    thumb["thumbnails"]
    li["linkedin<br/>đăng bài qua Composio"]
    scr["scrapers"]
  end

  subgraph sa["Sales"]
    care["care + zalo<br/>Zalo Care"]
    zo["zalo-outreach"]
    crm["crm"]
    prod["products"]
  end

  subgraph fi["Finance"]
    kt["ke-toan<br/>Kế toán"]
    sub["subscriptions"]
  end

  subgraph sys["System"]
    conn["connections<br/>hub MCP cho bot"]
    comp["composio"]
    mcp["mcp<br/>MCP server 'aios'<br/>/api/mcp"]
  end

  ws & mk & sa & fi & sys --> db[("aios.db")]
  brainm & learn & kane & biz --> vault[("Kho kiến thức")]
  mcp -.->|"gom tool của"| kane & mkt & studio & flow & thumb & li & jar & kt & brainm & biz & conn
  li & mkt --> comp
```

## 3. AIOS ↔ GenBot: sáu đường nối

```mermaid
flowchart LR
  subgraph A["AIOS server :4480"]
    sup["genbot/supervisor<br/>giữ GenBot luôn chạy"]
    botsm["genbot/bots<br/>bật Bot API, giữ khoá (mã hoá)"]
    tasks["agent-tasks<br/>+ studio, kane, thumbnails…"]
    act["genbot/activity<br/>bot nào đang làm gì"]
    mcpS["MCP 'aios'<br/>/api/mcp (HTTP, JSON-RPC)"]
    hub["connections<br/>proxy MCP bên ngoài"]
    reg["mcp/genbot-link<br/>flow/genbot-mcp"]
    soulw["jarvis/genbot, studio, ke-toan<br/>ghi SOUL + skill"]
  end

  subgraph G["GenBot :8799"]
    api["Bot API<br/>/hooks/api/bots/:id/messages"]
    events["/api/events (SSE)<br/>/api/bots"]
    mcpcfg["Apps › MCP servers"]
    botcfg["Bot: SOUL.md, skills,<br/>Acts as me, Live"]
    agent["Vòng chạy bot<br/>(Claude / GPT…)"]
  end

  sup -->|"① bật 'genbot serve' nếu chưa chạy"| G
  botsm -->|"bật Bot API, lấy khoá"| api
  botsm -.->|"khoá"| tasks
  tasks -->|"② giao việc (Bearer key)"| api
  act -->|"③ nghe trạng thái bot"| events
  reg -->|"④ đăng ký MCP aios (HTTP)<br/>và flow (stdio)"| mcpcfg
  soulw -->|"⑤ PATCH /api/bots/:id {soul}<br/>cài SKILL.md"| botcfg
  agent -->|"⑥ gọi tool mcp__aios__*"| mcpS
  mcpS -->|"tool ket_noi__tool"| hub
  api --> agent
  botcfg --> agent
```

| # | Đường | Ai gọi ai | Mã |
|---|---|---|---|
| ① | Giữ GenBot sống | AIOS bật bản headless có sẵn trong app, chạy tách khỏi AIOS | `genbot/supervisor.ts` |
| ② | Giao việc | AIOS → Bot API, luồng chat riêng cho mỗi việc | `genbot/client.ts`, `agent-tasks/service.ts` |
| ③ | Theo dõi | AIOS nghe SSE của GenBot; web hỏi qua `/api/genbot/activity` | `genbot/activity.ts` |
| ④ | Đăng ký MCP | AIOS tự thêm `aios` (HTTP + token) và `flow` (stdio) vào GenBot | `mcp/genbot-link.ts`, `genbot/mcp-register.ts` |
| ⑤ | Cấu hình bot | AIOS ghi khối SOUL `aios:begin he-thong`, cài skill (ghost-editor, kế toán…) | `jarvis/genbot.ts`, `studio/*`, `ke-toan/*` |
| ⑥ | Bot dùng dữ liệu | Bot gọi tool MCP `aios`; tool của kết nối ngoài đi qua hub | `mcp/protocol.ts`, `mcp/tools.ts`, `connections/` |

### Tool MCP "aios" theo nhóm

```mermaid
mindmap
  root((MCP aios))
    Định hướng
      system_map
      bo_nho / nho / quen
      kien_thuc_tim / doc / ghi
    Nội dung
      marketing_taxonomy
      content_learnings
      content_create / content_update
      dream_hooks / dream_ideas
      kane_guide / kane_job_* / kane_publication_set
      content_audit_get
    Video
      marketing_workspace
      video_context / video_brief_*
      studio_templates / studio_job_*
      flow_voice_presets
      thumbnail_generate
    Đăng & quảng cáo
      linkedin_accounts / linkedin_post / linkedin_delete_post
      ads_overview / ads_propose
    Doanh nghiệp
      bmc_doc / bmc_ghi
      ke_toan_* 7 tool
      jarvis_* / ui_open_page / ui_read_screen
    Kết nối
      ket_noi_danh_sach / ket_noi_them
      ket_noi__tool của từng kết nối
```

## 4. Luồng giao việc (UI → bot → AIOS)

Mẫu chung cho mọi màn có nút "giao bot" (Dream 100 clone video, Video Studio, Kane, Thumbnail, Kế toán…).

```mermaid
sequenceDiagram
  autonumber
  actor Chu as Chủ
  participant Web as AIOS web
  participant Srv as AIOS server
  participant DB as aios.db
  participant GB as GenBot Bot API
  participant Bot as Bot
  participant MCP as MCP aios

  Chu->>Web: bấm "Giao bot"
  Web->>Srv: POST /api/tinh-nang/…
  Srv->>DB: ghi việc (agent_tasks / studio_jobs / kane_jobs), status sent
  Srv->>GB: POST /hooks/api/bots/:id/messages (lời giao việc tiếng Việt + mã việc)
  GB->>Bot: mở luồng chat riêng
  Bot->>MCP: studio_job_get / kane_job_get…: đề bài, bối cảnh brand
  loop làm việc
    Bot->>Bot: dùng skill / MCP khác (lumreels, flow, Codex…)
    Bot->>MCP: studio_job_update / kane_job_update: báo tiến độ
    MCP->>DB: cập nhật trạng thái
  end
  Bot->>MCP: content_create / kane_job_update {finished}
  MCP->>DB: lưu kết quả + ý đồ nội dung
  Srv-->>Web: màn Runs / Approvals thấy việc xong hoặc chờ duyệt
  Chu->>Web: duyệt
```

## 5. Vòng nội dung: tạo → đăng → đo → học

```mermaid
flowchart LR
  d100["Dream 100<br/>kênh mẫu, video outlier"] --> fmt["Format<br/>+ giả thuyết"]
  fmt --> idea["Ý tưởng"]
  idea --> prod["Sản xuất (kane_job)<br/>bot viết → chấm điểm → video"]
  prod --> duyet{"Chủ duyệt?<br/>(hoặc tự đăng khi đủ điểm)"}
  duyet -->|có| pub["Bot Đăng & Đo (kane-publish)"]
  pub --> fb["Facebook / IG<br/>rocketconnector"]
  pub --> lk["LinkedIn<br/>linkedin_post → Composio"]
  pub --> yt["YouTube / TikTok<br/>công cụ của bot / trình duyệt"]
  fb & lk & yt --> rec["kane_publication_set<br/>content_update (permalink)"]
  rec --> sync["Marketing đồng bộ số đo<br/>Composio / Rocket"]
  sync --> learnN["Học từ bài đăng<br/>ghi chú bai-dang, mốc 1h…28d"]
  learnN --> rank["Gold / Silver / Bronze<br/>bài học đã kiểm chứng"]
  rank -.->|"content_learnings"| prod
  rank -.->|"xếp hạng format"| fmt
```

## 6. Lưu trữ

```mermaid
flowchart TB
  subgraph sqlite["data/aios.db (SQLite, migrations 001–043)"]
    direction LR
    t1["settings<br/>(khoá API mã hoá AES-GCM)"]
    t2["agent_tasks · studio_jobs"]
    t3["mkt_* : kênh, bài, content,<br/>ad accounts/actions"]
    t4["kane_* : format, giả thuyết, việc, publication"]
    t5["crm_* · zalo_* · care_* · kt_* kế toán"]
    t6["linkedin_posts · connections"]
  end

  subgraph vault["Kho kiến thức (data/brain.yaml → các thư mục)"]
    direction LR
    v1["00–99 khu đánh số<br/>(docs/KHO-CHINH.md)"]
    v2["noi-dung/ban-thao<br/>noi-dung/bai (bai-dang)"]
    v3["video-briefs, BMC,<br/>bộ nhớ, skill kế toán"]
  end

  subgraph other["Khác"]
    o1["data/studio · flow-templates ·<br/>viral-prompts (gitignore)"]
    o2["~/.genbot<br/>bot, SOUL, bộ nhớ, khoá"]
    o3["~/.flow-mcp<br/>hồ sơ Chrome cho Flow"]
    o4[".env<br/>AIOS_ENCRYPTION_KEY…"]
  end

  o4 -.->|"giải mã"| t1
```

## 7. Triển khai cho người ngoài máy

```mermaid
flowchart LR
  user(["Người dùng ngoài"]) -->|HTTPS| cf["Cloudflare"]
  cf -->|"Tunnel (cloudflared<br/>chỉ kết nối RA ngoài)"| tun["cloudflared trên máy"]
  tun -->|"os.congty.vn"| aios["127.0.0.1:4480<br/>AIOS (web + API)"]
  tun -->|"bot.congty.vn"| gb["127.0.0.1:8799<br/>GenBot"]
  aios -->|"hỏi phiên đăng nhập<br/>(GB-SSO)"| gb
  aios -.->|"hoặc mã đăng nhập<br/>theo người (D7)"| aios
```

Server chỉ nghe `127.0.0.1`; mọi yêu cầu qua Tunnel đều tới từ loopback nên AIOS không tin "đến từ máy này" mà luôn kiểm phiên
(`docs/DEPLOY.md`). Hai vai: chủ (admin) và nhân viên.

## Tài liệu liên quan

| Phần | Tài liệu |
|---|---|
| MCP aios, vòng học nội dung | `MCP-GENBOT.md`, `SOCIAL-ANALYTICS.md`, `CONTENT-AUDIT.md` |
| Kho nội dung Kane | `CONTENT-KANE.md` |
| Video Studio, Google Flow, Thumbnail | `VIDEO-STUDIO.md`, `FLOW.md`, `THUMBNAIL.md` |
| Kết nối, Composio, LinkedIn, quảng cáo | `KET-NOI.md`, `LINKEDIN.md`, `ADS-AGENT.md` |
| Kho kiến thức, bộ nhớ | `KHO-CHINH.md`, `BO-NHO.md` |
| Jarvis, Kế toán | `JARVIS.md`, `KE-TOAN.md`, `KE-TOAN-BOTS.md` |
| Triển khai, kế hoạch | `DEPLOY.md`, `KE-HOACH.md` |

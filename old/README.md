# Open AgenticOS (AIOS-Lite)

Open AgenticOS là **hệ điều hành cho một đội agent AI của cửa hàng nhỏ**, chạy trên máy của bạn. Mỗi agent là một bot **GenBot**. Các bot dùng chung một Second Brain (thư mục ghi chú markdown của công ty), nhận việc, trả lời khách ở dạng nháp chờ bạn duyệt, viết bài, học từ số đo bài đăng. Bạn quyết định bot nào được đọc gì và làm gì; mọi hành động ra ngoài mặc định chỉ là nháp.

Lõi đủ nhỏ để đọc hiểu trong một buổi. Nghiệp vụ nằm trong **module** (Chăm sóc khách hàng, Marketing, Dream 100…): cần cái nào thì bấm **Add** cái đó.

- **Hướng dẫn sử dụng:** [docs/HUONG-DAN-SU-DUNG.md](docs/HUONG-DAN-SU-DUNG.md). **Cài đặt chi tiết:** [CAI-DAT.md](CAI-DAT.md).
- Thiết kế: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Danh mục module: [docs/MODULES.md](docs/MODULES.md). Học từng bước: [docs/lessons/](docs/lessons/README.md).
- Góp ý, báo lỗi: mở một issue trong repo của dự án.

## Năm màn chính

Ảnh chụp ở chế độ xem thử (`?mock=1`), dữ liệu giả.

| | |
|---|---|
| **Hôm nay**: việc cần bạn duyệt, việc AI đã tự làm, đội bot, số liệu kinh doanh.<br>![Hôm nay](docs/screenshots/hom-nay.png) | **Trò chuyện**: nói chuyện và giao việc cho từng bot.<br>![Trò chuyện](docs/screenshots/tro-chuyen.png) |
| **Second Brain**: ghi chú markdown của công ty, đồ thị liên kết, bot nào đọc ghi chú nào.<br>![Second Brain](docs/screenshots/second-brain.png) | **Đội AI · Bot**: nối bot GenBot, khoá, quyền, lượt chạy.<br>![Đội AI · Bot](docs/screenshots/doi-ai-bot.png) |
| **Công việc**: việc của đội, chờ duyệt, lỗi, kết quả.<br>![Công việc](docs/screenshots/cong-viec.png) | **Thiết lập lần đầu**: năm bước, bước nào cũng bỏ qua được.<br>![Thiết lập lần đầu](docs/screenshots/thiet-lap.png) |

## Cài

Cần Node.js 22 trở lên và git. Trong thư mục repo:

```bash
./install.sh                                                   # macOS (Apple Silicon)
powershell -ExecutionPolicy Bypass -File .\install.ps1          # Windows
npm run setup                                                  # máy đã có thư viện
```

Lệnh cài kiểm Node, cài thư viện (`npm ci`), tạo `.env` kèm một khoá mã hoá ngẫu nhiên, rồi chạy app và mở trình duyệt. Nó chỉ ghi vào thư mục dự án. Thứ duy nhất nằm ngoài là app GenBot (vào thư mục Ứng dụng): trình cài **hỏi trước** khi cài; chạy không có người thì bỏ qua, trừ khi bạn thêm `--yes`. Không muốn cài GenBot lúc này: `--no-genbot`. Kiểm tra máy bất cứ lúc nào: `npm run doctor`.

Lần mở đầu, trang **Hôm nay** mời bạn vào **Thiết lập lần đầu** (`/setup`):

1. Tạo brain cho công ty đầu tiên bằng năm câu hỏi.
2. Nối GenBot và kiểm bằng doctor.
3. Cài đội ba bot (Bot CSKH, Bot Nội dung, Bot Trợ lý).
4. Tuỳ chọn: cài Zalo và quét QR. Module Zalo theo giấy phép **AGPL-3.0-only** và dùng thư viện Zalo không chính thức, nick có thể bị khoá: bạn đọc và bấm đồng ý mới cài.
5. Tuỳ chọn: nối Composio (Facebook, Meta Ads, Gmail).

Bước nào cũng bỏ qua được, và làm lại được ở **Cài đặt › Thiết lập lần đầu**.

**Bản gọn.** Cài mới tự thêm bảy module: `care`, `crm`, `marketing`, `social`, `ads`, `learn`, `dream` (bốn module cần Composio, trực tiếp hoặc qua `marketing`, được thêm ngay khi bạn nối Composio). Các module khác (`zalo`, `gmail`, `kol`, `video`, `radar`, `experts`, `finance`) ở trang **Module**. Đổi danh sách bằng `AIOS_DEFAULT_MODULES` trong `.env`.

Xem thử không cần máy chủ, không cần GenBot: chạy `npm run dev:web` rồi mở http://127.0.0.1:5173/?mock=1.

## Cái gì chạy ở đâu

**Nằm trên máy của bạn, không gửi đi đâu:**

| Dữ liệu | Ở đâu |
|---|---|
| Cơ sở dữ liệu: việc, lượt chạy, bộ nhớ, hộp thư khách, dữ liệu module, nhật ký | `data/aios.db` (SQLite) |
| Second Brain: ghi chú của công ty | thư mục markdown trong `brain/` hoặc vault Obsidian bạn chọn |
| Khoá dịch vụ ngoài bạn nhập trong app (integration, khoá bot GenBot, cài đặt bí mật của module) | trong `data/aios.db`, mã hoá bằng `AIOS_ENCRYPTION_KEY` |
| Khoá trong `.env` (`AIOS_ENCRYPTION_KEY`, `COMPOSIO_API_KEY`…) | file `.env`, không đưa vào git |
| Ảnh, video, phiên Zalo, bộ nhớ đệm của module | `data/modules/<id>/` |
| Agent, skill, gói team | `agents/`, `skills/`, `teams/` |

**Đi ra ngoài, và chỉ khi bạn dùng tính năng đó:**

| Đi tới | Khi nào | Gửi gì |
|---|---|---|
| **GenBot**, rồi nhà cung cấp model bạn chọn trong GenBot (Claude, Codex, khoá API…) | mỗi lượt chạy của một bot | đề bài và phần ngữ cảnh bot được phép đọc (brain, bộ nhớ, dữ liệu module đã lọc theo quyền). GenBot chạy trên máy bạn hoặc một máy bạn trỏ tới, rồi gửi tiếp cho nhà cung cấp model |
| **Composio** (composio.dev) | module `marketing`, `ads`, `social`, `gmail`, `kol` | lệnh đọc, đăng bài Facebook, đọc quảng cáo, Gmail, YouTube, Instagram, qua tài khoản bạn nối trong Composio |
| **Apify** (apify.com) hoặc **Treg** (treg.to) | `dream`, `radar`, `social`, `experts` khi bạn bật nguồn đó | tên kênh, tên tài khoản, từ khoá cần quét; mỗi nguồn có trần chi tiêu |
| **GitHub API** (api.github.com) | `experts`, khi theo dõi chuyên gia có tài khoản GitHub | tên tài khoản GitHub công khai (và GitHub token nếu bạn nhập) |
| **Zalo** | module `zalo`, nếu bạn cài | tin nhắn của nick Zalo bạn đăng nhập |
| **Cloud của dự án** (`cloud/`, Cloudflare Workers) | khi bạn đăng nhập cloud, tải gói dữ liệu, giữ tạm ảnh hoặc video để đăng bài, ghép điện thoại | tài khoản Google, tệp bạn tải lên (tự xoá), địa chỉ đường hầm của máy. Cloud không chạy AI và không giữ dữ liệu khách |
| **Cloudflare** (`cloudflared`) | khi bạn bật nối điện thoại từ xa | đường hầm tới máy bạn |
| Các integration khác (Pancake, Botcake, Pexels, ElevenLabs, FPT.AI, fal, Higgsfield, HeyGen, Gemini) | chỉ khi bạn nhập khoá và dùng tính năng cần nó | yêu cầu tới đúng dịch vụ đó |
| **GitHub** | lúc cài, để tải GenBot | không gửi dữ liệu của bạn |

Module chỉ đọc được khoá của những dịch vụ nó khai báo trong `module.json`. Nội dung từ mạng, từ khách hay từ gói tải về được đánh dấu là dữ liệu không đáng tin trước khi vào prompt.

## Module

| Module | Cài sẵn | Làm gì |
|---|---|---|
| `care` | có | Hộp thư chung cho mọi kênh, nháp trả lời chờ duyệt, hồ sơ khách 360 |
| `crm` | có | Mỗi khách một ghi chú trong Second Brain, đơn hàng, xếp hạng khách |
| `marketing` | có, khi có Composio | Soạn, lên lịch, đăng bài Facebook Page; bình luận AI |
| `social` | có, khi có Composio | Số liệu kênh YouTube, Instagram (chỉ đọc) |
| `ads` | có, khi có Composio | Theo dõi quảng cáo Meta, chấm điểm bằng quy tắc |
| `learn` | có, sau `marketing` | Bài đã đăng thành ghi chú có số đo; sổ bài học |
| `dream` | có | Dream 100: theo dõi kênh mẫu, tìm video vượt trội |
| `zalo` | không, phải đồng ý AGPL và rủi ro khoá nick | Nick Zalo cá nhân, cấp kênh Zalo cho `care` |
| `gmail` | không | Đưa Gmail vào hộp thư của `care` |
| `kol` | không | KOL ảo giữ khuôn mặt, tạo ảnh và video |
| `video` | không | Dựng và sản xuất video cùng KOL |
| `radar` | không | Nghiên cứu thị trường hằng ngày |
| `experts` | không | Theo dõi GitHub, Reddit, X của chuyên gia, báo cáo xu hướng và ý tưởng video ngắn mỗi sáng |
| `finance` | không | P&L, dòng tiền, sổ thu chi |

Chi tiết: [docs/MODULES.md](docs/MODULES.md). Ngoài module, lõi có **Chi phí AI**, **Ngân sách AI**, **Gói Team**, **Đề xuất cải tiến**, gom trong mục **Nâng cao** của thanh bên.

## Giấy phép

- **Lõi** theo giấy phép **MIT** (file [LICENSE](LICENSE)).
- **`modules/zalo/` theo AGPL-3.0-only**, vì có mã dẫn xuất từ ZaloCRM. Toàn văn ở [modules/zalo/LICENSE](modules/zalo/LICENSE), thông báo ở [modules/zalo/NOTICE](modules/zalo/NOTICE). Không phần nào ngoài `modules/zalo` import code của nó (có test kiến trúc giữ điều này). Phát hành bản có kèm module này, hoặc chạy bản đã sửa như dịch vụ mạng, thì phải cung cấp mã nguồn của `modules/zalo`; muốn tránh, bỏ thư mục đó khỏi bản phát hành.
- Mã và thư viện của bên thứ ba (Paperclip, OpenFilm, FireRed-OpenStoryline, open-edit, video-use, ZaloCRM, các gói npm…): [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). File này phải đi kèm mọi bản đóng gói.
- Nguồn gốc từng thư mục: [docs/dev/NGUON-GOC-CODE.md](docs/dev/NGUON-GOC-CODE.md) (chờ chủ dự án xác nhận từng dòng trước khi phát hành).

---

# Cho người phát triển

### Mô hình bốn tầng và module

```
┌──────────────────────────────────────────────────────────────┐
│ TẦNG APP      web/       giao diện Preact: Hôm nay, Đội AI·Bot,│
│                          Công việc, Lịch, Trò chuyện, Brain…   │
├──────────────────────────────────────────────────────────────┤
│ MODULE        modules/   care · crm · marketing · social ·     │
│  (bấm Add)               ads · learn · dream · zalo … (SDK)   │
├──────────────────────────────────────────────────────────────┤
│ TẦNG GIAO VIỆC  src/work/   Task → Dispatcher → Engine → Run   │
├───────────────┬──────────────────┬───────────────────────────┤
│ TẦNG AGENT    │ KIỂM SOÁT TRUY CẬP │ TẦNG DÙNG CHUNG           │
│ src/agents/   │ src/access/        │ src/shared/               │
│ agent.yaml    │ ai được xem/làm gì │ Second Brain · bộ nhớ ·   │
│               │                    │ skill · bảng đội          │
├───────────────┴──────────────────┴───────────────────────────┤
│ TẦNG RUNTIME  src/runtimes/   genbot (duy nhất được dùng) · mock (test) │
└──────────────────────────────────────────────────────────────┘
```

Sáu nguyên tắc giữ cho hệ thống dễ hiểu (chi tiết ở [ARCHITECTURE.md](docs/ARCHITECTURE.md) và [bài 1](docs/lessons/01-kien-truc-aios-lite.md)):

1. Agent khai báo ở một nơi: `agents/<id>/agent.yaml` và `persona.md`.
2. Mọi lượt chạy, kể cả do module tạo, đi qua một cổng duy nhất là `src/work/engine.ts`.
3. Chỉ có một mô hình việc: Task và Run.
4. Bộ nhớ, Second Brain và skill được nạp ở cổng chạy, nên runtime nào cũng nhận như nhau.
5. `src/access/policy.ts` tính quyền, lọc ngữ cảnh gửi cho bot GenBot theo quyền, mọi thứ được ghi nhật ký.
6. Mặc định không cấp gì. Hành động ra ngoài (gửi Zalo, email, đăng Facebook) mặc định chỉ là nháp.

### Yêu cầu

| Thứ | Bắt buộc? | Ghi chú |
|---|---|---|
| Node.js 22 trở lên | Có | `node -v` phải ra v22.x. Xem `engines` trong `package.json`. |
| npm | Có | Đi kèm Node. |
| GenBot (app desktop hoặc máy chủ) | Có, để agent chạy thật | Mỗi bot bật Bot API; khoá dán ở màn **Đội AI · Bot**, lưu mã hoá trong AIOS. |

Mọi agent chạy bằng GenBot: mỗi lượt là một tin gửi tới Bot API của một bot GenBot (`POST {base_url}/hooks/api/bots/{bot_id}/messages`). Không cần cài CLI nào. Các bước nối: [docs/huong-dan-noi-genbot.md](docs/huong-dan-noi-genbot.md).

Mọi agent mẫu đi kèm repo (`agents/`, `modules/*/agents/`, `teams/`) là bot GenBot với mã bot để trống, nên hiện "Chưa nối GenBot" cho tới khi bạn điền mã bot và khoá. Thư mục `agents/` có sẵn ba bot của **Đội AgenticOS mặc định** (`teams/agenticos-doi-mac-dinh`), cấp quyền trên brain mẫu `cong-ty-b` (Trà Sen Việt): **Bot CSKH** (`bot-cskh`), **Bot Nội dung** (`bot-noi-dung`) và **Bot Trợ lý** (`bot-tro-ly`). Việc, cuộc trò chuyện hay lượt của module không chỉ định agent sẽ về Bot Trợ lý nếu nó đã có khoá, không thì về bot GenBot đầu tiên có khoá; khi chưa bot nào có khoá, thanh lệnh và trang Trò chuyện chỉ đường sang **Đội AI · Bot** thay vì báo lỗi.

Runtime `mock` (giả lập, không gọi gì ra ngoài) chỉ được dùng trong test (`NODE_ENV=test`) hoặc chế độ thử `AIOS_MOCK=1`.

Kiểm tra kết nối ở **Đội AI · Bot**: nút **Kiểm tra** ở ô Kết nối GenBot (không tạo hay đổi gì trong GenBot) và trên thẻ từng bot (gửi một tin "ping" thật, tính vào 10 lượt mỗi phút của bot). `GET /api/runtimes` chỉ liệt kê `genbot`.

### Cài đặt và chạy

Cách nhanh: `npm run setup` (hoặc `./install.sh`, `install.ps1`), xem [CAI-DAT.md](CAI-DAT.md). Cài tay:

```bash
npm install
cp .env.example .env        # mọi biến đều có mặc định, sửa nếu cần
npm run dev
```

`npm run dev` chạy hai thứ cùng lúc:

| Thành phần | Địa chỉ | Ghi chú |
|---|---|---|
| Giao diện (Vite) | http://127.0.0.1:5173 | Mở trình duyệt vào đây khi phát triển (nghe ở 127.0.0.1, nơi cookie của chủ được đặt; `localhost:5173` vẫn mở được). Mọi lời gọi `/api` được chuyển sang API. |
| API (`tsx watch`) | http://127.0.0.1:4380 | Tự khởi động lại khi bạn sửa file trong `src/`. |

Kiểm tra nhanh: `curl http://127.0.0.1:4380/api/health` trả `{"ok":true,...}`.

**Đổi cổng.** Đặt `AIOS_PORT` trong `.env` là đủ cho API và lệnh `aios`. Riêng giao diện Vite đọc `AIOS_PORT` từ **biến môi trường của shell**, không đọc `.env`, nên khi đổi cổng hãy chạy `AIOS_PORT=4391 npm run dev` để Vite chuyển `/api` đúng nơi.

#### Chạy bản build (một cổng)

```bash
npm run build
npm start
```

`npm run build` biên dịch TypeScript sang `dist/` và đóng gói giao diện vào `dist/web/`. `npm start` chạy `node dist/src/main.js` và phục vụ cả API lẫn giao diện ở **cùng một cổng** (mặc định http://127.0.0.1:4380). Khi chạy bản build, module cũng được nạp từ `dist/modules/`, vì vậy **sau khi thêm hoặc sửa module phải build lại** rồi mới `npm start`.

#### Cấu hình trong `.env`

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `AIOS_PORT`, `AIOS_HOST` | `4380`, `127.0.0.1` | Địa chỉ nghe. Chỉ nghe trên máy này theo mặc định. |
| `AIOS_TOKEN` | (trống) | Nếu đặt, mọi lời gọi API phải kèm `Authorization: Bearer <token>`. |
| `AIOS_ALLOWED_ORIGINS` | (trống) | Thêm origin được phép gửi yêu cầu ghi (cách nhau bằng dấu phẩy), khi mở giao diện qua một địa chỉ khác `Host` của máy chủ. |
| `AIOS_OWNER_PAIRING` | (bật) | `off` để không in mã đăng nhập chủ ra terminal khi chỉ dùng `AIOS_TOKEN`. Xem [docs/dev/OWNER-AUTH.md](docs/dev/OWNER-AUTH.md). |
| `AIOS_MAX_PARALLEL` | `3` | Số lượt agent chạy cùng lúc trên toàn hệ thống. |
| `AIOS_DATA_DIR` | `./data` | Nơi chứa `aios.db` (SQLite) và dữ liệu module. |
| `AIOS_SKILLS_DIRS` | `./skills` | Thư viện skill (nhiều thư mục thì ngăn bằng dấu phẩy). |
| `AIOS_MAX_DELEGATION_DEPTH`, `AIOS_MAX_CHILDREN_PER_RUN` | `3`, `5` | Giới hạn giao việc giữa các agent. |
| `AIOS_RUN_TIMEOUT_SEC` | `900` | Thời gian tối đa một lượt chạy. |
| `AIOS_DEFAULT_MODULES` | bảy module của bản gọn | Module cài sẵn ở lần chạy đầu (`off` để không cài gì). Không bao giờ gồm `zalo`. |

Khoá bí mật (khoá API, token) chỉ nằm trong `.env` (đã có trong `.gitignore`) và không bao giờ đi vào prompt hay nhật ký. `.env.example` liệt kê đủ các khoá, tất cả để trống. Trình cài (hoặc lần chạy đầu, nếu chưa có `AIOS_ENCRYPTION_KEY`) tạo một khoá ngẫu nhiên trong `.env` để mã hoá khoá và dữ liệu nhạy cảm lưu trong `data/`.

### Bước đầu tiên

1. **Mở Hôm nay.** Vào http://127.0.0.1:5173. Mục **Cần bạn** ở đầu trang gom mọi thứ cần bạn xử lý: việc chờ duyệt, việc thất bại, nháp trả lời khách của module. Bên dưới là số liệu kinh doanh của các module đã thêm (doanh thu và chi phí, hiệu quả nội dung, bán hàng qua Zalo) theo kỳ 7/30/90 ngày.
2. **Nối một bot rồi giao việc.** Mở **Đội AI · Bot**, bấm **Sửa** và **Đổi khoá** trên thẻ **Bot Trợ lý** (hoặc **Thêm bot GenBot**), điền mã bot và dán khoá, bấm **Kiểm tra**. Nút **Lượt chạy, quyền** trên thẻ mở lượt chạy, cuộc trò chuyện và quyền brain/module của bot. Vào **Công việc**, bấm **Tạo việc**, chọn bot đó, gõ một yêu cầu. Trạng thái đi từ `queued` sang `running` rồi `done`; xem lượt chạy ở trang chi tiết.

   Cùng việc đó bằng dòng lệnh (khi API đang chạy):

   ```bash
   npm run aios -- task "Tóm tắt mục tiêu quý này" --agent bot-tro-ly --wait
   ```

   Khi dạy học không có GenBot: chạy với `AIOS_MOCK=1` và tạo một agent `runtime: mock` (ví dụ thư mục `agents/thu-mock/` với `name: Thử` và `runtime: mock` trong `agent.yaml`). Runtime `mock` hiểu vài từ khoá để bạn xem hệ thống phản ứng: thêm `#memory:điều cần nhớ` để agent ghi bộ nhớ, `#review` để việc dừng ở trạng thái chờ duyệt, `#delegate:<id-agent>` để giao việc con, `#fail` để thử lỗi.
3. **Thêm một module.** Cài mới đã có sẵn `care`. Vào **Module**, bấm **Thêm** ở một module khác (ví dụ `gmail`), giữ ô "cài agent mẫu". Menu **Sales** hiện ra ngay, không cần khởi động lại. Cùng việc đó bằng dòng lệnh:

   ```bash
   npm run aios -- module list
   npm run aios -- module add care --agents
   ```

   Gỡ bằng `npm run aios -- module remove care`: module tắt nhưng dữ liệu còn nguyên. Chỉ nút **Xoá dữ liệu** (phải gõ lại tên module) mới xoá bảng.
4. **Làm module của riêng bạn.** `npm run aios -- module new ten-module` tạo khung từ `modules/_template/`. Xem [bài 7](docs/lessons/07-viet-module-tu-template.md).

### Cấu trúc thư mục

```
AIOS-Lite/
├── agents/<id>/        agent.yaml + persona.md: mỗi thư mục là một agent
├── skills/<id>/        SKILL.md: thư viện skill dùng chung
├── brain/              Second Brain mẫu (có thể trỏ sang vault Obsidian thật)
├── config/
│   ├── brain.yaml      các thư mục Second Brain
│   └── connections.yaml  MCP, khoá API, Composio (chỉ ghi TÊN biến .env)
├── modules/<id>/       care · crm · marketing · social · ads · learn · dream · zalo · gmail · kol · video · radar · finance · _template
│   └── _lib/           mã dùng chung cho module (không phải module)
├── workspaces/<agent>/ thư mục làm việc của từng agent (không đưa vào git)
├── data/               aios.db và dữ liệu module (không đưa vào git)
├── src/
│   ├── core/           cấu hình, DB, sự kiện, kiểu dữ liệu, che khoá bí mật
│   ├── agents/         schema agent.yaml (zod) và registry
│   ├── access/         policy (tính quyền), connections, audit
│   ├── runtimes/       genbot (động cơ duy nhất) · mock (test và AIOS_MOCK=1)
│   ├── shared/         brain · memory · skills · board · context builder
│   ├── work/           tasks · runs · engine · dispatcher · directives · team · scheduler · chat
│   ├── modules/        Module SDK, loader, manager (Add/Remove/Purge)
│   ├── api/            server Hono và các route /api/*
│   ├── cli/            lệnh `aios`
│   └── main.ts         lắp ráp mọi dịch vụ và khởi động
├── web/src/            giao diện Preact (trang lõi + chỗ cắm cho module)
├── scripts/            công cụ phụ (kiểm tra nguồn gốc mã)
├── cloud/              dịch vụ cloud của dự án (Cloudflare Workers): đăng nhập, gói dữ liệu, ghép điện thoại
├── mobile/             app điện thoại (Expo)
├── spikes/voice/       thử nghiệm giọng nói, chưa nối vào app
├── test-fixtures/      GenBot giả dùng trong test runtime
└── docs/               tài liệu thiết kế và bài học
```

### Các lệnh hay dùng

| Lệnh | Việc làm |
|---|---|
| `npm run setup` | Cài một lệnh: thư viện, `.env`, GenBot, rồi chạy app ([CAI-DAT.md](CAI-DAT.md)) |
| `npm run doctor` | Kiểm tra máy (`aios doctor`): Node, cổng, GenBot, bot, yt-dlp, ffmpeg, cloudflared, git của brain; mỗi mục thiếu có một dòng cách sửa |
| `npm run dev` | Chạy API (:4380) và giao diện (:5173) ở chế độ phát triển |
| `npm run build` | Biên dịch server và đóng gói giao diện vào `dist/` |
| `npm start` | Chạy bản build ở một cổng |
| `npm test` | Toàn bộ test (Vitest cho server và web, test của `scripts/`, kiểm tra nguồn gốc mã) |
| `npm run test:unit` | Chỉ phần Vitest |
| `npx vitest run modules/care` | Test của một module (hoặc một thư mục bất kỳ) |
| `npm run typecheck` | Kiểm tra kiểu cho cả server và web |
| `npm run aios -- <lệnh>` | Điều khiển AIOS-Lite đang chạy (xem dưới) |

Lệnh `aios` nói chuyện với API đang chạy (đọc `AIOS_HOST`, `AIOS_PORT`, `AIOS_TOKEN` từ `.env`), trừ `module new` chạy được khi chưa bật server:

```
npm run aios -- agents                                   liệt kê agent
npm run aios -- task "<yêu cầu>" [--agent id] [--wait]   giao việc (--wait: chờ kết quả)
npm run aios -- tasks [--status queued,running] [--limit 20]
npm run aios -- memory add "<nội dung>" [--agent id] [--pin]
npm run aios -- memory search <từ khoá>
npm run aios -- brain search <từ khoá>                   tìm trong Second Brain
npm run aios -- module list | add <id> [--agents] [--accept-license] | remove <id> | new <id>
npm run aios -- doctor [--probe]                         kiểm tra máy (chạy được khi chưa bật server)
```

Lưu ý: `npm test` đọc thư mục `agents/` thật để kiểm tra các agent mẫu, nên nếu bạn tạo hoặc xoá agent trong thư mục này, một vài test về "agent mẫu" có thể báo lệch. Hãy thử trên bản sao hoặc đặt `AIOS_AGENTS_DIR` sang thư mục khác khi chạy ứng dụng.

### Integrations (Pancake, Botcake, Composio…)

Vào **Kết nối → Integrations**, nhập key, bấm **Lưu & kiểm tra**. Sau đó vào **Đội AI · Bot → thẻ bot → Lượt chạy, quyền → Quyền → Integration** để chọn mức quyền: Tắt, Chỉ đọc, Hỏi trước, hoặc Đọc & ghi. Agent gọi lệnh qua tool MCP `aios-integrations`, mà bot GenBot không có (luồng Bot API bị nhốt, không MCP): hiện chỉ code của module (đồng bộ, bảng số liệu) dùng được integration. Lệnh chờ duyệt nằm ở tab **Chờ duyệt** và ở mục **Cần bạn**. Chi tiết: `docs/ARCHITECTURE.md` §5.3b.

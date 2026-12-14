# 11 — Kiến trúc backend spa: Postgres, S3, API v1

> **Ghi chú (12/2026):** AIOS đã bỏ hẳn SQLite. Mọi bảng nằm ở Postgres; migration ở `apps/server/src/modules/spa/db/migrations/`
> (spa) và `apps/server/src/pg/migrations/` (lõi). Phần dưới mô tả thiết kế ban đầu trên SQLite, giữ làm tham khảo.

Trạng thái: **v2**, đã sửa theo review của Codex (gpt-6-astra) ngày 08/12/2026. Bước 0, 1 xong; **production đã chạy Postgres từ 08/12/2026** (cắt chuyển một máy, xem cuối mục 7). Bước 2–3 chưa bắt đầu. Chưa commit.

## 1. Hiện trạng (đo ngày 08/12/2026)

- Cả AIOS dùng một file `data/aios.db` qua `better-sqlite3` (`apps/server/src/db.ts`), migration SQL thuần
  `apps/server/src/migrations/NNN_*.sql` (69 file, 177 bảng). ~2.000 `.prepare()` trong 151 file, tất cả **đồng bộ**.
- Module spa: `apps/server/src/modules/spa/**`, ~7.000 dòng, 413 `.prepare()`, 50 transaction, migration `060`–`069`.
- File runtime ghi thẳng vào `data/` qua `ctx.dataDir`. API `/api/spa/*`, chưa version, chưa OpenAPI.

## 2. Ranh giới (quyết định)

- **Chỉ spa chuyển sang Postgres.** Studio, brain, zalo, GenBot, agent task… vẫn SQLite (công cụ một máy).
  Không có FK/JOIN trực tiếp từ bảng spa sang CRM/care/marketing.
- **Postgres sở hữu:** toàn bộ `spa_*`, RBAC spa, audit, idempotency, và bảng Better Auth `ba_*`
  (`spa_staff_login.ba_user_id` FK tới `ba_user`, `068_spa_auth.sql:57`).
- **Phụ thuộc chéo phải xử lý bằng adapter, không bằng transaction chung:**
  - Passcode AIOS: tạo nhân viên gọi `setPassword()` trong transaction spa (`team/repo.ts:253`). Hướng: credential
    nhân viên spa chuyển hẳn sang Better Auth trên Postgres; passcode AIOS chỉ còn cho chủ máy/desktop.
  - Dựng actor (`team/actor.ts:88`) đọc session AIOS → tách "xác thực" (AIOS/Better Auth) khỏi "tra quyền spa" (Postgres).
  - Bot/agent task (`bots/team.ts`) đọc `bots`, `agent_tasks` ở SQLite và khách spa ở Postgres: adapter hai nguồn, chỉ đọc.
- **Không dual-write, không bật Postgres ở production theo từng bảng/route.** Production dùng adapter legacy cho
  TOÀN spa đến ngày cắt chuyển; nhánh Postgres chỉ chạy trong test/staging.
- **Bỏ hỗ trợ SQLite cho spa sau cắt chuyển** (không duy trì hai dialect lâu dài). Adapter legacy giữ nguyên code
  SQLite đồng bộ hiện có, chỉ bọc async ở biên service; **không** bọc Kysely quanh `ctx.db` dùng chung (transaction
  async trên connection chung sẽ cuốn cả lệnh AIOS khác vào rồi rollback theo).
- **Tenant:** hiện chỉ một doanh nghiệp, nhiều chi nhánh (`branch_id` đã có). Hoãn `tenant_id`; khi cần multi-tenant
  thì thiết kế xuyên actor, query, unique/FK, idempotency, S3 — không chỉ thêm cột mặc định.

## 3. Công cụ

| Việc | Chọn | Ghi chú |
|---|---|---|
| Truy cập DB | **Kysely 0.29 + `pg`** | Mã thiên về SQL, nhiều aggregate. Một driver duy nhất (`pg`). |
| Kiểu bảng | `kysely-codegen --verify` trong CI (sau khi có DB staging) | Migration Postgres là nguồn chuẩn; tạm viết tay `schema.ts` ở bước 0. |
| Test nhanh | **PGlite** qua `PGliteDialect` có sẵn trong Kysely 0.29 | Một connection; không thay test Postgres thật nhiều connection. |
| Test đồng thời | Postgres 17 thật (docker/CI), bật bằng `SPA_TEST_PG_URL` | Hai connection, lock, retry serialization. |
| Object storage | `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | S3 / R2 / MinIO. |
| OpenAPI | `@hono/zod-openapi` (Zod 4, Hono ≥4.10 — repo đang Zod 4.6, Hono 4.13) | Schema shared có transform/coerce: tách wire input / parsed / response, kiểm bằng test sinh spec. |

## 4. Quy ước dữ liệu Postgres (codec bắt buộc)

- **Tiền:** `bigint` (đồng). Driver trả chuỗi → codec đổi sang `number`, **ném lỗi nếu vượt safe integer**
  (không để `Number.isFinite("100000")` thành 0 như `shared/order.ts:274`). Phép cộng dồn cũng kiểm safe integer.
- **Số lẻ** (`qty`, %, quy đổi đơn vị): `numeric(p,s)` với precision/scale và quy tắc làm tròn ghi rõ theo cột.
- **Boolean:** `boolean`; bỏ so sánh `=== 1` (`actor.ts:60`).
- **JSON:** `jsonb`; bỏ giả định luôn là string (`bots/settings.ts:15`).
- **Thời gian:** phân biệt *instant* (`timestamptz`), *ngày lịch* (`date`), *giờ nghiệp vụ*. DTO trả ISO có offset
  `+07:00` theo `03-api-spec.md:10`. Báo cáo theo `Asia/Ho_Chi_Minh`, khoảng `[đầu kỳ, đầu kỳ kế tiếp)`.
- **Sinh mã:** `UPDATE spa_seq SET next = next + 1 … RETURNING next - 1` (giữ ngữ nghĩa trả giá trị trước khi tăng);
  khi import đặt counter = max(mã đã dùng) + 1.
- **Lỗi ràng buộc:** map theo mã (`23505` unique → 409, `23503` FK → 409/422), không regex chuỗi.

## 5. Đồng thời và chống mất tiền (đi cùng từng command, không để sau)

Postgres mặc định `READ COMMITTED`: "đọc → kiểm → ghi" phải có khoá. Mỗi command tiền:

| Tình huống | Vị trí hiện tại | Cách xử lý |
|---|---|---|
| Hai lần thu vượt nợ | `order/repo.ts:726` | `SELECT … FOR UPDATE` đơn trước khi kiểm; cùng quy tắc cho pay/refund/cancel/edit. |
| Hoàn vượt số đã thu, đối ứng hai lần | `order/repo.ts:753` | Kiểm sau khoá + UNIQUE `reverses_payment_id`. |
| Hai lượt dùng buổi cuối | `card/repo.ts:606` | Khoá card/items theo thứ tự ổn định hoặc `UPDATE … WHERE used < total RETURNING`. |
| Tiêu ví ghi đè số dư | `card/repo.ts:990` | Trừ nguyên tử có điều kiện đủ số dư, cùng transaction với payment + ledger. |
| Post/void phiếu kho hai lần | `stock/repo.ts:389,438` | Khoá chứng từ + tồn; trạng thái chuyển có điều kiện. |
| Hai lịch trùng KTV | `appointment/repo.ts:200` | Khoá hàng KTV hoặc exclusion constraint trên khoảng giờ. |

- Retry toàn transaction khi gặp `40001`/`40P01` (tối đa 3 lần, có jitter).
- **Idempotency** (bảng `spa_idempotency` đã có, `063_spa_order.sql:141`; code hiện đọc → chạy → ghi, không nguyên tử,
  `order/routes.ts:68`): claim key (UNIQUE) **trong cùng transaction** với tác động nghiệp vụ và response; scope theo
  người gọi + operation chuẩn hoá (không theo URL); lưu hash payload, khác payload → 422; replay sau khi kiểm quyền;
  hết hạn 24h. Áp cho: tạo đơn có thanh toán, thu, hoàn, trừ buổi (`/cards/:id/use` hiện chưa có), tiêu ví, phiếu thu tay, kho.
- Audit ghi **trong cùng transaction** với thay đổi (hiện customer audit sau khi commit, `customer/routes.ts:107`).
  Role DB runtime không có quyền UPDATE/DELETE `spa_audit_log`; không đặt trigger cấm UPDATE lên bảng usage (void hợp lệ).

## 6. Lỗi có sẵn phát hiện khi review — đã sửa hết (08/12/2026), cả SQLite lẫn Postgres

1. **Trùng mã phiếu thu:** `order/repo.ts:471` sinh `PT-` từ counter `cash`, `finance/repo.ts:226` sinh `PT-` từ
   counter `cash_in` → `spa_cash_entry.code` UNIQUE sẽ nổ khi cả hai đường cùng dùng. Hợp nhất về một counter.
2. Thanh toán bằng `tk_tra_truoc` không trừ ví (`order/repo.ts:485`), endpoint tiêu ví chỉ ghi ledger
   (`card/routes.ts:130`) — trái `04-business-rules.md:90`.
3. Hoàn tiền vượt ngưỡng chưa qua `approvals` (`04-business-rules.md:45` vs `order/repo.ts:777`).
4. Mã lịch random kiểm-rồi-chèn (`appointment/repo.ts:513`); `usage.seq = used + 1` lệch sau void.
5. Gộp khách (`mergeCustomers`): hồ sơ giữ lại đã có hồ sơ y tế thì `saveMedical` ghi đè cả bản ghi bằng patch chỉ gồm ô cần
   lấp → các ô đang có thành NULL (cả hai backend).

Cách đã sửa:
1. Một bộ đếm `cash_in` (PT-) / `cash_out` (PC-), migration 070.
2. `spa_payment.prepaid_card_id` (migration 072): thu `tk_tra_truoc` bắt buộc chọn ví của khách, trừ ví cùng transaction;
   đối ứng/hoàn cộng lại ví; phiếu ví **không** sinh phiếu quỹ (tiền đã vào quỹ lúc bán thẻ). Bỏ endpoint tiêu ví riêng.
   Phiếu `tk_tra_truoc` cũ từ MySpa không sửa ngược.
3. Không có hệ thống approvals dùng được cho spa → khoản hoàn > `SPA_REFUND_APPROVAL_THRESHOLD` (mặc định 5.000.000đ) cần
   quyền `order.refund.approve` (migration 073, gán nhóm Quản trị), thiếu → 403 `refund_approval_required`; audit ghi ai duyệt.
4. Mã lịch tuần tự `LH-<n>` từ `spa_seq.appointment` (migration 075; mã 4 ký tự cũ giữ nguyên);
   `usage.seq = MAX(seq của item, kể cả buổi đã huỷ) + 1`.
5. Gộp chỉ lấp ô trống của hồ sơ giữ lại; ô đang có giữ nguyên.

## 7. Lộ trình

### Bước 0 — Nền Postgres + lát cắt đầu tiên (tạo khách & đọc hồ sơ)
| Commit | Nội dung |
|---|---|
| 0.1 | Tài liệu này (ADR). |
| 0.2 | `SpaStore` (interface async) + adapter legacy bọc repo SQLite hiện có; route `POST /customers`, `GET /customers/:id` gọi qua store. Không đổi SQL. |
| 0.3 | Test HTTP khoá hành vi tạo/đọc khách (chuẩn hoá phone, trùng 409, tags, 401/403). |
| 0.4 | `modules/spa/db/`: config backend tường minh (`SPA_DB_BACKEND=legacy|postgres`, URL `postgres://`/`postgresql://`; sai → dừng khởi động; production chưa cho `postgres`), Kysely + `pg` pool, migrator, harness PGlite. |
| 0.5 | Migration Postgres tối thiểu (branch, staff, role/permission, seq, audit, customer group/source/tag, customer) + codec. |
| 0.7 | Store Postgres cho tạo/đọc khách: một transaction gồm counter, customer, tags, audit; map `23505`. |
| 0.8 | Bộ test hợp đồng chạy trên cả legacy và Postgres; test hai connection (tạo trùng phone, counter) khi có `SPA_TEST_PG_URL`. |

(0.6 — tách actor/identity — làm ngay đầu bước 1 vì cần trước khi bất kỳ route nào chạy thật trên Postgres.)

**Trạng thái bước 0 (08/12/2026):** xong 0.1–0.5, 0.7, 0.8; chưa commit.
- Mã: `apps/server/src/modules/spa/db/` (config, codec, schema, pg, migrations/0001_foundation, testkit) và
  `modules/spa/customer/store.ts`; route `POST /customers`, `GET /customers/:id` đi qua store.
- Production vẫn legacy. `SPA_DB_BACKEND=postgres` hiện làm server dừng khởi động (`assertSpaBackendServable`).
- Thay đổi hành vi duy nhất trên legacy: audit "create" khách nay cùng transaction với việc tạo.
- Test: `apps/server/src/modules/spa/db/db.test.ts`, `customer/store.test.ts` (cùng bộ trên SQLite và PGlite).
  Test nhiều kết nối cần Postgres thật:
  `SPA_TEST_PG_URL=postgres://user@127.0.0.1:5432/db npx vitest run src/modules/spa/customer/store.test.ts`
  (đã chạy qua trên Postgres 16; mỗi lần tạo schema `spa_test_*` riêng rồi xoá).
- Ghi nhớ cho importer: cột SQLite mặc định `datetime('now')` (audit, staff.created_at…) là giờ UTC **không** ghi offset;
  `spa_customer.created_at` từ dữ liệu cũ đã có `+07:00`.

### Bước 1 — Chuyển toàn bộ spa trên Postgres (test/staging)
Thứ tự: identity/actor → catalog → customer còn lại → command đơn/thẻ/tiền/kho **theo cây lời gọi**
(tạo/thu đơn kéo theo phát hành thẻ + hoa hồng; trừ buổi kéo theo đơn + usage + kho + lịch; merge khách kéo theo mọi bảng)
→ appointment → báo cáo/agent readers → team CRUD/bots. Service mở transaction; hàm ghi bên trong **bắt buộc** nhận `trx`,
không tự mở transaction. Mỗi command: một commit chuyển + một commit test đồng thời/lỗi giữa transaction.

**Trạng thái bước 1 (08/12/2026):** xong, chưa commit. Production vẫn legacy (SQLite).
- Mọi lát cắt có khuôn `repo.ts` (SQLite) + `pg.ts` (Kysely) + `store.ts`; `PgImpl<Ops>` bắt lệch chữ ký lúc biên dịch.
  Sổ đăng ký `modules/spa/stores.ts`: customers, catalog, orders, finance, cards, stock, appointments, ops (agent tools/MCP),
  team (nhân viên, quyền, actor, đăng nhập), bots, idempotency. Route chỉ còn import lớp lỗi/kiểu từ repo.
- Migration Postgres: `0001_foundation` + `0002_all_slices` (53 bảng `spa_*`/`ba_*`, khớp danh sách bảng SQLite).
- Đồng thời: khoá hàng theo thứ tự ở mục 5 hoặc UPDATE có điều kiện; idempotency scope theo operation
  (`order.pay:<id>`, `card.use:<id>`, `stock.post:<id>`, `cash.create`, `staff.commission.pay:<id>`…), giữ chỗ + nghiệp vụ
  + kết quả cùng một transaction. Audit cùng transaction với nghiệp vụ trên cả hai backend.
- Test (08/12/2026, Postgres 16 thật qua `SPA_TEST_PG_URL`): typecheck sạch; `src/modules/spa` + `src/auth` 375/375,
  chạy lại 3 lần đều xanh; toàn repo 1292 qua, 1 đỏ có từ trước (`marketing/analysis`, không liên quan).
  Bộ hợp đồng chạy cùng test trên SQLite và PGlite; test nhiều kết nối chứng minh: thu/hoàn đồng thời không vượt nợ/đã thu,
  đối ứng một phiếu chỉ một lần, trừ buổi cuối chỉ một lần, tiêu ví không âm, post/void phiếu kho một lần, lịch cùng KTV
  cùng giờ chỉ một lịch, mã PT-/DV-/SP-/khách liền mạch, cùng Idempotency-Key chỉ chạy nghiệp vụ một lần.
- Thay đổi hành vi trên CẢ HAI backend: idempotency khác payload → 422, khác người gọi → 409, lỗi nghiệp vụ không giữ khoá;
  phiếu quỹ tay và chốt hoa hồng nhận Idempotency-Key; lỗi khoá ngoại → 422 thay vì 500.
- Khác biệt chỉ ở Postgres (cố ý): kiểm khuôn ngày/FK chặt hơn (422); cắt ngày báo cáo theo giờ VN (SQLite cắt theo UTC — sai
  với phiếu 0h–7h); thời điểm không kèm múi giờ hiểu là giờ VN; tie-break thứ tự thay cho rowid; thẻ/ví quá hạn được đánh dấu
  "expired" bằng transaction riêng sau khi lệnh lỗi 409.
- Việc còn mở của bước 1 đã làm xong khi cắt chuyển: nối Better Auth (ctx.spaLogin → createAuth); cột `ord` (identity, thứ tự
  chèn) cho 7 bảng sổ thay `ctid`; `migration/verify` giữ là đối soát của lần nạp MySpa → SQLite (đối soát SQLite → Postgres
  nằm trong importer); bộ nạp MySpa từ chối ghi `data/aios.db` khi `SPA_DB_BACKEND=postgres`.

**Cắt chuyển (08/12/2026, máy chính, một tiến trình AIOS):**
- Postgres 16 Homebrew (`brew services`), DB `lenxy_spa`, `.env`: `SPA_DB_BACKEND=postgres`, `SPA_DATABASE_URL`.
- `main.ts` mở Postgres qua `db/runtime.ts` (kết nối + migration lúc khởi động; hỏng → dừng), gắn `ctx.spa`, `ctx.spaLogin`.
  `spaRoutes` kiểm backend đang gắn khớp cấu hình (`assertSpaBackendMatches`). Pool có `on('error')` để kết nối rảnh bị cắt
  không làm sập server.
- Chép: `npm run spa:db -- import <snapshot> <url>` — 1.720 hàng / 53 bảng, so từng hàng, 89 khoá ngoại, bất biến tiền/thẻ/kho:
  khớp. So bảng `spa_*`/`ba_*` của `data/aios.db` sau khi server chuyển với snapshot: không khác (không mất ghi).
- Sao lưu SQLite trước cắt chuyển: `data/backup-pre-postgres-2026-12-08T10-27-30-962Z.db`. Sao lưu Postgres:
  `npm run spa:db -- backup` → `data/backups/` (đã thử khôi phục). Lịch hằng ngày 02:00 qua launchd
  (`com.lenxy.spa-backup`, `apps/server/scripts/spa-backup.sh`), giữ 30 bản. Chưa có PITR/bản sao ngoài máy.
- Test (Postgres 16 thật, `SPA_TEST_PG_URL`): toàn server 1318 qua ×3 lần, chỉ còn 1 đỏ có từ trước (`marketing/analysis`).
  Test nhiều kết nối nay tạo một DATABASE riêng mỗi lần (schema riêng bị introspection của Migrator đụng nhau).
- Sửa thêm khi chạy tải: phiên Google đầu tiên đồng thời của cùng tài khoản có thể ra `not_staff` → khoá tư vấn theo ba_user.

### Bước 2 — Object storage
`BlobStore { createUploadUrl, finalize, createDownloadUrl, delete }`, bản Local (có route phục vụ có xác thực) và S3.
Vòng đời: upload intent → presigned PUT → finalize (HEAD kiểm size/type) → `ready`; dọn upload mồ côi; xoá có retry.
Bucket private, key do server sinh, kiểm quyền hồ sơ ở cả cấp URL upload/download, CORS, giới hạn size/MIME.
Hồ sơ y tế (văn bản cấu trúc) ở lại DB; chỉ ảnh/tệp lên blob.

### Bước 3 — API v1
`/api/v1/spa/*` bằng `@hono/zod-openapi`, sinh `openapi.json` + client cho web. Cập nhật guard Google
(`auth/index.ts:31,153` chỉ nhận `/api/spa`). `/api/spa/*` cũ giữ hợp đồng cũ (`{items,total,page,size}`) qua adapter;
v1 dùng cursor. `If-Match` dựa trên cột `version` trong DB.

### Bước 4 — Cắt chuyển và vận hành
- Entrypoint/profile `spa` riêng (không kéo các daemon AIOS khi chạy nhiều instance); pool budget, timeout, graceful drain;
  migration chạy một nơi; `/healthz` (liveness) và `/readyz` (DB + S3). Tắt `localTrust` (`auth/config.ts:38`) trên cloud.
- Runbook: chặn ghi spa → snapshot SQLite ổn định → import danh sách bảng tường minh (gồm `ba_*`) → nâng counter →
  đối soát **theo thực thể** (payment↔cash, order↔lines/payments, card↔usages, ví↔ledger, tồn↔moves, orphan, counter, tài khoản)
  so với snapshot hiện hành (không dùng số cố định của `migration/verify`) → đổi backend.
  Sau khi Postgres nhận ghi mới, quay lui = khôi phục bản sao Postgres, **không** đổi URL về SQLite cũ.
- FK bổ sung cho các cột cố ý bỏ FK (`063_spa_order.sql:74`…): xử lý dữ liệu mồ côi trước. Seed không ghi đè dữ liệu đang dùng.
- Backup `pg_dump` hằng ngày + PITR; diễn tập restore theo RPO/RTO. Role DB tách migration/runtime.
- `docker-compose.spa.yml`: Postgres 17 + MinIO cho dev.

## 8. Câu hỏi còn mở
- Nơi host (VPS tự quản / Supabase-Neon / AWS) → R2 hay S3, cách backup.
- Lỗi có sẵn ở mục 6: sửa trước hay trong lúc chuyển từng command.

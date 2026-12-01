# Open AgenticOS cloud

Dịch vụ nhỏ chạy trên Cloudflare Workers, D1 và R2. Nó chỉ làm ba việc:

1. Biết bạn là ai: đăng nhập Google, phiên đăng nhập, quản lý người dùng.
2. Cho bạn tải gì: kho gói dữ liệu có chữ ký.
3. Giữ tạm ảnh, video đăng bài để các nền tảng mạng xã hội lấy được.
4. Máy của bạn ở đâu: địa chỉ đường hầm của máy và vé ghép, để điện thoại tìm tới máy (dữ liệu không đi qua cloud).

Cloud không chạy AI và không giữ dữ liệu khách của shop. Mọi thứ nặng vẫn chạy trên máy của chủ shop.

## Cấu trúc

```
cloud/
  wrangler.jsonc          cấu hình Worker, D1, R2, cron
  migrations/             lược đồ D1, chạy theo thứ tự
  src/
    index.ts              điểm vào Workers (fetch + cron)
    app.ts                dựng Hono app
    env.ts                giao diện Env: db, kho tệp, đồng hồ, số ngẫu nhiên, fetch
    config.ts             đọc biến môi trường
    platform/             nối Env với D1, R2
    http/                 lỗi, middleware phiên, giới hạn tần suất
    auth/                 xác minh ID token Google, phiên, luồng đăng nhập máy tính
    routes/               các đường API
    db/                   câu lệnh D1
    services/             xoá tài khoản, dọn dẹp định kỳ
  test/                   bộ khung test (D1, R2 trong bộ nhớ, khoá Google giả)
```

Code nghiệp vụ chỉ dùng nền tảng qua `Env` (`src/env.ts`). Muốn chạy bằng Node thì viết một `Env` khác (better-sqlite3, S3), không phải sửa route.

## Chạy cục bộ

```sh
cd cloud
npm install
npm run db:migrate:local      # tạo bảng trong D1 cục bộ (.wrangler/state)
npm run dev                   # wrangler dev với DEV_MODE=1
npm test                      # vitest, chạy trong workerd, không gọi mạng
npm run typecheck
```

`npm run dev` bật `DEV_MODE`. Chế độ này chỉ có tác dụng khi request tới `localhost` hoặc `127.0.0.1`, và mở thêm:

- `POST /auth/dev` với `{ "email": "…" }`: đăng nhập không qua Google, để thử luồng cục bộ. Email nằm trong `ADMIN_EMAILS` sẽ là quản trị viên, ví dụ `npx wrangler dev --var DEV_MODE:1 --var ADMIN_EMAILS:ban@example.com`.

Không bao giờ đặt `DEV_MODE` trên bản chạy thật.

## Dựng trên Cloudflare

Các bước dưới đây cần tài khoản Cloudflare và Google Cloud thật.

### 1. D1

```sh
npx wrangler d1 create agenticos-cloud
```

Chép `database_id` vào `wrangler.jsonc`, rồi tạo bảng:

```sh
npx wrangler d1 migrations apply DB --remote
```

### 2. R2

```sh
npx wrangler r2 bucket create agenticos-cloud
```

Đường dẫn tải lên, tải về được ký bằng API S3 của R2, nên cần một khoá API R2:

1. Cloudflare dashboard › R2 › Manage R2 API Tokens › Create API token, quyền Object Read & Write, giới hạn vào thùng `agenticos-cloud`.
2. Ghi `R2_ACCOUNT_ID` (mã tài khoản Cloudflare) và `R2_BUCKET_NAME` vào `vars` trong `wrangler.jsonc`.
3. Đặt hai secret:

```sh
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
```

Không mở công khai thùng chứa. Mọi đường đọc đều là đường dẫn ký sẵn có hạn.

### 3. Google client id

Trong Google Cloud Console › APIs & Services › Credentials, tạo OAuth client:

| Loại | Dùng cho | Ghi vào |
|---|---|---|
| Web application | Đăng nhập trên máy tính (`/auth/web/*`) và web | `GOOGLE_WEB_CLIENT_ID`, secret `GOOGLE_WEB_CLIENT_SECRET` |
| iOS | App Expo trên iPhone | thêm vào `GOOGLE_CLIENT_IDS` |
| Android | App Expo trên Android | thêm vào `GOOGLE_CLIENT_IDS` |

Với client web, thêm Authorized redirect URI là `https://<tên miền của Worker>/auth/web/callback`, và đặt `PUBLIC_URL` đúng tên miền đó.

```sh
npx wrangler secret put GOOGLE_WEB_CLIENT_SECRET
```

`GOOGLE_CLIENT_IDS` là danh sách client id được chấp nhận làm `aud` của ID token, cách nhau bằng dấu phẩy. Client web tự được thêm vào danh sách.

### 4. Quản trị viên đầu tiên

Đặt `ADMIN_EMAILS` (cách nhau bằng dấu phẩy). Ai đăng nhập bằng email trong danh sách sẽ thành quản trị viên. Danh sách chỉ nâng quyền, không hạ quyền. Không hạ quyền hay khoá được quản trị viên cuối cùng.

### 5. Triển khai

```sh
npx wrangler deploy
```

## Biến môi trường

| Tên | Loại | Ý nghĩa |
|---|---|---|
| `GOOGLE_CLIENT_IDS` | var | Client id Google được chấp nhận, cách nhau bằng dấu phẩy |
| `GOOGLE_WEB_CLIENT_ID` | var | Client web cho luồng đăng nhập trên máy tính |
| `GOOGLE_WEB_CLIENT_SECRET` | secret | Secret của client web |
| `ADMIN_EMAILS` | var | Email được làm quản trị viên |
| `PUBLIC_URL` | var | Địa chỉ công khai của Worker, dùng cho redirect URI |
| `AUTH_RATE_LIMIT` | var | Số request `/auth/*` mỗi phút mỗi IP, mặc định 30 |
| `R2_ACCOUNT_ID`, `R2_BUCKET_NAME` | var | Nơi ký đường dẫn S3 của R2 |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | secret | Khoá API R2 |
| `PACK_SIGNING_KEYS` | var | Khoá công khai kiểm chữ ký gói, xem phần Kho dữ liệu |
| `UPLOAD_QUOTA_BYTES` | var | Hạn mức lưu tệp mỗi người, mặc định 2 GB |
| `PAIR_SIGNING_KEY` | secret | Khoá riêng ES256 (JWK có `kid`) ký vé ghép máy, tạo bằng `npm run pair-key`. Thiếu thì `pair-ticket` trả 503 |
| `PAIR_PUBLIC_KEYS` | var | Khoá công khai cũ (mảng JWK) còn công bố trong JWKS khi đổi khoá |
| `DEV_MODE` | var | Chỉ dùng cục bộ, xem trên |

## API

Lỗi có dạng `{ "error": { "code", "message" } }`, cùng định dạng với `docs/dev/API.md`. Thời gian trả về theo ISO-8601 UTC. Đường cần đăng nhập đọc header `Authorization: Bearer <token>`.

### Đăng nhập và người dùng

| Method | Path | Thân | Trả về |
|---|---|---|---|
| POST | `/auth/google` | `{ idToken, kind: mobile\|machine\|web, label? }` | `{ token, user, session }` |
| GET | `/auth/web/start` | `?return=http://127.0.0.1:<cổng>/…&state=` | Chuyển sang Google |
| GET | `/auth/web/callback` | từ Google | Chuyển về `return` kèm `code` và `state`, hoặc `error` |
| POST | `/auth/exchange` | `{ code, state, kind?: machine\|web, label? }` | `{ token, user, session }` |
| POST | `/auth/logout` | — | `{ ok: true }` |
| GET | `/me` | — | `{ user, sessions }` |
| DELETE | `/me/sessions/:id` | — | `{ ok: true }` |
| DELETE | `/me` | — | `{ ok: true }`, xoá tài khoản và mọi phiên |
| GET | `/admin/users` | `?q=&status=&cursor=` | `{ items, next }` |
| PATCH | `/admin/users/:id` | `{ status?, role? }` | `user` |
| GET | `/admin/audit` | `?cursor=` | `{ items, next }` |

Phiên là mã 32 byte ngẫu nhiên; cloud chỉ lưu SHA-256. Hạn 90 ngày cho `mobile`, `machine`; 12 giờ cho `web`. Khoá tài khoản thu hồi mọi phiên của người đó trong cùng một giao dịch.

Luồng đăng nhập trên máy tính: app trên máy mở trình duyệt tới `/auth/web/start` với `return` trỏ về cổng cục bộ của nó và một `state` ngẫu nhiên. Google gọi lại `/auth/web/callback`; cloud kiểm ID token (kể cả `nonce`, có PKCE), rồi đưa trình duyệt về `return?code=…&state=…`. Mã sống 2 phút, dùng một lần, phải đi kèm đúng `state` ở `POST /auth/exchange`.

### Kho dữ liệu

| Method | Path | Ai | Trả về |
|---|---|---|---|
| GET | `/packs` `?module=&industry=&q=` | người dùng | `{ items }`, mỗi gói kèm bản phát hành mới nhất |
| GET | `/packs/:id` | người dùng | Gói, giấy phép, các bản phát hành, danh sách file trong bản mới nhất |
| POST | `/packs/:id/releases/:version/download` | người dùng | `{ url, expiresAt, sha256, signature, keyId, size }` |
| GET | `/packs/updates` `?have=id@ver,id@ver` | người dùng | `{ items }`: gói có bản mới hơn, hoặc bản đang có đã bị thu hồi |
| POST | `/admin/packs` | quản trị | Tạo gói `{ id, module, name, summary?, industry?, visibility? }` |
| PATCH | `/admin/packs/:id` | quản trị | Sửa tên, mô tả, ngành, chế độ hiển thị |
| POST | `/admin/packs/:id/releases` | quản trị | `{ version, size }` → `{ releaseId, uploadUrl, headers, expiresAt }` |
| POST | `/admin/releases/:id/finalize` | quản trị | Kiểm zip, lưu manifest, chờ phát hành |
| POST | `/admin/releases/:id/publish` | quản trị | `{ signature, keyId }`, kiểm chữ ký rồi phát hành |
| POST | `/admin/releases/:id/yank` | quản trị | Thu hồi: ẩn khỏi danh sách, không xoá file |

Định dạng gói, luật kiểm và nội dung được ký: xem `sample-packs/README.md`.

Đường tải về là đường dẫn R2 ký sẵn, sống 5 phút; Worker không chuyển tiếp dữ liệu. Mỗi người tải tối đa 60 lượt mỗi giờ. Bản đã phát hành không sửa được: zip được tải lên vào `incoming/`, `finalize` kiểm rồi chép sang `packs/<id>/<version>.zip`, nên đường tải lên cũ không ghi đè được bản đã kiểm.

#### Phát hành một gói

Khoá bí mật chỉ nằm trên máy người phát hành.

```sh
# Một lần: tạo cặp khoá, chép khoá công khai vào PACK_SIGNING_KEYS
npm run pack -- keygen --out ~/.agenticos-keys --key-id k2026

# Mỗi bản phát hành
npm run pack -- build sample-packs/tra-va-qua-tang-co-ban --out tra.zip
npm run pack -- sign tra.zip --key ~/.agenticos-keys/k2026.pem --key-id k2026
export AGENTICOS_CLOUD_URL=https://cloud.example.com
export AGENTICOS_CLOUD_TOKEN=…      # phiên của một quản trị viên
npm run pack -- publish tra.zip --sig tra.zip.sig.json

# Kiểm: tải về, so SHA-256 và chữ ký
npm run pack -- download tra-va-qua-tang-co-ban 1.0.0 --pubkey <khoá công khai base64>
```

Thử trên `wrangler dev`: chạy với `--var DEV_MODE:1 --var ADMIN_EMAILS:… --var 'PACK_SIGNING_KEYS:{"k2026":"…"}'`, lấy token bằng `POST /auth/dev`. Khi chưa có khoá R2, `DEV_MODE` cấp đường dẫn tới `/_dev/blobs/…` trên chính Worker cục bộ thay cho đường dẫn R2 thật. Đường này chỉ tồn tại khi bật `DEV_MODE` và gọi qua `localhost`.

### Ảnh và video đăng bài

| Method | Path | Thân | Trả về |
|---|---|---|---|
| POST | `/uploads` | `{ contentType, size, purpose: post-media\|avatar\|pack-cover }` | `{ id, uploadUrl, headers, expiresAt }` |
| POST | `/uploads/:id/complete` | — | `{ id, url, expiresAt }` |
| GET | `/uploads` | `?purpose=` | `{ items }` của người gọi, mỗi tệp sẵn sàng kèm đường đọc mới |
| DELETE | `/uploads/:id` | — | `{ ok: true }` |

- Chỉ nhận `image/jpeg`, `image/png`, `image/webp` (tối đa 10 MB) và `video/mp4` (tối đa 200 MB). Mỗi người lưu tối đa `UPLOAD_QUOTA_BYTES` (mặc định 2 GB), tính cả tệp đang chờ.
- `uploadUrl` là đường PUT ký sẵn, sống 10 phút, ký cả `content-type` và `content-length`. Gửi đúng các header trong `headers`.
- `complete` đọc kích thước thật trên R2 và vài byte đầu. Lệch kích thước hoặc sai loại thì tệp bị xoá.
- Khoá R2 của ảnh, video đăng bài: `post-media/<userId>/<id>.<đuôi>`. Ảnh đại diện và ảnh bìa gói: `u/<userId>/<purpose>/<id>.<đuôi>`. Tên tệp gốc không bao giờ vào khoá.
- Đường đọc là GET ký sẵn, sống 24 giờ. Thùng chứa không mở công khai.
- `post-media` tự xoá sau 7 ngày. Cron mỗi ngày xoá tệp hết hạn và tệp `pending` quá 1 giờ. `avatar` và `pack-cover` không hết hạn; ảnh đại diện mới thay ảnh cũ, ảnh bìa mới (qua `PATCH /admin/packs/:id` với `coverUploadId`) thay ảnh bìa cũ. Chỉ quản trị viên tải được `pack-cover`.
- `DELETE /me` xoá mọi đối tượng dưới `u/<userId>/` và `post-media/<userId>/`.

#### Luật vòng đời R2

Cron mỗi ngày đã xoá tệp hết hạn. Luật vòng đời trên thùng chứa là lớp bảo vệ thứ hai, phòng khi cron hỏng. Luật của R2 chỉ lọc theo tiền tố, nên ảnh đăng bài có tiền tố riêng `post-media/`.

Hai luật cần đặt:

| Tiền tố | Xoá sau | Vì sao |
|---|---|---|
| `post-media/` | 14 ngày | Ảnh, video đăng bài. App xoá sau 7 ngày; luật này bắt phần cron bỏ sót. |
| `incoming/` | 1 ngày | Zip gói đang tải lên dở (`incoming/packs/<releaseId>.zip`). |

`wrangler.jsonc` không khai được luật vòng đời (mục `r2_buckets` chỉ có tên thùng và binding), nên đặt bằng lệnh, một lần cho mỗi thùng:

```sh
npx wrangler r2 bucket lifecycle add agenticos-cloud xoa-anh-dang-bai post-media/ --expire-days 14
npx wrangler r2 bucket lifecycle add agenticos-cloud xoa-goi-tai-do incoming/ --expire-days 1
npx wrangler r2 bucket lifecycle list agenticos-cloud   # kiểm lại
```

Đổi `agenticos-cloud` nếu bạn đặt tên thùng khác (`R2_BUCKET_NAME`). Ảnh đại diện và ảnh bìa nằm dưới `u/`, không có luật nào xoá.

### Máy và ghép điện thoại (T23)

| Method | Path | Ai | Trả về |
|---|---|---|---|
| POST | `/machines` | phiên `machine` | `{ label, publicKey }` (Ed25519 thô, base64) → máy. Cùng khoá đăng ký lại thì giữ mã máy |
| PUT | `/machines/:id/tunnel` | phiên `machine` + chữ ký của khoá máy | `{ tunnelUrl \| null, ts, signature }` → máy |
| GET | `/machines` | mọi phiên | `{ items }`: máy của người gọi, có `tunnelUrl`, `online` |
| GET | `/machines/:id` | mọi phiên | Một máy (điện thoại hỏi lại địa chỉ khi gọi máy lỗi mạng) |
| DELETE | `/machines/:id` | mọi phiên | `{ ok: true }` |
| POST | `/machines/:id/pair-ticket` | phiên `mobile` | `{ ticket, expiresAt, machine }`. 409 `machine_offline` khi máy chưa bật kết nối điện thoại |
| GET | `/.well-known/jwks.json` | công khai | Khoá công khai ký vé |

- Chữ ký báo địa chỉ: Ed25519 trên `agenticos-tunnel-v1\n<machineId>\n<tunnelUrl hoặc rỗng>\n<ts>`. `ts` lệch đồng hồ cloud tối đa 5 phút và phải mới hơn lần báo trước, nên không phát lại được. Phiên máy bị lộ một mình không đổi được địa chỉ.
- Địa chỉ đường hầm chỉ nhận `https://tên-miền` (không đường dẫn, tham số). `DEV_MODE` nhận thêm `http://` trên loopback.
- Vé ghép: JWT ES256, `typ: agenticos-pair+jwt`, `iss: agenticos-cloud`, `sub` = người dùng, `aud` = mã máy, hạn 5 phút, `jti` ngẫu nhiên (máy đốt khi dùng). Mỗi người xin tối đa 30 vé mỗi giờ.
- Máy `online` khi có địa chỉ và báo trong 25 phút gần nhất (máy báo lại mỗi 10 phút).
- `DELETE /me` xoá cả máy của người đó.

Đặt khoá ký vé:

```sh
npm run pair-key -- --out ~/.agenticos-keys/pair.jwk.json     # không để tệp này trong repo
npx wrangler secret put PAIR_SIGNING_KEY < ~/.agenticos-keys/pair.jwk.json
```

Đổi khoá: tạo khoá mới (kid khác), đưa phần công khai của khoá cũ vào `PAIR_PUBLIC_KEYS`, đặt khoá mới vào `PAIR_SIGNING_KEY`; sau 10 phút gỡ khoá cũ khỏi `PAIR_PUBLIC_KEYS`.

Phía máy và các bước thử thật: `docs/dev/MOBILE-GATEWAY.md`.

#### Phía máy

Lõi AIOS có integration `agenticos-cloud` (`src/integrations/agenticos-cloud/`). Chủ shop đăng nhập máy một lần:

```sh
cd cloud && npm run login -- --url https://cloud.example.com
```

rồi dán địa chỉ cloud và mã phiên in ra vào trang Kết nối. Mã phiên được lưu mã hoá trong `integration_credentials`. Agent được cấp quyền ghi thì chạy `upload <tệp>` để nhận đường dẫn công khai 24 giờ.

Đăng bài lên Facebook, Instagram, TikTok qua Composio hiện đã tự tải tệp trong máy lên (`modules/marketing/server/core/publisher.ts`, `modules/kol/server/platforms/*`), nên R2 chỉ là thêm một lựa chọn cho chỗ nào cần đường dẫn công khai.

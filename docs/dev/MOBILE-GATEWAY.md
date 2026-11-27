# Ghép điện thoại với máy (cổng di động)

> Task T23 (và phần ghép máy của T24), 27/11/2026. Mã: `src/mobile/`, `src/api/routes/mobile.ts`, `cloud/src/routes/machines.ts`, `cloud/src/keys/`, `mobile/src/api/machine.ts`, `mobile/src/pairing/`. Giao diện máy tính: Cài đặt › Điện thoại (`web/src/pages/settings/PhoneSettings.tsx`).

## Ý tưởng

Điện thoại gọi được máy ở nhà từ bất cứ đâu. Cloud chỉ giúp hai bên tìm thấy nhau; dữ liệu shop không đi qua cloud.

```
Điện thoại ──(1) đăng nhập Google──► Cloud ◄──(2) máy đăng ký khoá công khai, báo địa chỉ đường hầm (có chữ ký)── Máy
Điện thoại ──(3) xin vé ghép──► Cloud   (JWT ES256, sub = người dùng, aud = mã máy, 5 phút, jti dùng một lần)
Điện thoại ──(4) đưa vé──► Máy qua đường hầm ──► máy kiểm vé bằng JWKS của cloud, cấp mã thiết bị
Điện thoại ──(5) gọi /mobile/* bằng mã thiết bị──► Máy   (cloud không còn tham gia)
```

**API lõi (`127.0.0.1:4380`, mọi `/api/*`) không bao giờ ra ngoài.** Cổng di động là một app Hono thứ hai, riêng, chỉ có các đường `/mobile/*`, nghe ở `127.0.0.1:4382` (đổi bằng `AIOS_MOBILE_PORT`). Không có cách nào cấu hình cho nó nghe địa chỉ khác. Chỉ đường hầm `cloudflared` đưa cổng này ra Internet.

## Mặc định tắt

Bật ở Cài đặt › Điện thoại. Trước khi bật, màn hình giải thích điều gì được mở ra. API cũng đòi `{ confirm: true }`: gọi `POST /api/mobile/enable` mà không xác nhận nhận 400. Mọi đường ghi `/api/mobile/*` là đường của chủ (`OWNER_ROUTES` trong `src/api/owner.ts`).

Bật lên, máy:

1. Hỏi cloud tài khoản đang đăng nhập trên máy (`GET /me`). Chưa đăng nhập cloud thì báo 412.
2. Tạo cặp khoá Ed25519 của máy (một lần). Khoá riêng lưu mã hoá bằng `AIOS_ENCRYPTION_KEY` trong bảng `kv` (`mobile.state`). Đăng ký khoá công khai với cloud (`POST /machines`).
3. Mở cổng `127.0.0.1:4382`.
4. Chạy `cloudflared tunnel --no-autoupdate --url http://127.0.0.1:4382` (đường hầm nhanh, không cần tài khoản), đọc địa chỉ `https://….trycloudflare.com` từ đầu ra, báo cho cloud bằng `PUT /machines/:id/tunnel` có chữ ký của khoá máy. Báo lại mỗi 10 phút để điện thoại thấy máy đang trực tuyến. `cloudflared` rớt thì tự chạy lại, chờ tăng dần từ 1 giây tới 60 giây.

Tắt là dừng `cloudflared`, đóng cổng, báo cloud địa chỉ rỗng. Điện thoại đã ghép vẫn giữ; bật lại là dùng tiếp. Máy khởi động lại mà tính năng đang bật thì tự mở lại cổng và đường hầm.

Thiếu `cloudflared`: màn Cài đặt hiện cách cài (`brew install cloudflared` trên macOS, `winget install --id Cloudflare.cloudflared` trên Windows, trang tải của Cloudflare trên Linux). Máy **không** tự tải về. Đường dẫn khác thì đặt `AIOS_CLOUDFLARED_PATH`.

`cloudflared` được chạy không qua shell (`spawn` với `shell: false`, như `execFile`; không dùng chính `execFile` vì nó giữ toàn bộ đầu ra trong bộ nhớ suốt đời tiến trình) và với môi trường tối thiểu (`PATH`, `HOME`, thư mục tạm): `AIOS_TOKEN`, `AIOS_ENCRYPTION_KEY` và khoá API trong `.env` không tới được nó.

## Mã thiết bị và quyền

- Vé ghép được kiểm: chữ ký ES256 với khoá trong `GET <cloud>/.well-known/jwks.json` (máy lưu đệm 10 phút, `kid` lạ thì tải lại, tối đa mỗi 30 giây), `typ = agenticos-pair+jwt`, chỉ `alg = ES256`, `iss = agenticos-cloud`, `aud` = mã máy này, `sub` = tài khoản cloud đang đăng nhập trên máy, còn hạn (lệch đồng hồ tối đa 60 giây), `jti` chưa dùng. Đốt `jti` và tạo thiết bị nằm trong cùng một giao dịch.
- Mã thiết bị: `aiosd_` + 32 byte ngẫu nhiên, đưa cho điện thoại một lần. Máy chỉ lưu SHA-256 (bảng `devices`, migration lõi `006_devices`).
- Phạm vi: `read`, `approve`, `reply`. Mỗi đường `/mobile/*` khai đúng một phạm vi qua `MobileRouter` (`src/mobile/routes/index.ts`); thiết bị thiếu phạm vi nhận 403. Mặc định khi ghép là cả ba (điện thoại của chính chủ); điện thoại có thể xin ít hơn, chủ thu hẹp được bằng `PATCH /api/mobile/devices/:id`.
- Thu hồi ở Cài đặt › Điện thoại: lần gọi kế tiếp nhận 401. Điện thoại tự bỏ ghép bằng `DELETE /mobile/me`.
- Máy đăng nhập cloud bằng tài khoản khác: mọi điện thoại cũ bị thu hồi khi bật lại, và mã của chúng bị từ chối ngay vì `cloud_user_id` không khớp.
- Giới hạn tần suất (trong bộ nhớ): 120 lượt mỗi phút mỗi thiết bị, 10 lượt ghép mỗi phút, 30 lượt mã sai mỗi phút (mọi request đều tới từ `cloudflared` ở `127.0.0.1`, nên không có IP khách để đếm). Thân request tối đa 32 KB.
- Tối đa 10 điện thoại đang ghép. Mỗi lần ghép thêm một mục "Cần bạn" trên máy: "Điện thoại mới đã ghép…", để chủ thấy nếu không phải mình.

## Đường của cổng di động

| Method | Path | Phạm vi | Ghi chú |
|---|---|---|---|
| POST | `/mobile/pair` | (vé ghép) | `{ ticket, label, scopes? }` → `{ token, device, machine }` |
| GET | `/mobile/me` | read | thiết bị này, máy nào |
| DELETE | `/mobile/me` | read | điện thoại tự bỏ ghép |
| GET | `/mobile/attention` | read | danh sách Cần bạn, chỉ đọc |

Lỗi có dạng `{ error: { code, message } }`. Vé bị từ chối: 401 `invalid_ticket` kèm `reason` (`bad_signature`, `expired`, `wrong_machine`, `wrong_user`, `used`…). T25 thêm đường mới bằng `r.post('/mobile/…', 'approve', handler)` trong một file cạnh `routes/index.ts`.

## Test chứng minh

- `src/mobile/server.test.ts`: một danh sách đường nhạy cảm của lõi (`/api/settings`, `/api/agents`, `/api/owner/pair-link`, `/api/m/care/drafts/1/approve`, `/api/packs/x/install`, `/api/integrations/call`, `/api/mobile/enable`…) đều 404 qua cổng di động, có hay không có mã thiết bị; **mọi** đường trong bảng route thật của API lõi cũng 404; bảng route của cổng chỉ có `/mobile/*`; cổng thật nghe `127.0.0.1`.
- Vé ký sai, hết hạn, sai `aud`, sai `sub`, dùng lần hai: bị từ chối (`tickets.test.ts`, `server.test.ts`). Thu hồi: 401 ngay. Chỉ `read` gọi đường cần `approve`: 403.
- `tunnel.test.ts` chạy `cloudflared` giả (script Node): đọc địa chỉ, chạy lại khi rớt, chạy lại khi không ra địa chỉ, thiếu binary thì báo cách cài và không thử lại, không lọt biến `AIOS_*`. Không test nào mở đường hầm thật.
- `cloud/src/routes/machines.test.ts`: báo địa chỉ với chữ ký sai, chữ ký của khoá khác, địa chỉ bị đổi sau khi ký, phát lại lần báo cũ, đồng hồ lệch: đều bị từ chối.

## Thử thật (chủ dự án làm)

Không bước nào dưới đây chạy trong lúc phát triển. Mã phiên, vé và mã thiết bị là bí mật: giữ trong biến shell, không dán vào chat hay commit.

### 0. Chuẩn bị

```sh
brew install cloudflared                      # hoặc winget / trang tải của Cloudflare
cd cloud
npm run pair-key -- --out ~/.agenticos-keys/pair.jwk.json   # khoá ký vé, một lần
```

Cloud thật: `npx wrangler d1 migrations apply DB --remote` (có `0004_machines`), `npx wrangler secret put PAIR_SIGNING_KEY < ~/.agenticos-keys/pair.jwk.json`, `npx wrangler deploy`.

Cloud chạy cục bộ: ghi khoá vào `cloud/.dev.vars` (đã có trong `.gitignore`):

```sh
printf 'PAIR_SIGNING_KEY=%s\n' "$(cat ~/.agenticos-keys/pair.jwk.json)" >> .dev.vars
npm run db:migrate:local && npm run dev        # http://localhost:8787, DEV_MODE=1
```

### 1. Máy

```sh
npm run dev                                    # AIOS-Lite, ghép trình duyệt chủ bằng mã in ở terminal
```

Trong app: Kho dữ liệu (hoặc Kết nối) › Đăng nhập cloud. Với cloud cục bộ, cách nhanh: `curl -s -X POST localhost:8787/auth/dev -H 'content-type: application/json' -d '{"email":"ban@example.com","kind":"machine"}'` rồi dán địa chỉ `http://localhost:8787` và mã phiên vào integration AgenticOS Cloud ở trang Kết nối.

Cài đặt › Điện thoại › bật › đọc màn giải thích › "Tôi hiểu, bật lên". Đợi "Đường hầm: Đang chạy" và địa chỉ `….trycloudflare.com`.

### 2. Vé ghép và mã thiết bị bằng curl

```sh
CLOUD=http://localhost:8787                    # hoặc https://<cloud thật>
# Phiên điện thoại (kind mobile), cùng tài khoản với máy.
#   Cloud cục bộ: /auth/dev. Cloud thật: đăng nhập bằng app điện thoại (development build) rồi dùng app, hoặc
#   lấy một ID token Google và gọi POST /auth/google với kind "mobile".
MOBILE=$(curl -s -X POST $CLOUD/auth/dev -H 'content-type: application/json' -d '{"email":"ban@example.com","kind":"mobile"}' | jq -r .token)

curl -s -H "Authorization: Bearer $MOBILE" $CLOUD/machines | jq        # thấy máy, tunnelUrl, online: true
MID=$(curl -s -H "Authorization: Bearer $MOBILE" $CLOUD/machines | jq -r '.items[0].id')

R=$(curl -s -X POST -H "Authorization: Bearer $MOBILE" $CLOUD/machines/$MID/pair-ticket)
TICKET=$(echo "$R" | jq -r .ticket); TUNNEL=$(echo "$R" | jq -r .machine.tunnelUrl)

DEV=$(curl -s -X POST "$TUNNEL/mobile/pair" -H 'content-type: application/json' \
  -d "{\"ticket\":\"$TICKET\",\"label\":\"curl thử\"}" | jq -r .token)

curl -s -H "Authorization: Bearer $DEV" "$TUNNEL/mobile/me" | jq
curl -s -H "Authorization: Bearer $DEV" "$TUNNEL/mobile/attention" | jq   # ← "Xong khi" của T23
```

### 3. Kiểm phần chặn

```sh
curl -s -o /dev/null -w '%{http_code}\n' "$TUNNEL/api/settings"                                   # 404
curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $DEV" "$TUNNEL/api/agents"      # 404
curl -s -X POST "$TUNNEL/mobile/pair" -H 'content-type: application/json' \
  -d "{\"ticket\":\"$TICKET\",\"label\":\"lần hai\"}" | jq .error                                  # invalid_ticket, reason "used"
```

Thu hồi "curl thử" ở Cài đặt › Điện thoại, rồi `curl -s -o /dev/null -w '%{http_code}\n' -H "Authorization: Bearer $DEV" "$TUNNEL/mobile/me"` → 401.

Tắt ở Cài đặt › Điện thoại: `curl -s $TUNNEL/mobile/me` không còn tới máy (Cloudflare trả 530 hoặc không phân giải được tên), `GET $CLOUD/machines` cho `tunnelUrl: null`.

### 4. Bằng app điện thoại

Xem `mobile/README.md`: đăng nhập, Cài đặt › Máy ở nhà › Ghép máy, chọn máy, rồi tab Cần bạn.

## Lệch so với file task T23

- Migration cloud là `0004_machines.sql` (`0003` đã dùng cho uploads của T21). Bảng có thêm `tunnel_ts` (chống phát lại lần báo địa chỉ) và chỉ mục duy nhất `(user_id, public_key)`.
- `cloudflared` chạy bằng `spawn` không shell, không phải `execFile` (lý do ở trên).
- Thêm `DELETE /mobile/me` (điện thoại tự bỏ ghép), `PATCH /api/mobile/devices/:id` (thu hẹp quyền), `GET /machines/:id` (điện thoại hỏi lại địa chỉ, T24 cần).
- `POST /api/mobile/enable` đòi `confirm: true`, để màn giải thích không bị bỏ qua bằng một lệnh gọi thẳng.
- Thử thật qua đường hầm chưa làm (không được mở gì ra Internet lúc phát triển): các bước ở mục "Thử thật".

## Giới hạn, nói thẳng

- Đường hầm nhanh không cam kết ổn định và địa chỉ đổi mỗi lần chạy lại. Bước sau nếu cần là đường hầm có tên.
- Đường hầm đi qua Cloudflare: HTTPS kết thúc ở máy chủ của Cloudflare rồi đi tiếp qua đường hầm tới máy. AgenticOS Cloud không thấy dữ liệu; Cloudflare là bên vận chuyển, như mọi dịch vụ chuyển tiếp.
- Người cùng mạng nội bộ vẫn phải đi qua đường hầm. Gọi thẳng trong LAN là tối ưu về sau.
- Giới hạn tần suất nằm trong bộ nhớ, khởi động lại máy là đếm lại.
- Như mọi thứ trên máy (xem `OWNER-AUTH.md`), một agent có shell chạy cùng user hệ điều hành đọc được cơ sở dữ liệu và `.env`. Mã thiết bị chỉ lưu dạng băm, khoá riêng của máy lưu mã hoá, nhưng đây không phải hộp cát.

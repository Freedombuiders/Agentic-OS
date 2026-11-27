# Open AgenticOS: app điện thoại

App Expo (React Native) đi kèm bản máy tính (giả định G4). Nó nói chuyện với cloud (`../cloud`): đăng nhập Google, xem kho dữ liệu, cài đặt tài khoản, danh sách máy và vé ghép; và, sau khi ghép, **nói thẳng với máy ở nhà** qua đường hầm của máy (cổng `/mobile/*`, xem `docs/dev/MOBILE-GATEWAY.md`). Tab "Cần bạn" hiện danh sách việc chờ chủ trên máy; tab "Hộp thư" đọc và trả lời khách Zalo, duyệt, sửa hoặc bỏ nháp của bot, đổi chế độ bot; máy ở nhà gửi thông báo đẩy khi có việc mới (T25). Giọng nói **chưa có**. Nút "Cài xuống máy tính" ở chi tiết gói vẫn khoá, ghi rõ "sắp có". Điện thoại **không bao giờ tải file gói**.

| | |
|---|---|
| Expo SDK | 58 (`expo@~58.0.26`, bản `latest` trên npm lúc làm, 26/11/2026), React Native 0.88, React 19.3 |
| Điều hướng | `expo-router` (route trong `app/`, bảo vệ bằng `Stack.Protected`) |
| Đăng nhập | `@react-native-google-signin/google-signin` 17 (cần development build) |
| Lưu mã | `expo-secure-store` (Keychain / Keystore), chỉ giữ trong bộ nhớ khi chạy |
| Dữ liệu | `fetch` bọc trong `src/api/cloud.ts`, bộ nhớ đệm TanStack Query (chỉ trong bộ nhớ) |
| Kiểu API | `../packages/api-types` (chỉ có kiểu), dùng chung với `cloud/` |
| Giao diện | tối, màu theo `web/src/styles/main.css` (khối `@theme`), phông Be Vietnam Pro đóng gói sẵn |
| Ngôn ngữ | Tiếng Việt mặc định, có English (`src/i18n`) |

## Chạy

```sh
cd mobile
npm install
npm run typecheck      # tsc --noEmit
npm test               # jest (jest-expo, không gọi mạng)
npm run doctor         # expo-doctor
```

### Với cloud chạy cục bộ

```sh
# cửa sổ 1: cloud (xem cloud/README.md)
cd cloud && npm run db:migrate:local && npm run dev      # http://localhost:8787, DEV_MODE=1

# cửa sổ 2: app
cd mobile
EXPO_PUBLIC_CLOUD_URL=http://localhost:8787 EXPO_PUBLIC_DEV_SIGNIN=1 npx expo start
```

- Trên **trình giả lập iOS** dùng `http://localhost:8787`. Trên **trình giả lập Android** dùng `http://10.0.2.2:8787`. Trên **điện thoại thật** dùng địa chỉ IP máy tính trong mạng LAN hoặc một cloud đã dựng.
- `EXPO_PUBLIC_DEV_SIGNIN=1` chỉ có tác dụng trong bản dev (`__DEV__`): hiện nút "Đăng nhập thử" gọi `POST /auth/dev`. Cloud chỉ trả lời đường này khi `DEV_MODE=1` **và** request tới `localhost`/`127.0.0.1`, nên nút này không dùng được với cloud thật. Bản release không bao giờ hiện nút.
- Muốn có gói để xem: phát hành gói mẫu theo `cloud/README.md` mục "Phát hành một gói".
- Đường web (`npx expo start --web`) chỉ để kiểm nhanh giao diện. Cloud không gửi header CORS (và task này không thêm đường hay header vào cloud), nên trình duyệt chỉ gọi được qua một proxy thêm CORS ở giữa. Trên iOS/Android không cần. Trên web, Google sign-in không có (nút báo cần development build) và mã chỉ giữ trong bộ nhớ.

## Đăng nhập Google: client id nào đặt ở đâu

Cloud (`cloud/src/auth/google.ts`) kiểm ID token: chữ ký với khoá của Google, `iss` là Google, `exp` còn hạn, `email_verified` đúng, và **`aud` phải nằm trong `GOOGLE_CLIENT_IDS`**. Client id web (`GOOGLE_WEB_CLIENT_ID`) tự được thêm vào danh sách đó (`cloud/src/config.ts`).

Tạo trong Google Cloud Console › APIs & Services › Credentials, **cùng một dự án** với client web của cloud:

| Loại client | Cần | Đặt ở đâu |
|---|---|---|
| **Web application** | (đã có cho cloud) | App: `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (bắt buộc, thư viện không cấp ID token nếu thiếu). Cloud: `GOOGLE_WEB_CLIENT_ID`. Không đưa **secret** của client này vào app, nó chỉ ở Worker. |
| **iOS** | Bundle ID đúng với `ios.bundleIdentifier` trong `app.config.ts` | App: `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, lúc build. `app.config.ts` tự suy ra URL scheme đảo ngược (`com.googleusercontent.apps.<id>`) mà SDK Google iOS cần. Cloud: thêm vào `GOOGLE_CLIENT_IDS`. |
| **Android** | Package name đúng với `android.package` và **SHA-1** của từng chứng chỉ ký: khoá debug, khoá EAS (`eas credentials`), và khoá "App signing" của Play Console | Không đặt gì trong code app: Android ghép client theo package + SHA-1. Cloud: thêm vào `GOOGLE_CLIENT_IDS`. |

Ví dụ `GOOGLE_CLIENT_IDS` ở cloud: `<id iOS>.apps.googleusercontent.com,<id Android>.apps.googleusercontent.com` (web tự thêm).

Điều cần kiểm lần đầu trên máy thật, vì code ở đây chưa chạy được trên máy thật: với `webClientId` đã cấu hình, ID token thường mang `aud` = client web ở cả hai nền tảng (client iOS/Android chỉ dùng để Google nhận ra app). Nếu cloud trả 401 "ID token Google không hợp lệ" dù đăng nhập Google xong, giải mã **một** token thử (đừng ghi vào log hay commit), xem `aud`, rồi đưa đúng giá trị đó vào `GOOGLE_CLIENT_IDS`. Thêm cả ba client id vào danh sách là vô hại.

Package name và bundle ID trong `app.config.ts` (`app.agenticos.mobile`) là **chỗ giữ chỗ**: chốt tên thật **trước** khi tạo client Google và EAS project, vì client iOS/Android gắn với chúng.

Không có client secret nào trong app, và `EXPO_PUBLIC_*` bị nhúng vào bản build nên **không bao giờ** đặt bí mật vào đó. Các client id là giá trị công khai.

## Development build

Google sign-in là mã native nên **không chạy trong Expo Go**. Cần bản dựng riêng có `expo-dev-client`:

```sh
npx expo run:ios       # hoặc run:android, build cục bộ, cần Xcode / Android Studio
# hoặc dùng EAS (cần tài khoản Expo): eas build --profile development --platform ios
```

`eas.json` có sẵn profile `development`, `preview`, `production`. Chưa có EAS project nào được tạo và chưa build gì trên EAS (xem "Việc người phải làm").

## Cách app hoạt động

- **Mã phiên**: `POST /auth/google` với `{ idToken, kind: "mobile" }` đổi ID token lấy mã phiên (90 ngày). Mã chỉ nằm trong `expo-secure-store` và bộ nhớ, không nằm trong state React, query key, URL hay log. App không có analytics hay SDK báo lỗi.
- **401** trên một lệnh có mang mã (hết hạn, bị thu hồi, hoặc tài khoản bị khoá: cloud trả 401 cho phiên của người bị khoá) → xoá mã, về màn đăng nhập kèm thông báo "phiên đã hết hạn", rồi sau khi đăng nhập lại thì quay về màn đang xem.
- **403 khi đăng nhập** = tài khoản bị khoá, hiện "Tài khoản này đã bị khoá. Hãy liên hệ quản trị viên."
- **Mạng**: mọi lệnh có thời hạn 15 giây; mất mạng hoặc quá hạn hiện câu rõ ràng kèm nút "Thử lại", không quay vòng mãi. Mọi màn có trạng thái đang tải, rỗng và lỗi.
- **Cài đặt**: thông tin tài khoản, đổi ngôn ngữ, danh sách phiên (`GET /me`) và thu hồi phiên khác (`DELETE /me/sessions/:id`), đăng xuất (`POST /auth/logout`), xoá tài khoản (`DELETE /me`) sau một hộp thoại xác nhận.
- **Kho dữ liệu**: `GET /packs?module=&q=`, `GET /packs/:id`. Không gọi `…/download`.
- **Ghép máy** (Cài đặt › Máy ở nhà › Ghép máy, `app/pair.tsx`): danh sách máy từ `GET /machines`; chọn một máy đang bật kết nối điện thoại → `POST /machines/:id/pair-ticket` lấy vé (5 phút, dùng một lần) → `POST <tunnelUrl>/mobile/pair` với vé và tên điện thoại (`Constants.deviceName`) → máy trả mã thiết bị. Mã thiết bị nằm trong `expo-secure-store` (`agenticos.device.token`), cạnh đó là máy đã chọn và địa chỉ (`agenticos.device.machine`); không nằm trong state React, query key, URL hay log. Ghép máy khác thay máy cũ.
- **Gọi máy** (`src/api/machine.ts`, `src/pairing/store.ts`): mỗi lệnh có mã thiết bị và thời hạn 15 giây. Không tới được máy (mất mạng, quá hạn, Cloudflare trả 530 vì đường hầm đã đổi) → hỏi cloud địa chỉ mới **đúng một lần** (`GET /machines/:id`), địa chỉ đổi thì thử lại một lần ở đó, vẫn không được thì hiện "Máy ở nhà đang không trực tuyến" kèm nút thử lại, không quay vòng. Máy trả 401 (chủ đã thu hồi điện thoại này) → xoá mã, về lời nhắc ghép lại kèm thông báo. Chỉ địa chỉ `https://` được dùng (bản dev nhận thêm `http://` loopback).
- **Bỏ ghép**: Cài đặt › Máy ở nhà › Bỏ ghép (có xác nhận) gọi `DELETE /mobile/me` để máy quên điện thoại này, rồi xoá mã; máy tắt thì vẫn bỏ ghép phía điện thoại (chủ thu hồi trên máy sau). Đăng xuất hay xoá tài khoản cũng bỏ ghép. Phiên cloud hết hạn thì không: máy, không phải cloud, quyết điện thoại còn được gọi hay không.
- **Thêm lệnh tới máy**: thêm hàm vào `MachineApi` (hoặc `pairing.api.request<T>('/mobile/…', { method, body })`); lỗi, thời hạn và việc hỏi lại địa chỉ đã có sẵn. Lỗi `forbidden` = điện thoại thiếu phạm vi (`approve`, `reply`); `conflict` = trạng thái trên máy đã đổi (`code: stale_revision` khi nháp đã bị sửa).
- **Cần bạn** (T25): chạm một mục về cuộc chat (nháp của bot, khách đòi gặp người) mở thẳng cuộc chat đó; mục khác có nút "Đã xem" (`POST /mobile/attention/:key/resolve`, cần phạm vi `approve`). Duyệt bài đăng từ điện thoại chưa có.
- **Hộp thư** (T25, `app/(tabs)/inbox.tsx`, `app/inbox/[id].tsx`): ba bộ lọc (Tất cả, Chưa đọc, Chưa trả lời), mỗi dòng có nhãn máy tính sẵn (Chờ bạn duyệt, Bot đang chăm, Bot nhường bạn, Chuyển cho bạn, Chưa gán bot). Mở một cuộc chat: chế độ bot ở đầu màn (Tự trả lời, Soạn nháp, Tắt bot), lịch sử (cuộn lên để xem tin cũ), nháp của bot ngay trên ô nhắn với Gửi, Sửa rồi gửi, Bỏ. Gửi duyệt **đúng bản đang xem**: nháp đã bị sửa ở máy tính thì máy từ chối, app báo và tải bản mới. Tin mới: hỏi lại mỗi 5 giây chỉ các tin mới hơn tin cuối (`src/features/inbox/chat-feed.ts`), không dùng SSE. Ô nhắn chỉ gửi chữ; mỗi tin có một `clientRequestId` do điện thoại sinh, giữ nguyên khi bấm lại sau lỗi, nên khách không nhận hai lần. Điện thoại thiếu phạm vi thì nút ẩn và có câu giải thích.
- **Thông báo đẩy** (T25, `src/push/`): Cài đặt › Thông báo › Bật. App xin quyền của hệ điều hành, lấy mã Expo push token và gửi cho máy (`PUT /mobile/push-token`), cùng giờ yên lặng và múi giờ. **Máy ở nhà tự gọi dịch vụ push của Expo**, cloud không tham gia. Thông báo chỉ ghi "Có việc cần bạn" và số việc, kèm một mã ngẫu nhiên; bấm vào thì app hỏi máy mã đó là gì (`GET /mobile/push/:ref`) rồi mở đúng cuộc chat hoặc Cần bạn. Không có tên, số điện thoại hay nội dung tin nào đi qua Expo, Apple hay Google. Mã push token không lưu trên điện thoại (hỏi hệ điều hành mỗi lần).
- **Thêm nhà cung cấp đăng nhập thứ hai** (ví dụ Apple): xem đầu `src/auth/providers/types.ts`. Thêm một loại credential, một file provider cạnh `google.ts`, một nhánh trong `AuthStore.exchange` (và đường tương ứng ở cloud), rồi liệt kê trong `providers/index.ts`; màn đăng nhập tự vẽ nút.

## Quy định của Apple: chủ dự án phải kiểm

Apple có điều kiện riêng cho app chỉ cung cấp đăng nhập bên thứ ba (hiện ở App Store Review Guidelines, mục Sign in with Apple). **Không dựa vào trí nhớ hay vào ghi chú này**: trước khi nộp lên App Store, đọc bản hướng dẫn hiện hành và quyết định có cần thêm "Đăng nhập với Apple" hay một cách đăng nhập tương đương không. Nếu cần, đó là một task riêng (cloud phải nhận thêm loại token). Mã đăng nhập đã chia sẵn theo nhà cung cấp để thêm được.

## Cấu trúc

```
app/                        route (expo-router)
  _layout.tsx               cổng đăng nhập, tải phông, bộ nhớ đệm, PairingProvider
  (auth)/sign-in.tsx
  (tabs)/index.tsx          "Cần bạn": việc chờ trên máy đã ghép; mở cuộc chat, đánh dấu đã xem
  (tabs)/inbox.tsx          "Hộp thư": danh sách cuộc chat, ba bộ lọc
  inbox/[id].tsx            một cuộc chat: chế độ bot, lịch sử, nháp, ô nhắn
  (tabs)/store.tsx          kho dữ liệu
  (tabs)/settings.tsx       tài khoản, máy ở nhà (ghép, kiểm tra, bỏ ghép), phiên
  store/[id].tsx            chi tiết gói
  pair.tsx                  chọn máy và ghép
  __tests__/                test thành phần (API giả, máy giả)
src/api/                    cloud.ts, machine.ts (client có kiểu tới cloud và tới máy), errors.ts
src/auth/                   AuthStore, providers/, kho mã an toàn
src/pairing/                PairingStore (máy đã chọn, mã thiết bị), context
src/features/inbox/         ChatFeed (tải, cuộn lên, hỏi lại 5 giây), DraftCard, Composer
src/push/                   thông báo: bật/tắt, giờ yên lặng, bấm thông báo; expo.ts là phần gọi expo-notifications
src/components, src/theme, src/i18n, src/lib, src/test
```

## Test

`npm test` chạy jest-expo. Không có test nào gọi mạng hay Keychain: client nhận `fetch` truyền vào, kho mã được truyền vào, `globalThis.fetch` ném lỗi nếu quên.

- `src/api/cloud.test.ts`: 401 → gọi hook đăng xuất (và không gọi khi đang đăng nhập), 403 → tài khoản khoá, lỗi mạng → `network`, quá hạn → `timeout`, 5xx, 404, 429, thân trả về lạ, mã không lọt vào lỗi.
- `src/auth/store.test.ts`: luồng đăng nhập, 401 xoá mã, quay lại màn cũ, đăng xuất, xoá tài khoản.
- `app/__tests__/{store,pack,settings}.test.tsx`: màn kho, chi tiết gói, cài đặt, với API giả: đang tải, rỗng, lỗi mạng, thử lại, tiếng Anh, cỡ vùng chạm, nhãn nút chỉ có biểu tượng.
- `src/theme/theme.test.ts`: độ tương phản của các cặp màu dùng trong màn hình.
- `src/api/machine.test.ts`: gọi máy có mã thiết bị; lỗi mạng → hỏi lại địa chỉ **đúng một lần** và thử lại ở địa chỉ mới; vẫn lỗi → `offline`; 530 của Cloudflare; quá hạn; 401 → hook bỏ ghép (không hỏi lại địa chỉ); 403, 429, 503; vé bị từ chối kèm lý do.
- `src/pairing/store.test.ts`: ghép (vé → `/mobile/pair` → mã vào kho an toàn, không vào state), máy tắt kết nối (409 `machine_offline`), địa chỉ không phải https, vé bị từ chối giữ ghép cũ, bỏ ghép (kể cả khi máy tắt), 401 → "đã thu hồi", địa chỉ đổi được nhớ.
- `app/__tests__/{pair,attention}.test.tsx`, phần "computer at home" của `settings.test.tsx`: màn ghép, tab Cần bạn (chưa ghép, có việc, rỗng, máy không trực tuyến rồi thử lại, bị thu hồi), kiểm tra kết nối, bỏ ghép, đăng xuất thì bỏ ghép.

- T25: `app/__tests__/inbox.test.tsx` (hộp thư, bộ lọc, nhãn; cuộc chat: Gửi duyệt đúng bản, nháp bị thay thì báo và tải bản mới, Sửa rồi gửi, Bỏ, gửi lại sau lỗi dùng cùng mã yêu cầu, điện thoại chỉ được xem, đổi chế độ), `attention.test.tsx` (mở cuộc chat, đánh dấu đã xem), `settings.test.tsx` (thông báo), `src/features/inbox/chat-feed.test.ts`, `src/push/push.test.ts`, phần T25 của `src/api/machine.test.ts`.

Luồng Maestro `.maestro/approve-draft.yaml` (mở Cần bạn, mở tin nháp, bấm Gửi) đã viết nhưng **chưa chạy**: cần development build trên máy hoặc giả lập. Chưa có test chạy trên máy thật.

### Thử thật T25 (chủ dự án làm)

1. Làm "Thử ghép thật" ở dưới. Đặt `EXPO_PUBLIC_EAS_PROJECT_ID` (mã dự án EAS, công khai) rồi dựng development build: Expo chỉ cấp push token cho app có dự án EAS, và thông báo không chạy trên giả lập iOS.
2. iOS: cần khoá APNs trong tài khoản Apple Developer, EAS tự tạo khi `eas credentials`. Android: cần tệp FCM (`google-services.json`) gắn vào dự án EAS. Nếu bật "Enhanced Security for Push Notifications" trong dự án Expo, đặt `AIOS_EXPO_ACCESS_TOKEN` trong `.env` của **máy ở nhà** (bí mật, không commit).
3. Máy ở nhà: Zalo đã quét QR, module Chăm khách bật, một agent được gán cho nick ở chế độ Soạn nháp.
4. Điện thoại: Cài đặt › Thông báo › Bật, cho phép. Khoá màn hình.
5. Từ một số Zalo khác, nhắn cho nick shop. Trong khoảng 1 phút (việc đồng bộ Zalo chạy mỗi 60 giây) điện thoại rung với "Có việc cần bạn". Bấm vào: mở đúng cuộc chat, thấy nháp. Bấm Gửi: khách nhận được tin. Trên máy tính, Nhật ký có dòng `mobile.draft_approved` của "điện thoại <tên>".

### Thử ghép thật với máy ở nhà

1. Làm các bước "Chuẩn bị" và "Máy" ở `docs/dev/MOBILE-GATEWAY.md` (khoá ký vé ở cloud, `cloudflared` trên máy, bật Cài đặt › Điện thoại).
2. Điện thoại đăng nhập **cùng tài khoản** với máy. Cloud cục bộ: điện thoại thật cần tới được cloud (IP LAN của máy tính); đường hầm thì là `https://….trycloudflare.com`, điện thoại tới được từ bất cứ đâu.
3. Cài đặt › Máy ở nhà › Ghép máy, chọn máy ("Đang bật kết nối điện thoại"), bấm Ghép. Trên máy tính, Cài đặt › Điện thoại hiện điện thoại mới, và "Cần bạn" trên máy có mục "Điện thoại mới đã ghép".
4. Tab Cần bạn hiện danh sách của máy. Tắt kết nối trên máy → kéo để tải lại → "Máy ở nhà đang không trực tuyến". Bật lại (địa chỉ đổi) → Thử lại → app tự hỏi cloud địa chỉ mới.
5. Thu hồi điện thoại trên máy tính → lần gọi sau app báo đã bị thu hồi và mời ghép lại.

## Việc người phải làm trước khi chạy trên điện thoại thật

1. Chốt bundle ID / package name (đang là giữ chỗ).
2. Tạo client Google (web, iOS, Android) như bảng trên, lấy SHA-1 cho Android; đặt `GOOGLE_CLIENT_IDS`, `GOOGLE_WEB_CLIENT_ID` (+ secret bằng `wrangler secret put`) ở cloud.
3. Dựng cloud thật (D1, R2, khoá ký gói: `cloud/README.md`) và đặt `EXPO_PUBLIC_CLOUD_URL` (HTTPS) lúc build.
4. Chạy development build trên máy thật (cần Xcode / Android SDK, hoặc tài khoản Expo cho EAS), đăng nhập, kiểm `aud` như trên.
5. Trước khi nộp cửa hàng: kiểm quy định đăng nhập của Apple, chuẩn bị chính sách riêng tư, biểu tượng và ảnh chụp thật (`assets/images/*` hiện là ảnh giữ chỗ).

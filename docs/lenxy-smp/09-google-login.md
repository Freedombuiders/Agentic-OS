# Lenxy SMP — Nhân viên đăng nhập bằng Google

Mỗi nhân viên phòng khám (lễ tân, KTV, kế toán…) đăng nhập bằng tài khoản Google của mình và có đúng quyền
của nhóm quyền đã gán ở màn **Đội ngũ**. Phần này dùng [Better Auth](https://better-auth.com) và chạy song song
với các cách đăng nhập sẵn có của AIOS (GenBot, mã đăng nhập, chủ máy trên localhost).

## Luật

- Chỉ được đăng nhập khi email Google **đã được Google xác minh** và **trùng email trong hồ sơ nhân viên**
  (không phân biệt hoa thường). Nhân viên phải ở trạng thái *Đang làm* và bật *đăng nhập được*.
  Người lạ không tạo được tài khoản; trang đăng nhập báo "không có trong danh sách nhân viên".
- Lần đăng nhập đầu tiên, AIOS ghi liên kết *nhân viên ↔ tài khoản Google* (bảng `spa_staff_login`) và ghi
  nhật ký `login_link` vào `spa_audit_log`. Từ đó chỉ tra theo liên kết: sửa email trong hồ sơ không làm
  phiên nhảy sang người khác. Muốn đổi tài khoản Google: quản lý bấm **Huỷ liên kết** ở màn Đội ngũ
  (cần quyền `staff.edit`, ghi `login_unlink`), rồi nhân viên đăng nhập lại bằng tài khoản mới.
- Khoá nhân viên hoặc tắt *đăng nhập được* thì request kế tiếp của người đó bị 401.
- Nhân viên đăng nhập Google **chỉ dùng được Lenxy SMP** (`/spa`, API `/api/spa`). Các phần khác của AIOS trả
  403 `spa_only`, trình duyệt tự đưa về `/spa`.
- Trên máy chủ (localhost), trình duyệt chưa đăng nhập Google vẫn là chủ máy như cũ. Đã đăng nhập Google thì
  là nhân viên đó cho tới khi đăng xuất (menu tài khoản › Đăng xuất).

Mã: `apps/server/src/auth/better-auth.ts`, migration `068_spa_auth.sql`, test `auth/better-auth.test.ts`.

## Cài đặt: tạo OAuth client trên Google Cloud Console

Chủ phòng khám tự làm một lần. Không gửi Client secret cho ai, chỉ dán vào file `.env` trên máy chạy AIOS.

1. Mở <https://console.cloud.google.com/>, đăng nhập bằng tài khoản Google quản lý phòng khám.
2. Thanh trên cùng › chọn dự án › **New project**. Đặt tên, ví dụ `Lenxy SMP`, bấm **Create**, rồi chọn dự án vừa tạo.
3. Menu ☰ › **APIs & Services** › **OAuth consent screen** (bản mới gọi là **Google Auth Platform** › **Branding**).
   Bấm **Get started**:
   - *App name*: `Lenxy SMP`; *User support email*: email của bạn.
   - *Audience*: **External** (nhân viên dùng Gmail cá nhân). Nếu mọi nhân viên dùng email Google Workspace của
     công ty thì chọn **Internal**, khi đó bỏ qua bước 5.
   - *Contact information*: email của bạn. Đồng ý điều khoản, bấm **Create**.
4. **Data Access** (hoặc *Scopes*): giữ mặc định. AIOS chỉ xin `openid`, `email`, `profile`, không cần duyệt app.
5. **Audience** › *Test users* › **Add users**: thêm email Google của từng nhân viên.
   Khi app ở chế độ *Testing*, chỉ các email này đăng nhập được (tối đa 100). Muốn bỏ giới hạn thì bấm
   **Publish app**; với 3 scope cơ bản trên, Google không bắt xét duyệt.
6. **Clients** (hoặc *Credentials* › **Create credentials** › **OAuth client ID**):
   - *Application type*: **Web application**; *Name*: `Lenxy SMP web`.
   - *Authorized JavaScript origins* (thêm từng dòng):
     - `http://localhost:5273`
     - `http://localhost:4480`
   - *Authorized redirect URIs* (thêm từng dòng, phải khớp từng ký tự):
     - `http://localhost:5273/api/auth/ba/callback/google` (khi chạy `npm run dev`)
     - `http://localhost:4480/api/auth/ba/callback/google` (khi mở thẳng server, bản build)
     - Nếu mở AIOS qua tên miền (AIOS_PUBLIC_URL), thêm `https://<tên-miền>` vào origins và
       `https://<tên-miền>/api/auth/ba/callback/google` vào redirect URIs.
   - Bấm **Create**. Google hiện **Client ID** và **Client secret**: chép lại.
7. Mở file `.env` ở thư mục gốc repo, thêm (mẫu ở `.env.example`):

   ```bash
   GOOGLE_CLIENT_ID=<Client ID vừa chép>
   GOOGLE_CLIENT_SECRET=<Client secret vừa chép>
   BETTER_AUTH_SECRET=<chuỗi ngẫu nhiên>
   ```

   Tạo `BETTER_AUTH_SECRET` bằng lệnh dưới, dán kết quả vào. Đổi chuỗi này thì mọi phiên Google bị đăng xuất.

   ```bash
   openssl rand -base64 48
   ```

8. Chạy lại `npm run dev`. Trang `/login` hiện nút **Đăng nhập bằng Google**.

### Địa chỉ dùng cho redirect

Google trả về `BETTER_AUTH_URL + /api/auth/ba/callback/google`. Mặc định `BETTER_AUTH_URL` là `AIOS_PUBLIC_URL`;
không có thì là `http://localhost:5273` (web dev). Khi chạy bản build ở cổng 4480 thì đặt
`BETTER_AUTH_URL=http://localhost:4480`. Mở bằng `localhost`, đừng mở bằng `127.0.0.1`: cookie gắn theo tên
máy, đổi tên giữa chừng thì Google trả về báo lỗi `state_mismatch`.

## Kiểm tra

1. Màn **Đội ngũ**: điền email Google của một nhân viên vào hồ sơ, gán chức vụ (vd KTV), bật *đăng nhập được*.
2. Mở cửa sổ ẩn danh › `http://localhost:5273/login` › **Đăng nhập bằng Google** › chọn tài khoản đó.
   Vào `/spa` với đúng menu và quyền của nhóm KTV. Màn Đội ngũ hiện "Đã liên kết Google: …".
3. Thử một email không có trong danh sách: quay về `/login` kèm thông báo từ chối.

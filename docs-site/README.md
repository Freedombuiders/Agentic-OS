# Tài liệu hướng dẫn Lenxy SMP · AIOS (Docusaurus)

Site tài liệu cho người dùng, song ngữ: tiếng Việt là bản gốc (`docs/`), tiếng Anh ở
`i18n/en/docusaurus-plugin-content-docs/current/` (cùng tên file, cùng `sidebar_position`).

```bash
npm install                      # trong docs-site/ (không thuộc workspaces của repo)
npm start                        # xem bản vi ở :3000
npm start -- --locale en         # xem bản en
npm run build && npm run serve   # build cả hai ngôn ngữ
```

## Ảnh chụp + chú thích

Ảnh không chụp tay. Mỗi nhóm màn có một manifest `shots/<nhóm>.json` (route, thao tác, các ô chú thích kèm nhãn vi/en).
`scripts/capture.mjs` mở AIOS bằng Playwright, chụp cả hai ngôn ngữ, ghi ảnh vào `static/img/shots/<lang>/` và toạ độ ô
vào `shots/.meta/` + `src/data/shots.generated.json`. Trong trang dùng `<Shot id="…" />` (không cần import): ảnh + ô đánh số
đè lên bằng HTML + danh sách chú thích, rê chuột sẽ sáng ô tương ứng.

```bash
# cần AIOS đang chạy: `npm run dev` ở gốc repo (web :5273)
node scripts/capture.mjs                        # chụp lại tất cả
node scripts/capture.mjs --file spa-ban-hang.json
node scripts/capture.mjs --only spa-pos --lang vi
```

Script **ẩn danh** mọi JSON từ `/api/*` (tên người, SĐT, email, địa chỉ, số tài khoản đổi sang giá trị giả cố định) và
**chặn** mọi request không phải GET cũng như mọi request ra ngoài localhost, nên chụp ảnh không bao giờ ghi vào dữ liệu thật.
Script thoát mã 2 nếu có ô chú thích không tìm thấy phần tử: sửa locator trong manifest rồi chụp lại.

## Thêm tài liệu cho phần khác của AIOS

Trang đặt ở `docs/he-thong/<phần>.mdx` (+ bản en), manifest ảnh ở `shots/<phần>.json`, rồi sửa bảng ở `docs/he-thong/index.md`.

## Deploy (omarchy → lenxy.ainexus.vn/docs/)

Site chạy riêng, không đụng app Lenxy: container `docs` (nginx, chỉ nghe `127.0.0.1:3010`) trong
`~/apps/deploy/compose.yaml` của máy omarchy, tunnel cloudflared chuyển `lenxy.ainexus.vn/docs*` vào đó.

```bash
npm run docs:deploy   # chạy ở GỐC repo: build bản /docs/ rồi rsync. Làm tay thì hai lệnh dưới:
cd docs-site && DOCS_URL=https://lenxy.ainexus.vn DOCS_BASE_URL=/docs/ npm run build
rsync -az --delete build/ omarchy:apps/docs/html/docs/     # nginx đọc thẳng thư mục, không cần restart
```

Lưu ý: site **công khai** (không qua đăng nhập của AIOS). Ảnh đã ẩn danh tên/SĐT nhưng số tiền là số thật.

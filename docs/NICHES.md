# Ngách, sản phẩm theo brand, thị trường của kênh

Phần này mở rộng luật Brand → Kênh → Đăng (`docs/BRAND-PUBLISHING.md`) cho bán hàng đa thương hiệu, trong nước và nước ngoài.

```
Ngách (nghiên cứu chung)    "AI cho doanh nghiệp", "Thời trang nam"
  └── Brand                  Tony Hoang, Áo X, Quần Y
        ├── Sản phẩm         Kho sản phẩm trong Brain, khoá `brand`
        ├── Kênh             mỗi kênh có thị trường (VN, US…) và ngôn ngữ
        └── Ý tưởng → kịch bản → bài đăng   (thuộc riêng brand)
```

## 1. Ngách

Nghiên cứu Dream 100 (kênh đối thủ, video bùng nổ, phân tích, hook) là dữ liệu thị trường: ai nhìn vào cũng thấy như nhau.
Nên nó thuộc **ngách**, không thuộc brand. Ý tưởng, kịch bản, bài đăng vẫn thuộc riêng từng brand.

- Bảng `niches` (migration `050_niches_market.sql`): mã, tên, mô tả, người phụ trách danh sách Dream 100, số ngày giãn cách.
- Kênh Dream thuộc một ngách: `dream_channels.niche_id`. Video, phân tích, hook đi theo kênh.
- Brand theo dõi ngách trong hồ sơ Brain: `brand.nicheIds` (cùng cách brand giữ `channelIds`). Một brand theo dõi tối đa 10
  ngách; một ngách có bao nhiêu brand theo dõi cũng được.
- Xoá ngách: kênh của ngách về "chưa xếp ngách". Ngách còn brand theo dõi thì không xoá được.

Giao diện:

- **Nội dung › Dream 100**: thanh ngách cạnh các tab. Chọn ngách thì video và kênh chỉ còn của ngách đó. Không chọn mà thanh
  "Đang xem" có brand thì tự lọc theo mọi ngách brand đó theo dõi ("Ngách của …"). Nút **Quản lý ngách** để tạo/sửa/xoá.
- Tab Kênh: cột **Ngách** đổi ngách từng kênh. Thêm kênh (một hoặc nhiều link) có ô "Thêm vào ngách".
- **Thương hiệu › bước 1 Định vị**: chọn ngách brand theo dõi, thấy brand nào khác chung ngách.

Ô "Nhóm" cũ của kênh Dream vẫn còn trong dữ liệu; giao diện chỉ hiện khi đã có nhóm.

### Nhiều brand chung một ngách

Ví dụ 4 diễn giả AI cùng ngách "AI cho doanh nghiệp": cùng danh sách Dream 100, quét một lần, phân tích một lần. Mỗi người lấy
cùng một video bùng nổ làm ý tưởng riêng theo góc của mình (mỗi video có tối đa một ý tưởng cho mỗi brand).

Chống đụng hàng (`apps/server/src/niches/service.ts`, `checkIdeaUse`):

| Trường hợp | AIOS làm gì |
|---|---|
| Brand khác đã lấy video này trong khoảng giãn cách của ngách, **cùng góc** (`angle`) | Từ chối tạo ý tưởng (409) |
| Brand khác đã lấy, khác góc | Cho tạo, trả `warning`: giữ góc và hook khác, đăng lệch ngày |
| Quá khoảng giãn cách | Không cảnh báo, vẫn ghi trong `alsoUsedBy` |

Khoảng giãn cách mặc định 7 ngày, đặt riêng từng ngách (0–90). Video không thuộc ngách nào dùng 7 ngày. Thẻ ý tưởng ở
**Nội dung › Ý tưởng** hiện "Video gốc này brand khác cũng đang dùng: …" (màu cảnh báo khi còn trong khoảng giãn cách).

## 2. Sản phẩm theo brand

Dùng Kho sản phẩm có sẵn trong Brain (`<brain>/<BRAIN_PATHS.products>/<slug>/index.md`, `docs`: `apps/server/src/products/brain.ts`).
Khoá frontmatter mới:

```yaml
brand: ao-x                 # mã brand sở hữu
tien_te: USD                # VND (mặc định), USD, EUR, GBP, AUD, CAD, JPY, SGD
gia: 24.99                  # tiền khác VND được có phần lẻ
cua_hang:                   # nơi bán; chỉ giữ link http(s)
  amazon: https://www.amazon.com/dp/B0…
  shopify: https://ao-x.com/products/polo-trang
  tiktok_shop: https://…
```

- Mẫu mới **Hàng hoá** (`_mau/hang-hoa.md`): SKU, chất liệu, size, màu, điểm bán, bằng chứng, góc quay gợi ý, điều không được nói.
  Máy đã có Kho sản phẩm từ trước được tự bù mẫu này (không ghi đè mẫu đã có).
- Màn **Sản phẩm**: lọc theo brand (`/products?brand=<id>`, `none` = chưa gắn), thẻ sản phẩm hiện brand và cửa hàng; khung chi
  tiết có ô chọn brand (ghi khoá `brand`, giữ nguyên chú thích YAML) và nút mở từng cửa hàng.
- **Thương hiệu › bước 5 Tài sản**: danh sách sản phẩm của brand.

## 3. Thị trường của kênh

Hồ sơ kênh có thêm `market`: `VN, US, UK, CA, AU, EU, JP, KR, SG, GLOBAL` (kênh cũ = VN), cạnh `language` (vi/en) đã có.
Sửa ở **Kênh › hồ sơ kênh**. `brand_targets` trả `market` và `language` từng kênh; bot viết bài riêng cho kênh khác thị trường
qua `textByChannel` của `brand_publish`, giá và link mua theo thị trường.

## 4. Công cụ MCP

| Công cụ | Việc |
|---|---|
| `niches_list` | Các ngách, người phụ trách, số kênh/video, brand theo dõi |
| `dream_outliers {brandId \| nicheId, days, minRatio}` | Video bùng nổ trong ngách của brand, mỗi video kèm `usedBy` (brand khác đã lấy, `conflict`) |
| `dream_hooks {brandId \| nicheId}` | Hook từ video trong ngách (cộng hook chủ tự thêm) |
| `dream_ideas {brandId}` | Ý tưởng của brand, kèm `usedBy` |
| `brand_products {brandId, slug?}` | Sản phẩm đang bán của brand: giá theo tiền tệ, cửa hàng, nội dung bán hàng |
| `brands_list` | Thêm số sản phẩm và ngách của từng brand |
| `kane_idea_create` | Có `videoId` thì kiểm đụng hàng như bảng trên, trả `warning` |

Thứ tự bot làm (dòng "LUẬT BRAND" trong `apps/server/src/mcp/protocol.ts`): `brands_list` → `dream_outliers {brandId}` →
`brand_products {brandId}` → `brand_targets {brandId}` → `brand_assets {brandId}` → làm nội dung → `brand_publish`.

## 5. API

| Route | Việc |
|---|---|
| `GET /api/niches` | Danh sách ngách kèm số đếm và brand theo dõi |
| `POST /api/niches` | Tạo `{name, description, owner, spacingDays}`; mã tự sinh từ tên |
| `PATCH /api/niches/:id` | Sửa |
| `DELETE /api/niches/:id` | Xoá (409 nếu còn brand theo dõi) |
| `PATCH /api/dream/channels/:id {nicheId}` | Đổi ngách của kênh Dream (`null` = bỏ) |
| `POST /api/dream/channels/bulk {…, nicheId}` | Thêm nhiều kênh vào một ngách |
| `POST /api/dream/videos/search {nicheId \| nicheIds}` | Lọc video theo ngách (`nicheId: "none"` = chưa xếp ngách) |
| `PUT /api/products/:slug/brand {brandId}` | Gắn sản phẩm vào brand (`null` = bỏ gắn) |

## Chưa làm

AIOS hiện thiết kế cho **một người dùng** vận hành nhiều brand (quyết định 2026-12-04): không làm phân quyền theo người
cho tới khi chủ yêu cầu.

- Nhập sản phẩm từ Shopify (kết nối Shopify đã có trong AIOS, bot đọc được sản phẩm; chưa có nút nhập vào Kho sản phẩm).
- Đường đăng TikTok và đo đơn hàng theo bài (UTM, Shopify, Amazon Attribution).
- Giá theo từng thị trường cho một sản phẩm (hiện một sản phẩm một tiền tệ).

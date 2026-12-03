# Kho chính: cấu trúc thư mục

> Trạng thái: **ĐÃ ÁP DỤNG 03/12/2026** (mục 8). Kho chính ở `data/brain` (id `chinh` trong `data/brain.yaml`).
> Đường dẫn code dùng: `packages/shared/src/brain-layout.ts` (`BRAIN_AREAS`, `BRAIN_PATHS`). Hồ sơ có cấu trúc: `packages/shared/src/brain-records.ts`.
> Tham khảo: Tony Brain (đánh số tầng 00–99, plugin 10X Growth OS), repo BIZ.MKT.OS, bộ 26 skill Fullstack Marketing của Run By Linh (RBL), code AIOS hiện tại.

## 1. Bài toán

Kho chính là bộ não chung của công ty: người đọc, bot GenBot đọc, các màn hình AIOS đọc và ghi. Hiện tại nó có
8 thư mục đặt theo lúc làm tính năng (`san-pham`, `noi-dung`, `marketing`, `ca-nhan`, `cong-thuc`, `skills`,
`tong-ket-tuan`, `95 BUSINESS`). Vì vậy:

- Không nhìn ra công ty chạy thế nào: mô hình kinh doanh, khách hàng, thương hiệu chưa có chỗ.
- Thông tin nền bị rải rác. Ví dụ hồ sơ thương hiệu, kênh và nhân vật cùng nằm trong một file `marketing/ho-so.md`.
- Skill marketing (RBL, Kane) cần cùng một bộ dữ liệu nền nhưng không có chỗ chuẩn để đọc, nên lần nào cũng phải hỏi lại.

## 2. Nguyên tắc thiết kế

1. **Xếp theo đường đi của đồng tiền.** Mô hình kinh doanh, khách hàng, sản phẩm, thương hiệu, marketing, nội dung,
   bán & chăm sóc, vận hành, AI. Đọc từ trên xuống là hiểu công ty.
2. **Mỗi khu trả lời một câu hỏi.** Phân vân một tài liệu để đâu thì hỏi "nó trả lời câu hỏi nào".
3. **Số có nghĩa (kiểu Johnny Decimal).** Hàng chục là khu, hàng đơn vị là mục, nên "mục 53" là Chiến dịch.
   Mỗi khu tối đa 9 mục, không trùng số giữa các khu.
4. **Hai loại file:**
   - **Hồ sơ nền**: mỗi chủ đề đúng 1 file, tên cố định, có form trong app để sửa, skill/bot đọc làm dữ liệu đầu vào.
     Ví dụ: Business Model Canvas, Chân dung khách hàng, Offer, Định vị, Giọng thương hiệu, Từ điển KPI.
     RBL gọi bộ này là *Context Pack* và đặt luật "một đầu ra chuẩn chỉ có một nơi lưu chính thức".
   - **Hồ sơ việc**: sinh ra theo thời gian (chiến dịch, bài viết, báo cáo, nghiên cứu), tên có ngày `YYYY-MM-DD` hoặc
     `YYYY-MM`. **Một chiến dịch là một thư mục** chứa kế hoạch, brief, quảng cáo và báo cáo của nó.
5. **Mục nhỏ là một file, mục lớn mới thành thư mục.** Không tạo thư mục rỗng.
6. **Kho công ty không chứa đồ cá nhân, không chứa dữ liệu khách hàng định danh.** Đồ cá nhân về Tony Brain. Danh sách
   khách hàng và lead nằm trong CRM của app (SQLite); kho chỉ chứa chân dung, phân khúc và case đã ẩn danh hoặc được phép.

## 3. Cây thư mục

`[form]` = sau này có form trong app để xem và sửa (form ghi thẳng vào file .md này).
`→ từ` = chỗ đang có hiện tại.

```
Kho chính/
├── 00 BẮT ĐẦU/
│   ├── 00 Bản đồ kho.md                 mỗi mục 1 dòng: trả lời câu hỏi gì, ai sửa, bot nào đọc
│   ├── 01 Công ty trong 1 trang.md      Context Pack: app tự ghép từ các hồ sơ nền, bot đọc đầu mỗi phiên
│   ├── 02 Quy ước.md                    đặt tên, frontmatter, trạng thái, phiên bản
│   └── 03 Ưu tiên quý này.md
│
├── 10 MÔ HÌNH KINH DOANH/               Vì sao, cho ai, kiếm tiền thế nào?
│   ├── 11 Tầm nhìn - Sứ mệnh - Giá trị cốt lõi.md   [form]
│   ├── 12 Business Model Canvas.md                  [form 9 ô]
│   ├── 13 Value Proposition Canvas/                 [form] mỗi phân khúc 1 file: việc, nỗi đau, lợi ích ↔ sản phẩm, thuốc giảm đau, tạo lợi ích
│   ├── 14 Mô hình doanh thu & con số.md             [form] giá vốn, biên lợi nhuận, AOV, CAC, LTV, điểm hoà vốn
│   ├── 15 Mục tiêu & OKR/                           [form] 2027.md · 2026-Q4.md  (→ từ ca-nhan/muc-tieu-quy.md)
│   ├── 16 Nguồn lực & ràng buộc.md                  ngân sách, đội ngũ, điều KHÔNG làm
│   └── 17 Nhật ký quyết định/                       2026-12-03 <quyết định>.md: bối cảnh, lựa chọn, lý do
│
├── 20 KHÁCH HÀNG & THỊ TRƯỜNG/          Bán cho ai, họ nghĩ gì, ai đang cạnh tranh?
│   ├── 21 Chân dung khách hàng/         [form] mỗi phân khúc 1 file: nhu cầu, nỗi đau, động lực, rào cản, hành vi, nấc nhận thức
│   ├── 22 Hành trình mua.md             [form] giai đoạn × điểm chạm × câu hỏi trong đầu khách × nội dung cần có
│   ├── 23 Insight/                      mỗi insight 1 file: sự thật – căng thẳng – động lực – hệ quả marketing + độ tin cậy
│   ├── 24 Đối thủ/                      00 Bảng so sánh.md + mỗi đối thủ 1 file (offer, giá, thông điệp, kênh, bằng chứng)
│   ├── 25 Thị trường & phân khúc.md     bản đồ thị trường, quy mô, xu hướng
│   ├── 26 Dream 100 & chuyên gia/       (→ từ ca-nhan/dream-100/)
│   ├── 27 Tiếng nói khách hàng/         phỏng vấn, khảo sát, phản hồi (đã ẩn danh)
│   └── 28 Nghiên cứu/                   2026-12 <chủ đề>.md: đầu ra marketing-research
│
├── 30 SẢN PHẨM & OFFER/                 Bán cái gì, giá bao nhiêu, vì sao tin?
│   ├── 31 Danh mục sản phẩm/            <san-pham>/index.md, faq.md, kich-ban-chot.md… (→ từ san-pham/, app Sản phẩm đọc)
│   ├── 32 Offer/                        [form] mỗi offer 1 file theo khuôn Hormozi của BIZ.MKT.OS: kết quả mơ ước, nỗi đau, cơ chế, value stack, quà tặng, cam kết, gói giá
│   ├── 33 Bằng chứng/                   [form] số liệu, chứng nhận, kết quả học viên, ảnh trước/sau. Skill nào cũng đòi "bằng chứng"
│   ├── 34 Lộ trình sản phẩm.md
│   └── _mau/                            mẫu theo loại sản phẩm (→ từ san-pham/_mau/)
│
├── 40 THƯƠNG HIỆU/                      Khách nhìn mình là ai? (brand guideline)
│   ├── 41 Định vị.md                    [form] tuyên bố định vị, khung tham chiếu, khác biệt, lời hứa, lý do tin
│   ├── 42 Thông điệp.md                 [form] trụ cột thông điệp, tagline, điều KHÔNG được tuyên bố
│   ├── 43 Giọng thương hiệu.md          [form] tính cách, xưng hô, từ dùng/cấm, ví dụ đạt/chưa đạt
│   ├── 44 Nhận diện hình ảnh/           00 Quy chuẩn.md (màu, font, logo, vùng an toàn) + logo/ font/ mau-thiet-ke/
│   ├── 45 Nhân vật & giọng đọc.md       KOL, avatar AI, giọng Hoàng/LucyLab (→ tách từ marketing/ho-so.md)
│   ├── 46 Câu chuyện thương hiệu.md     chuyện khởi nghiệp, founder story
│   └── 47 Quy định quảng cáo & pháp lý.md   điều luật và nền tảng cấm, từ ngữ rủi ro
│
├── 50 MARKETING/                        Khách biết đến mình bằng cách nào?
│   ├── 51 Chiến lược marketing.md       mục tiêu, vai trò từng kênh, phân bổ ngân sách, lộ trình
│   ├── 52 Kênh/                         [form] 00 Tổng quan kênh.md + mỗi kênh 1 file (→ tách từ marketing/ho-so.md)
│   ├── 53 Chiến dịch/                   mỗi chiến dịch 1 thư mục, xem mục 4
│   ├── 54 Phễu & chuyển đổi/            sơ đồ phễu, landing page, lead magnet, tỷ lệ từng bước
│   ├── 55 Đo lường/                     [form] Từ điển KPI.md · Quy ước UTM & đặt tên.md · Đặc tả dashboard.md
│   ├── 56 Báo cáo/                      2026-12 Tháng.md · 2026-W49 Tuần.md
│   └── 57 Phân loại hook & format.md    (→ từ marketing/phan-loai-hook.md)
│
├── 60 NỘI DUNG/                         Xưởng nội dung
│   ├── 61 Trụ cột nội dung.md           [form] trụ cột × hành trình × kênh, tỷ trọng, chỉ số
│   ├── 62 Ngân hàng ý tưởng/            ý tưởng đã chấm điểm, ưu tiên
│   ├── 63 Lịch nội dung/                2026-12.md
│   ├── 64 Bản thảo/                     (→ từ noi-dung/ban-thao/)
│   ├── 65 Video/                        bản chuẩn bị video (→ từ marketing/video/)
│   ├── 66 Thiết kế/                     brief, concept dùng chung (không thuộc riêng chiến dịch nào)
│   ├── 67 Bài đã đăng/                  ghi chú bai-dang, vòng học đọc ở đây (→ từ noi-dung/bai/)
│   └── 68 Tổng kết tuần/                (→ từ tong-ket-tuan/)
│
├── 70 BÁN HÀNG & CHĂM SÓC KHÁCH HÀNG/   Từ lead đến khách trung thành
│   ├── 71 Vòng đời khách hàng.md        trạng thái lead/khách, điều kiện chuyển, SLA phản hồi; khớp pipeline CRM
│   ├── 72 Kịch bản tư vấn & chốt/
│   ├── 73 Xử lý từ chối.md
│   ├── 74 Báo giá & hợp đồng mẫu/
│   ├── 75 Chăm sóc sau mua/             onboarding, mốc chăm, tái mua, bán thêm, kích hoạt lại
│   ├── 76 FAQ & chính sách/             bảo hành, đổi trả, hoàn tiền
│   ├── 77 Kịch bản CSKH/                Zalo, Messenger (bot cskh đọc)
│   ├── 78 Khiếu nại & sự cố.md
│   └── 79 Cảm nhận & case study/
│
├── 80 VẬN HÀNH & TÀI CHÍNH/             Bộ máy bên trong
│   ├── 81 Sơ đồ tổ chức & vai trò.md    người + bot, ai chịu trách nhiệm, ai duyệt gì
│   ├── 82 Quy trình chuẩn (SOP)/
│   ├── 83 Tuyển dụng & đào tạo/
│   ├── 84 Văn hoá & nội quy.md
│   ├── 85 Công cụ & nhà cung cấp.md
│   ├── 86 Đối tác & affiliate.md
│   ├── 87 Tài chính.md                  chính sách chi, hạn mức duyệt
│   ├── 88 Thuế & kế toán/
│   └── 89 Pháp lý & giấy phép/
│
├── 90 BỘ NÃO AI/                        Bot làm việc thế nào?
│   ├── 91 Công thức/                    ke-toan/, kane/… bot chỉ đọc (→ từ cong-thuc/)
│   ├── 92 Skills/                       (→ từ skills/)
│   ├── 93 Bộ nhớ/                       về bạn, sở thích, doanh nghiệp, quyết định (→ từ bo-nho/)
│   └── 94 Bài học/                      chỉ bài học đã duyệt: căn cứ, phạm vi, ngoại lệ, người duyệt
│
├── 98 MẪU/                              mỗi hồ sơ nền có 1 mẫu, đây cũng là khuôn của form
└── 99 LƯU TRỮ/                          chiến dịch xong, tài liệu hết hiệu lực; lưu trữ, không xoá
```

## 4. Một chiến dịch = một thư mục

```
50 MARKETING/53 Chiến dịch/2026-12 Tết - Khoá AI bán hàng/
├── 00 Tóm tắt chiến dịch.md     [form] mục tiêu, đối tượng, offer, thời gian, ngân sách, KPI, người duyệt, trạng thái
├── 01 Kế hoạch.md               giai đoạn, ma trận offer–thông điệp–kênh–nội dung, tiến độ, phân công
├── 02 Ngân sách.md              tối thiểu / cơ sở / mở rộng + giả định
├── 03 Thiết kế/                 brief-*.md, concept-*.md, bản đồ thích ứng kích thước
├── 04 Quảng cáo/                chien-luoc.md · thu-nghiem.md (giả thuyết, biến, quy tắc thắng/thua) · mau-quang-cao.md
├── 05 Báo cáo/                  2026-12-W1.md …
└── 06 Kết luận.md               kết quả và bài học đề xuất (duyệt xong mới chép sang 94)
```

Chiến dịch xong thì đổi `trang_thai: xong`, cuối quý chuyển cả thư mục sang `99 LƯU TRỮ/`.

## 5. Thông tin nào lưu ở file nào

| Thông tin | File | Skill/bot đọc |
|---|---|---|
| Doanh nghiệp làm gì, kiếm tiền ra sao | 12 Business Model Canvas | tất cả (qua Context Pack) |
| Hồ sơ giá trị theo phân khúc | 13 Value Proposition Canvas/<phân khúc> | offer-message-audit, brand-positioning, content-pillar |
| Biên lợi nhuận, CAC, LTV | 14 Mô hình doanh thu & con số | ads-strategy-planner, campaign-planner |
| Mục tiêu năm/quý | 15 Mục tiêu & OKR | marketing-strategy, campaign-planner, content-pillar, content-plan |
| Ngân sách, nguồn lực, giới hạn | 16 Nguồn lực & ràng buộc | mọi skill (mục "Giới hạn" trong mẫu RBL) |
| Phân khúc, nỗi đau, nấc nhận thức | 21 Chân dung khách hàng | content-copywriter, content-ideation, ads-copywriting |
| Hành trình mua, điểm chạm | 22 Hành trình mua | content-pillar, crm-lifecycle, measurement-designer |
| Insight | 23 Insight | content-ideation, brand-positioning |
| Đối thủ | 24 Đối thủ | marketing-research, brand-positioning, offer-message-audit |
| Sản phẩm chi tiết | 31 Danh mục sản phẩm | bot bán hàng, cskh, app Sản phẩm |
| Gói, giá, điều kiện | 32 Offer/<slug> | offer-message-audit, ads-copywriting, campaign-planner |
| Bằng chứng | 33 Bằng chứng | content-copywriter, ads-copywriting (cấm bịa bằng chứng) |
| Tuyên bố định vị, lời hứa | 41 Định vị | brand-positioning (ghi), marketing-strategy (đọc) |
| Giọng, từ dùng/cấm | 43 Giọng thương hiệu | content-copywriter, ads-copywriting, bot cskh |
| Logo, màu, font | 44 Nhận diện hình ảnh | design-brief, visual-concept, design-asset, design-adapt |
| Điều luật/nền tảng cấm | 47 Quy định quảng cáo | ads-copywriting, content-copywriter |
| Vai trò từng kênh, định dạng | 52 Kênh | content-plan, campaign-planner |
| Kế hoạch, ngân sách, quảng cáo của một đợt | 53 Chiến dịch/<đợt>/ | campaign-planner, ads-*, design-* |
| Công thức và định nghĩa KPI, UTM | 55 Đo lường | measurement-designer (ghi), performance-analysis, report-writer, data-preparation |
| Báo cáo tuần/tháng | 56 Báo cáo | marketing-report-writer (ghi) |
| Trụ cột, ý tưởng, lịch | 61 · 62 · 63 | content-pillar, content-ideation, content-plan (ghi) |
| Trạng thái lead/khách, SLA | 71 Vòng đời khách hàng | crm-lifecycle-builder, bot cskh, CRM |
| Quy trình người + AI | 82 SOP | marketing-workflow-builder (ghi) |
| Bài học đã duyệt | 94 Bài học | mọi skill (RBL `memory/lessons_learned.md` dời về đây) |

Năm nhóm "dữ liệu nên chuẩn bị" trong hướng dẫn RBL (mục 7.1) ứng với các khu: nền tảng doanh nghiệp ở 10,
sản phẩm & offer ở 30, khách hàng ở 20, nhận diện & giọng ở 40, kênh & dữ liệu ở 50. `00/01 Công ty trong 1 trang.md`
là bản tóm tắt tự ghép từ đúng năm nhóm đó, giao việc cho skill thì đưa file này kèm theo.

## 6. Frontmatter chung

Lấy từ mẫu đầu vào RBL (mục "Nguồn và độ tin cậy", "Quyền phê duyệt") và mục quản lý phiên bản trong hướng dẫn:

```yaml
---
loai: chan-dung-khach-hang      # khớp với tên mẫu trong 98 MẪU; form dựa vào đây
trang_thai: nhap                # nhap | cho-duyet | da-duyet | het-hieu-luc
xac-nhan: gia-dinh              # da-xac-nhan | gia-dinh (thông tin chưa kiểm chứng phải gắn nhãn)
nguon: phỏng vấn 12 khách, 11/2026
ky-du-lieu: 2026-Q4
nguoi_duyet: Hoàng
phien-ban: 1.0                  # sửa nhỏ +0.1, đổi cấu trúc/cam kết +1.0
hieu-luc: 2026-12-03
---
```

Luật: bot chỉ được tạo hoặc sửa ở `trang_thai: nhap` hay `cho-duyet`. Chỉ chủ chuyển sang `da-duyet`. Skill chỉ dùng
hồ sơ nền `da-duyet` làm dữ kiện, còn lại phải coi là giả định.

## 6b. Hồ sơ có cấu trúc: Obsidian vừa lưu vừa hiển thị

Học từ hai chỗ đã chạy thật:

- **10X Tony Business Growth OS** (plugin `tony-who10x-engine` trong Tony Brain, thư mục `95 BUSINESS/…/Market Research`):
  mỗi bản ghi là một file `.md` gồm frontmatter (`kwho_id`, `kwho_kind`, `kwho_schema`, `kwho_revision`), một bảng dễ đọc
  sinh lại mỗi lần lưu, và một khối ```` ```kwho-data ```` (JSON) là nguồn chuẩn. Ảnh đính kèm nằm ở `Attachments/<id>/`.
  Plugin "chỉ là bàn phím và ống kính", dữ liệu sống trong Markdown. AIOS đã đọc được định dạng này (`crm/import-10x.ts`).
- **BIZ.MKT.OS** (github.com/Freedombuiders/BIZ.MKT.OS): *artifact-first*. Mỗi bước pipeline ghi một file `.md` cho người đọc
  và một file `.json` làm hợp đồng cho bước sau (`01-niche-research-report`, `02-offer.json`, `04-copy.json`), kèm mẫu HTML
  để hiển thị báo cáo. Bước sau đọc file chứ không đọc lịch sử chat, nên dừng ở đâu chạy tiếp được ở đó.

Gộp lại thành **một file, ba lớp**, cho mọi hồ sơ nền và hồ sơ việc có cấu trúc:

````markdown
---
aios_kind: bmc                 # loại hồ sơ → app biết dùng form và cách hiển thị nào
aios_schema: 1                 # đổi cấu trúc thì tăng, app tự nâng cấp
aios_revision: 7               # mỗi lần lưu +1, chống ghi đè khi bot và người sửa cùng lúc
trang_thai: da-duyet           # nhap | cho-duyet | da-duyet | het-hieu-luc
nguoi_duyet: Hoàng
hieu-luc: 2026-12-03
tags: [aios/bmc]
---
# Business Model Canvas: Founder Agentic OS

> [!info] Sửa trong AIOS › Mô hình kinh doanh (hoặc sửa khối aios-data cuối file).
> Phần dưới đây sinh lại mỗi lần lưu.

## Phân khúc khách hàng
- Chủ SME 10–200 nhân sự đang quá tải vận hành *(đã xác nhận: 12 phỏng vấn)*
## Giá trị đề xuất
- …(8 khối còn lại)

```aios-data
{ "customerSegments": [{ "text": "Chủ SME 10–200 nhân sự…", "xacNhan": "da-xac-nhan", "bangChung": "[[27 Phỏng vấn 11-2026]]" }],
  "valuePropositions": [ … ], "channels": [ … ], "customerRelationships": [ … ], "revenueStreams": [ … ],
  "keyResources": [ … ], "keyActivities": [ … ], "keyPartners": [ … ], "costStructure": [ … ] }
```
````

- **Lớp 1, frontmatter (phẳng):** để Obsidian Bases/Dataview lọc và đếm. Đầu mỗi khu có `00 Registry.base` giống Tony Brain
  (ví dụ: liệt kê mọi offer đang bán, mọi chân dung đã duyệt).
- **Lớp 2, thân bài sinh tự động:** người và bot đọc được ngay trong Obsidian, link `[[…]]` sang bằng chứng vẫn bấm được.
- **Lớp 3, khối `aios-data` (JSON):** nguồn chuẩn duy nhất. Form trong app đọc và ghi khối này rồi sinh lại lớp 2.
  Skill (RBL, BIZ.MKT.OS) đọc khối này làm dữ liệu đầu vào và ghi kết quả vào đây, không cần file `.json` đi kèm.

Hiển thị ở hai nơi, dùng chung một file:

| Nơi | Cách hiển thị |
|---|---|
| AIOS web | Mỗi `aios_kind` có một màn: BMC là lưới 9 ô kinh điển, VPC là hình vuông + hình tròn, Brand Guideline là một trang ghép từ 41–47, offer là value stack + bảng giá. Bấm ô nào sửa ô đó; xuất HTML/PDF. |
| Obsidian | Không cài gì vẫn đọc được lớp 2. Bước sau có thể làm plugin nhỏ "AIOS lens" vẽ khối `aios-data` thành lưới BMC ngay trong note (giống plugin Bánh Xe Cuộc Đời vẽ khối `banh-xe`). |

Quy tắc ghi: app và bot chỉ ghi qua API của AIOS (kiểm `aios_revision`, lưu lịch sử vào bảng memory_events để hoàn tác được).
Sửa tay trong Obsidian thì sửa khối `aios-data`; lần mở sau app sinh lại thân bài.

### Các loại hồ sơ cho Business Model Canvas và Brand Marketing

| `aios_kind` | File | Trường chính trong `aios-data` | Lấy khuôn từ |
|---|---|---|---|
| `bmc` | 10/12 Business Model Canvas.md | 9 khối, mỗi ý có `text`, `xacNhan` (đã xác nhận/giả định), `bangChung` | Strategyzer |
| `vpc` | 10/13 Value Proposition Canvas/<phân khúc>.md | Hồ sơ khách: `jobs`, `pains`, `gains` (có hạng, mức độ). Bản đồ giá trị: `products`, `painRelievers`, `gainCreators`; `fit` nối từng nỗi đau với cách giải | Strategyzer + `anchor.pains/gains` của offer Hormozi |
| `muc-tieu` | 10/15 Mục tiêu & OKR/<kỳ>.md | mục tiêu, kết quả then chốt, chỉ số hiện tại | |
| `chan-dung` | 20/21 Chân dung khách hàng/<phân khúc>.md | nhân khẩu, bối cảnh, nhu cầu, nỗi đau, động lực, rào cản, hành vi, nấc nhận thức, câu nói thật của khách, dấu hiệu nhận ra | RBL marketing-research; 10X WHO (`mrBrief.portrait`, `motivations`, `fears`, `quotes`) |
| `doi-thu` | 20/24 Đối thủ/<tên>.md | offer, giá, thông điệp, kênh, bằng chứng, điểm mạnh/yếu, ảnh chụp ở `_dinh-kem/<id>/` | RBL marketing-research |
| `nghien-cuu-ngach` | 20/28 Nghiên cứu/<slug>.md | điểm ngách /100 theo tiêu chí, từ khoá (lượng tìm, CPC, xu hướng), tín hiệu, đối thủ, kết luận Go/No-Go | BIZ.MKT.OS `market-research` (`niche-report.json`) |
| `offer` | 30/32 Offer/<slug>.md | `anchor` (phân khúc, kết quả mơ ước, nỗi đau, lợi ích), `notFor`, `mechanism`, `valueEquation`, `coreOffer`, `bonuses`, `guarantee`, `urgency`, `pricing.tiers`, `faq` | BIZ.MKT.OS `biz-offer-alex-hormozi` (`02-offer.json`, giữ nguyên tên trường để pipeline landing page đọc được) |
| `bang-chung` | 30/33 Bằng chứng/<slug>.md | loại (số liệu, chứng nhận, kết quả học viên, testimonial), nội dung, nguồn, được phép dùng công khai không | |
| `dinh-vi` | 40/41 Định vị.md | khách ưu tiên, khung tham chiếu cạnh tranh, khác biệt, lợi ích cốt lõi, lời hứa, lý do tin (link bằng chứng), điều không tuyên bố, các phương án đã cân nhắc, giả thuyết cần kiểm | RBL brand-positioning-builder |
| `thong-diep` | 40/42 Thông điệp.md | trụ cột thông điệp (tên, ý chính, bằng chứng), tagline, thông điệp theo phân khúc | RBL |
| `giong` | 40/43 Giọng thương hiệu.md | tính cách ("là / không là"), xưng hô theo kênh, từ nên dùng, từ cấm, ví dụ đạt/chưa đạt | RBL, skill humanizer-vi |
| `nhan-dien` | 40/44 Nhận diện hình ảnh/00 Quy chuẩn.md | màu (tên, hex, vai trò), font, logo (file, vùng an toàn, cách dùng sai), phong cách ảnh | RBL design-*; brand guideline Tony Hoang (rocket-infographic) |
| `nhan-vat` | 40/45 Nhân vật & giọng đọc.md | nhân vật, diện mạo, giọng đọc (VieNeu, LucyLab) | `marketing/ho-so.md` hiện tại |
| `kenh` | 50/52 Kênh/<kênh>.md | id kênh trong AIOS, vai trò trong hành trình, định dạng, tần suất, KPI | RBL content-plan |
| `chien-dich` | 50/53 Chiến dịch/<đợt>/00 Tóm tắt chiến dịch.md | mục tiêu, đối tượng, offer (link), thời gian, ngân sách, KPI, trạng thái | RBL campaign-planner |
| `pheu` | 50/54 Phễu & chuyển đổi/<slug>/ | copy (`04-copy` của BIZ.MKT.OS), link landing page đã deploy, form, email, tỷ lệ từng bước | BIZ.MKT.OS bước 3–7 |

Pipeline BIZ.MKT.OS đặt vào kho như sau: bước 1 ghi vào `20/28`, bước 2 ghi vào `30/32`, bước 3 ghi vào `50/54/<slug>/`.
Mã landing page (Next.js) vẫn nằm ngoài kho, vì đó là code chứ không phải kiến thức. Hồ sơ phễu chỉ giữ link repo và URL đã deploy.

## 7. Form cần làm sau (theo thứ tự đáng làm)

1. Business Model Canvas (9 ô) và Value Proposition Canvas (theo phân khúc)
2. Chân dung khách hàng + Hành trình mua
3. Offer & bảng giá + Bằng chứng
4. Định vị + Giọng thương hiệu + Nhận diện. Phần nhân vật/giọng đọc và kênh đã có form ở Marketing › Thương hiệu & nhân vật.
   Bước thiết lập thương hiệu 6 bước của Kho nội dung (Kane) cũng ghi về đây thay vì chỗ riêng.
5. Tạo chiến dịch (wizard sinh thư mục ở mục 4)
6. Từ điển KPI

Form nào cũng đọc/ghi file .md: sửa ở app hay sửa trong Obsidian đều ra cùng một kết quả.

## 8. Đã làm (03/12/2026)

### Chốt
Đánh số bước 10 · tên viết hoa có dấu · Bán hàng và CSKH chung khu 70 · nguồn chuẩn là khối JSON `aios-data`.
Khác với bản đề xuất ở trên:
- Hồ sơ app quản lý (thương hiệu, kênh, nhân vật) giữ nguyên một file `40 THƯƠNG HIỆU/40 Hồ sơ thương hiệu.md`, chưa tách ra 45/52.
- `_mau/` nằm trong `30 SẢN PHẨM & OFFER/31 Danh mục sản phẩm/_mau/` (app đọc cả thư mục 31).
- Giọng bot CSKH: `70 …/77 Kịch bản CSKH/Giọng CSKH.md` (bản cũ `giong-noi.md` ở gốc vẫn đọc).
- `ca-nhan/` (trừ dream-100, mục tiêu quý), `95 BUSINESS/` và `README.md` cũ chuyển vào `99 LƯU TRỮ/`, chưa chia nhỏ.
- Frontmatter dùng gạch dưới: `trang_thai`, `nguoi_duyet`, `cap_nhat`.

### Dời file
`npm run brain:migrate -w @aios/server` (mặc định chỉ in kế hoạch; `-- --apply` để chạy thật, tự sao lưu `data/brain` và
`aios.db` vào `data/backups/brain-layout-<giờ>/`). Bảng chuyển: `LEGACY_MOVES` trong `apps/server/src/brain/layout-migrate.ts`.
Gộp thư mục: file giống hệt thì bỏ bản cũ; khác nhau thì bản cũ (của chủ) thắng, bản app vừa chép đổi đuôi `.app-moi`.
Cập nhật đường dẫn trong DB (`brain_usage`, `learn_*`, `mkt_content`, `experts_reports`, `memory_events`, link `brain://`
trong JSON), xoá chỉ mục `brain_docs`/`brain_links` để lập lại.

Lần chạy 03/12: 3.349 file dời, 72 file trùng bỏ, 1 xung đột (`ke-toan/xuat-excel/SKILL.md`, giữ bản của chủ), 1 link sửa.
Sao lưu: `data/backups/brain-layout-2026-12-03T07-37-10`.

### Hồ sơ có cấu trúc (mục 6b)
- Loại đã có: `bmc` (`10/12 Business Model Canvas.md`), `vpc` (`10/13 Value Proposition Canvas/<phân khúc>.md`).
- API: `GET /api/brain/record?folder=&path=`, `POST /api/brain/record` (tạo, 409 nếu đã có), `PUT /api/brain/record`
  (lưu kèm `hash` lúc đọc, lệch thì 409; chỉ chủ chuyển sang `da-duyet`). Mã: `apps/server/src/brain/records.ts`.
- Màn hình: **Mô hình kinh doanh** (`/business`), tab BMC và VPC, sửa từng khối, đánh dấu giả định / đã xác nhận, nguồn.

### Dữ liệu đã điền (từ Tony Brain, trạng thái `cho-duyet` trừ khi ghi khác)
00 (bản đồ, công ty trong 1 trang, quy ước, ưu tiên quý) · 10/11–17 (tầm nhìn, BMC v0.3, 2 VPC, con số, OKR Q4,
cột mốc dài hạn, ràng buộc, 5 quyết định) · 20/21 (2 chân dung), 20/24 (bảng đối thủ) · 30/32 (thang giá trị 2027,
thử thách 7 ngày) · 40/41–44, 46.

### Bot dựng Business Model Canvas
- Bot GenBot tên `business-model` ("Dựng mô hình kinh doanh"), chọn ở **Mô hình kinh doanh**; lưu ở settings `business.bmc_bot_id`. AIOS tạo/liên kết bot, ghi SOUL và bật "Acts as me". Mã: `apps/server/src/business/`.
- Hai công cụ MCP `aios`: `bmc_doc` (đọc BMC, hash, câu phỏng vấn còn thiếu) và `bmc_ghi` (ghi kèm `hash`; `khoi`, `che_do` thay/them, `phong_van`, `trang_thai` nhap/cho-duyet, bot không được đặt `da-duyet`). Bot BMC không có quyền ghi thư mục `chinh` theo `brain_bot_access`, nên `bmc_ghi` lưu bằng quyền chủ nhưng CHỈ cho bot đang cấu hình ở `business.bmc_bot_id` và chỉ file BMC; bot khác bị từ chối.
- 20 câu phỏng vấn cố định (`BMC_INTERVIEW`), câu trả lời lưu ở `phongVan` trong khối `aios-data` và hiện ở mục "Phỏng vấn" của khối hiển thị.
- 3 chế độ giao việc: `fill` (điền 9 khối từ câu trả lời + Kho kiến thức), `interview` (bot hỏi từng câu trong chat GenBot), `block` (làm lại một khối).
- Route `/api/business`: `GET /bmc-bot`, `POST /bmc-bot/ensure`, `PUT /bmc-bot {botId}`, `POST /bmc/handoff {mode, block?, note}` (409 khi chưa có bot), `GET /bmc/tasks`.

## 9. Việc tiếp

1. Form tiếp theo theo mục 7: định vị, giọng, chân dung, offer thành hồ sơ có cấu trúc (thêm `aios_kind` vào `RECORD_KINDS`).
2. Tách `40 Hồ sơ thương hiệu.md` (nhân vật → 45, kênh → 52) khi màn Thương hiệu & nhân vật đổi sang đọc nhiều file.
3. Chia `99 LƯU TRỮ/95 BUSINESS/10X…` (Market Research → 28, Offers → 32, Contracts → 74, Interviews → 27).
4. Bộ skill RBL: chưa chép. Cần chủ xác nhận quyền dùng (hướng dẫn RBL yêu cầu chỉ cài từ nguồn RBL).

# Phòng Kế toán

Ngày lập: 03/12/2026. Người quyết: Hoàng. Bản xem giao diện: `docs/assets/ke-toan-mockup.html` (mở bằng trình duyệt, số liệu minh hoạ).

## Trạng thái (03/12/2026)

K1 đã code, chủ duyệt ngày 03/12/2026. Chưa commit.

- Server `apps/server/src/ke-toan/` (API `/api/ke-toan/*`, migration `032_ke_toan.sql`, 22 test). Web `apps/web/src/features/ke-toan/` (menu Tài chính › Kế toán: Tổng quan, Công nợ, Sổ thu chi, Cài đặt). Kiểu chung `packages/shared/src/ke-toan.ts`.
- Nhập sao kê ngân hàng và sổ quỹ/sổ tiền gửi MISA (.xlsx, .csv), tự đoán cột, chống nhập trùng, tự phân loại, ghép tiền vào với đợt thanh toán CRM.
- Công cụ MCP cho bot: `ke_toan_huong_dan`, `ke_toan_tong_quan`, `ke_toan_dong_tien`, `ke_toan_cong_no`, `ke_toan_so_thu_chi`, `ke_toan_rui_ro`, `ke_toan_nhac_no_nhap`.
- 27 skill (24 Kit Việt + 3 tự viết) chép vào Kho kiến thức `cong-thuc/ke-toan/` khi server khởi động. Cách dựng 4 bot: `docs/KE-TOAN-BOTS.md`.
- Chưa làm (K2): đọc ảnh/XML hoá đơn, bút toán nháp, đối chiếu sao kê từng dòng, đọc thẳng database MISA, file `.xls`, nút xuất sổ ra Excel.

## 1. Mục tiêu

Chủ mở `/accounting` là biết ngay ba điều: còn bao nhiêu tiền và đủ sống bao lâu, tháng này lãi hay lỗ, đang có rủi ro gì. Phần lớn việc ghi chép do bot GenBot làm nháp, chủ chỉ bấm duyệt.

Hai nửa đi cùng nhau:

- **Trong GenBot:** một phòng ban "Kế toán" gồm 4 bot, dùng skill kế toán Việt Nam lấy từ Kit Việt.
- **Trong Founder Agentic OS:** nhóm menu "Kế toán" với các màn quản lý và dashboard.

## 2. Phòng Kế toán trong GenBot

| Bot | Việc | Skill Kit Việt chính |
|---|---|---|
| Kế toán trưởng | Điều phối, báo cáo sáng 7:30 gửi bot CEO, trả lời "Hỏi Kế toán trưởng" | `doc-bctc-cho-chu-dn`, `phan-tich-bien-dong-bctc`, `du-bao-dong-tien-13-tuan`, `dieu-phoi-day-chuyen` |
| Công nợ | Theo dõi phải thu/phải trả, soạn tin nhắc nợ, lập biên bản đối chiếu | `doi-chieu-cong-no`, `thu-hoi-no-qua-han`, `thu-xac-nhan-so-du-kiem-toan` |
| Chứng từ & sổ | Đọc ảnh/XML hoá đơn, gợi ý định khoản, đối chiếu sao kê | `kiem-tra-hoa-don-dau-vao`, `goi-y-dinh-khoan`, `doi-chieu-so-phu-ngan-hang`, `soat-chi-phi-duoc-tru`, `bang-ke-thanh-toan-khong-tien-mat` |
| Thuế | Lịch hạn nộp, chuẩn bị số liệu tờ khai, lương | `lich-han-nop-thue`, `chuan-bi-to-khai-gtgt`, `chuan-bi-so-lieu-tncn-tndn`, `tinh-luong-thue-tncn-bhxh`, `ho-kinh-doanh-ke-khai-thue`, `day-chuyen-khoa-so-thang` |

Nguồn skill: `mochistudio-vn/kitviet` thư mục `ke-toan/claude-code/kv` (MIT, đã kiểm 03/12/2026: 40 skill, 14 agent). Chép vào `vendor/kitviet/` kèm file LICENSE gốc, chỉ lấy khoảng 18 skill nghiệp vụ ở bảng trên và `an-thong-tin-nhay-cam`. Bỏ các skill văn phòng chung (viết email, xuất pptx, ghi chú họp...). Skill phải được đổi lời gọi cho hợp GenBot và công cụ MCP `aios` (đọc sổ, ghi nháp), không chạy như Claude Code plugin.

Tham khảo thêm (không chép code): `sepayvn/sepay-skills` (MIT, khi chủ dùng SePay), `beiryu/vn-skills` (MIT, kiểm MST, số tiền bằng chữ, VietQR), `diginno-net/opc-vn-business-law` (CC BY 4.0, đưa vào Kho kiến thức làm tài liệu tra cứu). `PhanAnh1001/ai-accounting` và `VoHangH4/antigravity-tax-and-mst-tools` chưa rõ giấy phép: chỉ đọc ý tưởng.

### Lịch chạy và quyền

| Bot | Slug | Chạy khi | Ghi được gì |
|---|---|---|---|
| Kế toán trưởng | `ke-toan-truong` | 7:30 mỗi sáng, khi chủ hỏi, khi radar có rủi ro cao | Chỉ đọc. Gửi báo cáo cho bot CEO |
| Công nợ | `ke-toan-cong-no` | 9:00 mỗi sáng, khi CRM có đợt thanh toán quá hạn | Nháp tin nhắc nợ (vào hàng duyệt của Chăm sóc Zalo) |
| Chứng từ & sổ | `ke-toan-chung-tu` | Khi có chứng từ mới hoặc sao kê mới, cuối ngày | Bút toán nháp, ghép sao kê nháp |
| Thuế | `ke-toan-thue` | Ngày 1 hằng tháng, 7 ngày trước mỗi hạn nộp | Số liệu tờ khai nháp, checklist khoá sổ |

### Skill tự viết (Kit Việt không có)

| Skill | Bot dùng | Việc |
|---|---|---|
| `bao-cao-sang-tai-chinh` | Kế toán trưởng | Khuôn báo cáo 7:30: tiền, runway, 3 rủi ro, việc cần chủ làm |
| `giai-thich-rui-ro` | Kế toán trưởng | Đọc cảnh báo do code tính, giải thích nguyên nhân và cách xử lý |
| `nhac-no-zalo` | Công nợ | Ghép `thu-hoi-no-qua-han` + `humanizer-vi` + `giong-noi.md`, nhắc theo bậc (lần 1, lần 2, gọi điện) |
| `doc-chung-tu-anh` | Chứng từ & sổ | Đọc ảnh hoá đơn/biên lai gửi qua Zalo thành chứng từ có cấu trúc |
| `doc-so-misa` | Chứng từ & sổ, Kế toán trưởng | Cách đọc sổ MISA qua công cụ `aios` (chờ file `.bak` mẫu để biết cấu trúc bảng) |

Đọc file XML hoá đơn điện tử và sao kê Excel là code của app, không phải skill.

### Công cụ MCP `aios` cần thêm

Đọc: `ke_toan_tong_quan`, `ke_toan_dong_tien`, `ke_toan_cong_no`, `ke_toan_so_cai`, `ke_toan_chung_tu`, `ke_toan_rui_ro`, `ke_toan_lich_thue`.
Ghi nháp: `ke_toan_but_toan_nhap`, `ke_toan_ghep_sao_ke_nhap`, `ke_toan_nhac_no_nhap`, `ke_toan_to_khai_nhap`. Không có công cụ ghi sổ thật hay gửi đi. Những việc đó chỉ chủ bấm trên giao diện.

### Skill Kit Việt dùng chung và để sau

- Cả 4 bot: `kiem-tra-chong-bia` (soát số trước khi trả lời), `an-thong-tin-nhay-cam`.
- Kế toán trưởng thêm `xuat-excel`, `xuat-pdf`. Thuế thêm `nghien-cuu-van-ban-thue`, `cong-van-giai-trinh-thue`.
- Để sau (khi phục vụ kiểm toán hoặc dịch vụ kế toán nhiều công ty): `chuan-bi-kiem-toan-bctc`, `tra-loi-thu-quan-ly-kiem-toan`, `thuyet-minh-bctc-don-gian`.
- Không lấy: các skill văn phòng chung (`viet-email`, `viet-tin-nhan-cong-viec`, `ghi-chu-hop`, `lap-ke-hoach-tuan`, `viet-de-cuong`, `tom-tat-tai-lieu`, `xuat-pptx`, `xuat-word`, `dong-goi-skill-moi`, `ho-so-ca-nhan`, `tao-bang-kiem`, `nghien-cuu-nguon-uy-tin`).

### Nguyên tắc cho bot

- Không bịa số. Mọi con số bot nói phải lấy từ công cụ MCP `aios` đọc sổ. Thiếu thì nói thiếu nguồn nào (giữ quy tắc của `finance-analyst` bản cũ).
- Bot chỉ tạo **nháp**: bút toán nháp, tin nhắc nợ nháp, số liệu tờ khai nháp. Chủ duyệt mới ghi sổ hoặc gửi.
- Bot không nộp tờ khai, không chuyển tiền, không gửi gì ra cơ quan thuế.
- Kỳ đã khoá thì không sửa được, chỉ thêm bút toán điều chỉnh.
- Ẩn số tài khoản, CCCD, lương từng người khi gửi lên mô hình (skill `an-thong-tin-nhay-cam`).

## 3. Màn hình trong app

Nhóm menu mới **Kế toán** (giữa Marketing và Đội AI):

| Mục | Đường dẫn | Nội dung |
|---|---|---|
| Tổng quan tài chính | `/accounting/overview` | 5 thẻ số (tiền hiện có, doanh thu, chi phí, lợi nhuận, runway), dòng tiền 13 tuần có 3 kịch bản, doanh thu/chi phí/lợi nhuận 12 tháng, cơ cấu chi phí, radar rủi ro, trạng thái 4 bot |
| Dòng tiền | `/accounting/overview` | Dự báo 13 tuần chi tiết từng khoản thu/chi, chủ chỉnh giả định (khách trả trễ X ngày, thêm khoản chi) |
| Công nợ | `/accounting/receivables` | Phải thu theo tuổi nợ (lấy từ CRM), danh sách khách nợ, nháp nhắc nợ gửi qua Chăm sóc Zalo; phải trả sắp đến hạn |
| Chứng từ & sổ | `/accounting/documents` | Hộp chứng từ (ảnh Zalo, XML hoá đơn điện tử, tải lên), gợi ý định khoản, kết quả kiểm tra; sổ thu chi |
| Đối chiếu ngân hàng | `/accounting/reconciliation` | Nhập sao kê Excel/CSV, khớp tự động, gợi ý ghép, chênh lệch |
| Thuế & khoá sổ | `/accounting/tax` | Dây chuyền khoá sổ 7 bước, lịch hạn nộp, ước tính thuế phải nộp |
| Cài đặt kế toán | `/accounting/settings` | Pháp nhân, chế độ kế toán, kỳ kê khai, ngưỡng tiền an toàn, số dư đầu kỳ, tài khoản ngân hàng |

Widget cho Dashboard agent: "Tiền & rủi ro" (tiền hiện có, runway, số rủi ro cao).

## 4. Nguồn dữ liệu (miễn phí trước)

| Dữ liệu | Nguồn | Đã có? |
|---|---|---|
| Doanh thu, phải thu | `crm_contracts`, `crm_payments` (đợt thanh toán, `paid_at`, `paid_vnd`) | Có |
| Chi quảng cáo | `mkt_ad_daily.spend` | Có |
| Chi phí AI | `cost_usd` các bảng lượt chạy (vd `012_experts.sql`) | Một phần |
| Chi phí khác, lương, thuê | Sổ thu chi nhập tay hoặc bot đọc chứng từ | Chưa |
| Hoá đơn đầu vào | File XML hoá đơn điện tử chủ tải lên hoặc gửi qua Zalo | Chưa |
| Tiền ngân hàng | Sao kê Excel/CSV tải lên | Chưa |
| Sổ sách MISA (nếu doanh nghiệp dùng MISA SME) | Đọc thẳng database SQL Server của MISA, chỉ đọc, bằng một login riêng chỉ có quyền `db_datareader`. Hoặc nhập file sao lưu `.bak` | Chưa, chờ file mẫu |
| Báo cáo xuất từ MISA/Fast/Excel | Người dùng tải file Excel xuất từ phần mềm (sổ cái, sổ chi tiết công nợ, sổ phụ ngân hàng). Đây là cách các skill Kit Việt được thiết kế để làm việc | Chưa |
| Tuỳ chọn | SePay webhook, ERP/Whop của `old/modules/finance` | Để sau |

Kiểm 03/12/2026: không repo GitHub nào đã xem kết nối được MISA SME bản cài máy (SQL Server). Kit Việt chỉ đọc file Excel xuất từ MISA (skill `chuyen-du-lieu-phan-mem-ke-toan` có nhắc trong README nhưng không có trong bản Free). `beiryu/vn-skills` chỉ có khung, chưa gọi API thật, cho MISA meInvoice (hoá đơn điện tử, bản online). `PhanAnh1001/ai-accounting` gọi Open API của MISA AMIS (bản online), không phải bản cài máy. Bộ đọc SQL của MISA bản cài máy phải tự viết.

## 5. Radar rủi ro

Quy tắc chạy bằng code trên số liệu trong SQLite. Bot chỉ giải thích và đề xuất việc làm, không tự tính ra cảnh báo.

| Rủi ro | Điều kiện mặc định | Mức |
|---|---|---|
| Tiền dưới ngưỡng | Dự báo 13 tuần có tuần dưới ngưỡng an toàn (chủ đặt) | Cao |
| Runway ngắn | Tiền hiện có / chi trung bình 3 tháng < 3 tháng | Cao |
| Nợ quá hạn | Đợt thanh toán quá hạn > 30 ngày | Cao (> 60 ngày) / Vừa |
| Hoá đơn trả tiền mặt | Hoá đơn ≥ 5 triệu trả tiền mặt (cần kiểm ngưỡng theo luật GTGT hiện hành) | Vừa |
| Hoá đơn rủi ro | MST người bán ngừng hoạt động, hoá đơn thiếu, sai thông tin | Vừa |
| Quảng cáo kém hiệu quả | Chi Ads tăng > 30% nhưng doanh thu tăng < 10% trong 30 ngày | Vừa |
| Tập trung doanh thu | Một khách > 30% doanh thu quý | Thấp |
| Chi phí bất thường | Một nhóm chi phí tăng > 50% so với trung bình 3 tháng | Thấp |
| Sắp đến hạn | Hạn nộp thuế < 7 ngày mà số liệu chưa xong | Cao |
| Chưa khoá sổ | Qua ngày 15 mà kỳ trước chưa khoá | Vừa |
| Lệch ngân hàng | Sổ và sao kê lệch chưa giải thích | Vừa |

## 6. Dữ liệu (dự kiến)

Tiền lưu `INTEGER` đồng, không dùng số thực. Bảng tiền tố `kt_`:

- `kt_entities`: pháp nhân (CRM đã có `seller`, vd Freedom Builders, Rocket Global Technology).
- `kt_accounts`: hệ thống tài khoản theo chế độ đã chọn.
- `kt_documents`: chứng từ (nguồn, file, số tiền, MST, kết quả kiểm tra, trạng thái).
- `kt_entries` + `kt_entry_lines`: bút toán Nợ/Có, trạng thái `nhap | da-duyet`, liên kết chứng từ.
- `kt_bank_lines`: dòng sao kê, liên kết bút toán khi khớp.
- `kt_periods`: kỳ kế toán, trạng thái khoá, checklist khoá sổ.
- `kt_tax_calendar`, `kt_risks`, `kt_settings`.

## 7. Giai đoạn

| Giai đoạn | Làm | Vì sao trước |
|---|---|---|
| K1 | Tổng quan + Công nợ + sổ thu chi nhập tay + radar rủi ro cơ bản. Dữ liệu từ CRM và Ads đã có | Có giá trị ngay, không cần chứng từ |
| K2 | Bot Chứng từ (ảnh, XML), đối chiếu sao kê, gợi ý định khoản, nhắc nợ qua Zalo | Cần vendor skill và công cụ MCP mới |
| K3 | Thuế, khoá sổ tháng, lương, báo cáo tài chính | Cần K2 có sổ đủ |

## 8. Cần chủ quyết

1. "Trendbot" trong lời dặn có phải GenBot không, hay là một sản phẩm khác?
2. Chế độ kế toán: TT133 (doanh nghiệp nhỏ) hay chế độ thay TT200? Có hộ kinh doanh nào cần theo dõi không?
3. Một hay nhiều pháp nhân trên cùng dashboard?
4. Kỳ kê khai GTGT: tháng hay quý?
5. Ngưỡng tiền an toàn bao nhiêu?
6. Có dùng SePay không (nếu có thì tiền ngân hàng tự về, khỏi tải sao kê)?
7. Đọc MISA kiểu nào: kết nối trực tiếp tới SQL Server trên máy Windows của kế toán qua mạng LAN, hay gửi file `.bak` định kỳ?

## 9. Cần kiểm trước khi chạy thật

- Cấu trúc bảng của MISA SME (sổ cái, đối tượng, hệ thống tài khoản): đọc từ một file `.bak` mẫu trước khi viết bộ đọc. Ngày 03/12/2026 chủ gửi công cụ `sql_misa` (PowerShell, chạy trên Windows: bật/tắt SQL Server của MISA, sao lưu/phục hồi, bảo trì). Công cụ này không chứa dữ liệu sổ. Nút "Fix quyền" của nó cấp `sysadmin`, nghĩa là toàn quyền, dù tài liệu hướng dẫn ghi là chỉ đọc. App không được dùng cách đó.

- Ngưỡng thanh toán không dùng tiền mặt và quy định hoá đơn hiện hành.
- Quy định kê khai của hộ kinh doanh từ năm 2026.
- Độ chính xác nghiệp vụ của từng skill Kit Việt: chưa chạy thử. Cần một kế toán xem kết quả trên dữ liệu thật một tháng trước khi bỏ bước duyệt nào.

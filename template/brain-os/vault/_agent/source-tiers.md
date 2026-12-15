<!-- llm_managed: false -->
# Source Tiers — override hạng nguồn cho Deep Research

Deep-research phân hạng mỗi nguồn thành **primary / secondary / tertiary** để ưu tiên nguồn mạnh + chấm độ tin cậy (faithfulness gate). File này là **override của bạn**: domain nào ghi ở đây sẽ ĐÈ lên phân hạng mặc định.

**Cú pháp:** mỗi dòng `domain: tier` (tier ∈ `primary` | `secondary` | `tertiary`). Dùng **registrable domain** (không `www`, không `https://`) — khớp cả subdomain.

> ⚠️ Parser đọc theo DÒNG: dòng bắt đầu bằng `#`, `//`, hoặc nằm trong ```` ``` ```` code-fence sẽ bị bỏ qua. **Ví dụ phải để trong code-fence** (như dưới) mới không bị kích hoạt nhầm.

Mặc định đã nhận: `.gov`/`.edu`/`.int`/`.gov.vn` + DOI/arxiv/pubmed → primary; Reuters/Bloomberg/FT + báo VN lớn (VnExpress/VnEconomy/Tuổi Trẻ) + WorldBank/IMF/FAO → secondary/primary. **Chỉ thêm khi muốn nâng nguồn ngách hoặc HẠ nguồn yếu.**

## Ví dụ (INERT — trong fence, không kích hoạt; copy ra ngoài fence để dùng)
```
hiephoicaphe.vn: secondary
ico.org: primary
```

## Override ĐANG BẬT
<!-- Ghi domain thật cần đè, MỘT dòng một domain, NGOÀI mọi fence/comment: -->

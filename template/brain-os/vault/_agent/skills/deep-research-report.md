---
name: deep-research-report
trigger: "viết report deep research | tổng hợp report nghiên cứu | soạn báo cáo research nhiều mục"
requires: "deep-research (leader/subagent) — đây là HỢP ĐỒNG report cho bước synthesis"
mutates: false
slash: false
desc: "Khung report deep-research: xương cố định (Abstract→Giới thiệu→thân→Kết luận→References) + luật viết + citation nội tuyến; References & ledger do CODE sinh (đừng tự viết)"
llm_managed: true
---

# Skill: DEEP-RESEARCH-REPORT (hợp đồng report)

Dùng khi **leader** tổng hợp brief các góc thành report cuối. KHÔNG phải skill tìm web (đó là `deep-research`).

## Xương CỐ ĐỊNH (bắt buộc, validator kiểm)
1. `## Abstract` — tóm tắt điều hành: kết luận chính + khuyến nghị cốt lõi.
2. `## 1. Giới thiệu` — bối cảnh + mục tiêu. BẮT BUỘC có khối con `### Phương pháp`: các góc đã chia, số nguồn đã đọc, ngân sách đã dùng.
3. `## 2..N <tên mục tự do>` — THÂN: số mục & tên tuỳ chủ đề (≥1). Mỗi mục con KẾT bằng **đoạn phân tích tích hợp ≥150 từ** theo chuỗi **Data → Vì sao → Hàm ý** (xem "Chất lượng phân tích" bên dưới).
4. `## Kết luận` — chốt, thuần tổng hợp (không nguồn mới).
5. `## References` — chỉ để **DÒNG TIÊU ĐỀ `## References`** (placeholder, có thể kèm `(auto)`); **ĐỪNG TỰ VIẾT nội dung** — code chèn từ citation đã kiểm.

## Luật viết
- **Citation nội tuyến**: `[citation:Tiêu đề nguồn](url)` ngay sau mỗi khẳng định lấy từ web. Giữ **tiêu đề gốc** của nguồn.
- ⛔ **CHỈ trích url ĐÃ FETCH** (có trong manifest "Nguồn góc này ĐÃ FETCH"). Url nhớ-từ-trí-nhớ / tự chế → cổng **GỠ CẢ CÂU** khỏi report (`[đã gỡ: không nguồn]`). Không có nguồn phù hợp → viết câu KHÔNG số liệu, đừng gắn url bịa.
- ⚠️ **MỖI câu có SỐ LIỆU (số, %, tiền, năm) BẮT BUỘC kèm 1 đoạn trích NGUYÊN VĂN `"…"`** (≤15 từ, COPY Y HỆT từ nội dung nguồn — KHÔNG diễn giải/dịch). Thiếu quote này → cổng quote-anchor đánh **"nguồn yếu"** (điểm report tụt mạnh). Diễn giải số mà không kèm `"…"` = tự động yếu, dù nguồn xịn.
  - ✅ ĐÚNG: …suy giảm nhận thức tương đương thức trắng ~48h [citation:Cumulative cost of wakefulness](url) — nguồn ghi *"equivalent to up to 2 nights of total sleep deprivation"*.
  - ❌ SAI: …thiệt hại **411 tỷ USD/năm** [citation:RAND report](url).  ← có số nhưng KHÔNG có `"…"` trích thẳng ⇒ nguồn yếu.
- **Số liệu** → trình bằng **bảng Markdown**; mọi số trong bảng phải có citation.
- **Biểu đồ (tuỳ chọn)**: được phép chèn ```mermaid (`pie` hoặc `xychart-beta`) để trực quan hoá số định lượng. **LUẬT BẤT BIẾN — chart = bản vẽ lại của bảng ĐÃ dẫn nguồn:**
  - Mỗi chart PHẢI đi kèm 1 **bảng Markdown ngay cạnh** (trên hoặc dưới) chứa CHÍNH các số đó, và mọi số trong bảng có `[citation:](url)`.
  - **TUYỆT ĐỐI không** để số liệu chỉ nằm trong chart (số trong chart không được cổng kiểm → sẽ là số bịa). Chart chỉ là trực quan của bảng-nguồn.
  - Không có bảng-có-nguồn cho số đó → **đừng vẽ chart**, chỉ để bảng.
  - **`title` chart NGẮN ≤ ~40 ký tự** (vd `"Tỷ lệ nén vs Độ chính xác (%)"`). Mermaid xychart KHÔNG wrap title → title dài bị **CẮT** trong Obsidian. Mọi điều kiện/chi tiết ("Few-shot Classification", "tác vụ cú pháp"…) để ở **câu dẫn/bảng kề**, TUYỆT ĐỐI không nhồi vào title.
  - **x-axis label ngắn** (≤ ~12 ký tự/nhãn). Nhãn dài (nhiều chữ) làm chart tràn ngang → rút gọn nhãn, hoặc bỏ chart chỉ để bảng.
- **Ngôn ngữ report = ngôn ngữ câu lệnh của người dùng** (hỏi tiếng Việt → viết tiếng Việt); citation giữ tiêu đề gốc.
- Tiêu đề mục đánh số `1.`, `1.1`; KHÔNG dùng từ giật gân.

## Chất lượng phân tích (giọng tư vấn — chuẩn McKinsey/BCG)
Report tốt KHÔNG chỉ liệt kê nguồn — nó **rút ra phán đoán**. Mỗi mục con thân KẾT bằng 1 đoạn phân tích tích hợp (**≥200 từ**, tiếp mạch tự nhiên như phần văn liền trên) làm đủ 3 việc:
1. **Tổng hợp** các dữ kiện củng cố HOẶC mâu thuẫn ở trên (đối chiếu số/nguồn, không lặp lại).
2. **Chỉ ra căng thẳng/cơ hội cốt lõi** (underlying tension/opportunity) mà dữ liệu hé lộ — "điều gì đang thật sự diễn ra ở đây".
3. **Hàm ý**: nó có nghĩa gì cho quyết định (So What).

### Chuỗi "So What" (bắt buộc — mỗi insight phải leo ĐỦ bậc)
Mỗi nhận định phải nối **Dữ liệu (What) → Động lực/cơ chế/tâm lý ẩn (Why) → Hàm ý chiến lược (So What)**. ĐỪNG nhảy từ số liệu thẳng sang khuyến nghị — phải đi qua bậc "vì sao". Dùng từ nối lộ rõ mạch suy luận: *"Điều này cho thấy…", "Do đó…", "Hệ quả là…"*.

```
❌ Nông (nhảy bậc): "Nữ chiếm 60%. Khuyến nghị: nhắm nữ."
✅ Sâu (đủ chuỗi): "Nữ chiếm 60%, TGI 180. Điều này cho thấy quyết định mua bị chi phối bởi thẩm mỹ và
   công nhận xã hội hơn là công năng thuần. Do đó, ngân sách media nên dồn vào nền tảng nặng-hình-ảnh
   để tối đa CTR, coi nhóm nam chỉ là phân khúc mua-tặng thứ cấp."
```
- Kết mục con bằng **"One-Liner Truth"** — 1 câu chốt sắc gọn đặt trong blockquote `>` (tuỳ chọn nhưng khuyến khích). Đây là **phán đoán rút từ dữ liệu ĐÃ dẫn**, KHÔNG phải fact mới → không cần citation riêng nhưng KHÔNG được mâu thuẫn nguồn.
- **Giọng**: khách quan, chắc chắn, có thẩm quyền; **in đậm** số liệu & luận điểm then-chốt. Từ được dùng: Phân tích / Đánh giá / Tổng quan / Insight / Nhận định. Cấm: "giải mã", "bí mật", "DNA", "vũ trụ", "đột phá" kiểu giật tít.
- **Objective**: có mặt tích cực thì cũng nêu giới hạn/rủi ro (từ góc phản-biện) — cân bằng, không một chiều.

## KHÔNG làm
- KHÔNG tự viết mục `## References` (code sinh, nhóm theo tier P/S/T + link bằng chứng).
- KHÔNG tự viết dòng "faithfulness ledger" (code sinh cuối report).
- KHÔNG bịa citation: mọi `[citation:](url)` phải là nguồn ĐÃ fetch; citation không có thật sẽ bị GỠ tự động (`[đã gỡ: không nguồn]`).
- KHÔNG khẳng định fact-web mà không có citation — sẽ bị đánh dấu `[nguồn yếu — chưa đối chứng]` hoặc gỡ.

## Hợp đồng với code (tự động, sau khi bạn viết xong)
- Validator kiểm xương (đủ mục, đúng thứ tự, ≥1 mục thân, có khối Phương pháp).
- Cổng faithfulness (#207): closed-corpus + quote-anchor (claim then-chốt) + tier + fail-closed → gắn nhãn tier / marker.
- References + ledger sinh tự động từ tập citation đã kiểm.

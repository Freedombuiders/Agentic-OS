# Audit chiến lược nội dung

Ngày lập: 03/12/2026. Học từ màn analytics của Kallaway (Sandcastles): "Performance by" theo format / chủ đề / kỹ thuật kịch bản,
"Your Success Formula", "How You're Executing". Hợp đồng dữ liệu: `packages/shared/src/content-audit.ts`. Bảng: migration `041_content_audit.sql`.

## 1. Vì sao cần

Kho nội dung Kane học format từ **đối thủ** (Dream 100). Màn `/social` có ER theo trụ, kiểu hook, giờ đăng, nhưng mỗi chiều đứng riêng,
dùng ER (tương tác ÷ reach) và không so cùng tuổi bài. Chưa có chỗ trả lời: **trên kênh của mình, chủ đề nào, format kể chuyện nào,
kỹ thuật kịch bản nào kéo view vượt nền; video tiếp theo nên ghép gì**. Audit lấp chỗ đó và đổ thẳng vào tab Ý tưởng.

## 2. Đo một bài: điểm vượt nền theo tuổi

Sandcastles không công bố công thức. Các công cụ cùng loại (vidIQ, OutlierKit, 1of10) dùng `view ÷ mức nền của kênh`; công cụ dùng trung
vị bền hơn công cụ dùng trung bình vì một video viral kéo trung bình lên. Ta dùng trung vị, cộng ba sửa lỗi:

**2.1 Cùng tuổi.** Bài 2 ngày tuổi và bài 2 tháng tuổi không so được bằng số tổng. Số đo có ảnh chụp theo mốc (1h, 6h, 24h, 3d, 7d, 28d)
nhưng phần lớn bài cũ chỉ có ảnh chụp lần đầu thấy (số cả đời, gắn mốc 28d).
- `valueAt(snaps, T)`: lấy ảnh chụp có tuổi trong `[0,8T; 1,5T]` gần T nhất; không có thì nội suy giữa hai ảnh kẹp T theo **log thời gian**
  (view tăng gần tuyến tính theo ln(tuổi) sau vài giờ đầu): `v = v1 + (v2 − v1) · (ln T − ln a1) / (ln a2 − ln a1)`. Không kẹp được thì null.
- Mức trưởng thành = ảnh chụp mới nhất có tuổi ≥ 28 ngày.
- Chưa có số trưởng thành (bài < 28 ngày, hoặc bài cũ chỉ được chụp khi còn trẻ): lấy ảnh chụp mới nhất có tuổi a ≥ 72h,
  `ước lượng = v(a) × G(a)`. G là đường tăng trưởng qua các mốc 72h → 7 ngày → 28 ngày (= 1), nội suy theo log tuổi. Hệ số ở mỗi mốc
  = trung vị `trưởng thành ÷ valueAt(mốc)` trên các bài cùng kênh có cả hai (≥ 5 bài); thiếu thì gộp mọi kênh; vẫn thiếu thì mặc định
  72h ×1,25, 7 ngày ×1,05 (đo 03/12/2026: bài Facebook gần như ngừng tăng sau 7 ngày). Bài dưới ~58 giờ tuổi bị loại, ghi "đang đo".
  Bài ước lượng có `estimated = true`.
  (Bản đầu chỉ dùng mốc 72h và bắt buộc học được hệ số: chạy trên dữ liệu thật thì loại hết bài của tháng gần nhất vì gần như không
  có ảnh chụp đúng 72h. Đã sửa.)
- Đại lượng: `views` với video/reel/YouTube, `reach` với bài không phải video (Facebook không trả views cho ảnh/chữ).

**2.2 Mức nền dịch theo thời gian.** Kênh lớn dần thì bài mới tự nhiên nhiều view hơn. Mức nền của bài i = trung vị giá trị của
**30 bài đăng trước nó** cùng kênh, cùng lớp media (video / tĩnh), không tính chính nó (không nhìn tương lai). Có < 5 bài trước thì
dùng trung vị mọi bài cùng kênh cùng lớp trong cửa sổ, trừ chính nó.

**2.3 Thang log.** `ratio = value ÷ mức nền`, `s = ln(ratio)`. View có phân phối gần log-chuẩn: trung bình cộng ratio bị một bài 30×
chi phối, trung bình log thì không. `s` đã chuẩn hoá theo kênh nên **gộp được nhiều kênh** (Facebook + YouTube) trong một audit.

## 3. Đo một nhóm: hệ số co Bayes

Nhóm b (vd chủ đề "Hook") có n bài với điểm s₁…sₙ.
- `m = mean(s)`. Co về 0 (= mức kênh) theo Bayes thực nghiệm: `m̂ = m · n / (n + k)`, `k = σ²/τ²` với σ² = phương sai trong nhóm (gộp),
  τ² = phương sai giữa các nhóm (method of moments: `var(m_b) − mean(σ²/n_b)`, kẹp τ² ≥ 0,01), kẹp `k ∈ [1; 10]`.
  Nhóm 2 bài may mắn bị kéo mạnh về 1×, nhóm 12 bài đều tay gần như giữ nguyên hệ số (vd 2 bài 4× xếp dưới 12 bài 3×).
- `lift = exp(m̂)` là số "×" trên màn. `se = sqrt(σ² / (n + k))`.
- Khoảng 90%: bootstrap 500 lần trên s của nhóm (RNG có seed, kết quả lặp lại được), co cùng hệ số, lấy phân vị 5% và 95%.
- `medianRatio` = trung vị ratio thô, để chủ đối chiếu.
- Phán: n < 3 → `thin` ("chưa đủ mẫu", hiện xám). Còn lại: `ciLow > 1` hoặc (lift ≥ 1,5 và n ≥ 5) → `win`; `ciHigh < 1` hoặc lift ≤ 0,67 → `lose`; khác → `ok`.
- Chiều nhiều nhãn (kỹ thuật kịch bản): mỗi bài góp vào mọi nhãn nó có.

**Hệ số riêng phần (ridge).** Hệ số theo từng chiều là hệ số biên: chủ đề "AI" thắng có thể chỉ vì bài AI hay dùng format "So sánh A vs B".
Hồi quy `s = β₀ + Σ β_f · x_f + ε` với x là one-hot của mọi nhãn ở mọi chiều (nhãn có n ≥ 3), phạt ridge `λ = 2` (không phạt β₀), giải
`(XᵀX + λI)β = Xᵀy` bằng khử Gauss (≤ 80 đặc trưng × ≤ 300 bài, tức thì). `partial = exp(β_f)`. Màn hiện hệ số biên (dễ hiểu), ridge hiện kèm khi rê chuột
và dùng để phân xử công thức khi hai nhóm gần bằng nhau.

## 4. Công thức thắng và Shuffle

- Ba chiều: chủ đề, format kể chuyện, kiểu hook. Ứng viên: nhóm verdict `win` hoặc `ok` (không lấy nhóm thua, không lấy `khac`). Chiều nào không có ứng viên thì chưa có công thức.
- Mặc định: mỗi chiều chọn nhóm có `lift` cao nhất, tức đúng số đang hiện trên màn; chênh nhau ≤ 0,02 thì phân xử bằng `partial`. `predicted = exp(β₀ + β_topic + β_format + β_hook)`.
  (Bản đầu xếp theo `partial` và chọn một format có lift 0,82, trong khi màn hiện −18% và bot khuyên tránh: đổi để lựa chọn khớp số hiển thị.)
- Chiều chưa có nhóm nào vượt nền vẫn chọn nhóm ít hụt nhất (uplift âm hiện màu cam), bot nói rõ điều đó.
- **Shuffle = lấy mẫu Thompson**: mỗi chiều rút θ_b ~ N(ln lift_b, se_b²) rồi chọn argmax. Nhóm chắc chắn tốt thắng hầu hết các lượt,
  nhóm ít mẫu nhưng hứa hẹn thỉnh thoảng được chọn để thử (khám phá vs khai thác). RNG theo `seed` để link chia sẻ được.
- Chủ đổi từng phần bằng dropdown (khoá phần đó), Shuffle chỉ rút các phần chưa khoá.
- "Vì sao": `topic +X% · format +Y% · hook +Z% so với mức kênh`, X = (lift − 1) × 100.
- Nút **Giao bot viết ý tưởng**: giao `kane-ideas` cho bot Chiến lược kèm công thức, 3 bài bằng chứng mỗi phần, gạch đầu dòng audit.
  Ý tưởng về tab Ý tưởng như luồng hiện có.

## 5. Gắn nhãn: chủ đề, format kể chuyện, kỹ thuật kịch bản

Mở rộng phân tích bài sẵn có (`marketing/analysis`, gom 5 bài một lượt bot, kiểm mã bằng code, băm nội dung).
- **Format kể chuyện** (một nhãn, danh sách đóng, ghi đè được ở file taxonomy trong Kho kiến thức): so-sanh-a-b, bac-thang (levels),
  huong-dan, mo-xe (breakdown), danh-sach, cau-chuyen-ca-nhan, truoc-sau, pha-bo-quan-niem, hoi-dap, tin-tuc-binh-luan, demo-truc-tiep, khac.
- **Kỹ thuật kịch bản** (0–4 nhãn, danh sách đóng): cau-ngan-dau-bai, an-du, khung-danh-so, chung-cu-giua-bai, truoc-sau-viet-lai,
  vong-lap-mo (open loop), goi-thang-nguoi-xem, ke-chuyen-ban-than, phan-bien, dat-cuoc (stakes), ket-vong (bookend), so-lieu-cu-the,
  trich-nguon-uy-tin, cta-sang-tai-nguyen, ngat-mach (pattern interrupt).
- **Chủ đề** (một nhãn, **danh sách mở do bot sinh**). Cách làm theo TnT-LLM (Microsoft, 2024: sinh bộ phân loại bằng LLM rồi dùng LLM gắn nhãn):
  1. Khi bảng `content_topics` có < 4 chủ đề đang dùng, hoặc ≥ 30% bài gắn gần đây rơi vào `khac`: một lượt bot đọc tối đa 80 tiêu đề + hook
     (bọc `<untrusted>`), đề xuất 6–12 chủ đề (mã kebab, nhãn, định nghĩa 1 câu), **giữ nguyên mã cũ** và chỉ thêm mã mới.
  2. Lượt gắn nhãn nhận danh sách chủ đề đang dùng; không khớp thì `khac`.
  Mã ổn định là điều kiện để so audit này với audit trước.
- `tag_v` = phiên bản bộ nhãn (hiện 1). Bài có `tag_v` nhỏ hơn được gắn lại dần (20 bài mỗi 30 phút như hiện nay) và có nút "Gắn nhãn hết".
- Bot: vai Nội dung; không có thì dùng bot Chiến lược của Kho nội dung (`kane.settings.bots.strategist`).
- Giới hạn: YouTube chỉ có tiêu đề + mô tả, chưa có transcript, nên kỹ thuật kịch bản của video YouTube kém chắc hơn bài chữ.

## 6. Theo dõi thực thi giữa hai audit

Server tính, bot chỉ viết câu (không để bot chọn số hay bằng chứng):
- Bài mới = bài trong audit này có ngày đăng sau `to` của audit trước.
- `keep`: nhóm `win` ở audit trước có ≥ 1 bài mới, và trung vị ratio bài mới trong nhóm ≥ 1.
- `drop`: nhóm `lose` ở audit trước vẫn có ≥ 2 bài mới, trung vị ratio bài mới < 1.
- `investigate`: bài mới thuộc nhóm `win` nhưng ratio < 0,7 (format thắng mà bài này hụt), hoặc bài mới thuộc nhóm `lose` mà ratio ≥ 2.
- Tối đa 6 mục, ưu tiên investigate rồi keep rồi drop. Không có audit trước: dùng chính audit này, xét 10 bài mới nhất.

## 7. Bot viết phần chữ

Một lượt bot (giống Analyst của `/social`): nhận JSON gọn gồm top 3 + đáy 2 nhóm mỗi chiều (nhãn, n, lift, 5 tiêu đề/hook bằng chứng kèm
ratio), công thức, các mục thực thi. Trả `{insights:[{dimension,key,bullets[2-3]}], recipeWhy, execution:[{index,text}]}`. Kiểm bằng zod,
dimension/key lạ bị bỏ, câu cắt 300 ký tự. Dữ liệu bài nằm trong `<untrusted>`. Lỗi bot thì audit vẫn `done` với số, phần chữ trống.

## 8. API `/api/content-audit`

| Method | Đường dẫn | Vào → Ra |
|---|---|---|
| GET | `/?scope=all\|<channelId>` | → `ContentAuditOverview` (audit mới nhất, lịch sử, độ phủ nhãn, danh sách kênh) |
| GET | `/:id` | → `ContentAudit` |
| POST | `/run` | `AuditRunInput` → `ContentAudit` (202, status computing/writing; giao diện hỏi lại mỗi 5 giây) |
| GET | `/:id/recipe?seed=&topic=&storyFormat=&hook=` | → `AuditRecipe` (Shuffle; tham số có giá trị = phần bị khoá) |
| POST | `/:id/ideas` | `AuditRecipeIdeasInput` → `AgentTask` (kane-ideas) |
| POST | `/tag-all` | → `{started:true}` (gắn nhãn mọi bài chưa có tag_v mới) |

Tự chạy: Thứ Hai 08:30 (sau Analyst), scope `all`, 50 bài.

## 9. Giao diện

- `/content/results` (Kết quả & Audit): thanh độ phủ nhãn → "Performance by [chiều]" (thanh lift, xanh ≥ 1, cam < 1, xám thin) + khung
  chi tiết (gạch đầu dòng, video bằng chứng với chip ×, view, % chia sẻ) → Công thức thắng (dropdown, vì sao, Shuffle, Giao bot) + Thực thi
  (mũi tên lên/xuống/bóng đèn, chip video). Chọn audit cũ ở "Tạo lúc… ▾".
- `/social` › Tổng quan: biểu đồ view và follow theo ngày + cộng dồn, công tắc "kỳ trước" (nét đứt), rê lên cột thấy bài đăng hôm đó;
  "Video gần đây" xếp theo số đo ở 2 ngày tuổi, bài mới nhất gắn nhãn "Mới".

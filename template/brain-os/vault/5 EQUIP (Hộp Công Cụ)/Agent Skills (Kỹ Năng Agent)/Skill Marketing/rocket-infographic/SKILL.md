---
name: rocket-infographic
description: Tạo và sửa infographic tiếng Việt cho framework, quy trình hoặc bài giảng theo thương hiệu Rocket AI và dấu ấn Tony Hoang. Dùng khi chuyển note, dàn ý hoặc ảnh tham khảo thành poster kiến thức; giữ đầy đủ nội dung, tỷ lệ ảnh nguồn khi so sánh, ghi công tác giả và kiểm tra ảnh trước khi giao.
---

# Rocket Infographic

Biến một framework thành **infographic đầy đủ, dễ đọc, đẹp ngang hoặc hơn bộ ảnh mẫu của anh Lương** — mang thương hiệu **Rocket AI** và dấu ấn cá nhân **Tony Hoang**.

Ba điều quyết định chất lượng, theo thứ tự ưu tiên:
1. **Đầy đủ** — infographic tồn tại để thể hiện *toàn bộ* framework. Không cắt nội dung; workflow phải được *vẽ* thành sơ đồ.
2. **Tương phản** — card nền tối đặc, chữ sắc; màu rực chỉ ở hình minh hoạ. Đẹp mà khó đọc là hỏng.
3. **Dấu ấn** — ai nhìn cũng biết là của Tony Hoang (6 yếu tố ở `references/signature-kit.md`).

## Chạy ở đâu

- **Trong Codex:** gọi thẳng công cụ `image_gen` có sẵn (không dùng CLI fallback). Gắn 3 ảnh trong `assets/` bằng `view_image` trước khi tạo.
- **Trong Claude Code:** Claude không tạo ảnh được → viết prompt vào file rồi chạy `scripts/generate.py` (gọi `codex exec` song song, tự gom ảnh về). Claude tự xem ảnh bằng Read để duyệt.

Thư mục lưu ảnh mặc định trong vault Tony Brain: `_ASSETS/Attachments/Brand/Rocket AI/Infographic/<tên framework>/`. Người dùng chỉ định chỗ khác thì theo người dùng.

## Cập nhật nhận diện theo Hoàng — 12/10/2026

Hoàng yêu cầu: “xoá logo rocket đi nhé. để là tony hoang thôi. nhớ cho cả các lần sau”.

- Với visual framework, infographic và playbook của Hoàng: nhận diện trên ảnh là **TONY HOANG** bằng chữ, không đặt logo/wordmark Rocket AI; không in dấu R trên áo, máy tính, cốc hay đạo cụ. Chữ ký nhỏ: **Tony Hoang · tony@tranvanhoang.com**.
- Giữ ưu tiên thông tin, biểu tượng từng bước có nhãn rõ nghĩa, sơ đồ và ô thực hành. Màu và bố cục chọn theo dạng tài liệu đã chốt; bỏ logo không đồng nghĩa đổi toàn bộ bảng màu.
- Chỉ dùng lại logo công ty khi Hoàng yêu cầu cụ thể. Quyết định này thắng các mẫu mặc định Rocket AI, yêu cầu dấu R/đèn hiệu R/logo và mẫu prompt trong tài liệu tham khảo bên dưới. Dùng điểm đích phù hợp nội dung thay đèn hiệu R.
- Giữ tác giả và truy vết nguồn ở note đi kèm; không nhận nội dung tác giả khác là của Hoàng.

## Mẫu Hoàng đã chốt — visual framework infographic (11/10/2026)

- Hình trung tâm thể hiện từng bước bằng **biểu tượng cụ thể + nhãn ngắn rõ nghĩa**, không dùng riêng số 1, 2, 3… hay bệ trống. Số thứ tự giữ trên thẻ; nhìn hình phải hiểu hành động và hướng đi.
- Ưu tiên thông tin: giữ đủ bước, điều kiện, mốc và sơ đồ; tiết chế cảnh trang trí để các biểu tượng/nhãn dễ đọc. Không bê nguyên 5 bước app sang framework khác; dùng cấu trúc thật của nguồn.
- Nhận diện hiện hành: chữ **TONY HOANG**, không logo Rocket AI hay dấu R; footer **Tony Hoang · tony@tranvanhoang.com** một dòng gọn. Theo lựa chọn trực tiếp của Hoàng, không đặt dòng tác giả nguồn/Starter Story ở footer ảnh. Giữ ghi công và truy vết trong note đi kèm, không nhận nội dung nguồn là sáng tác của Hoàng. Lựa chọn này thắng hướng dẫn footer ghi công mặc định bên dưới khi làm infographic của Hoàng.
- Mẫu đã duyệt: `_ASSETS/Attachments/Brand/Rocket AI/Infographic/App — Khung 5 bước Lino/App — Khung 5 bước Lino — Rocket AI — BẢN CHỐT.png`. Tham khảo bố cục và độ rõ thông tin, không sao chép nội dung.

## Quy trình 6 bước

### Bước 1 — Đọc framework và kiểm kê nội dung
Đọc nguồn (note, dàn ý, ảnh mẫu nếu có). Lập **bảng kiểm kê**: mọi tiêu đề, giai đoạn, danh sách, chuỗi A→B→C, vòng lặp, cảnh báo, câu chốt. Đây là thước đo "đầy đủ" ở bước 5 — mất mục nào là trượt.

Kiểm kê luôn **mọi logo/icon sản phẩm hoặc công ty** sẽ xuất hiện. Với từng cái, tìm file nhận diện thật trong tài sản dự án hoặc bộ nhận diện chính thức và ghi đường dẫn nguồn. Nếu không có file đủ rõ, dùng tên bằng chữ thay cho logo; khi người dùng bắt buộc phải có logo, xin đúng file tham chiếu. Không dựng logo từ trí nhớ hoặc biến một logo nguồn thành logo của thương hiệu khác.

Khi người dùng đưa **ảnh gốc để trích framework**, ảnh là nguồn chuẩn cho bản vẽ lại. Có thể đọc note cùng chủ đề để giải chữ nhỏ, nhưng không âm thầm ghép thêm bước, trường hay chỉ số từ note nếu chúng khác ảnh. Nhiều ảnh thuộc nhiều giai đoạn → kiểm kê và làm một đầu ra cho từng ảnh; ghi lại chỗ nguồn mâu thuẫn.

**Phạm vi "đầy đủ":** nội dung *của framework* — định nghĩa, bước, bảng, chuỗi, cảnh báo, ví dụ minh hoạ (kể cả note ví dụ được link tới nếu nó là ví dụ chạy framework). **Không** đưa lên ảnh: phần trạng thái / bằng chứng / lịch sử sửa của note (`status`, "Bằng chứng", số view…) — đó là tình trạng của framework, không phải nội dung, và chép số sang chỗ khác phạm luật "một dữ kiện một nơi" của vault.

**Nguồn tự mâu thuẫn** (vd tiêu đề ghi "30 bước" nhưng chỉ liệt kê 14): giữ đúng những gì nguồn có, không bịa thêm cho đủ số; ghi chú mâu thuẫn trong báo cáo.

**Khẩu hiệu, slogan, footer của tác giả gốc** ("Think Deep – Act Fast – Grow 10X", "Go 10X Together"…) là *thương hiệu của họ*, không phải nội dung → không đưa lên ảnh; thay bằng khẩu hiệu Rocket AI khi cần.

**Ghi công theo `origin`** (luật vault: ký tên phần trình bày, không nhận framework của người khác):
- `own` → không cần dòng ghi công.
- `borrowed` → `Framework: [tên] — [tác giả]`
- `adapted` → `Framework gốc: [tác giả] ([nguồn]) · Phần thêm: Tony Hoang`
- Không có frontmatter → hỏi, hoặc coi là của tác giả nguồn.

### Bước 2 — Chọn 4 thứ theo ngữ cảnh
Đọc `references/visual-library.md` rồi chọn:

| Chọn | Câu hỏi | Nguồn |
|---|---|---|
| **Ẩn dụ hero** | Hình nào *mang đúng cấu trúc* framework? (số tầng tên lửa / số bậc núi / số vệ tinh = số thành phần) | Kho ẩn dụ |
| **Bối cảnh** | Không gian, bệ phóng, núi… hay phòng điều hành agent? | Kho ẩn dụ + bối cảnh |
| **Phối màu cảnh** | Người xem cần *cảm* gì? | 6 cách phối |
| **Bố cục** | Framework có hình dạng gì? Mặc định **khổ vuông, hero ở trung tâm, nội dung ôm hai bên** | Bố cục A–F |

**Luật bố cục mặc định (Hoàng chốt 2026-09-24):** khổ **vuông 1:1 (1254×1254)** — hoặc đúng tỉ lệ ảnh mẫu nếu có. **Hình minh hoạ (người + ẩn dụ) đặt ở TRUNG TÂM**, chiếm khoảng 35–45% diện tích giữa ảnh; các card nội dung **ôm hai bên** và bên dưới. Với framework có so sánh (sai/đúng, cũ/mới, trước/sau): **bên trái = sai / cũ** (tông lạnh, viền đỏ), **bên phải = đúng / mới** (tông ấm, viền tím), nhân vật đứng giữa làm trục. Vì sao: mắt nhìn vào giữa trước, hình trung tâm neo cả bài, hai bên đối xứng tạo cảm giác poster thay vì slide. Hero dạng dải ngang trên cùng + lưới card bên dưới chỉ dùng khi người dùng yêu cầu hoặc nội dung là một chuỗi rất dài (≥ 12 bước). Nội dung dày thì thu chữ nhỏ và nén card — **không** đổi sang khổ dọc.

**Vùng tiêu đề cho ảnh nhiều card:** dành riêng khoảng 14–17% chiều cao trên cùng cho logo nhỏ, tên giai đoạn **nguyên văn và đủ lớn**, rồi phụ đề. Hạ hoặc thu hero để không lấn vùng này. Đừng dành chỗ ấy cho bầu trời, màn hình hay chữ trang trí. Lần thử bốn ảnh 2026-09-24: hai bản đầu bỏ mất tiêu đề dù prompt có yêu cầu; bản sửa có vùng tiêu đề riêng đã khắc phục. Giữ đúng tỷ lệ ảnh gốc khi người dùng yêu cầu so sánh; kiểm tra kích thước file thực sau khi tạo.

Gợi ý chỉ là gợi ý — sáng tạo theo ngữ cảnh, không cần dùng hết. Chỉ tương phản và dấu ấn là cố định.

### Bước 3 — Viết prompt
Dùng khung ở `references/prompt-template.md`. Điền: bối cảnh + bố cục theo **dải phần trăm** (giữ bố cục ổn định nhất), khối phối màu, khối dấu ấn, và **toàn bộ chữ nguyên văn** kèm **kiểu sơ đồ cho từng mục** (bảng *Nội dung → hình vẽ*). Tiếng Việt giữ dấu; thuật ngữ tiếng Anh IN HOA kèm (nghĩa Việt).

Ghi tiêu đề bắt buộc thành một dòng lệnh riêng ở đầu prompt, nêu vị trí và vùng đã dành. Màn hình, gáy sách, tường và đạo cụ dùng hình khối **không có chữ đọc được**; nếu cần nhãn, chỉ dùng chữ trong bảng kiểm kê. Với logo, ưu tiên hình thật trong `assets/` và giữ đúng cấu tạo của nó, không ép kiểu xếp khác ảnh tham chiếu.

Nếu cần logo/icon bên thứ ba, gắn **file riêng của đúng thương hiệu** làm tham chiếu và nêu rõ vai trò của từng ảnh. Logo đứng riêng trên poster phải là bản gốc đúng tỷ lệ, chữ, màu và hình; không cho mô hình tái diễn giải. Logo trên áo/đạo cụ chỉ giữ khi đọc lại thấy đúng, nếu không thì bỏ chi tiết ấy. Ảnh nguồn có logo tác giả không được lẫn vào logo Rocket AI ở bản mới.

Số huy hiệu `TONY HOANG · SYSTEMS #N`: số bài trong chuỗi (`#7`), hoặc mã khoá + bài (`#MIV-5`); không có thì hỏi hoặc bỏ số.

**Độ cao hero theo bối cảnh:** cảnh ngoài trời toàn khung (tên lửa, núi, tàu, hành tinh) đọc rõ ở 20–25%; cảnh trong phòng có bàn + màn hình + hologram cần **≥ 30%**, không thì các chi tiết giành chỗ nhau.

### Bước 4 — Tạo bản đầu, rồi sửa khi cần
Tạo một bản cho mỗi ảnh nguồn hoặc mỗi đầu ra người dùng yêu cầu. Nếu bản đầu thiếu nội dung quan trọng, tạo bản B hoặc sửa đúng lỗi; chỉ tạo hai phương án ngay từ đầu khi người dùng muốn lựa chọn sáng tạo.

Claude Code:
```bash
python3 .claude/skills/rocket-infographic/scripts/generate.py \
  --prompt /đường/dẫn/prompt-A.md --prompt /đường/dẫn/prompt-B.md \
  --out "_ASSETS/Attachments/Brand/Rocket AI/Infographic/<tên>/" \
  --prefix "<số/mã> — <tên framework> — Rocket AI — " --names "A" "B"
```
Script tự gắn logo, dấu R, brand guideline làm ảnh tham chiếu; `--ref <ảnh>` thêm ảnh bố cục mẫu khi *chuyển ảnh*. **Script tự lưu ảnh** thành `<out>/<prefix><name>.png` — dòng "Copy the image to…" trong prompt chỉ là dự phòng, để khớp tên thì đặt cùng tên. Đặt tên file: `<số/mã> — <tên framework> — Rocket AI — <bản>.png`.

### Bước 5 — Vòng duyệt (không giao ngay)
Xem kỹ từng bản (phóng to vùng chữ dày **và góc logo**). Chấm theo `references/review-rubric.md` — 7 tiêu chí, thang 0–10:
đầy đủ · workflow được vẽ · tương phản & dễ đọc · đẹp & sống động · dấu ấn · **logo** · chữ.

**Kiểm tra trước khi chấm:** tên giai đoạn/tiêu đề có đủ không, số bước có đúng không, khung có đúng tỷ lệ yêu cầu không, và có chữ trang trí nào tự sinh trên đạo cụ không. Thiếu tiêu đề là lỗi phải sửa dù các card còn lại đẹp. Nếu ảnh đầu có toàn bộ nội dung nhưng chỉ thiếu tiêu đề, sửa cục bộ trên ảnh đó và giữ các panel.

**Kiểm logo/icon riêng từng thương hiệu:** so trực tiếp với file gốc ở cỡ xem thật, kiểm chữ, hình, màu, tỷ lệ và số lượng. Sai hoặc lai hai thương hiệu → sửa bằng file gốc; vẫn sai thì không chốt ảnh có logo đó. Có thể thay bằng tên chữ nếu logo không bắt buộc. Khi công cụ giới hạn số ảnh tham chiếu, giữ ảnh nguồn và các logo quan trọng nhất, ghi rõ ảnh nào không được gắn để người dùng hiểu giới hạn phép so sánh.

- **Đạt** = mọi tiêu chí ≥ 8 **và** tổng 5 tiêu chí trung tính (đầy đủ · workflow · tương phản · đẹp · chữ) ≥ mẫu. Không so Dấu ấn và Logo với mẫu — mẫu của người khác luôn 0 ở hai mục đó nên so tổng 7 là vô nghĩa. → sang bước 6.
- **Chưa đạt** → ghi lỗi cụ thể → sửa: lỗi cục bộ (chữ ở tiêu đề, số, mũi tên, **logo**) dùng **edit** trên chính ảnh đó (`scripts/generate.py --edit <ảnh> --prompt <prompt sửa> --names A-sua`, script tự gắn kèm logo thật làm Image 2); lỗi cấu trúc (thiếu nội dung, tương phản kém) thì sửa prompt và tạo lại. Một **vòng** = một lượt sửa cho mỗi bản (edit hoặc tạo lại đều tính 1). Tối đa 3 vòng; quá 3 vòng báo người dùng bản tốt nhất + lỗi còn lại.
- **Lỗi chính tả nhỏ** trong nhãn phụ → bỏ qua. Chỉ sửa khi ở tiêu đề / số / đổi nghĩa.

### Bước 6 — Giao
1. **Chép** (không đổi tên) bản thắng — kể cả bản đã sửa `A-sua` — thành `<số> — <tên> — Rocket AI — BẢN CHỐT.png`; giữ nguyên các bản A/B. Tên bản sửa dùng chữ không dấu: `A-sua`, `A-sua2`.
2. Nếu có ảnh mẫu → tạo bảng so sánh cùng thư mục, tên `<số> — <tên> — Rocket AI — SO SÁNH.jpg`: `scripts/compare.py --out … --items "goc.jpg::GỐC::tác giả" "chot.png::BẢN CHỐT::…" "B.png::B::…"`.
3. **Mở tất cả ảnh mới + bảng so sánh bằng `open`** để người dùng xem cùng lúc (người dùng duyệt bằng mắt, song song với AI) — trừ khi đang chạy như agent con và bên gọi đã nói sẽ tự mở.
4. Báo: bản khuyên dùng, bảng điểm, lỗi còn lại, đường dẫn.

## Logo — dùng ảnh nhận diện thật làm tham chiếu
Logo xuất hiện ở góc trên **và** dấu R trên áo, mũ, đồ vật — phải theo đúng tỷ lệ và cách xếp của ảnh thật trong `assets/`, màu trắng, không thêm hiệu ứng. Đừng ép kiểu xếp dọc/ngang khác ảnh tham chiếu. Sai logo → **edit** (script gắn logo thật làm Image 2; prompt: *"replace the top-left logo with an exact copy of Image 2"*). `scripts/paste_logo.py` chỉ là dự phòng cuối: trên nền rối (ngân hà, thành phố) nó để lại mảng tối lộ rõ.

## Tài liệu tham khảo
- `references/visual-library.md` — ẩn dụ, bối cảnh, 6 phối màu, 6 bố cục, bảng *Nội dung → hình vẽ*
- `references/signature-kit.md` — 6 dấu ấn + tuỳ chọn, khối dán vào prompt
- `references/prompt-template.md` — khung prompt đầy đủ + ví dụ đã đạt
- `references/review-rubric.md` — cách chấm, lỗi hay gặp và cách sửa
- Lịch sử thử nghiệm và lý do từng luật: note vault `98 TEMPLATES/Style Guide — Infographic Rocket AI.md`
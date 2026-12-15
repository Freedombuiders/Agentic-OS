# Kinh nghiệm — đọc trước mỗi lần làm

## Lần 3 · 30–31/10/2026 · *7 nhân viên AI* (video dài 9:29)

- 4 ảnh `codex exec` song song: 1 phút 38 giây. 3/4 đúng chữ ngay; T2 vẽ "còn" thành **"cờn"** (dấu sai) → Codex `imagegen` edit sửa một lần đúng, giữ nguyên phần còn lại.
- T4 robot lấn góc dưới phải → vẽ lại với toạ độ cứng "x 620–1220, y 430–810, góc x > 1250 y > 820 trống" → đạt.
- Chữ dòng 1 sát mép trên ("Đội AI", đỉnh ≈ y 64) → khi xuất JPG cắt từ **y = 50** thay vì 80, ghi riêng từng ảnh trong prompt xuất.
- Tiêu đề có chữ "ngủ" → bỏ T1 "Ngủ dậy, việc đã xong" khỏi ảnh chính (lặp ý tiêu đề); ảnh chính T3 "Dùng AI sai cách?" (niềm tin sai, bổ sung cho lời hứa của tiêu đề).
- Hẹn đăng YouTube + Facebook trong **một** `schedule_post` (2 target, Facebook dùng `textOverride`), `thumbnailFileId` dùng chung: chạy thử `issues: []`, bài `11760210555977728` lúc 31/10 08:00.

## Lần 2 · 30/10/2026 tối · Codex vẽ trọn ảnh, 2 video dài

Hai project:
- `~/Developer/hyperframes-projects/vibe-coding-rong-tuech/nguon/thumbnail/v04/`
- `~/Developer/hyperframes-projects/3-ngo-nhan-vibe-coding-chu-dn/nguon/thumbnail/v02/`

**Hoàng đổi cách làm:**
- Lệnh 1: *"ko đc chèn text bằng code, bám theo hd mà kallway chia sẻ"*.
- Lệnh 2: *"đưa prompt và ảnh tham chiếu để codex imagine skill chức năng tạo ảnh nó làm hết"*.
- Từ đây Codex `imagegen` vẽ cả chữ. Script dựng chữ đã chuyển vào `.trash/`.

**Chữ bị chê vì là nhãn chương:**
- Hoàng nói về "Đắt nhất": *"viewer ko biết thứ họ cần ở đó"*.
- Giao Codex review 8 ảnh (`codex exec -s read-only -i …`). Codex bắt thêm "2 ngày sau" và "Ngày thứ 9": cả ba phải biết chuyện trước mới hiểu.
- Chữ thay thế, đều đạt:
  - "Đắt nhất" → "Não lười dần"
  - "2 ngày sau" → "Chạy được, chưa an toàn" (tránh lặp "bị hack" của tiêu đề)
  - "Ngày thứ 9" → đổi hẳn ý sang lời giải: đèn đỏ + "Dự án AI nào nên dừng?"
- Codex review cũng chỉ ra:
  - Ba dấu hỏi rối → một dấu hỏi to.
  - Robot cười làm nhẹ mức nguy hiểm → mắt trung tính.
  - Tay giơ to hơn mặt → dặn "tay không to hơn mặt".
  - Mũi tên đỏ thừa, lấn vào nhãn thời lượng → bỏ.

**Số đo:**
- 8 ảnh chạy song song bằng 8 lệnh `codex exec` cùng lúc: xong trong khoảng 3–4 phút, không bị giới hạn lượt.
- Ảnh gốc 1536×1024 PNG, 1,3–2,1 MB. Có ảnh vượt 2 MB, nên phải xuất JPG.
- Codex xuất JPG 1280×720 (cắt 1536×864 từ y = 80): 215–265 KB, chữ không bị cắt.
- **Chữ tiếng Việt:** cả 8 ảnh đúng dấu ngay lần đầu.
  - Một vết tím nhỏ lọt vào lòng chữ "d" của "dữ liệu". Codex `imagegen` edit sửa một lần, phần còn lại giữ nguyên.
  - Chấm dưới "Dự" là dấu nặng, không phải vết lạ.

**Lỗi đã gặp và cách sửa:**
- `codex exec "<prompt>" -i a.png -i b.png` báo *"No prompt provided via stdin"*: cờ `-i` nhận nhiều tệp nên nuốt mất prompt. Đưa prompt qua stdin (`< prompt.md`).
- Chạy Codex trong thư mục trống hoặc thư mục `thumbnail/vNN/`, không chạy trong vault (Codex sẽ đọc AGENTS.md của vault).

**Gắn lên kênh:**
- Rocket **đã có** ô ảnh bìa: `thumbnailFileId` (cấp bài) trong `schedule_post`.
  - Ảnh JPG/PNG tối đa 2 MB, chỉ cho `postType: "video"`, không cho Shorts.
  - Kênh phải đã xác minh số điện thoại. Nếu không gắn được, bài vẫn đăng và Rocket ghi chú trong `errorMessage`.
- Đã hẹn giờ 2 bài kèm ảnh T1:
  - Vibe Coding: 30/10 20:00, bài `11759817233940480`.
  - 3 ngộ nhận: 31/10 20:00, bài `11759817249734656`.
  - Khi chúng lên kênh, xem `errorMessage` để biết ảnh bìa gắn được chưa.
- Composio không có ô hẹn giờ đăng (`publishAt`). `YOUTUBE_UPDATE_VIDEO` chỉ đổi tiêu đề, mô tả, tags, quyền xem.

## Lần 1 · 30/10/2026 · *Vibe Coding khi rỗng tuếch kiến thức* (video dài 7:21)

> Cách dựng chữ bằng `dung-thumb.py` ở lần này **đã bỏ từ v1.1**. Chỉ giữ để học về ý tưởng hình và chữ.

Project: `~/Developer/hyperframes-projects/vibe-coding-rong-tuech/nguon/thumbnail/` (bản 1 ở thư mục gốc, bản 2 ở `v2/`).

**Bản 1 — bị loại.** Hoàng: *"ảnh thumnail chưa đạt hơi khó hiểu"*.
- 3 ảnh đều dùng ẩn dụ: bong bóng suy nghĩ trống ("Đầu rỗng"), cán cân não nặng hơn ổ khoá ("Đắt hơn bị hack"), con trỏ AI xách não bay đi ("AI lấy mất thứ này").
- Ảnh đẹp, nổi trên lưới tối, nhưng người xem phải nghĩ mới hiểu.
- Ảnh mẫu giữ ở `vi-du/KHONG-DAT-ban-1-an-du-kho-hieu.jpg` để biết **không** làm như vậy.

**Bản 2 — đạt.** Làm theo video thumbnail của Kallaway: 3 thứ to, hình ai cũng hiểu, nền giấy kẻ ô.
- T1 mặt sốc + laptop đỏ ổ khoá vỡ.
- T2 mặt bối rối + code có 3 dấu hỏi đỏ.
- T3 trước → sau không mặt người (tích xanh → bị hack, "2 ngày sau").
- T4 mặt lo + não + biểu đồ đỏ đi xuống ("Đắt nhất").

**Chữ T1 sửa lần nữa.** Hoàng: *"100% AI viết chưa hiểu hết, viết gì? mục tiêu nhìn thumbnail phải hiểu luôn và thu hút"*.
- Thử 3 cách: "AI viết 100% code", "App AI làm hết", "Không cần biết code?". AI đề xuất cách thứ ba: câu hỏi đánh vào niềm tin sai.
- Cùng lúc sửa T2 "1 dòng nào" thành "1 dòng code".
- Luật rút ra: **chữ phải tự đủ nghĩa**. Có động từ thì phải có tân ngữ.

**Số đo:**
- Codex vẽ 3–4 ảnh chạy song song bằng `codex-anh.py`: xong trong khoảng 3–5 phút.
- Ảnh ra 1536×1024, cắt 16:9 rồi thu về 1280×720. Mỗi JPG 150–240 KB (giới hạn 2 MB).

**Lỗi đã gặp và cách sửa:**
- Bong bóng (bản 1) bị cắt sát mép trên khi cắt 16:9 → đặt `top` nhỏ hơn 80 để cắt lệch lên.
- Chữ đè lên đĩa cân (bản 1) → đặt `dy` (bản 2: dời `neo`).
- Ô "1 dòng nào" đè mép cửa sổ code → giảm cỡ chữ 6–8 px.
- T4: đầu mũi tên biểu đồ chạm nhãn thời lượng → prompt chung đã thêm "nét và mũi tên dừng trước x 1250".
- Nhãn `TONY HOANG / AI & GROWTH` ở góc trên làm rối → bỏ ở bản 2 (tối đa 3 thứ).

**Cách làm đã chạy tốt:**
- Ảnh cần mặt to thì gắn Image 2 là `09-nhan-vat/ngang-truyen-tranh/to-nhan-vat-v2.png`. Không cần 2 ảnh nét vẽ tham chiếu của video.
- Codex vẽ đẹp nền giấy kẻ ô, viền trắng và bóng cắt dán, mũi tên tím, dấu tích xanh, ổ khoá đỏ.

**Đưa lên kênh:**
- Composio kênh YouTube = *Tony Hoang AI Automation Sharing* (`UCPB0YFMc8avNxKfnt_BvBNw`). Dùng được cho `tai-thumb-kenh.sh` và `YOUTUBE_UPDATE_THUMBNAIL`.
- Rocket chưa có ô ảnh bìa.


## 12/11/2026 · Theo khuôn đẹp hơn hẳn tự nghĩ bố cục

- v01 (6 bản tự nghĩ: mặt + chữ to trong ô tím + icon): Hoàng chê *"bản đầu tiên xấu quá"*. Nhìn giống nhau, giống template AI chung chung.
- v02 (mỗi bản bám một thumbnail Kallaway cụ thể, ảnh 1 = mặt Hoàng, ảnh 2 = ô khuôn): Hoàng khen *"tạo như vậy khá tốt"*.
- Điều làm v02 đẹp: thứ bậc chữ đa dạng (đậm + viết tay nghiêng, chữ vừa không khổng lồ), không ô tím to, nền trắng kẻ ô nhẹ, mặt to rõ, ít phần tử.
- Mặt hay lệch nhất khi: cười rất to (v02-03) và cận một mắt (v02-05).
- Giữ ranh giới: chỉ học cấu trúc; mặt, chữ, hình minh họa luôn của Tony và làm mới.
- Prompt chung và quy trình phải thống nhất với cách theo khuôn; bỏ mặc định hoạt hình/ô tím của bản cũ. `refs` trong `prompts/khuon-mau-v02-concepts.json` trỏ thư viện cố định tính từ gốc vault, không trỏ `output/` của phiên cũ. Luôn xem cả ô gốc và bản v02 cùng số trước khi viết cảnh mới.

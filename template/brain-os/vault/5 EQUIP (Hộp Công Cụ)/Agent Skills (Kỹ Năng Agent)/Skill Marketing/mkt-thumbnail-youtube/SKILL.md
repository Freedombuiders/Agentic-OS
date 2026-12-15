---
name: mkt-thumbnail-youtube
description: Tạo thumbnail YouTube 16:9 cho video dài Tony Hoang theo từng khuôn Kallaway cụ thể. Mặc định dùng mặt thật Hoàng; mỗi lệnh có ảnh chân dung và ô mẫu, bám bố cục, ánh sáng và thứ bậc chữ của mẫu, làm mới chữ tiếng Việt và hình minh họa. Codex imagegen vẽ toàn bộ hình và chữ, không API trả phí, không chèn chữ bằng code. Làm 4–6 bản, so cạnh mẫu, kiểm mặt và dấu, giao PNG gốc và JPG 1280×720 dưới 2 MB. Dùng khi tạo hoặc sửa thumbnail/ảnh bìa video dài; không dùng cho Shorts, không tự đăng lên kênh.
---

# Ảnh bìa YouTube — nhìn là hiểu, muốn bấm

> **Từ 12/11/2026, mặc định làm THEO KHUÔN:** mỗi bản chọn một ô mẫu Kallaway cụ thể, mặt thật Hoàng, chữ và hình minh họa làm mới. Đọc [prompts/khuon-mau.md](prompts/khuon-mau.md) trước. Hoàng: *"update thêm reference vào prompt để lần sau có thể học theo, tạo như vậy khá tốt, chứ bản đầu tiên xấu quá"*. Bố cục chung chung (mặt + ô chữ tím + icon) không đạt, xem `vi-du/KHONG-DAT-v01-chung-chung-khong-theo-khuon.jpg`. Cách làm theo khuôn bên dưới thay các mặc định hoạt hình/ô tím trước 12/11; ví dụ cũ chỉ để tra lịch sử. Chưa có số liệu hiệu suất của bộ v02.

**Từ v1.1 (30/10/2026), Codex vẽ trọn ảnh bìa: cả hình lẫn chữ.** Lệnh của Hoàng:
- *"ko đc chèn text bằng code, bám theo hd mà kallway chia sẻ"*
- *"đưa prompt và ảnh tham chiếu để codex imagine skill chức năng tạo ảnh nó làm hết"*
- *"update lại skill tạo thumnal … để nó chỉ dùng codex tạo toàn bộ chứ ko đc chèn chữ bằng code"*

Hai lần làm thật, cùng ngày 30/10/2026:
- **Lần 1**, video *Vibe Coding khi rỗng tuếch kiến thức*:
  - Bản 1 dùng ẩn dụ, bị loại: *"chưa đạt hơi khó hiểu"*.
  - Bản 2 làm theo Kallaway: Codex vẽ hình, chữ dựng bằng code. Hoàng chê chữ "Đắt nhất": *"viewer ko biết thứ họ cần ở đó"*.
- **Lần 2**, cả hai video dài (*Vibe Coding* + *3 ngộ nhận về vibe coding*):
  - Codex `imagegen` vẽ cả chữ: 8 ảnh, cả 8 đúng dấu tiếng Việt.
  - Hoàng duyệt *"ok dùng đi"*, 2 ảnh T1 gắn qua Rocket khi đăng.

| Cần | Ở đâu |
|---|---|
| Luật thumbnail của Kallaway, tóm tắt: 3 bước tâm lý · 7 thứ gây chú ý · vòng mong muốn · 4 kiểu hình · 3 bố cục · 5 bước · 9 mẹo | [references/kallaway-thumbnail.md](references/kallaway-thumbnail.md) |
| Kinh nghiệm, lỗi đã gặp. **Đọc trước mỗi lần làm** | [references/kinh-nghiem.md](references/kinh-nghiem.md) |
| Prompt Codex: phần chung (Codex tự vẽ chữ) + 6 cảnh mẫu đã đạt (mặt sốc · mặt bối rối · trước → sau không mặt · mặt lo · ngăn AI · lời giải đèn đỏ) | `prompts/_chung.md` · `prompts/vi-du/` |
| **Làm theo khuôn (mặc định):** cách làm, bảng bám/làm mới, prompt nền, 6 khuôn đã cắt, 6 bản đạt | [prompts/khuon-mau.md](prompts/khuon-mau.md) · `references/khuon-kallaway/` · `vi-du/khuon-mau-v02/` · `prompts/khuon-mau-v02-concepts.json` |
| Prompt Codex xuất JPG 16:9 | `prompts/xuat-16x9.md` |
| Script (chỉ để xem thử, **không đụng vào ảnh bìa**) | `scripts/tai-thumb-kenh.sh` (ảnh bìa gần đây của kênh, qua Composio) · `to-so-sanh.py` (tờ lưới YouTube chế độ tối) |
| Ảnh mẫu | `vi-du/`: `dat-…` = 6 ảnh Codex vẽ trọn, Hoàng duyệt · `KHONG-DAT-…` = ẩn dụ khó hiểu, chữ nhãn chương ("2 ngày sau", "Đắt nhất") |
| Font | `assets/fonts/` (Be Vietnam Pro), chỉ `to-so-sanh.py` dùng để in tiêu đề trên tờ xem thử |

## Luật — không được phá

1. **Nhìn là hiểu trong 1 giây**, ở cỡ 320 px trên điện thoại.
   - Không dùng ẩn dụ phải suy nghĩ. Bong bóng trống, cán cân, con trỏ xách não đã bị loại.
   - Hình phải là thứ ai cũng nhận ra: laptop màn đỏ ổ khoá vỡ = bị hack · dấu tích xanh = chạy được · dấu hỏi đỏ trên code = không hiểu · thùng rác trên màn đỏ = mất dữ liệu · túi tiền thủng = mất tiền · đèn giao thông đỏ = nên dừng.
2. **Ưu tiên 3 nhóm thị giác:** mặt · hình/nhóm minh họa · chữ ngắn. Dãy biểu tượng, đường lượn hay hàng người được phép khi có trong khuôn đã chọn; giữ thứ bậc và độ đọc ở cỡ nhỏ, không thêm đồ trang trí ngoài mẫu.
3. **Chữ tự đủ nghĩa và nói thứ người xem cần:** che tiêu đề đi, đọc riêng chữ vẫn hiểu.
   - Có động từ thì phải có tân ngữ: "AI xoá sạch dữ liệu", không viết "100% AI viết".
   - **Không làm nhãn chương.** "Đắt nhất", "2 ngày sau", "Ngày thứ 9" đều bị loại vì phải biết chuyện trước mới hiểu. Chữ phải gọi tên nỗi đau, cảm giác, niềm tin sai, hoặc lời giải: "Não lười dần", "Chạy được, chưa an toàn", "Dự án AI nào nên dừng?".
   - Không lặp chữ của tiêu đề. Đổi tiêu đề thì soát lại bộ ảnh.
   - Câu hỏi đánh vào niềm tin sai ("Không cần biết code?", "Giao hết quyền cho AI?") giữ người xem tốt.
4. **Ảnh và tiêu đề bổ sung cho nhau.** Người xem nhìn theo thứ tự ảnh → tiêu đề → ảnh → bấm.
   - Tiêu đề hứa, ảnh làm người xem tin lời hứa.
   - Tiêu đề lấy từ skill `mkt-mo-ta-youtube`, khớp một câu nói trong 30 giây đầu video.
5. **Mặt mang đúng cảm giác người xem sẽ có** (sốc, lo, bối rối, nghiêm) và đọc được ở cỡ nhỏ.
6. **Brand Tony Hoang v1.0:** đọc `90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang/` trước (Brand Guideline mục 1, 3, 4).
   - Chữ do Codex vẽ. Thứ bậc chữ bám khuôn: không chân đậm, serif (có chân), viết tay, nghiêng hoặc dải highlight (tô nổi) tùy mẫu. Không ép tất cả thành chữ khổng lồ trong ô tím.
     - Tím `#6F00FF` dùng làm điểm nhận diện khi hợp mẫu; navy `#131628`, đen hoặc trắng chọn theo nền. Không chữ phát sáng, không viền chữ.
   - Đây là ngoại lệ của luật 10 trong brand ("dựng chữ bằng font thật"), theo lệnh của Hoàng ngày 30/10/2026.
   - Đỏ và xanh chỉ dùng khi mang nghĩa hỏng / ổn. Đây là màu trạng thái, brand cho dùng khi có nghĩa chức năng.
   - Nền, tông màu và ánh sáng theo khuôn: có thể giấy kẻ ô sáng, điện ảnh tối hoặc hàng người đen trắng; không bắt mọi bản dùng nền sáng.
7. **Nhân vật mặc định:** mặt thật Hoàng; ảnh 1 là chân dung đã duyệt, ảnh 2 là đúng ô mẫu. Chỉ dùng Tony hoạt hình khi Hoàng yêu cầu.
   - Cỡ mặt, góc máy, biểu cảm, áo và hướng tay theo khuôn; không ép luôn từ ngực trở lên hay có viền trắng.
   - Ảnh người thật chỉ dùng ảnh đã duyệt trong `08-photography/approved-portraits/` hoặc `08-photography/cuoc-song/` (bảng ở note vault `Thư Viện Ảnh Cuộc Sống.md`).
   - **Cập nhật 12/11/2026:** Hoàng duyệt cho Codex vẽ mặt thật của Tony khi làm theo khuôn, luôn đưa ảnh đã duyệt làm ảnh tham chiếu giữ mặt. Hoàng là người xác nhận mặt có giống không.
8. **Góc dưới phải để trống** (x > 1250, y > 820 trên ảnh 1536×1024). YouTube đặt nhãn thời lượng ở đó. Mũi tên, đồng xu, biểu đồ phải dừng trước góc này.
9. **Làm 4–6 bản theo những khuôn khác nhau** phù hợp nội dung, rồi đề xuất 3 bản cho *Test & compare* (thử và so sánh) của cùng một video.
   - Không ép về bốn kiểu biểu cảm cũ; lấy sự đa dạng từ bố cục, ánh sáng và cách đặt chữ của khuôn.
   - Hai bản cùng kể một chuyện (như "AI xoá sạch dữ liệu" và trước → sau mất dữ liệu) thì đổi một bản sang kiểu khác.
10. **Codex vẽ trọn ảnh, gồm cả chữ.** Tuyệt đối không chèn, vẽ đè hay sửa chữ bằng code.
    - Dùng skill `imagegen` của Codex (công cụ `image_gen` có sẵn trong gói ChatGPT), không gọi API trả phí.
    - Đầu vào chỉ gồm prompt + ảnh tham chiếu. Đầu ra là ảnh Codex lưu, giữ nguyên.
    - Sai chữ hoặc dính vết lạ: giao Codex `imagegen` sửa (chế độ edit) hoặc vẽ lại đúng ảnh đó.
    - Vẽ xong, `open` hết cho Hoàng xem.
    - Không đăng, không gắn ảnh bìa lên kênh khi Hoàng chưa bảo.
    - Hỏi Hoàng luôn kèm a / b / c.
11. **Tệp giao:**
    - Bản gốc Codex: `TH_YouTube_<chủ-đề>-<tN>_16x9_vNN_YYYYMMDD.png`, giữ nguyên độ phân giải được tạo; ưu tiên khung 16:9.
    - Bản đăng: JPG 1280×720, dưới 2 MB, cùng tên đuôi `.jpg`. Codex xuất theo `prompts/xuat-16x9.md`.
    - Lưu ở `<project>/nguon/thumbnail/vNN/`. Không đưa vào vault.
12. **Chỉ video dài.** Video ngắn (Short) không làm ảnh bìa, vì Rocket và YouTube không gắn ảnh bìa riêng cho Shorts.

## Quy trình

```bash
K=~/Developer/GitHub/tony-brain/.claude/skills/mkt-thumbnail-youtube
NV="$HOME/Developer/GitHub/tony-brain/_ASSETS/Attachments/Brand/Tony Hoang"
T=<project>/nguon/thumbnail/vNN        # mỗi lần làm một thư mục bản mới
CD=<chủ-đề-không-dấu> ; BAN=vNN ; NGAY=YYYYMMDD
NHAP=<thư mục nháp của phiên>
```

0. **Đọc trước:**
   - `prompts/khuon-mau.md` và xem ô khuôn cùng bản đạt tương ứng.
   - `references/kinh-nghiem.md` · `references/kallaway-thumbnail.md`
   - Brand (mục 1, 3, 4) · `_SYSTEM/Phương Pháp Luận 10X OS/04 Visual Brand & Tạo Ảnh.md` (luật 9.8 của vault)
   - Tiêu đề và 30 giây đầu của video: `nguon/kich-ban-doc.md`, không có thì whisper.
1. **Vòng mong muốn.** Viết ra 3 dòng: nỗi đau · lời giải · niềm tin sai mà video đập đi.
2. **Chọn 4–6 khuôn.** Dựa trên vòng mong muốn, chọn từng ô trong `references/khuon-kallaway/` và xem bản đạt cùng số trong `vi-du/khuon-mau-v02/`. Không chọn chỉ vì ảnh đẹp; khuôn phải hợp lời hứa video.
3. **Viết prompt cảnh** `$T/prompts/tN.md`: dùng prompt nền ở `prompts/khuon-mau.md` và trường `scene` tương ứng trong `prompts/khuon-mau-v02-concepts.json`. Đổi chữ, hình minh họa và nội dung theo video; giữ cỡ/vị trí mặt, hướng tay, ánh sáng, nền và thứ bậc chữ. Ghi tọa độ tỉ lệ 0–1 và từng dấu tiếng Việt. Lưu tên khuôn, hai ảnh đầu vào và prompt đầy đủ cùng đầu ra.
4. **Tạo từng ảnh bằng chức năng tạo ảnh tích hợp.** Xem trước hai ảnh tham chiếu rồi đưa đúng thứ tự:
   - Ảnh 1: `_ASSETS/Attachments/Brand/Tony Hoang/08-photography/approved-portraits/tony-hoang-avatar-fanpage.jpg`.
   - Ảnh 2: ô khuôn đã chọn trong `references/khuon-kallaway/`.
   - Phân giải đường dẫn theo gốc vault hiện tại; không dùng đường dẫn `output/` của lần làm cũ. Mỗi bản là một lệnh với đúng khuôn của bản đó, không đưa cả ảnh chụp kênh làm tham chiếu thay cho ô.
   - Giữ PNG gốc, sao chép vào thư mục phiên. Không chèn chữ bằng code, không dùng API trả phí.
5. **Soi từng ảnh** (đọc ảnh, phóng to vùng chữ):
   - Từng chữ, từng dấu tiếng Việt. Dấu nặng của "ự", "ạ", "ệ" nằm dưới chữ, dễ tưởng là vết lạ.
   - Vết lạ trong chữ.
   - Góc dưới phải trống.
   - Chữ không đè mặt hay hình chính.

   Lỗi chữ hoặc dính vết lạ → giao Codex sửa bằng `imagegen` edit (mở ảnh bằng `view_image`, sửa đúng chỗ, giữ nguyên phần còn lại) và lưu tên `vNNb`. **Không sửa bằng code.**
6. **Thử trên lưới** (chỉ dựng tờ xem thử, không đụng ảnh bìa):
   ```bash
   bash $K/scripts/tai-thumb-kenh.sh $NHAP/kenh
   uv run -q --with pillow python3 $K/scripts/to-so-sanh.py --tieu-de "<tiêu đề>" --thoi-luong <m:ss> \
     --kenh $NHAP/kenh --ra $T/to-so-sanh-che-do-toi.jpg $T/TH_*_t1_*.png $T/TH_*_t2_*.png …
   ```
7. **Báo Hoàng:**
   - `open` hết ảnh và tờ so sánh.
   - Bảng gồm: ảnh · chữ Codex vẽ · người xem đọc ra gì · đi với tiêu đề nào.
   - Đề xuất 3 ảnh, hỏi a / b / c.
   - Hoàng chê chữ hay hình → sửa prompt cảnh đó, Codex vẽ lại đúng một ảnh. Muốn ý kiến thứ hai thì giao Codex review: `codex exec -s read-only -i <8 ảnh> < prompt` (lần 2 Codex bắt đúng 3 chữ nhãn chương).
8. **Codex xuất JPG 1280×720** cho các ảnh được chọn: chép `prompts/xuat-16x9.md`, điền danh sách PNG, rồi chạy `codex exec --skip-git-repo-check -s workspace-write --add-dir "$T" -C <thư mục trống> < prompt`.
9. **Gắn lên YouTube** (chỉ khi Hoàng bảo):
   - **Ảnh chính, gắn khi đăng qua Rocket:**
     - Tải JPG lên kho Rocket: `python3 -I .claude/skills/reel-motion-video/scripts/rocket-mcp.py upload <jpg> image/jpeg` → `fileId`.
     - Đưa `fileId` vào ô `thumbnailFileId` (cấp bài) của `schedule_post`. Ô này chỉ dùng cho `postType: "video"`, không dùng cho Shorts, ảnh tối đa 2 MB.
     - Kênh phải đã xác minh số điện thoại. Nếu không gắn được, bài vẫn đăng và Rocket ghi chú trong `errorMessage`.
   - **Ảnh cho video đã đăng:** Composio `YOUTUBE_UPDATE_THUMBNAIL` (cần link ảnh công khai, dạng ảnh trực tiếp), hoặc Hoàng tự gắn.
   - **Thử 3 ảnh:** sau khi video lên, Hoàng mở YouTube Studio trên máy tính → video → Thumbnail → *Test & compare* → tải 3 tệp JPG lên. Việc này không làm được qua API.

## Cải tiến skill

Gặp lỗi mới, hoặc Hoàng đổi cách làm:
- Ghi vào `references/kinh-nghiem.md`.
- Sửa **đúng một chỗ** (prompt · script · tệp này).
- Ghi System Update Log trong `README-10XOS.md` (luật 8.7).

## Nhật ký

- **v1.2 · 12/11/2026 (U-344):** thêm cách làm theo khuôn, thành mặc định. Bộ v02 (6 khuôn Kallaway, mặt thật) Hoàng khen; bộ v01 bố cục chung chung bị chê xấu. Thêm `prompts/khuon-mau.md`, `prompts/khuon-mau-v02-concepts.json`, `references/khuon-kallaway/`, `vi-du/khuon-mau-v02/`, `vi-du/KHONG-DAT-v01-…`. Đồng bộ mô tả, nhân vật, quy trình và prompt chung theo hai ảnh tham chiếu; đường dẫn JSON trỏ thư viện cố định thay vì thư mục phiên cũ.

- **v1.1 · 30/10/2026 17:30:** Codex vẽ trọn ảnh bìa, gồm cả chữ. Bỏ hẳn bước dựng chữ bằng code (U-235).
  - Lệnh của Hoàng: *"update lại skill tạo thumnal … để nó chỉ dùng codex tạo toàn bộ chứ ko đc chèn chữ bằng code"*.
  - `dung-thumb.py`, `luoi-toa-do.py`, `thumb-mau.json`, 2 ảnh mẫu chữ-bằng-code và 4 cảnh mẫu cũ đã chuyển sang `.trash/skill-mkt-thumbnail-youtube-chu-bang-code-2026-10-30/` (khôi phục được).
  - Thêm: `prompts/_chung.md` (Codex tự vẽ chữ) · `prompts/xuat-16x9.md` · 6 cảnh mẫu và 6 ảnh mẫu đạt · luật 3 (không nhãn chương) · luật 12 (chỉ video dài) · bước gắn bằng `thumbnailFileId` của Rocket.
- **v1.0 · 30/10/2026:** tạo skill.
  - Lệnh của Hoàng: *"ok lưu lại skill tạo thumnail , skill tạo mô tả youtube đi , để lần sau dùng mkt-"*.
  - Đóng gói từ lần làm thật cho video *Vibe Coding khi rỗng tuếch kiến thức*: bản 1 bị loại, bản 2 đạt, chữ T1 sửa một lần.

## Liên quan

- `mkt-mo-ta-youtube`: tiêu đề, mô tả, đưa video lên Rocket, đăng.
- `mkt-video-dai-ngang`: làm video dài ngang. Bước 12 trỏ về hai skill này.
- Skill `imagegen` của Codex: `~/.codex/skills/.system/imagegen/SKILL.md` (công cụ `image_gen` có sẵn, chế độ edit cần `view_image` trước).
- Framework Kallaway trong vault: *Hook không thể lướt qua* · *Kể chuyện giữ người xem tới hết* (`50 FRAMEWORKS/1 Candidate/`). Hai note này nói về 30 giây đầu, đi cặp với ảnh bìa (packaging gồm tiêu đề, ảnh bìa, phần mở).
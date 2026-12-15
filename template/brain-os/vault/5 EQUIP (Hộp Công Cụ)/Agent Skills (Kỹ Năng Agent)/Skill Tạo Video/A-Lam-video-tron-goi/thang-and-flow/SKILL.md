---
name: thang-and-flow
description: Thắng and Flow — làm Reel/Short dọc 9:16 talking-head cho Thắng AI theo kiểu video Amboras ngày 03/12/2026, từ BẤT KỲ nội dung nào anh Tony đưa (chủ đề, ý tưởng, kịch bản có sẵn, bài viết, link sản phẩm/công cụ, hoặc link reel mẫu). Thắng do Google Flow tạo (asset:Thang AI Maker), đổi góc máy liên tục theo thư viện 14 góc máy (không lặp góc liền nhau), xen B-roll 3D, thẻ ảnh chụp màn hình xoay 3D, logo thật, phụ đề Be Vietnam Pro trắng nhấn cam, chuyển cảnh xfade kèm vệt sáng, CTA "Bình luận <TỪ KHÓA>" và outro THẮNG AI. Lời đọc là giọng clone MiniMax của Thắng, ghép khớp khẩu hình. Dùng khi người dùng nói "Thắng and Flow", gửi nội dung kèm "làm video như này cho Thắng", "làm video Thắng nói về …", "video Thắng đang nói bằng Flow", "kiểu video Amboras", "talking-head Flow Thắng", "phong cách 1 Thắng bằng Flow". Không dùng cho video faceless có mascot Nhịp (mkt-reel-faceless-thang), phân tích giữ hình video gốc (mkt-reel-phan-tich-thang) hoặc lồng tiếng giữ hình video gốc (mkt-long-tieng-concept-thang).
---

# Thắng and Flow — reel talking-head Thắng AI dựng bằng Flow

Đây là tuyến **phong cách 1**: Thắng là người nói, xen B-roll, chữ, hiệu ứng và motion graphic. Không trộn với tuyến faceless kem-cam/Nhịp.

Đọc trước khi làm:
- [references/production-spec.md](references/production-spec.md): prompt Flow mẫu, style chữ, màu, thẻ 3D, chuyển cảnh.
- [references/goc-may.md](references/goc-may.md): thư viện 14 góc máy, prompt từng góc và luật xoay góc. **Bắt buộc dùng.**

Bộ dựng mẫu ở `/Users/TEN-MAY-CUA-BAN/Github/freedom_os/skills-local/claude/mkt-reel-talking-head-thang-flow/mau-build/`:
- `lam_base.py`: ghép nền và tiếng.
- `lam_comp.py`: sinh lớp đồ họa HyperFrames.
- `clips.json`, `voice/lines.tsv`, `voice/sub-chunks.tsv`.
- `hf/`: font Be Vietnam Pro, freedom-mark.svg, outro.mp4.
- `chup-trang.mjs`: chụp ảnh màn hình trang sản phẩm.

Mỗi video mới copy bộ này vào `videos/reel/thangaimaker/<YYYY-MM-DD>/FLOW-<mã>-talking-head/build/` rồi sửa. Không sửa bản gốc trong skills-local.

Bản chuẩn đã duyệt và đã đăng: `videos/reel/thangaimaker/2026-12-03/FLOW-DgL0ePoS-talking-head/` (MP4, QC.md, NGUON.md, CAPTION.md, thumbnail).

## Ai làm gì
- **Elon:** nhận nội dung, chốt kịch bản và bảng góc máy, điều phối, kiểm tra cuối rồi gửi anh Tony duyệt.
- **Casey · Editor:** tạo clip Flow, dựng, QC, viết caption và nguồn.
- **Jony · Design:** thumbnail 9:16.
- Không đăng, không hẹn đăng khi anh Tony chưa duyệt. Khi duyệt thì đăng **cùng lúc** lên Facebook Thang AI Maker, Instagram @thangaimaker và YouTube Shorts @thangaimaker qua Composio của Thang AI Maker.

## Quy trình

### 1. Nhận nội dung (đầu vào nào cũng làm được, không hỏi lại)
| Anh Tony đưa | Cách xử lý |
|---|---|
| Chủ đề / ý tưởng 1 dòng | Tự nghiên cứu nguồn chính chủ, tự viết kịch bản 10–12 câu. |
| Kịch bản / đoạn văn có sẵn | Giữ ý và thứ tự, rút gọn về 40–50 giây, viết lại cho giọng nói tự nhiên của Thắng. |
| Link sản phẩm / công cụ / repo | Mở trang chính chủ, lấy tính năng, giá, số liệu có nguồn, chụp màn hình thật. |
| Link reel mẫu | Tải về, ghi nhịp cảnh, kiểu chữ và CTA; chỉ lấy cấu trúc và ý, không dùng hình của creator khác. |

Nội dung thiếu thì tự bổ sung từ nguồn chính chủ và ghi vào NGUON.md. Tự chọn từ khóa CTA đúng chủ đề (một từ, viết hoa, không dấu).

### 2. Kịch bản 40–50 giây, 10–12 câu
Viết vào `voice/lines.tsv` (`Lxx<TAB>câu`). Nhịp:
1. **Hook (talk):** câu đổi luật chơi hoặc con số, dưới 3 giây.
2. **Lời hứa (talk):** "chỉ cần X, AI làm Y".
3. **Tên + bằng chứng (vo):** logo thật, nguồn vốn hoặc số liệu có nguồn.
4. **3–5 ý chính (xen vo và talk):** mỗi câu một ý, mỗi ý có thẻ ảnh chụp thật hoặc B-roll minh họa.
5. **Giá/điều kiện (talk):** nói thật phần miễn phí và trả phí (nếu là sản phẩm).
6. **CTA (talk):** "Bình luận <TỪ KHÓA>, mình gửi bạn …".
7. **Outro:** THẮNG AI · "Ứng dụng AI vào công việc thật mỗi ngày" · THEO DÕI NGAY.

Chủ đề không phải sản phẩm (mẹo, quy trình, tin AI): bỏ bước giá, thay bằng 1 câu "ví dụ thật/kết quả".

Quy tắc nội dung:
- Số và tuyên bố phải có nguồn trong NGUON.md. Không dùng số marketing chưa kiểm.
- Không nói Thắng đã tự dùng sản phẩm nếu chưa có bằng chứng.

`voice/sub-chunks.tsv`: chia mỗi câu thành cụm phụ đề 3–7 từ, ngăn bằng `|`, ngắt đúng từ ghép tiếng Việt.

### 3. Bảng góc máy (làm ngay sau kịch bản, trước khi tạo clip)
Ghi `GOC-MAY.md`: mỗi cảnh một dòng gồm câu, kiểu (talk/vo), mã góc máy (G01–G14 trong goc-may.md), chuyển động máy, bối cảnh, áo.
- Mỗi video dùng **ít nhất 7 góc khác nhau**, trong đó ít nhất 4 góc cho cảnh nói.
- **Không có 2 cảnh liền nhau cùng góc** hay cùng chuyển động máy.
- Cỡ cảnh xen kẽ: cận → trung → toàn/rộng → cận… Không để 3 cảnh liền cùng cỡ.
- Hook dùng góc mạnh (G02 cận mặt đẩy nhanh hoặc G09 góc thấp). CTA dùng cận nhìn thẳng ống kính (G01/G02).
- Ít nhất 1 cảnh Thắng không nói (G10 sau lưng, G11 chi tiết tay, G12 đi bộ) làm cầu nối.
- Giữ cùng 1 không gian và cùng áo trong cả video; được đổi góc phòng (bàn, kệ sách, cửa sổ, sofa) để hình đa dạng mà vẫn liền mạch.

### 4. Giọng
- MiniMax TTS, model `speech-2.8-turbo`, voice `moss_audio_thang_current_20261104`, speed 1.2.
- Mỗi câu một file `voice/seg/Lxx.mp3`, log vào `voice/tts-log.jsonl`.
- Whisper lại các câu có chữ dễ sai dấu ("bảng giá" dễ thành "bằng giá"). Sai thì đọc lại câu đó.

### 5. Clip Flow, mỗi lần chỉ tạo 1 clip
Anh Tony chốt 03/12/2026: không chạy song song.
- **Cảnh nói:** `reference_images: ["asset:Thang AI Maker"]` (CHARACTER LOCK). Mỗi clip 4 giây, mỗi câu một clip. Ghép khối góc máy từ goc-may.md vào prompt mẫu.
- **B-roll 3D:** không có người, không chữ, không logo.
- Sau mỗi clip nói QC mặt ngay (bước 7). Lệch mặt rõ thì tạo lại.
- Góc khó (nghiêng 3/4, góc thấp, đi bộ) dễ lệch mặt hơn: lệch 2 lần thì đổi sang góc dễ gần nhất trong goc-may.md, vẫn giữ luật không lặp góc liền nhau.
- Flow từ chối vì chính sách: không gửi lại nguyên prompt. Bỏ chữ "link", bỏ chỉ tay xuống, viết trung tính. 2 lần vẫn bị từ chối thì thay bằng B-roll hoặc thẻ 3D.
- Ghi credit từng job vào QC.md.

### 6. Dựng
1. **Ảnh chụp thật:** `chup-trang.mjs` vào `hf/assets/shots/`. Logo lấy từ trang chính chủ, không vẽ lại.
2. **Khai báo:** sửa `clips.json` và bảng `SEGS` trong `lam_base.py` (id, kiểu, clip, câu, kiểu chuyển cảnh).
3. **`python3 lam_base.py`:** khớp khẩu hình (silencedetect + atempo 0.8–1.25), kéo B-roll đủ dài, xfade 0,22 giây mỗi chỗ một kiểu, whoosh, −14 LUFS / TP −1,5. Ra `out/base.mp4`, `out/voice.wav`, `out/plan.json`.
4. **Thêm chuyển động máy hậu kỳ** cho cảnh nào clip Flow đứng yên: punch-in 1.0→1.08 ở ý nhấn, hoặc cắt nhảy 1.0 → 1.15 giữa câu (giữ đủ đầu, cằm, vai). Không zoom làm mất đầu.
5. **`python3 lam_comp.py`:** sinh `hf/index.html`, sửa từng khối `# ── sXX` cho nội dung mới (thẻ, chip, badge, giá, CTA, `KEYS` nhấn cam). Vị trí thẻ phải theo vùng trống của từng góc máy (goc-may.md cột "Chỗ đặt thẻ").
6. **Render và ghép tiếng:** overlay 1080x1920 30 fps, ghép `out/voice.wav`.
7. **Kiểm độ dài:** nền phải bằng `plan.total`, không thì đứng hình giữa video.

### 7. QC (ghi QC.md, từng mục ĐẠT/TRƯỢT)
- **Mặt từng cảnh nói:** khung 0,4 / 1,3 / 2,4 / 3,6 giây cạnh ảnh `_ref`. Mặt thon, tóc vuốt lệch, mày thẳng, không chu môi, không tay cầm máy.
- **Đa dạng góc máy:** đối chiếu GOC-MAY.md với video thật: ≥7 góc, không 2 cảnh liền cùng góc, cỡ cảnh xen kẽ.
- **Khung hình:** đủ đầu, mặt, cằm, vai. **Thẻ 3D không che đầu hay mặt Thắng**, kể cả cảnh sau lưng.
- **Chữ:** vùng an toàn x 60–1020, y 250–1440; soát dấu từng chữ ở hook, chip, badge, giá, CTA, outro.
- **Logo:** đối chiếu file logo gốc.
- **Mốc chuyển cảnh:** chụp khung mỗi cảnh, đủ số cảnh, không đứng hình.
- **Lời:** whisper đủ câu, đúng thứ tự.
- **Âm:** khoảng −14 LUFS, đỉnh ≤ −1 dBFS.
- **Caption:** không dòng công bố AI, không #AIGenerated, không câu "video/ảnh làm bằng …".
- **Quà từ khóa:** phải có trên Whop mục Gifts trước khi bật từ khóa.

### 8. Giao
Gửi anh Tony: link MP4, thumbnail, CAPTION.md, bảng QC tóm tắt, danh sách góc máy đã dùng, tổng credit Flow, các điểm còn nghi ngờ. Chờ duyệt rồi mới đăng.

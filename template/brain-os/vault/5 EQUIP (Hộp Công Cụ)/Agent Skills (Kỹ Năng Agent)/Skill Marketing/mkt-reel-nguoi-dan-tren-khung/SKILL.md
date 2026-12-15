---
name: mkt-reel-nguoi-dan-tren-khung
description: Làm Reel 9:16 dạng "người dẫn thật đứng đè lên khung chọn + thẻ trình duyệt chụp trang thật trên nền giấy kẻ ô" (danh sách N plugin / N công cụ / N repo, review 1 công cụ) — Tony Hoang (nhân vật Flow từ ảnh thật, tách nền) đứng dưới, đầu nhô lên trên khung viền xanh có tay nắm; phía trên là thẻ trình duyệt chứa ảnh chụp / clip quay cuộn trang web thật do bot tự chụp; phụ đề chữ đậm 1–3 từ, từ khoá trong hộp xanh; thanh "Plugin No N" 1..N; cận mặt toàn màn hình ở câu chốt; SFX click, whoosh, pop; nhạc nền; CTA "comment <chữ khoá>"; đoạn kết thương hiệu. Tự viết kịch bản, tự chụp, tự dựng — KHÔNG đè lên video gốc. Dùng khi Hoàng gửi video mẫu dạng này hoặc gửi tài liệu, repo, website và nói "làm video format như vậy", "làm dạng người dẫn đứng trên khung", "tự vào chụp ảnh, quay trang, làm hiệu ứng", "N plugin cho Claude", "review repo này kiểu Reel có mặt tôi". Không dùng để lồng tiếng video người khác (mkt-long-tieng), nhân vật hoạt hình (mkt-reel-nhan-vat), Reel đồ hoạ không người dẫn (reel-motion-video).
---

# Reel người dẫn đứng trên khung (Tony thật + thẻ trình duyệt)

Phiên bản v0.1 · 03/12/2026. Bố cục đo từ video mẫu đã làm lại ("5 plugin giúp Claude thiết kế web", bản v7). Lần chạy đầu bằng skill này: ghi số đo và lỗi vào mục *Kinh nghiệm* cuối tệp.

**Nguyên tắc:** video mẫu chỉ để học cấu trúc, nhịp, bố cục. Mọi hình là của mình: nền giấy tự vẽ, thẻ trình duyệt tự dựng, ảnh và clip trang web tự chụp, người dẫn là Tony. Không dùng lại khung hình nào của video mẫu. Không ghi nguồn, tên hay link người làm mẫu ở bất cứ đâu.

## Đầu vào (một trong hai)

- **A. Video mẫu:** tải bằng `mkt-tai-video`. Whisper lấy lời + mốc. Chụp bảng ảnh 4 khung/giây (`ffmpeg -vf fps=4,scale=135:240,tile=16x12`) để ghi: số đoạn, đoạn nào có người dẫn (khung S), toàn mặt (F), chỉ thẻ (B), CTA; các trang web họ chiếu; vị trí SFX (nghe tách bằng demucs `no_vocals` nếu cần). Rồi **viết kịch bản mới** theo giọng Tony, kiểm từng con số ở nguồn thật (trang GitHub, website).
- **B. Tài liệu / repo / website Hoàng đưa:** đọc nguồn, chọn N mục, viết kịch bản theo khuôn ở dưới.

## Khuôn kịch bản (≈ 40–50 giây, 7 đoạn)

1. Hook (S → F): "<Công cụ> can now <kết quả> like a pro. All it takes is these N free <plugins>." Câu thứ hai là cận mặt toàn màn hình.
2. Mục 1..N, mỗi mục 5–8 giây: "Number one: <Tên>." (B: thanh Plugin No + thẻ trang chủ) → 1 câu số liệu kiểm chứng (S: thẻ trên, Tony dưới) → 1 câu lợi ích "so …" (B: clip cuộn trang / tô chữ).
3. CTA (F hoặc S): "Want all N? Comment <CHỮ KHOÁ>, and I'll send them straight to you."

Theo AIOS: `video_context` lấy giọng; `content_learnings`; `marketing_taxonomy`; `content_score_draft`; `video_brief_create` để Hoàng duyệt lời **trước khi tạo Flow** (Flow tốn credit).

## Quy trình

1. **Kịch bản + brief** như trên. Chia lời theo đoạn, đánh dấu đoạn nào Tony xuất hiện (S/F) — trong mẫu khoảng 40% thời lượng.
2. **Tony (người dẫn):** clip Flow nhân vật Tony Hoang (ảnh thật) nói đúng lời từng đoạn có mặt, 9:16 720x1280, nền xám studio, áo vest, có micro (giống các clip `TonyEN-5plugins`). Một clip ≈ 24 credit (6 clip = 144). **Báo Hoàng số clip + credit trước khi tạo.** Giọng: đổi bằng ElevenLabs Voice Changer sang voice Hoàng chỉ định (EN: `PzuBz8h2SxBvQ7lnUC44`), hoặc theo `video_context`. Flow có thể từ chối câu CTA dạng "comment… I'll send" → viết lại câu trung tính hơn trước khi gửi.
   - Đoạn không có mặt Tony: TTS cùng giọng (có mốc ký tự để làm phụ đề).
3. **Chụp và quay trang thật:** script ở [references/chup-trang.md](references/chup-trang.md) (Playwright của máy, 1280x800 @2x): ảnh tĩnh + clip cuộn mượt cho mỗi mục; chụp đúng chỗ có số liệu (số sao GitHub, "13,000 apps"…). Lưu URL + ngày chụp vào `BRIEF.md`.
4. **Dựng đồ hoạ bằng HyperFrames** (đọc skill `hyperframes` trước): nền giấy, thẻ trình duyệt, thanh Plugin No, phụ đề, CTA, SFX — đúng số đo ở [references/bo-cuc.md](references/bo-cuc.md). Vùng người dẫn để trống (nền giấy), xuất kèm `presenter.json` ghi theo thời gian: loại khung (S/F/B/C) và hình chữ nhật khung chọn.
5. **Ghép Tony tách nền** bằng Python (rembg `u2net_human_seg`, venv có numpy/pillow/cv2/rembg): đổ khung Tony vào khung chọn → viền xanh + tay nắm → Tony tách nền đè lên → (F) cận mặt zoom 1.35. Code ở [references/ghep-nguoi-dan.md](references/ghep-nguoi-dan.md). Tách nền ≈ 0,65 giây/khung, cache mặt nạ theo số khung.
6. **Âm thanh:** giọng (Flow STS + TTS) + SFX + nhạc nền thấp hơn giọng ~24 dB; `loudnorm I=-16:TP=-1.5`.
7. **Xuất:** 1080x1920, libx264 `-b:v 7M -maxrate 8M -bufsize 14M`, aac 192k, faststart. Đoạn kết: `ghep-outro.sh` của `reel-motion-video` (EN: `TH_Reel_Outro-Follow_9x16_EN_v01_20261031.mp4`; VI theo skill đó).
8. **Kiểm:** bảng ảnh 4 khung/giây của cả bài (mở xem), whisper nghe lại lời, ffprobe, đo LUFS; ghi rõ phần chỉ kiểm bằng máy.
9. **Lưu:** Drive `Hoang Video/<ngày>/<chủ đề>/` (MP4, bản có outro, Kịch bản.md, source để render lại). `content_create` (hoặc `content_update`) đủ ý đồ + assets. Không đăng khi Hoàng chưa bảo.

## Luật

- Không đè lên video gốc, không dùng lại khung hình, logo kênh, phụ đề của mẫu.
- Không ghi nguồn / người làm mẫu. Số liệu phải lấy từ trang thật vừa chụp, không chép từ mẫu.
- Không tạo Flow khi chưa báo lý do và số credit. Không dùng VieNeu cho bản EN.
- Khoá chỉ đọc từ `.env` riêng, không in, không đưa vào source hay Drive.
- Xuất 720p–1080p, bitrate vừa phải.

## Kinh nghiệm

| Lỗi đã gặp (bản làm lại 03/12/2026) | Cách tránh |
|---|---|
| Dán mặt Tony cắt chặt vào trong khung → Hoàng chê "mặt tôi hiện ít", không đúng tư thế | Tony phải **tách nền và đứng đè lên khung**, đỉnh đầu y≈1140, khung từ y≈1335; đầu nhô ~200 px trên khung |
| Đỉnh đầu Tony khác nhau giữa các clip Flow (41–66 px trên khung 640) | Đo đỉnh đầu bằng mặt nạ cho từng clip, dịch y theo clip để đỉnh đầu luôn ở 1140 |
| Mặt nạ rembg không có micro | Đúng ý: micro nằm dưới, bị khung che; không cần xử lý |
| Flow từ chối clip CTA 2 lần | Viết câu CTA trung tính khi tạo Flow; nếu vẫn từ chối dùng khung S với TTS |
| Quay trang bằng `recordVideo`: file gồm cả lúc tải trang (17,8 s cho 5 s cuộn) | Cắt lấy `secs+0.5` giây cuối bằng `ffmpeg -sseof` |

## Lịch sử

- **v0.1 · 03/12/2026** — tạo theo lệnh Hoàng: "tạo 1 skill riêng để làm video format như vậy, nhưng ko phải đi clone, mà là xem video gốc hoặc tôi đưa tài liệu repo, website rồi tự vào chụp ảnh quay làm hiệu ứng, sound effect như vậy". Bố cục đo từ bản làm lại Reel EN "5 plugin giúp Claude thiết kế web" (v7, `video-editor/reel-en-Dgc2pEQAIr2/`). Phần chụp/quay trang đã chạy thử trên máy; phần dựng HyperFrames + ghép theo `presenter.json` chưa chạy trọn lần nào.

## Nhân vật Flow cho Tony (kinh nghiệm 2026-12-03, video EN "5 plugin giúp Claude thiết kế web")
- Dùng nhân vật Flow **"Tony Hoang"** (bản gốc, ảnh vẽ/photoreal do Flow tạo: blazer navy, sơ mi xanh nhạt, micro podcast, nền xám). Tham chiếu `asset:Tony Hoang`, Omni 1.2 Flash 720p 9:16, 5–6 s mỗi cảnh ≈ 15–18 credit. Prompt mẫu: mô tả studio + "Timeline: 0.0–x s: cử chỉ + câu nói", kèm NO TEXT ON SCREEN.
- Nhân vật từ **ảnh thật** ("Tony Hoang v2") bị Flow từ chối 7/7 lần, vẫn tính credit → đã xoá; không thử lại kiểu này trừ khi Hoàng bảo.
- Lời CTA kiểu "Comment Claude and I'll send them straight to you" / "Type Claude below and I'll share the list" bị Flow chặn chính sách (3 lần, có lần không tính credit). Câu qua được: "Want all five? The keyword is Claude. Drop it in the comments." + cử chỉ xoè 5 ngón, vỗ ngực, chỉ xuống, gật cười.
- Giọng: Flow nói tiếng Anh rồi chạy Voice Changer ElevenLabs (speech-to-speech, voice PzuBz8h2SxBvQ7lnUC44) giữ khớp môi; whisper large-v3-turbo lấy mốc chữ, sửa "clawed/cloud" → "Claude".
- Khi mẫu có hộp người dẫn mà không đặt Tony: phủ giấy kẻ ô lên vùng người dẫn trước khi phóng thẻ trình duyệt (tránh lộ đầu người mẫu), phụ đề lớn phía dưới.

## Kinh nghiệm bản v9 (04/12/2026, không đè video mẫu)
- Hoàng chốt: "copy đè video 100% là không nên" → mọi hình tự làm: nền navy/tím gradient + lưới chấm + quầng tím trôi (Python/Pillow, `compose_v9.py` trong Drive `source-v9/`), thẻ trình duyệt tối (3 chấm, tab URL thật) chứa ảnh tự chụp, Tony tách nền đứng trên thẻ viền tím, lưới 9 bước tự vẽ.
- Clip `recordVideo` cuộn trang hay bị kẹt ở cuối trang (21st.dev, hairline) → thay bằng **pan dọc trên ảnh fullPage** (view cy chạy từ a → b, ease smoothstep): mượt, đoán được, không cần quay lại.
- Quầng tím trên nền để amp ≤ 0.22, nếu không cả nền thành tím sáng, mất navy.
- Thời gian: render 1360 khung ≈ 40 s khi mặt nạ rembg đã cache; mix SFX bằng một lệnh ffmpeg `adelay` + `amix normalize=0` + `loudnorm`.
# Prompt Engineering (Chuyển thể từ Higgsfield Skills cho Codex Image + Flow MCP)

## 1. Quy tắc nền tảng (< 200 token)
- Viết cụ thể, có cảm giác vật lý (chất liệu, ánh sáng, ống kính, góc máy).
- **Giữ dưới ~200 token** — prompt quá dài làm model mất trọng tâm và biến dạng chi tiết.
- **Không dùng negative prompt** ("no blur", "no text"): đổi sang câu khẳng định (*"tack sharp focus"*, *"clean uncluttered background"*) + riêng Flow video thì Flow MCP tự gắn khóa `NO SUBTITLES, NO TEXT ON SCREEN`.

## 2. Khoá khuôn mặt khi tạo ảnh nhân vật (Identity Lock)
Khi dùng **Codex Image** (`--image`) hoặc **Nano Banana 3** (`--ref`):
1. Nếu có ≥ 2 ảnh tham chiếu, **dòng đầu tiên** bắt buộc khai báo manifest:
   ```text
   IMAGE REFERENCES: image 1 = CHARACTER 1 face reference; image 2 = outfit/scene reference.
   ```
2. Thêm khối `IDENTITY LOCK`:
   ```text
   CHARACTER 1: the exact woman from image 1 — IDENTITY LOCK: reproduce this exact person with a photographic identity match — same bone structure, eyes, nose, lips, jawline, skin tone, hairline, and tied-back dark hair. Do not beautify, age, or average the face.
   ```
3. Với **Image-to-Image** (đổi nền, đổi áo, đổi biểu cảm): chỉ mô tả **phần thay đổi**, khẳng định giữ nguyên khuôn mặt và ánh sáng còn lại.

## 3. Prompt Image-to-Video (Flow `Omni 1.2 Flash` / `Veo 3.1`)
- Ảnh `--first-frame` đã khoá khuôn mặt, trang phục, ánh sáng và khung hình.
- **Không tả lại ngoại hình tĩnh** — chỉ tả:
  1. **Chuyển động cơ thể & biểu cảm:** natural subtle hand gestures, warm eye contact with the camera, gentle smile, natural blinking.
  2. **Camera:** locked-off studio camera / slow gentle push-in / subtle macro orbit.
  3. **Giọng nói (với clip thoại Omni 1.2 Flash):** ghi rõ chất giọng bằng tiếng Anh (`VOICE: warm, clear, confident Northern Vietnamese woman in her early 30s, natural conversational pace, crisp podcast mic audio, studio quiet room`) + trích nguyên văn lời thoại tiếng Việt trong ngoặc kép `She speaks naturally in Vietnamese: "..."`.

## 4. Nhịp lời tiếng Việt chuẩn theo độ dài block
- Block **8 giây**: **18–22 từ tiếng Việt** (1–2 câu ngắn, dứt ý rõ ràng).
- Block **10 giây**: **24–28 từ tiếng Việt**.
- Block **12 giây**: **28–34 từ tiếng Việt**.
- Không nhồi quá nhiều từ → nhân vật sẽ nói quá nhanh hoặc bị cắt ngang cuối câu.
- **Tuyệt đối không dùng `atempo` tua nhanh audio** — nếu take đọc dài hơn cửa sổ thời lượng, rút gọn câu chữ rồi tạo lại.

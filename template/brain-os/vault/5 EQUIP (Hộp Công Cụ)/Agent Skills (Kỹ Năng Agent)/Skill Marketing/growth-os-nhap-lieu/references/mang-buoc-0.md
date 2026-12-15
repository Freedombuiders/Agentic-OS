# Mẫu phần tử các mảng trong hồ sơ Bước 0 (researchProfile)

Lấy từ mã plugin 26/11/2026. `id` tự đặt duy nhất (vd `ms-th8kytu2`).

| Mảng | Phần tử |
|---|---|
| `milestones` | `{id, year, event, link}` — `year` là chữ ("2026", "~2006"); ghi tháng ở đầu `event` ("03/2026 · …") |
| `storyLinks` | `{id, title, url, channel}` |
| `storyShots`, `quickShots`, `portraits` | mảng đường dẫn ảnh trong vault |
| `contents` | `{id, title, link, channel, date (YYYY-MM-DD), topics (chip nối " + "), viewpoint, likes (số), views (số/null), shots: [đường dẫn ảnh]}` |
| `quotes` | `{id, text, link, kind: "ho-tu-noi"|"minh-quan-sat"|"minh-suy-doan", contentId: ""}` |
| `needs` | `{id, kind: "job"|"pain"|"gain", text, type, weight (1–5 hoặc null), star, jobId (pain/gain gắn job), currentWay, satisfied ("hai-long"|"chua-hai-long"|""), tried, evidence, link, fit ("giai-tot"|"giai-mot-phan"|"chua-giai"|""), fitHow, contentId}` — `type`: job = Chức năng · Cảm xúc · Xã hội; pain = Kết quả không mong muốn · Trở ngại · Rủi ro; gain = Bắt buộc phải có · Mong đợi · Mong muốn · Bất ngờ, wow. `fit` là đánh giá của Tony — để trống trừ khi Tony bảo AI đề xuất |
| `socials` | `{id, channel, url, followers (số/null), activity: "hang-ngay"|"hang-tuan"|"it", shots: []}` |
| `signals` | `{id, type, date, link, note}` |
| `houses` | dự án họ đã làm — gộp vào phần tử có sẵn; ô hay dùng: `name, forWhom, year, place, status ("da-xong"|"dang-xay"|"sap-xay"), builder, builderName, cost, costSource, praise, regret, link, landDirection (kênh bán chính), terrain (mức số hoá)` |

Phiếu khảo sát Bước 2: mẫu tạo bằng `globalThis.__TH10X.surveyEnsure(engine)`; phiếu = `surveyResponse {customerId, templateId, templateVersion, answers: {A1: …}, status: "nhap", collectedBy, channel}`. Phiếu điền từ báo chí để `status: "nhap"` và ghi rõ `collectedBy`.

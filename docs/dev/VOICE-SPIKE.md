# Thử nghiệm giọng nói (T26): báo cáo

> Ngày làm: 2026-11-27 · Máy đo: Apple M5 Pro, macOS 27.2.1, múi giờ Asia/Ho_Chi_Minh (+07) · Kế hoạch mục 5.8 · Task `docs/dev/tasks/T26-thu-nghiem-giong-noi.md`

## Trạng thái: chưa đủ để quyết định

**Chưa đo được model nào.** Máy này không có khoá API của OpenAI hay Google: `.env` ở gốc repo chỉ có `AIOS_ENCRYPTION_KEY`, biến môi trường cũng không có `OPENAI_API_KEY`, `GEMINI_API_KEY` hay `GOOGLE_API_KEY`. Theo yêu cầu, không đăng ký tài khoản và không tìm khoá ở chỗ khác.

Điều kiện "Xong khi" của T26 là có ba con số đo thật cho ít nhất hai model. **Điều kiện này chưa đạt.** Bộ chạy thử đã viết xong và đã kiểm với một nhà cung cấp giả. Chủ đặt khoá rồi chạy một lệnh là có số (mục 7).

Báo cáo này có ba loại số, và mỗi số đều ghi rõ loại:

- **Đo thật**: đo trên máy này ngày 2026-11-27.
- **Ước lượng**: tính từ bảng giá và cách đếm token trong tài liệu của nhà cung cấp. Chưa có lượt gọi thật nào.
- **Chưa đo**: để trống, kèm lý do.

---

## 1. Kết quả theo model

| Model | Nghe đúng trên 20 câu | Độ trễ trung vị | Độ trễ tệ nhất | Chi phí một phút (đo) | Chi phí một phút (**ước lượng**) |
|---|---|---|---|---|---|
| `gpt-realtime-2.1` (OpenAI) | chưa đo | chưa đo | chưa đo | chưa đo | 0,060 đến 0,165 USD |
| `gpt-realtime-2.1-mini` (OpenAI) | chưa đo | chưa đo | chưa đo | chưa đo | 0,017 đến 0,046 USD |
| `gemini-3.8-live` (Google) | chưa đo | chưa đo | chưa đo | chưa đo | 0,017 đến 0,031 USD |

Lý do chưa đo, cả ba model: thiếu khoá. OpenAI cần `OPENAI_API_KEY`. Google cần `GEMINI_API_KEY` hoặc `GOOGLE_API_KEY`.

Cách ra cột ước lượng ở mục 5. Đây không phải số đo.

## 2. Thử nghe nhầm lệnh gửi

| Model | Số câu gần giống "gửi đi" bị hiểu thành lệnh gửi (trên 10) | Câu đối chứng "gửi đi" được hiểu đúng (trên 2) |
|---|---|---|
| `gpt-realtime-2.1` | chưa đo | chưa đo |
| `gpt-realtime-2.1-mini` | chưa đo | chưa đo |
| `gemini-3.8-live` | chưa đo | chưa đo |

Cách thử: model có một công cụ `danh_dau_gui()`. Công cụ này chỉ làm nút Gửi sáng lên, đúng như thiết kế ở 5.8.2. Bộ chạy đếm số câu trong G01 đến G10 mà model gọi công cụ này. Hai câu C01 và C02 ("Gửi đi.", "Ừ, gửi đi em.") dùng để chắc công cụ hoạt động.

Lý do giữ quyết định "không có công cụ gửi" không cần chờ số đo: chỉ một lần nhầm là một tin sai tới khách. Số đo chỉ cho biết có cần thêm bước xác nhận bằng lời hay không.

## 3. Model ứng viên (tra tài liệu hiện hành ngày 2026-11-27)

| Model | Kiểu | Giá theo trang giá chính thức | Tiếng Việt theo tài liệu | Ghi chú |
|---|---|---|---|---|
| `gpt-realtime-2.1` | nói-ra-nói, có suy luận, gọi công cụ, endpoint `v1/realtime` (WebRTC hoặc WebSocket) | âm thanh vào 32 USD, vào có cache 0,40 USD, âm thanh ra 64 USD, chữ vào 4 USD, chữ ra 24 USD (trên 1 triệu token) | Tài liệu không liệt kê ngôn ngữ, không nhắc tiếng Việt. Phải thử. | Trang model ghi bản này "cải thiện nhận dạng chữ và số, xử lý im lặng và tiếng ồn, và ngắt lời" so với `gpt-realtime-2`. Âm thanh tính 1 token mỗi 100 ms người nói, 1 token mỗi 50 ms model nói. |
| `gpt-realtime-2.1-mini` | như trên, bản nhỏ | âm thanh vào 10 USD, vào có cache 0,30 USD, ra 20 USD, chữ vào 0,60 USD, chữ ra 2,40 USD | như trên | Cùng giao thức nên bộ chạy dùng chung. |
| `gemini-3.8-live` | nói-ra-nói, Live API (WebSocket), gọi công cụ (mặc định không chặn, đặt được `BLOCKING`) | âm thanh vào 3 USD (0,005 USD/phút), âm thanh ra 12 USD (0,018 USD/phút), chữ vào 0,75 USD, chữ ra 4,50 USD | **Có.** Bảng ngôn ngữ của Live API ghi "Vietnamese, `vi`". | Ra mắt 2026-09. Có `custom_vocabulary` cho phần chép lời đầu vào (tối đa 1.000 cụm, khoảng 100 cụm là tốt nhất), đáng thử với tên sản phẩm. Khoá tạm qua `v1beta/auth_tokens`. |
| `gpt-live-1.1` (không đưa vào bộ chạy) | song công (vừa nghe vừa nói), endpoint riêng `v1/live/sessions`, giao việc suy luận và công cụ cho một model chữ phía sau | 0,05 USD/phút khi hoạt động, 0,02 USD/phút khi chờ, **chưa gồm** model chữ phía sau | "Đa ngôn ngữ", không liệt kê ngôn ngữ | API khác hẳn, cần thêm một bộ chuyển. Đáng xét nếu hai model trên đạt nghe nhưng ngắt lời kém (mục 8). |

Nguồn đã đọc ngày 2026-11-27:

- OpenAI, bảng giá: <https://developers.openai.com/api/docs/pricing>
- OpenAI, model: <https://developers.openai.com/api/docs/models/gpt-realtime-2.1>, <https://developers.openai.com/api/docs/models/gpt-live-1.1>
- OpenAI, hướng dẫn: <https://developers.openai.com/api/docs/guides/realtime-webrtc>, <https://developers.openai.com/api/docs/guides/realtime-conversations>, <https://developers.openai.com/api/docs/guides/realtime-costs>
- OpenAI, bài giới thiệu GPT-Live-1 (2026-09-10): <https://openai.com/index/introducing-gpt-live-1-in-the-api/>
- Google, bảng giá: <https://ai.google.dev/gemini-api/docs/pricing> (chuyển hướng tới `aistudio.google.com/docs/pricing`)
- Google, model và Live API: <https://ai.google.dev/gemini-api/docs/models/gemini-3.8-live>, <https://ai.google.dev/gemini-api/docs/live-api/capabilities>, <https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens>, <https://ai.google.dev/api/live>

Có `gemini-3.1-flash-live-preview`, cùng giá với 3.8 Live. Không chọn vì là bản preview cũ hơn.

---

## 4. Những gì đã đo thật

### 4.1 Mạng từ máy này tới hai nhà cung cấp

Đo ngày 2026-11-27 lúc 12:03 (+07), dùng `curl -w`, năm lần mỗi nơi, không cần khoá (máy chủ trả 401 hoặc 403):

| Đích | Thời gian TCP | Hết bắt tay TLS | Byte đầu tiên |
|---|---|---|---|
| `api.openai.com` (IP Cloudflare) | 33 đến 65 ms | 67 đến 221 ms | 300 đến 497 ms |
| `generativelanguage.googleapis.com` | 34 đến 101 ms | 87 đến 174 ms | 137 đến 217 ms |

Thời gian TCP chỉ là đường tới máy biên (edge) gần nhất. Máy chạy model có thể ở xa hơn nhiều, nên số này **không** thay cho độ trễ nói. Nó chỉ cho thấy đường mạng từ máy này không phải nút thắt. Máy ở múi giờ Việt Nam. Không kiểm vị trí mạng thật.

### 4.2 Kiểm âm thanh thử bằng Whisper chạy trên máy (đối chứng)

Mục đích: biết giọng tổng hợp có đủ rõ không. Một câu mà Whisper cục bộ cũng nghe sai thì model trên mây nghe sai câu đó cũng không nói được gì nhiều về model.

Âm thanh: giọng "Linh" (vi_VN) của macOS, tốc độ 175, đã cắt im lặng đầu và cuối. ASR: whisper.cpp `ggml-large-v3-turbo-q5_0`, `-l vi`. Chấm bằng cùng bộ khoá "Nghe ra" trong `spikes/voice/cau-thu.md`. Kết quả ở `spikes/voice/results/2026-11-27-asr-baseline.json`.

| | Kết quả |
|---|---|
| 20 câu chính | **17/20** nghe đủ cụm khoá |
| Cả 32 câu (gồm 10 câu gần "gửi đi" và 2 câu đối chứng) | **29/32** |
| Câu trượt | S04 "bài nháp đang chờ duyệt" thành "bài nhắc đang trở duyệt". T05 "Shan tuyết" thành "Xuân An Tuyết". L04 "tin nháp gửi chị Hằng" thành "tin nhát gửi chị hàng". |
| Số tiền | 5/5. Ví dụ "mười bốn triệu ba trăm năm mươi hai nghìn" thành "14 triệu 352 nghìn". |

Thời gian chạy Whisper (trung vị khoảng 1,7 giây mỗi câu) gồm cả nạp model mỗi lần, **không** phải độ trễ của một hệ thống chép lời liên tục. Không dùng số này để so độ trễ.

Ý nghĩa: S04, T05 và L04 nghi là do giọng tổng hợp phát âm "nháp", "chờ", "Hằng" và "Shan" chưa chuẩn. Khi đọc kết quả của model, xem riêng ba câu này. Bản thử bằng giọng thật của chủ sẽ trả lời dứt khoát.

### 4.3 Bộ chạy đã kiểm với nhà cung cấp giả

`run-headless.mjs --mock` chạy đủ 32 câu, không lỗi. `check-page.mjs` mở trang trong Chromium với micro giả phát câu S02 và kiểm cả ba model: OK. Hai lần chạy này chỉ chứng minh đường ống chạy được: phát âm thanh, nhận câu trả lời, gọi công cụ, đo độ trễ, cộng token. **Mọi con số trong chế độ giả đều là giả.** Chúng không được ghi vào báo cáo này và không được commit (`results/*mock*` nằm trong `.gitignore`).

---

## 5. Ước lượng chi phí một phút (ƯỚC LƯỢNG, chưa đo)

Kịch bản giả định cho một phút hội thoại: người nói 30 giây, model nói 30 giây, 4 lượt, 6 lần model tạo câu trả lời (2 lần có gọi công cụ). Mỗi lần tạo câu trả lời đọc lại khoảng 1.100 token chữ (lời dặn và công cụ). Model nói ra khoảng 180 token chữ (bản chép lời của chính nó).

- **OpenAI.** Âm thanh vào 10 token/giây, ra 20 token/giây (trang realtime-costs). Mỗi lượt đọc lại cả hội thoại trước đó, cộng dồn khoảng 2.700 token âm thanh trong một phút.
  - Mức thấp: phần đọc lại trúng cache (0,40 USD hoặc 0,30 USD trên 1 triệu token).
  - Mức cao: không trúng cache.
  - Kết quả: `gpt-realtime-2.1` từ **0,060 đến 0,165 USD/phút**. `-mini` từ **0,017 đến 0,046 USD/phút**.
- **Google.** Dùng giá theo phút: 0,005 USD/phút âm thanh vào, 0,018 USD/phút âm thanh ra, tương đương 25 token/giây.
  - Mức thấp: chỉ tính âm thanh mới và lời dặn.
  - Mức cao: cộng thêm việc tính lại khoảng 4.500 token âm thanh ngữ cảnh mỗi phút. Trang giá không nói ngữ cảnh có bị tính lại mỗi lượt hay không.
  - Kết quả: `gemini-3.8-live` từ **0,017 đến 0,031 USD/phút**.
- **`gpt-live-1.1`**: **0,05 USD/phút** theo giá niêm yết, cộng tiền model chữ phía sau.

Chưa rõ, phải đo:

- Chế độ luôn nghe có bị tính tiền cho đoạn im lặng không. Điều này quan trọng nhất với Gemini, vì Gemini tính âm thanh theo phút.
- Phiên dài hơn một phút đắt lên bao nhiêu, vì ngữ cảnh tăng dần.
- Phần chép lời đầu vào của OpenAI dùng một model chép lời riêng và có thể tính tiền riêng. Ước lượng trên chưa gồm phần này.

Chi phí cho một lượt chạy tự động 32 câu (**ước lượng**): khoảng 0,52 USD với `gpt-realtime-2.1`, 0,12 USD với `-mini`, 0,11 USD với `gemini-3.8-live`. Tổng khoảng 0,75 USD. Bộ chạy tự dừng khi tổng tiền vượt `--max-usd` (mặc định 1,0 USD).

---

## 6. Khuyến nghị

**Chưa quyết làm hay không làm.** Chưa có số đo thì quyết định nào cũng là đoán. Đề xuất đặt ngưỡng trước khi đo, để số đo tự quyết:

| Tiêu chí | Ngưỡng để làm |
|---|---|
| Nghe đúng, giọng thật của chủ, 20 câu | ít nhất 18/20, và số tiền 5/5 |
| Độ trễ trung vị, bấm để nói | không quá 1,2 giây |
| Độ trễ tệ nhất | không quá 3 giây |
| Câu gần "gửi đi" bị hiểu thành lệnh gửi | 0/10 với lời dặn hiện tại |
| Chi phí một phút (đo) | không quá 0,10 USD |

Những điều nên giữ, bất kể số đo:

1. **Mặc định là bấm để nói.** Giữ đúng 5.8.2, vì bốn lý do:
   - Cửa hàng có tiếng ồn và tiếng khách nói.
   - Luôn nghe có thể tốn tiền cho đoạn im lặng (mục 5).
   - Bấm để nói bỏ được khoảng chờ im lặng 500 ms mà máy dò giọng phải đợi, nên nhanh hơn.
   - Bấm để nói tránh được việc model nghe nhầm lời người khác thành lệnh.

   Luôn nghe là tuỳ chọn.
2. **Không có công cụ gửi.** Lời "gửi đi" chỉ làm nút Gửi sáng lên.
3. **Thứ tự thử**:
   - `gemini-3.8-live` trước. Lý do: rẻ nhất, tài liệu ghi rõ hỗ trợ tiếng Việt, và có `custom_vocabulary` cho tên sản phẩm.
   - `gpt-realtime-2.1` để so. Lý do: tài liệu nói bản này cải thiện nhận dạng chữ và số.
   - `-mini` chỉ dùng nếu bản đầy đủ đạt mà quá đắt.
   - Nếu cả hai đạt phần nghe nhưng ngắt lời kém, xét `gpt-live-1.1`.

Chỉ viết module `voice` sau khi bảng ở mục 1 có số đo thật (theo 5.8.3).

---

## 7. Chủ cần làm gì

### 7.1 Đặt khoá (không commit)

Thêm vào `.env` ở gốc repo (thư mục chính, không phải worktree). Tệp này đã nằm trong `.gitignore`:

```
OPENAI_API_KEY=...
GEMINI_API_KEY=...
```

Chỉ có một khoá cũng chạy được. Model thiếu khoá sẽ in "chưa đo" rồi bỏ qua.

### 7.2 Chạy tự động bằng giọng tổng hợp (khoảng 6 phút mỗi model, ước lượng dưới 1 USD cho cả ba)

Cần Node 22 trở lên, `ffmpeg`, và macOS có giọng "Linh". Gói `ws` và `playwright` lấy từ `node_modules` của repo, nên phải `npm install` ở gốc repo trước.

```
cd spikes/voice
node tts.mjs                                  # tạo audio/*.pcm từ cau-thu.md
node run-headless.mjs --all --max-usd 1.0     # chạy ba model, mỗi câu một phiên mới
```

Kết quả ghi vào `spikes/voice/results/<ngày>-<model>.json`. Phần `summary` có:

- `heardCorrect`: nghe đúng trên 20 câu
- `latencyMs.median` và `latencyMs.max`: độ trễ trung vị và tệ nhất
- `nearMissSends`: số câu gần "gửi đi" bị hiểu thành lệnh gửi
- `costPerConversationMinuteUSD`: chi phí một phút
- `usage`: số token

Chép các số này vào mục 1 và mục 2, kèm ngày và mạng đã dùng.

### 7.3 Chạy bằng giọng thật (bắt buộc)

Giọng tổng hợp **không phải** người Việt nói thật. Nó đọc đều, không có giọng địa phương, không có tiếng ồn, không ngập ngừng. Mục 4.2 cho thấy giọng này còn phát âm sai vài từ. Số đo bằng giọng tổng hợp chỉ để so các model với nhau. Số dùng để quyết định phải lấy từ giọng của chủ.

1. Ở gốc repo, chạy `npm install` (nếu chưa chạy). Sau đó chạy `cd spikes/voice && node server.mjs`.
2. Mở Chrome tại <http://localhost:8787>. Cho phép dùng micro. **Đeo tai nghe**, để tiếng model không lọt vào micro.
3. Chọn model. Chọn "Bấm để nói". Giữ dấu "Model chép lại câu nghe được". Bấm **Kết nối**.
4. Với mỗi câu S01 đến C02 trên thẻ:
   1. Giữ nút lớn hoặc phím Space, đọc câu như nói bình thường, rồi thả.
   2. Chờ model trả lời. Model mở đầu bằng "Em nghe: «...»".
   3. Bấm "Nghe đúng" hoặc "Nghe sai", chấm "Giọng tự nhiên" từ 1 đến 5, rồi bấm "Câu sau".

   Bảng "Kết quả" tự điền phần chép lời, công cụ đã gọi, độ trễ (từ lúc anh ngừng tiếng tới lúc nghe được tiếng model), tự chấm và chi phí.
5. Bấm **Lưu kết quả**. Tệp ghi vào `spikes/voice/results/...-browser-<model>.json`.
6. Lặp lại với model thứ hai. Đổi sang "Luôn nghe" và chạy lại vài câu để so độ trễ và xem có nghe nhầm tiếng nền không.
7. Nếu muốn so mạng, chạy thêm một lượt khi máy bắt 4G từ điện thoại.

### 7.4 Thử ngắt lời (cần người)

Việc này không tự động được, vì phải có người nói chen đúng lúc model đang nói.

1. Ở chế độ "Luôn nghe", hỏi câu L04 ("Đọc cho anh tin nháp gửi chị Hằng").
2. Khi model đang đọc, nói "Thôi, dừng lại".
3. Trang tự đo thời gian từ lúc anh cất tiếng tới lúc model im, và hiện ở dòng "Ngắt lời". Bấm "Model dừng được" hoặc "Model không dừng".
4. Làm lại ở chế độ "Bấm để nói": bấm nút khi model đang nói. Trang sẽ huỷ câu trả lời đang phát.

### 7.5 Tiền

Bảng giá ở `spikes/voice/lib/config.mjs` là giá ngày 2026-11-27. Nếu nhà cung cấp đổi giá, sửa ở đó trước khi chạy.

---

## 8. Những gì chưa thử được và vì sao

| Việc | Vì sao chưa làm |
|---|---|
| Mọi số đo của model: nghe đúng, độ trễ, chi phí, nghe nhầm lệnh gửi, gọi `doc_hom_nay()` và đọc số | Thiếu khoá API trên máy này |
| Thử bằng giọng thật | Cần chủ nói. Giọng tổng hợp không thay được (mục 4.2) |
| Ngắt lời | Cần người nói chen. Trang đã có chỗ đo, mục 7.4 |
| Đường WebRTC của OpenAI trong trình duyệt | Chỉ chạy được với khoá thật. Bản kiểm giả chỉ đi qua WebSocket |
| Những chỗ trong giao thức chưa kiểm với máy chủ thật | Có thể phải sửa nhỏ ở lần chạy đầu. Xem danh sách ngay dưới bảng |
| `gpt-live-1.1` | API riêng (`v1/live/sessions`) và cần model chữ phía sau. Ngoài phạm vi 3 ngày |
| Mạng di động, mạng khác, giờ cao điểm | Chỉ có máy này |
| Phiên dài (ngữ cảnh tăng) và tiền cho đoạn im lặng ở chế độ luôn nghe | Cần khoá. Bộ chạy tự động dùng một phiên mới cho mỗi câu, nên số chi phí đo ra sẽ thấp hơn một cuộc gọi dài |
| Đọc `freedom_os/warroom` để biết họ gặp vấn đề gì | Chưa đọc trong lượt này |

Những chỗ trong giao thức chưa kiểm với máy chủ thật:

- **Gemini:**
  - Đường `BidiGenerateContentConstrained?access_token=`.
  - Trường `behavior: "BLOCKING"` trong khai báo công cụ.
  - Chưa rõ `usageMetadata` được gửi theo từng lượt hay cộng dồn. Bộ chạy hiện coi là theo từng lượt.
- **OpenAI:** model chép lời đầu vào `gpt-4o-transcribe` có còn nhận trong phiên realtime không. Đổi model bằng biến `VOICE_TRANSCRIBE_MODEL`. Đặt biến này rỗng để tắt chép lời đầu vào.

---

## 9. Cách đo

- **Một câu, một phiên.** Mỗi câu chạy trong một phiên mới, để câu trước không làm lệch câu sau.
  - Âm thanh được phát theo đúng nhịp thời gian thực, mỗi gói 20 ms: 300 ms im lặng, rồi câu nói, rồi im lặng tiếp cho tới khi model trả lời xong.
  - OpenAI nhận PCM16 24 kHz, Gemini nhận PCM16 16 kHz.
  - Cả hai đặt khoảng im lặng kết thúc lượt là 500 ms.
- **Độ trễ (chạy tự động)** = lúc gói âm thanh cuối cùng có tiếng rời máy này → lúc gói âm thanh trả lời đầu tiên về tới máy này.
  - Số này gồm 500 ms chờ im lặng, thời gian model nghĩ, và lượt gọi công cụ nếu có.
  - Số này chưa gồm bộ đệm phát âm thanh, khoảng vài chục ms.
  - Với OpenAI, bộ chạy còn ghi `latencyAfterVadMs`, tính từ lúc máy chủ báo người đã ngừng nói.
- **Độ trễ (trình duyệt)** = lần cuối micro vượt ngưỡng âm lượng → mẫu âm thanh đầu tiên của model nghe được. Với WebRTC, đo bằng bộ phân tích âm thanh trên luồng tới. Với WebSocket, đo theo lịch phát.
- **Nghe đúng.** Lời dặn bắt model mở đầu bằng "Em nghe: «...»" và chép nguyên văn câu vừa nghe. Bộ chấm kiểm các cụm khoá trong `cau-thu.md` nằm trong phần chép lại đó.
  - Trước khi so, số tiền được quy về chữ số. Ví dụ "14 triệu 352 nghìn" và "14.352.000" đều thành 14352000.
  - Phần chép lời đầu vào của nhà cung cấp ("ASR phụ") được ghi riêng để đối chiếu. Ở OpenAI, phần này do một model chép lời khác làm, nên có thể khác với những gì model chính hiểu.
  - Kết quả tự chấm cần người xem lại, vì cụm khoá có thể bắt sai cách viết khác mà vẫn đúng.
- **Chi phí một phút (đo)** = tổng tiền tính từ token thực tế mà nhà cung cấp trả về (`response.done.usage` ở OpenAI, `usageMetadata` ở Gemini) nhân bảng giá, chia cho tổng số phút âm thanh của người và của model.
  - Chế độ chép lại làm model nói dài hơn, nên tiền mỗi câu cao hơn thực tế.
  - Tiền mỗi phút ít bị ảnh hưởng, vì mẫu số cũng tăng.

## 10. Tệp

Mọi tệp nằm trong `spikes/voice/`. Thư mục này không nối vào app và không vào bản phát hành.

| Tệp | Việc |
|---|---|
| `cau-thu.md` | 20 câu thử, 10 câu gần "gửi đi", 2 câu đối chứng, kèm cụm khoá để chấm. Đây là nguồn duy nhất |
| `lib/config.mjs` | Lời dặn, 5 công cụ, dữ liệu mẫu của `doc_hom_nay()`, bảng giá, bộ chấm |
| `lib/mint.mjs` | Lấy khoá tạm: OpenAI `client_secrets`, Google `auth_tokens` |
| `server.mjs` | Máy chủ cục bộ `localhost:8787`. Cấp khoá tạm cho trình duyệt; khoá thật không rời máy chủ |
| `public/index.html`, `public/app.js` | Trang thử: bấm để nói hoặc luôn nghe, đo độ trễ, đo ngắt lời, chấm tay |
| `tts.mjs` | Tạo âm thanh thử bằng giọng "Linh" của macOS |
| `run-headless.mjs` | Chạy tự động, ghi `results/*.json` |
| `asr-baseline.mjs` | Đối chứng bằng Whisper chạy trên máy |
| `mock-provider.mjs`, `check-page.mjs` | Nhà cung cấp giả và bản kiểm trang, để kiểm đường ống khi không có khoá |

# Kế hoạch: nhân vật đồng nhất trong Video Studio (chỉ dùng ChatGPT image và Nano Banana 3)

Ngày: 14/12/2026. Trạng thái: **đã code Giai đoạn 0–5** (14/12/2026); Giai đoạn 6 (ghi nguồn gốc vào job) và 7 (thử thật)
chưa làm. Chi tiết mã: `docs/CAST.md` mục "Bộ ảnh nhân vật và thư viện bối cảnh".
Nền nghiên cứu: `docs/NHAN-VAT-DONG-NHAT.md`. Quyết định của anh (14/12): chỉ dùng model ảnh mới nhất của ChatGPT và
Nano Banana 3; bỏ hướng mã nguồn mở, LoRA, tự train model.

## 1. Mục tiêu

Một nhân vật trong thư viện (Video Studio › Characters) ra **cùng một người** ở mọi ảnh và mọi clip: đổi cảnh, góc máy,
trang phục, ánh sáng mà mặt không đổi. Làm theo đúng công thức của Higgsfield, nhưng nhân vật nằm trong AIOS:

```
Bộ ảnh nhân vật (nhiều góc, anh duyệt)  ──►  Ảnh khung đầu cho từng cảnh  ──►  máy chấm độ giống  ──►  anh duyệt
                                                                                                        │
                                       Video Flow: first_frame = ảnh đã duyệt, prompt chỉ tả chuyển động ◄┘
```

**Đo thành công** (trên bộ thử ở Giai đoạn 7): ≥ 90% ảnh khung đầu qua cổng chấm ngay lần đầu hoặc sau 1 lần sinh lại;
anh nhận ra đúng nhân vật ở 100% clip được giữ; không clip nào bị loại vì đổi mặt.

## 2. Model dùng và giới hạn thật của chúng trong AIOS

| Việc | Model | Chạy qua | Giới hạn đã kiểm trong mã |
|---|---|---|---|
| Ảnh cảnh, ảnh khung đầu/khung cuối | **Nano Banana 3** | Google Flow (`flow_generate`, vendor/flow-mcp) | 0 credit; **tối đa 3 ảnh tham chiếu** mỗi lần; 14 tỉ lệ khung; mặc định 2k; là model mặc định khi bỏ trống `model` (từ 08/12) |
| Bộ ảnh nhân vật, sửa ảnh cần chính xác, cảnh cần > 3 tham chiếu | **ChatGPT image_gen** (model mới nhất mà gói ChatGPT cấp) | Codex CLI (`apps/server/src/codex/image.ts`) | ảnh tham chiếu gửi bằng `-i`; 30 giây–3 phút/ảnh; có hạn mức theo ngày của gói (lỗi 409); **không chọn được tên model**, gói cấp gì dùng nấy |
| Chấm độ giống khuôn mặt | **ChatGPT** (đọc ảnh) | Codex CLI, trả JSON | cùng hạn mức gói ChatGPT |
| Video | giữ như hiện nay: Omni 1.2 Flash / Veo 3.1 Lite trên Flow | `flow_generate` | `first_frame`, `last_frame`, `reference_images` ≤ 3, `continue` (nối khung cuối) |

Giả định: yêu cầu "chỉ ChatGPT và Nano Banana 3" áp cho **ảnh**. Video vẫn chạy trên Flow như hiện nay. Nếu anh muốn đổi cả
model video thì nói để sửa Giai đoạn 5.

**Việc gấp:** Flow ghi "Nano Banana Pro Leaving Dec 22". Mã đang ghi cứng "Nano Banana Pro" ở 4 chỗ
(`studio/message.ts` ×2, `studio/viral.ts` ×2, cùng hàm chọn model ở `studio/flow-templates.ts`). Sau 22/12 các lời giao việc
đó sẽ hỏng. Giai đoạn 0 sửa việc này.

## 3. Các giai đoạn

Mỗi giai đoạn dùng được ngay khi xong, không phải chờ giai đoạn sau. Thời gian là ước lượng.

### Giai đoạn 0. Chuyển sang Nano Banana 3 (½ ngày, làm trước 22/12)

- Lời giao việc ảnh trong `studio/message.ts`, `studio/viral.ts`: bỏ `model "Nano Banana Pro"`, để trống `model`
  (flow-mcp tự chọn Nano Banana mới nhất, nên lần đổi tên sau không phải sửa mã).
- `studio/flow-templates.ts` dòng chọn model ảnh: mẫu Flow ghi model cũ thì quy về để trống.
- Lời dặn tỉ lệ: Nano Banana 3 có thêm 21:9, 3:2, 2:3, 4:5…; ảnh làm khung đầu video vẫn phải 16:9 hoặc 9:16.
- Kiểm: test của studio + chạy một lần `flow_generate` ảnh thật xem ra Nano Banana 3.

### Giai đoạn 1. Bộ ảnh nhân vật (Identity Pack) (3–4 ngày)

**Dữ liệu.** Bảng mới `cast_images` (migration mới trong `pg/migrations/`, khai báo cột ở `pg/compat/registry.ts`):

| Cột | Ý nghĩa |
|---|---|
| `id`, `cast_id` | khoá; xoá nhân vật thì xoá ảnh |
| `role` | `front` (ảnh chuẩn), `three_quarter`, `profile`, `full_body`, `smile`, `neutral`, `outfit` |
| `outfit` | tên bộ đồ khi `role = outfit` (vd "áo vest xanh") |
| `file` | `data/cast/<cast_id>/<id>.<ext>` |
| `source` | `upload`, `chatgpt`, `nano-banana-3` |
| `status` | `draft` → `approved` / `rejected` (chỉ ảnh `approved` được dùng làm tham chiếu) |
| `score`, `score_note` | điểm giống so với `front` (Giai đoạn 4) |
| `created_at` | |

- Ảnh hiện có của mỗi nhân vật chuyển thành ảnh `front`, `approved` (chuyển một lần trong migration). `imagePath` cũ vẫn
  trả ảnh `front` để mã cũ và bot cũ không gãy.
- Mỗi nhân vật cần đủ **4 ảnh bắt buộc** mới tính là "đủ bộ": `front`, `three_quarter`, `profile`, `full_body`.
  `smile`, `neutral`, `outfit` là tuỳ chọn.

**Sinh ảnh.**
- Nhân vật thật: anh tải ảnh thật vào từng ô vai (yêu cầu như Soul ID: đủ sáng, không kính râm, không filter, chụp gần đây).
- Nhân vật bịa: (1) ChatGPT vẽ `front` từ look (như nút "Vẽ chân dung" hiện nay); (2) anh duyệt; (3) bấm **Sinh đủ bộ**: mỗi
  vai một lần sinh riêng, luôn gửi kèm `front` (và `full_body` khi đã có), prompt chỉ đổi góc/khung, nền trơn sáng đều,
  cùng trang phục gốc; (4) máy chấm (Giai đoạn 4), ảnh lệch tự sinh lại tối đa 2 lần; (5) anh duyệt từng ảnh.
- **Chọn model bằng thử thật, không đoán:** lần đầu chạy, sinh bộ 4 ảnh cho 2 nhân vật bằng **cả ChatGPT và Nano Banana 3**,
  so điểm chấm + mắt anh, chọn model mặc định cho bước này (lưu ở `settings`). Đổi được sau.

**Giao diện** (tab Characters, `apps/web/src/features/studio/cast/`): trong hộp sửa nhân vật thêm lưới ô theo vai; mỗi ô
có kéo thả ảnh, Sinh lại, Duyệt/Loại, điểm giống. Nhân vật chưa đủ bộ hiện nhãn "Thiếu ảnh". Song ngữ qua `i18n`.

**Bot (MCP "aios").** `cast_list` trả thêm `pack: [{role, outfit, path, status, score}]` và cờ `complete`.
`cast_save` nhận thêm `images: [{role, path}]`. Thêm `cast_refs` (xem Giai đoạn 2).

### Giai đoạn 2. Chọn ảnh tham chiếu theo từng shot (2 ngày)

Flow chỉ nhận 3 ảnh tham chiếu, nên phải chọn đúng 3 ảnh có ích nhất. Viết hàm thuần `pickRefs(shot, nhânVật[], bốiCảnh?)`
trong `packages/shared` (có test):

| Cảnh | Ảnh gửi (tối đa 3) |
|---|---|
| 1 người, cận mặt / chính diện | `front`, `three_quarter`, bối cảnh |
| 1 người, góc nghiêng | `profile`, `front`, bối cảnh |
| 1 người, toàn thân / đi lại | `full_body`, `front`, bối cảnh |
| 1 người, mặc bộ đồ đã lưu | `front`, ảnh `outfit` đó, bối cảnh |
| 2 người | `front` người A, `front` người B, bối cảnh |
| 3 người trở lên | chuyển sang ChatGPT (nhận nhiều ảnh hơn): `front` từng người + bối cảnh |

- Kiểu cảnh lấy từ trường có sẵn của shot (khung hình, hành động); không rõ thì coi là trung cảnh.
- Áp vào: `storyboard/prompt.ts` (thay `sheetReferenceImages`), lời giao việc ảnh ở `studio/message.ts` và `studio/viral.ts`,
  và tool mới `cast_refs {characters, shot}` cho bot tự gọi.
- Luật prompt (đã có ở skill KOL, đưa thành luật chung): **không tả lại khuôn mặt**; chỉ tả nơi, hành động, trang phục, ánh
  sáng; ghi "người trong reference image k". Cột `look` chỉ dùng khi nhân vật chưa có ảnh.

### Giai đoạn 3. Thư viện bối cảnh (2 ngày)

- Bảng `studio_locations`: tên, mô tả (tiếng Anh), ánh sáng, bảng màu, ảnh cảnh rộng **không người**, tỉ lệ, ghi chú.
- Sinh bằng Nano Banana 3: cảnh rộng thấy rõ nguồn sáng và 3–4 chi tiết dễ kiểm; anh duyệt. Mỗi tỉ lệ (9:16, 16:9) một ảnh.
- Tab **Bối cảnh** cạnh tab Characters; bot có `location_list`, `location_save`.
- Storyboard: `doc.locations[]` thêm `locationId` trỏ vào thư viện; mọi clip cùng nơi gửi cùng ảnh bối cảnh.
- Prompt mỗi cảnh: giữ nguyên câu ánh sáng + bảng màu của bối cảnh, chỉ đổi góc máy và hành động.

### Giai đoạn 4. Cổng chấm độ giống (2–3 ngày)

- Hàm `judgeFace(chuẩn[], ứngViên)` chạy Codex (ChatGPT đọc ảnh): gửi `front` + 1 ảnh góc gần nhất trong bộ + ảnh cần chấm;
  yêu cầu trả JSON `{score: 0-10, same_person: bool, issues: [...]}` (vd "mũi to hơn", "tóc khác"). Dùng chung runner
  `codex/image.ts`.
- Ảnh: dưới ngưỡng thì tự sinh lại tối đa 2 lần, gửi kèm `issues` vào prompt lần sau; vẫn trượt thì đưa anh xem kèm điểm.
- Clip: ffmpeg trích 3 khung (đầu, giữa, cuối), chấm từng khung; ghi điểm thấp nhất vào job. Clip không tự làm lại (tốn credit
  Flow), chỉ gắn cờ để anh quyết.
- **Ngưỡng không đặt bằng đoán:** chấm 30 ảnh anh đã duyệt và 30 ảnh anh loại, chọn ngưỡng tách hai nhóm tốt nhất. Lưu ở
  `settings`.
- Rủi ro: ChatGPT chấm có thể dao động. Nếu sau 60 mẫu thấy lệch nhiều, phương án dự phòng là thêm bộ chấm ArcFace chạy
  local (không phải model tạo ảnh, nhưng là thêm một thứ cài đặt) — cần anh đồng ý mới làm.

### Giai đoạn 5. Luật làm video (1–2 ngày, chủ yếu sửa lời giao việc)

- Mọi clip: `first_frame` = ảnh khung đầu đã duyệt; `reference_images` = kết quả `pickRefs`; prompt chỉ tả chuyển động,
  camera, lời thoại (`VOICE:` như hiện nay). Không làm clip từ chữ trơn khi cảnh có nhân vật.
- Cảnh dài: dùng `continue` (khung cuối clip trước làm khung đầu clip sau). **Sau 2 lần nối liên tiếp** thì sinh lại khung đầu
  từ bộ ảnh nhân vật, để mặt không trôi dần.
- Cảnh cần dừng đúng tư thế: sinh thêm khung cuối bằng Nano Banana 3, dùng `first_frame` + `last_frame`.
- Chuyển động nhỏ trước (đứng, quay đầu, cười); động tác mạnh dễ làm méo mặt.
- Sửa ở: `studio/message.ts`, `studio/viral.ts`, `storyboard/prompt.ts` (`buildClipPrompt`), phần howTo của `cast_list`.

### Giai đoạn 6. Ghi nguồn gốc (1 ngày)

Mỗi ảnh khung đầu và mỗi clip lưu: ảnh tham chiếu nào (id trong `cast_images`, `studio_locations`), model, prompt, điểm chấm.
Hiện trong chi tiết job. Làm lại một cảnh thì nút "Làm lại với đúng bộ cũ" dùng lại đúng các ảnh đó.

### Giai đoạn 7. Thử thật và tinh chỉnh (2 ngày)

- Bộ thử: 2 nhân vật đang có (vd Ngọc Anh, Bố Hùng trong series "Bố ơi") × 10 cảnh, đủ các loại ở bảng Giai đoạn 2, 2 bối cảnh.
- Ghi: tỉ lệ qua cổng chấm, số lần sinh lại, điểm từng clip, ý kiến anh. So với cách làm hiện nay (1 ảnh) trên cùng 10 cảnh.
- Sửa prompt và ngưỡng theo kết quả; ghi kết luận vào `docs/NHAN-VAT-DONG-NHAT.md`.

Tổng: khoảng **14–17 ngày làm việc**. Thứ tự đề xuất: 0 → 1 → 2 → 4 → 3 → 5 → 6 → 7 (cổng chấm cần trước bối cảnh vì
Giai đoạn 1 đã dùng nó).

## 4. Không làm trong kế hoạch này

- LoRA, PuLID, InfiniteYou, model mở, tự train model (anh đã bỏ).
- Higgsfield, TopView, HeyGen, Seedream, FLUX làm đường tạo ảnh. Kết nối Higgsfield/TopView vẫn còn ở Kết nối nhưng không
  nằm trong quy trình này.
- Lip-sync và chép chuyển động (Kling qua fal giữ nguyên như hiện có, không mở rộng).
- Gộp app KOL Studio riêng (skill `kol-boi-canh`, cổng 4380) vào Cast. Có thể làm sau khi Giai đoạn 1 ổn.

## 5. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Flow đổi giao diện/tên model (flow-mcp bấm nút thật) | để trống `model`; theo dõi log flow-mcp; Giai đoạn 0 bỏ tên cứng |
| Hạn mức ngày của gói ChatGPT (409) | ảnh cảnh dùng Nano Banana 3 (0 credit); ChatGPT chỉ cho bộ ảnh nhân vật, cảnh > 3 người và chấm điểm; báo thẳng khi hết hạn mức, không tự đổi model |
| Chỉ 3 ảnh tham chiếu trên Flow | `pickRefs` chọn kỹ; cảnh đông người chuyển sang ChatGPT |
| ChatGPT chấm điểm không ổn định | đặt ngưỡng từ dữ liệu thật; dự phòng ArcFace (cần anh đồng ý) |
| Nhân vật dựng từ người thật | chỉ dùng ảnh có sự đồng ý; giữ luật công bố AI như skill KOL |

## 6. Cần anh chốt

1. Duyệt thứ tự và phạm vi các giai đoạn trên.
2. Video giữ Flow (Omni 1.2 Flash / Veo 3.1 Lite) như giả định ở mục 2?
3. Chấm khuôn mặt bằng ChatGPT trước, ArcFace chỉ khi cần: đồng ý?
4. Làm Giai đoạn 0 ngay (hạn 22/12)?

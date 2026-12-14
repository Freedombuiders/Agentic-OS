# Giữ nhân vật đồng nhất qua ảnh và video AI: Higgsfield làm thế nào, mã nguồn mở có gì, AIOS nên làm gì

Ngày: 14/12/2026. Loại: tài liệu nghiên cứu (chưa đổi mã). Nguồn ở cuối tài liệu.
Phần lớn tài liệu về Higgsfield là blog của chính họ. Các con số giới hạn model (số ảnh tham chiếu…) mỗi nguồn nói một
khác, nên phải kiểm lại ở tài liệu chính chủ trước khi viết mã theo.

## 1. Kết luận ngắn

- **Không cần tự build model như Soul 2.0.** Soul 2.0 là model ảnh riêng của Higgsfield, nhưng độ đồng nhất của họ không
  đến từ model video. Nó đến từ một **quy trình**: khoá danh tính ở khâu ảnh → duyệt ảnh → mọi clip đều đi từ ảnh đã duyệt
  (khung đầu + ảnh tham chiếu). Quy trình này làm được bằng các model ảnh nhận nhiều ảnh tham chiếu (Nano Banana Pro,
  Seedream, FLUX.2, GPT image), loại mà AIOS đã dùng.
- Tự train chỉ đáng làm ở **một** chỗ: LoRA danh tính cho KOL thật cần ra hàng trăm ảnh/tháng giống từng nét. Đó là
  fine-tune nhỏ (10–20 ảnh, vài phút đến vài chục phút trên dịch vụ thuê GPU), không phải model mới.
- Thứ AIOS còn thiếu không phải model mà là ba việc: **bộ ảnh danh tính nhiều góc** cho mỗi nhân vật (hiện chỉ có 1 ảnh),
  **bối cảnh lưu thành tham chiếu**, và **bước chấm độ giống khuôn mặt tự động** trước khi tiêu credit làm video.

## 2. Higgsfield làm thế nào

### 2.1. Tạo avatar: Soul ID

| Mục | Cách họ làm |
|---|---|
| Đầu vào | 20–80 ảnh **một người**: nhiều góc, nhiều biểu cảm, đủ sáng, chụp gần đây, có ít nhất 1 ảnh toàn thân; không kính râm/mũ/bóng đậm |
| Train | vài phút, 25–30 credit (~1,2–1,5 USD) |
| Kết quả | một "Character" chọn được khi sinh ảnh ở Soul 2.0 / Soul / Soul Cinema (gắn với model đã chọn lúc train), không xuất file được |
| Nhân vật bịa | sinh trước một bộ chân dung đồng nhất rồi train trên bộ đó; hoặc tạo **Element** từ 1 ảnh, không train |

Higgsfield không công bố kiến trúc. Các dấu hiệu (cần 20+ ảnh, train vài phút, gắn với từng model, không export) cho thấy
đây là fine-tune danh tính kiểu LoRA trên model ảnh của họ, chạy trên máy chủ của họ.

### 2.2. Đưa avatar sang video (Veo, Seedance, Wan, Kling)

1. **Duyệt mặt ở khâu ảnh.** Sinh 4 ảnh 2K có chọn Character: cận mặt chính diện (ảnh chuẩn cho mọi shot sau), góc nghiêng,
   toàn thân, trung cảnh mặc đồ mới. Cùng ánh sáng, cùng tỉ lệ khung với video. Lý do họ nêu: 1 ảnh ≈ 0,125 credit,
   5 giây video Seedance 1080p ≈ 80 credit.
2. **Video luôn đi từ ảnh đã duyệt.** Đưa ảnh vào làm khung đầu/tham chiếu, tag `@Character`. Prompt chỉ tả chuyển động
   và camera, **không tả lại khuôn mặt**. Bắt đầu với chuyển động nhỏ. Clip sau dùng lại đúng tham chiếu đó; nối clip bằng
   Extend/"Sequel" để giữ tham chiếu.
3. **Element là lớp bọc của Higgsfield trên tính năng tham chiếu sẵn có của từng model:**
   - Seedance 2.x: nhiều tham chiếu cùng lúc (khoảng 9 ảnh + 3 video + 3 audio).
   - Veo 3.1 "Ingredients to Video": tối đa 3 ảnh tham chiếu (nhân vật, đồ vật, bối cảnh).
   - Wan 2.6 Reference-to-Video: tham chiếu bằng video (`@Video1..3`), làm được cảnh nhiều nhân vật. Wan Animate chép chuyển
     động từ video lên ảnh nhân vật; Wan Replace thay nhân vật vào clip có sẵn.
   - Cinema Studio 4.0 (của Higgsfield): tối đa 50 tham chiếu mỗi lần sinh.
4. **Bối cảnh cũng là Element.** Sinh một cảnh rộng không người, thấy rõ nguồn sáng và 3–4 chi tiết dễ kiểm, lưu thành
   Location. Mọi prompt tag `@Character @Location`, chỉ đổi góc máy và hành động, giữ nguyên ánh sáng, bảng màu, thiết lập
   camera. Cần khớp tuyệt đối mọi góc thì dựng bối cảnh 3D trước (3D Jutsu).
5. **Công cụ phụ:** Popcorn (storyboard 1–8 khung, tối đa 4 tham chiếu, các khung đồng nhất trong một lần sinh);
   Genjutsu/Face Swap (thay mặt/người/đồ trong clip 4–30 giây, giữ chuyển động và camera).

Họ tự nhận kết quả là "rõ là cùng một người", không giống từng pixel. Góc lạ và đổi phong cách mạnh vẫn lệch nhẹ.
Nhiều nhân vật trong một cảnh thì mỗi người một Element, không dùng chung một Soul ID.

## 3. Mã nguồn mở và model có thể dùng

Có bốn cách khoá danh tính, từ nhẹ đến nặng:

### 3.1. Model ảnh đóng nhận nhiều ảnh tham chiếu (không train, dùng ngay)

| Model | Tham chiếu (theo nguồn, cần kiểm lại) | Ghi chú |
|---|---|---|
| Nano Banana Pro (Gemini 3 Pro Image) | tới 14 ảnh, tới 5 người | thắng bài thử nhiều tham chiếu duy nhất tìm được; AIOS dùng qua Google Flow, 0 credit |
| Seedream 4.5 (ByteDance) | ~10 ảnh (tổng vào + ra ≤ 15) | rẻ khi ra nhiều ảnh |
| FLUX.2 (Black Forest Labs) | ~10 ảnh | có bản mở trọng số (dev/klein) để train LoRA |
| GPT image (Codex image_gen) | ảnh gửi kèm | AIOS đang dùng cho Cast và KOL |

Đây chính là lớp Higgsfield gọi là "Element từ 1 ảnh". Đủ tốt cho đa số video ngắn nếu tham chiếu tốt.

### 3.2. Adapter danh tính không cần train (mở, chạy trên GPU riêng/ComfyUI)

- **PuLID / PuLID-FLUX** (github.com/ToTheBeginning/PuLID): đưa đặc trưng khuôn mặt vào FLUX mà ít làm hỏng hành vi model
  gốc; chạy được GPU 16 GB. Bản 0.9.1 tăng độ giống khoảng 5 điểm phần trăm.
- **InfiniteYou** (github.com/bytedance/InfiniteYou, Apache 2.0, ICCV 2025): giữ danh tính trên FLUX, linh hoạt về bố cục.
- **DreamO** (github.com/bytedance/DreamO, SIGGRAPH Asia 2025): một model cho nhiều việc tuỳ biến (mặt, đồ vật, phong cách);
  giống mặt hơn PuLID nhưng ảnh hưởng model gốc nhiều hơn.
- **UMO** (ByteDance, trên UNO/OmniGen2): chuyên nhiều người trong một ảnh mà không lẫn mặt.
- **InstantID, IP-Adapter-FaceID**: thế hệ trước; InstantID bám mốc khuôn mặt nên ít đa dạng góc và biểu cảm.
- **Qwen-Image-Edit-2509/2511**: sửa ảnh nhiều ảnh vào (tới 3), có sẵn mẫu ComfyUI; dùng để đổi cảnh/trang phục mà giữ mặt.

### 3.3. LoRA danh tính (train, gần cách Soul ID nhất)

- **ostris/ai-toolkit**: train LoRA cho FLUX, Qwen-Image, Z-Image… có giao diện. Gợi ý 12–18 ảnh tuyển kỹ; ít mà sạch tốt
  hơn nhiều mà lẫn. Mỗi ảnh một file caption cùng tên; dùng từ kích hoạt hiếm (không dùng tên thật phổ biến).
  Có bản chạy thuê trên Replicate/fal nếu không muốn có GPU.
- **kohya-ss/musubi-tuner, tdrussell/diffusion-pipe**: train LoRA cho model **video** mở (Wan 2.1/2.2, HunyuanVideo, LTX).
  Wan 2.2 phải train hai LoRA (high-noise và low-noise), rank 16 thường đủ cho nhân vật. Lưu ý: chỉ train bằng ảnh tĩnh làm
  nhân vật ít cử động, nên trộn vài clip.

Cách này chỉ áp dụng được cho model mở (FLUX, Qwen, Wan). Veo, Seedance, Kling không nhận LoRA của mình, nên với chúng vẫn
phải đi qua bước 3.1/3.3 để ra ảnh chuẩn rồi đưa ảnh vào.

### 3.4. Chấm độ giống khuôn mặt (bước Higgsfield làm bằng mắt người, mình nên làm bằng máy)

- **InsightFace (ArcFace)**: lấy vector khuôn mặt, so cosine giữa ảnh mới và bộ ảnh chuẩn. Trọng số ArcFace của InsightFace
  hạn chế dùng thương mại; **AuraFace** (fal, trên Hugging Face) là bản mở cho thương mại.
- Dùng cho cả ảnh lẫn video: trích vài khung (đầu, giữa, cuối clip), chấm từng khung. Nguồn nhắc: phải kiểm **giữa clip**,
  không chỉ ảnh thu nhỏ.

Không tìm thấy repo nào làm trọn quy trình (bộ ảnh nhiều góc → sinh cảnh → chấm ArcFace → video). Đây là phần AIOS tự ghép.

## 4. So với AIOS hiện tại

| Đã có | Ở đâu |
|---|---|
| Thư viện nhân vật: **1 ảnh** tham chiếu + look + giọng | `apps/server/src/cast/`, `docs/CAST.md` |
| Nhân vật KOL thật: ảnh mặt + ngoại hình + quy tắc hình ảnh, tạo ảnh bối cảnh bằng Codex image_gen | skill `kol-boi-canh` |
| Storyboard gửi ảnh nhân vật (tối đa 2) làm "reference image k", dặn "keep the face exactly" | `apps/server/src/storyboard/prompt.ts` |
| Ảnh Nano Banana Pro (0 credit) → duyệt → video Flow với `first_frame` = ảnh đã duyệt | `apps/server/src/studio/message.ts`, `viral.ts` |
| Kling Motion Control qua fal | `apps/server/src/studio/flow-templates.ts` |

Tức là AIOS đã đi đúng hướng ở bước 2 của Higgsfield (video từ ảnh đã duyệt). Chỗ thiếu:

1. Mỗi nhân vật chỉ có 1 ảnh, nên model không biết mặt nghiêng, toàn thân, cách cười.
2. Bối cảnh không được lưu thành tham chiếu, mỗi cảnh tự bịa lại phòng.
3. Duyệt mặt hoàn toàn bằng mắt anh; không có điểm số để tự loại ảnh lệch trước khi làm video.
4. Không ghi lại "ảnh chuẩn" nào đã dùng cho clip nào, nên khó làm lại cảnh cho khớp.

## 5. Đề xuất áp dụng (theo thứ tự, mỗi bước dùng được ngay)

**Bước 1. Bộ ảnh danh tính (Identity Pack) cho mỗi nhân vật trong Cast.** Thay 1 ảnh bằng 4–8 ảnh có vai trò:
`front` (ảnh chuẩn), `three_quarter`, `profile`, `full_body`, `smile`, `neutral`, tuỳ chọn thêm ảnh theo trang phục.
- Nhân vật thật: anh tải ảnh thật lên (giống yêu cầu của Soul ID: đủ sáng, nhiều góc, không kính râm).
- Nhân vật bịa: sinh ảnh `front`, anh duyệt, rồi sinh các góc còn lại **từ ảnh front** bằng Nano Banana Pro (một lần,
  dạng tờ "character sheet"), anh duyệt lần nữa.
- Mã: thêm bảng ảnh của nhân vật (migration mới + khai báo ở `pg/compat/registry.ts`), `cast_list` trả cả bộ ảnh kèm vai trò.

**Bước 2. Chọn tham chiếu theo shot.** Thay "ảnh của nhân vật" bằng hàm chọn ảnh hợp shot: cận mặt → `front`+`three_quarter`;
toàn thân → `full_body`+`front`; góc nghiêng → `profile`+`front`. Luôn kèm `front`. Áp vào `sheetReferenceImages` của
storyboard và lời giao việc ảnh trong `studio/message.ts`. Prompt chỉ tả cảnh, không tả lại mặt (giữ như skill KOL đang làm).

**Bước 3. Bối cảnh là tham chiếu.** Thêm "Location" vào thư viện: ảnh cảnh rộng không người + mô tả ánh sáng/bảng màu.
Storyboard dùng chung một Location cho mọi clip cùng nơi và gửi ảnh đó kèm ảnh nhân vật.

**Bước 4. Cổng chấm khuôn mặt.** Một script Python nhỏ (InsightFace hoặc AuraFace, chạy trong `~/.venvs/media` sẵn có) nhận
bộ ảnh chuẩn + ảnh/clip mới, trả điểm cosine. Ảnh dưới ngưỡng thì tự sinh lại (tối đa 2 lần) trước khi đưa anh duyệt; clip
thì chấm khung đầu/giữa/cuối và ghi điểm vào job. Ngưỡng lấy từ thử thật trên nhân vật hiện có, không đoán.

**Bước 5. Ghi nguồn gốc.** Mỗi clip lưu: ảnh chuẩn nào, Location nào, model nào, điểm giống bao nhiêu. Làm lại cảnh thì dùng
đúng bộ đó.

**Bước 6 (chỉ khi cần). LoRA cho KOL thật.** Nếu sau bước 1–4 KOL "Tony Hoang" vẫn lệch ở ảnh tĩnh số lượng lớn, train
LoRA FLUX.2/Qwen bằng ai-toolkit trên dịch vụ thuê (15–20 ảnh từ Identity Pack) và thêm một đường tạo ảnh qua fal. Việc này
tốn tiền thuê GPU nên hỏi anh trước. Không cần cho nhân vật bịa dùng một lần.

**Bước 7. Ba nhánh theo kiểu video** (thêm sau khi đối chiếu báo cáo Antigravity, mục 6):
- *Cảnh dài hơn một clip:* nối bằng Extend của model; nếu model không có thì lấy **khung cuối clip trước** làm khung đầu
  clip sau, và chấm lại khuôn mặt ở khung đó (mặt trôi dần qua từng lần nối, nên sau 2–3 lần thì quay về ảnh chuẩn).
  Cảnh cần kết thúc đúng tư thế thì sinh thêm khung cuối bằng ảnh và dùng chế độ khung đầu → khung cuối.
- *Nói kịch bản dài (UGC, review):* không sinh video nói từ đầu; lấy ảnh/clip đã duyệt rồi lip-sync theo giọng
  (TopView avatar, HeyGen, hoặc Speak của Higgsfield), vì chỉ khẩu hình đổi nên mặt gần như không trôi.
- *Động tác khó (đi, nhảy, cầm sản phẩm):* quay một clip người thật rồi chép chuyển động sang nhân vật (Kling Motion
  Control qua fal đã có; Wan Animate; hoặc Genjutsu của Higgsfield).

Việc **không** nên làm: tự train một model ảnh nền như Soul 2.0. Tốn hàng trăm nghìn USD dữ liệu và GPU, trong khi Nano Banana
Pro/Seedream/FLUX.2 đã đủ tốt và AIOS đang dùng Nano Banana Pro miễn phí qua Flow.

## 6. Đối chiếu báo cáo của Antigravity (14/12/2026)

Hai báo cáo **khớp nhau ở phần lõi**: danh tính khoá ở khâu ảnh, video luôn đi từ ảnh đã duyệt ("hero frame first"),
prompt video chỉ tả chuyển động và camera, mỗi model dùng cơ chế tham chiếu riêng của nó, Veo/Seedance/Wan/Kling không
chạy được Soul ID trực tiếp.

| Ý trong báo cáo Antigravity | Đánh giá |
|---|---|
| Soul ID là "Identity Adapter (LoRA / Digital Twin)" | Suy luận hợp lý nhưng Higgsfield không công bố kiến trúc; đừng coi là sự thật |
| Higgsfield **tự map** Soul ID sang cơ chế tham chiếu của Veo, Seedance, Wan, Kling | Nói quá. Nguồn chính chủ chỉ nói Soul ID tự hiện thành Element trong Seedance và Cinema Studio; với model khác thì "bắt đầu từ ảnh Soul đã duyệt" |
| Kling "dựng hình khối 3D tạm thời của mặt" | Không có nguồn; bỏ qua |
| AI Influencer Studio tạo nhân vật bằng thanh trượt | Chưa kiểm chứng (blog Higgsfield có trang "how to create AI influencer") |
| Speak 2.0 / Lipsync Studio | Chưa kiểm chứng chi tiết; ý tưởng nhánh lip-sync thì đúng và đáng làm (Bước 7) |
| Recast/Genjutsu "chạy trên Wan/Seedance" | Genjutsu có thật (clip 4–30 giây, tới 30 ảnh tham chiếu); model chạy bên dưới thì chưa kiểm chứng |
| Nối cảnh bằng khung cuối → khung đầu, khung đầu + khung cuối | Kỹ thuật đúng và phổ biến; đã thêm vào Bước 7 |
| Áp dụng: tạo Soul ID trên Higgsfield cho nhân vật chủ lực, mọi video qua Higgsfield | **Không làm làm mặc định**, lý do bên dưới |

Vì sao không lấy Higgsfield làm nơi giữ nhân vật:
- Soul ID **không xuất ra được**. Đặt danh tính ở đó là khoá nhân vật vào một dịch vụ trả phí, trái với quyết định đã có
  ("nhân vật tạo và lưu trong Founder OS", `docs/CAST.md`).
- Mọi ảnh và video đều tốn credit Higgsfield, trong khi ảnh Nano Banana Pro qua Flow đang 0 credit.
- AIOS đã có kết nối Higgsfield và TopView (`connections/catalog.ts`), nên vẫn dùng được chúng như **động cơ** khi cần:
  Soul ID cho KOL thật nếu Identity Pack chưa đủ giống (thay cho Bước 6), Speak/TopView cho nhánh lip-sync, Genjutsu cho
  chép chuyển động. Nguồn ảnh chuẩn vẫn nằm ở Cast của AIOS và được gửi sang.

## Nguồn

Higgsfield:
- https://higgsfield.ai/blog/keep-ai-character-consistent
- https://higgsfield.ai/creator-hub/help-center/ai-models/how-do-i-create-and-use-a-soul-id-character
- https://higgsfield.ai/blog/consistent-characters-locations
- https://higgsfield.ai/storyboard-generator
- https://www.hundredandeleven.com/consistent-ai-character-higgsfield-videos/ (bên thứ ba thử thật)

Model video:
- https://developers.googleblog.com/en/introducing-veo-3-1-and-new-creative-capabilities-in-the-gemini-api/
- https://blog.google/innovation-and-ai/technology/ai/veo-3-1-ingredients-to-video/
- https://arxiv.org/pdf/2604.14148 (Seedance 2.0)
- https://www.alibabacloud.com/help/en/model-studio/wan2-6-reference-student-video
- https://fal.ai/models/wan/v2.6/reference-to-video

Model ảnh nhiều tham chiếu:
- https://medium.com/@302.AI/flux-2-vs-nano-banana-pro-with-5-comparison-is-it-still-competitive-633886a9f9b0
- https://chatimg.ai/en/blog/flux-2-vs-gpt-image-2-vs-seedream-vs-nano-banana
- https://huggingface.co/Qwen/Qwen-Image-Edit-2509
- https://docs.comfy.org/tutorials/image/qwen/qwen-image-edit-2511.md

Mã nguồn mở:
- https://github.com/ToTheBeginning/PuLID (paper: https://arxiv.org/html/2404.16022v2)
- https://github.com/bytedance/InfiniteYou
- https://github.com/bytedance/DreamO
- https://huggingface.co/papers/2509.06818 (UMO)
- https://github.com/ostris/ai-toolkit (gợi ý số ảnh: https://replicate.com/ostris/flux-dev-lora-trainer/readme)
- https://github.com/kohya-ss/musubi-tuner (thảo luận Wan 2.2: https://github.com/kohya-ss/musubi-tuner/discussions/455)
- https://blog.runpod.io/complete-guide-to-training-video-loras (diffusion-pipe)
- https://huggingface.co/blog/isidentical/auraface
- https://arxiv.org/pdf/2403.11641v2 (Arc2Face, về ArcFace làm tín hiệu danh tính)

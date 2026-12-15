# Bảng chọn Provider (Đa-engine cho AIOS)

| Nhiệm vụ | Provider ưu tiên | Chi phí | Lệnh / công cụ |
|---|---|---|---|
| **Ảnh nhân vật mới, giữ mặt 95%+ từ ảnh thật** | **ChatGPT Codex Image** (`gpt-6.1-sol` / `image_gen`) | Gói ChatGPT | `scripts/gen_image_codex.sh --image <ref.png> --aspect 9:16 --prompt "..." --out out.png` |
| **Ảnh 3D minh hoạ, B-roll, biến thể bối cảnh nhanh** | **Google Flow — Nano Banana 3** | **0 credit** | `node scripts/gen_flow.mjs image --project <p> --aspect 9:16 --prompt "..." --out out.png` |
| **Ảnh minh hoạ có kèm tối đa 3 ảnh tham chiếu (0 credit)** | **Google Flow — Nano Banana 3** | **0 credit** | `node scripts/gen_flow.mjs image --project <p> --ref a.png --ref b.png --prompt "..." --out out.png` |
| **Video người nói (talking presenter) + B-roll chuyển động 3–15s** | **Google Flow — `Omni 1.2 Flash`** | Credit gói Flow | `node scripts/gen_flow.mjs video --project <p> --model "Omni 1.2 Flash" --duration 8 --resolution 720p --first-frame start.png --prompt "..." --out clip.mp4` |
| **Nối dài clip thêm 5s liền mạch** | **Google Flow — `extend`** | Credit gói Flow | `node scripts/gen_flow.mjs extend --project <p> --video clip.mp4 --duration 5 --prompt "..." --out ext.mp4` |
| **Video điện ảnh / Seedance / Wan / Soul ID** | **Higgsfield AI (OAuth MCP)** | Gói Higgsfield | Công cụ `higgsfield__*` qua MCP `"aios"` (kết nối ở `/connections`) |
| **Avatar UGC / Video từ link sản phẩm** | **TopView AI (OAuth MCP)** | Gói TopView | Công cụ `topview__*` qua MCP `"aios"` (kết nối ở `/connections`) |
| **Ghép split-screen, nối block, phụ đề sạch** | **Local FFmpeg + Python** | **0 đồng** | `scripts/compose_split_presenter.sh`, `scripts/assemble_blocks.sh`, `scripts/burn_captions.sh` |

## Ghi chú kỹ thuật
- **Flow Nano Banana 3**: để trống `--model` khi gọi `gen_flow.mjs image` thì Flow tự dùng model Nano Banana mới nhất (Nano Banana 3) với **0 credit**, nhận tối đa **3** `--ref`.
- **Codex Image**: nhận nhiều `--image` (không giới hạn 3), đặc biệt giữ đường nét khuôn mặt người Việt rất chuẩn (đã chứng minh trên bộ ảnh v2 của chị Thiều Vân Anh).
- **Kết hợp tốt nhất**: dùng **Codex Image** tạo ảnh nhân vật chuẩn (`first_frame`) + **Flow Nano Banana 3** tạo ảnh 3D minh hoạ (0 credit) + **Flow Video (`Omni 1.2 Flash`)** biến cả hai thành video sống động + **FFmpeg local** ghép layout chuyên nghiệp & phụ đề tiếng Việt sạch.

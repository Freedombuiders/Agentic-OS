---
name: video-yup-ai
description: Dựng trọn video dọc 9:16 có nhân vật Bé Yup AI (robot nữ hoạt hình 3D, giọng VieNeu "Trúc Ly") từ một kịch bản - cảnh Yup tạo trên Google Flow, các cảnh minh họa 3D Blender hoặc ảnh chụp màn hình, có thể thêm sếp Thắng AI Maker làm nhân vật phụ, khớp miệng, chữ chạy từng từ, chữ lớn, tiếng động, nhạc vui, xuất MP4. Dùng khi người dùng gửi kịch bản và nói "làm video Yup", "video Bé Yup AI", "làm như video Yup trước", "làm dạng phim hoạt hình có Yup", hoặc gõ /video-yup-ai. Không dùng khi chỉ cần viết kịch bản chữ.
---

# Video Bé Yup AI

## Trạng thái cài trên macOS
- Mã dựng macOS chuyển từ bộ `Bo-video-Yup-3D` đã giải nén ngày 04/12/2026. Giữ tệp `scripts/thang_tts.py` chị gửi ngày 05/12/2026. Mẫu có sẵn: `vi-du/yup-chuan/`. Ảnh nhân vật và tài liệu tặng mẫu `huong-dan-PROJECT.md` nằm trong `references/`.
- Trước khi sản xuất, kiểm tra Blender, `faster-whisper` với mô hình có sẵn, và FFmpeg có bộ lọc `rubberband`, `ass`, `drawtext`. Kiểm tra đúng mẫu dựng và hiệu ứng cần dùng; hai kiểu Ảnh màn hình và Phim hoạt hình không có mẫu đi kèm bản này. Chỉ báo thành phẩm sau khi chạy đủ QC; không tự thay cảnh thiếu bằng ảnh chờ rồi báo hoàn tất.
- Có thể thử riêng `prompt` và `tts` cho Bé Yup bằng preset Trúc Ly, không cần Blender. Không tạo clip tính phí, tải thêm phần mềm/mô hình hoặc đăng video chỉ vì skill được gọi.

Đầu vào: kịch bản (hoặc chủ đề để viết). Đầu ra: MP4 1080x1920, 40–80 giây.
Trả lời bằng tiếng Việt, ngắn. Người dùng ngại chờ: việc nặng chạy nền, có gì xem được thì gửi sớm.

## Nhân vật
- **Bé Yup AI**: robot nữ nhỏ, tóc trắng búi 2 bên có nơ, mắt xanh to, tai nghe có micro, váy navy, nơ cổ, tay robot trắng. Nhân vật trên Flow tên **Bé Yup AI**.
- Giọng Yup **luôn là preset VieNeu "Trúc Ly"** (`"preset": "Trúc Ly"` trong `video.json`).
- **Sếp Thắng AI Maker** (tùy chọn): nhân vật Flow **Thắng AI Maker**, trong cảnh hoạt hình vẽ cùng kiểu 3D. Khi có sự đồng ý của anh Thắng, đặt `"preset": ""` ở cảnh sếp nói và đặt `giong` hoặc `YUP_VOICE_REF` thành đường dẫn đến file mẫu đã được phép dùng. Không có file giọng thì hỏi người dùng chọn giọng nam khác.

## 3 kiểu video (hỏi hoặc suy từ lời người dùng)
| Kiểu | Khi nào | Bố cục | Mẫu |
|---|---|---|---|
| **Yup chuẩn** | Mẹo/hướng dẫn ngắn | 3–4 cảnh Yup (mở, giữa, CTA), còn lại 3D nền đen | `vi-du/yup-chuan/` |
| **Ảnh màn hình** | Hướng dẫn thao tác trên Claude/app | Cảnh Yup có cảm xúc + cảnh ảnh chụp màn hình thật có khung, vòng sáng, tick | Chưa có mẫu |
| **Phim hoạt hình** | Kịch bản có tình huống, có sếp | Cảnh có nhân vật đều có Yup (60–70% thời lượng), sếp Thắng xuất hiện khi kịch bản có; chỉ các ý thuần thông tin mới là 3D | Chưa có mẫu |

Nếu người dùng nói "làm như phim hoạt hình", "thêm Yup vào nhiều" thì dùng kiểu phim hoạt hình.

## Lệnh
```bash
export PYTHONUTF8=1 PYTHONIOENCODING=utf-8
SK="$HOME/.claude/skills/video-yup-ai"
PROJECT="$HOME/VideoEdits/<ten-du-an>"
export YUP_TTS_PYTHON="$HOME/.local/vieneu/.venv/bin/python"
"$YUP_TTS_PYTHON" "$SK/scripts/v.py" "$PROJECT" prompt
"$YUP_TTS_PYTHON" "$SK/scripts/v.py" "$PROJECT" tts
"$YUP_VIDEO_PYTHON" "$SK/scripts/v.py" "$PROJECT" chon
"$YUP_BLENDER" -b --factory-startup -P "$SK/scripts/lib3d.py" -- "$PROJECT" 05 shots
```
Đặt `YUP_VIDEO_PYTHON` thành Python có `numpy`, `soundfile`, `Pillow`, `faster-whisper`; đặt `YUP_WHISPER_MODEL` nếu mô hình medium không nằm trong bộ nhớ đệm mặc định. Đặt `YUP_BLENDER` thành đường dẫn tới Blender. Thay `chon` bằng `moc`, `anh`, `xemclip`, `mieng`, `dung`, `kiem` ở bước tương ứng; thay `shots` bằng `render` để xuất đủ khung.
Trong code, `kind: "thang"` nghĩa là **cảnh nhân vật quay trên Flow** (Yup và/hoặc sếp), `kind: "3d"` là cảnh dựng (Blender hoặc ảnh màn hình).

## Quy trình
1. **Kịch bản.** Người dùng đưa kịch bản thì giữ ý, chia câu, gọt cho dễ đọc. Tra web số liệu, tin tức. Câu dưới 6 từ TTS đọc méo, nên gộp. Xưng hô của Yup: "em", gọi người xem/sếp là "sếp", "các sếp", "mọi người".
2. **Tạo dự án** trong một thư mục riêng, chẳng hạn `~/VideoEdits/<ten-khong-dau>/`: lấy `video.json` từ mẫu đúng kiểu, rồi sửa `scenes` với `text`, `action`, `voice`, `say`.
3. **Prompt Flow:** `prompt` tạo `prompt-thang.html` (nút Copy cho từng cảnh). Gửi ngay để người dùng tạo clip song song.
   - Cảnh chỉ có Yup trong video hai nhân vật: đặt `tpl` riêng ở cảnh đó, câu tả có "She is alone in the shot."
   - `voice` ghi rõ ai nói: "Only Yup speaks, in Vietnamese, cute young female voice, ..." hoặc "Only the boss Thang speaks, ...".
   - `action` tiếng Anh, có động tác rõ, cảm xúc mạnh, có chút hài.
4. **Tạo clip Flow** (Video, 9:16, 720p, 8 giây). Bấm "+" gắn nhân vật **Bé Yup AI**, cảnh có sếp gắn thêm **Thắng AI Maker**. Chỉ tự bấm tạo khi người dùng đã cho phép trong yêu cầu; Flow từng chặn vì "hoạt động bất thường", gặp thì dừng, để người dùng tự làm. Trước khi tạo, mở Flow xem trước: có thể người dùng đã làm xong. Tải clip về (720p) phải được người dùng cho phép.
5. **Giọng:** `tts` (chạy nền) rồi `chon`. Xem dòng máy nghe; câu sai thì thêm phiên âm vào `say` ("ba mươi", "pờ rom") và chạy lại. Luôn nói rõ là kiểm bằng máy, liệt kê chữ đáng ngờ cho người dùng nghe.
6. **`moc`** lấy mốc từng từ, làm TRƯỚC khi dựng 3D.
7. **Cảnh dựng:**
   - 3D: viết `b3d/scenes.py`, mỗi cảnh một hàm `s<NN>()`. Đọc mẫu `vi-du/yup-chuan/b3d/scenes.py` và `scripts/lib3d.py`. Chạy `shots`, `anh` ghép `b3d/shots.png`, xem sửa, rồi `render`.
   - Ảnh màn hình: chụp/nhận ảnh thật vào `man/`; cần có bộ dựng khung ghi ảnh vào `b3d/rNN/%04d.png` và đặt `"noglow": true`. Bản này chưa có mẫu tương ứng. Che tên, email, thông tin riêng trong ảnh.
8. **Chữ và tiếng:** điền `big`, `fx` theo mốc từ. Kiểu hoạt hình nên có nhạc nền `HAPPY` (âm lượng .3) từ cảnh vui đầu tiên.
9. **Clip:** kiểm tra đủ cảnh, đúng người nói, chép vào `src/<NN>.mp4`. Chọn bản có động tác mạnh nhất.
10. **Khớp miệng:** `xemclip`, xem `src/NN_bang.png`, `src/NN_mat.png`, điền `win`, `lead`, `tail`, chạy `mieng`. Mốc lệch dưới ~0,15 giây là ổn. Whisper hay bịa chữ ("hãy subscribe") ở clip ngắn: dùng silencedetect để tìm đoạn nói.
11. **`dung`**, rồi **`kiem`** (bắt buộc): phải thấy "TIENG OK", lời đủ đầu đến cuối, xem `kiem.png` chữ có đè mặt không.
12. Gửi MP4 và file hướng dẫn cho từ khóa bình luận (vd `huong-dan-PROJECT.md`): prompt mẫu, bước làm, lưu ý.

## video.json
| Khóa | Ý nghĩa |
|---|---|
| `out`, `ten`, `preset`, `tpl` | tên file ra; "Bé Yup AI"; "Trúc Ly"; mẫu prompt Flow có `{a}` `{v}` `{t}` |
| `id` | "01", "02"... đúng thứ tự |
| `kind` | `thang` (cảnh Flow) hoặc `3d` |
| `text` | chữ trên màn hình, `\|` ngắt cụm, không ngắt giữa từ ghép |
| `say` | danh sách câu cho TTS, mỗi phần tử một take, dùng để phiên âm |
| `flow` | câu ghi trong prompt Flow khi `text` có số/ký hiệu |
| `action`, `voice` | (cảnh Flow) hành động và người nói, tiếng Anh |
| `preset` (trong cảnh) | `""` = giọng nhân bản anh Thắng cho cảnh sếp nói |
| `tpl` (trong cảnh) | mẫu prompt riêng cho cảnh đó |
| `win` | (cảnh Flow) `[giây mở miệng, giây ngưng nói]` |
| `lead`, `tail` | giây hình trước/sau lời: giữ cảnh đập bàn, ngủ, giật mình... |
| `cap_y` | vị trí chữ chạy (mặc định 1450, hạ 1620–1640 nếu đè) |
| `noglow` | cảnh ảnh màn hình, không phát sáng |
| `big` | `[bắt đầu, kết thúc/null, chữ, y, cỡ, màu, x]`. Màu YEL ORG GRN CYA MAG RED WHT |
| `fx` | `[giây, tên, âm lượng]`: POP WH BOOM DING RISE ENG WIND CLANK SAD SHAT SOB HAPPY |

Giây trong `big`, `fx` tính từ đầu cảnh (đã gồm `lead`).

## Bài học
- Gắn chuyển động 3D vào từ bằng `at("kéo")`, `at("chạy", 2)`; đừng gõ giây tay.
- Camera y=-10,5: vùng nhìn x ±1,9, z ±3,4. Giữ vật chính trong x ±1,2, chừa z trên 2,6 cho chữ lớn.
- Chữ trên vật phát sáng: dùng màu mực tối, không dùng trắng.
- Màu phát sáng `em` 1,0–1,2. Máy yếu: không chạy 2 Blender cùng lúc.
- Render bỏ qua khung đã có; đổi chuyển động thì đổi tên thư mục `b3d/rNN` cũ.
- Trước khi render nền: gọi công cụ giữ máy thức (request_keep_awake) và nhắc người dùng không gập máy.
- Không gộp loudnorm với lệnh ghép hình (mất tiếng). Luôn chạy `kiem`.
- Tiếng SOB/SAD to quá sẽ át lời: SOB ~.45, SAD ~.8.
- `python` trần không chạy; dùng đúng đường dẫn venv. Mã có `\` thì tạo bằng Write.
- Sếp trong Flow có thể ra hơi giống người thật: nhắc người dùng xem.

## Khi giao video, nhắc gọn
Chữ máy nghe chưa rõ (cảnh, giây); số liệu cần kiểm lại; bật nhãn nội dung AI; giọng anh Thắng chỉ dùng khi được đồng ý; hỏi chốt từ khóa bình luận.

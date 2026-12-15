---
name: mkt-long-tieng
description: Lồng tiếng Việt cho video có sẵn, đồng bộ giọng và gắn nhận diện KOL vào clip phỏng vấn, podcast hay Reel. Kiểm tra quyền sử dụng, thông tin thương hiệu và phê duyệt trước khi xuất bản.
---

Lồng tiếng Việt một video có sẵn của kênh khác (clip người nổi tiếng nói chuyện, phỏng vấn, podcast, Reel nước ngoài) rồi gắn thương hiệu KOL Freedom OS (mặc định Tony Trieu) và đưa lên hệ thống kênh của KOL qua KOL Studio — tải video → whisper lấy lời gốc từng chữ → dịch → giọng thật của KOL (HeyGen Digital Twin) đặt đúng giây người nói → phụ đề Việt đè lên phụ đề in sẵn → xoá logo, dấu chìm, phụ đề của kênh gốc (ffmpeg delogo) → thay bằng avatar + tên KOL ✓ → đoạn kết 3 giây → thư viện KOL → bài chờ duyệt cho Facebook Tony Trieu AI, Instagram @tonytrieu, YouTube @tonytrieu. Dùng khi chủ gửi link video và nói "làm y hệt vậy", "lồng tiếng video này", "dịch video này sang tiếng Việt", "voice tiếng việt, sub tiếng việt", "đổi logo thành Tony Trieu", "thuyết minh tiếng Việt", "việt hoá clip này", kể cả khi chỉ dán link kèm "làm giống vậy đổi logo rồi đăng". Không dùng khi muốn tự viết lời và dựng hình mới (reel-tony / mkt-reel-nhan-vat). Bố cục chuẩn Tony Trieu = `the` như project Dario niềm tin; luôn dựng bằng khuôn dung.sh + hyperframes, soi vùng an toàn điện thoại trước khi giao. Skill marketing (tiền tố mkt-).

# Lồng tiếng Việt một video có sẵn + thương hiệu KOL Freedom OS

Giữ nguyên hình và bố cục của video mẫu, chỉ đổi ba thứ: **tiếng** (giọng Việt của KOL đọc bản dịch, tiếng gốc nghe thoảng phía dưới), **chữ** (tiêu đề, phụ đề Việt theo brand KOL) và **dấu kênh** (logo, dấu chìm, phụ đề in sẵn của kênh gốc → tên KOL). Cuối video là đoạn kết 3 giây của KOL.

Bản gốc của Tony Hoang (đã chạy thật 9 video 31/10–09/11/2026, số đo trong `references/kinh-nghiem.md`). Chuyển sang máy Mac mini Freedom OS ngày 15/11/2026: mọi cấu hình riêng của KOL nằm ở `~/Github/freedom_os/kol-reel/kol/<slug>/` (`kol.json` mục `long_tieng`, `thuong-hieu.json`, `thuong-hieu.md`, `outro.mp4`, `chan-dung.png` / `avatar.*`). Thêm KOL khác (vd Genie) = thêm mục `long_tieng` vào `kol.json` của KOL đó, không sửa skill.

Đọc `references/kinh-nghiem.md` trước mỗi lần làm — nhật ký ghi theo bản gốc (LucyLab, Drive, RocketFlow); cách đo mẫu, toạ độ, lỗi dựng vẫn đúng.

## Luật — không được phá

1. **Chỉ dùng hình của video mẫu khi chủ ra lệnh cho đúng video đó** ("làm y hệt", "lồng tiếng video này"). Chép **nguyên văn** lệnh vào `nguon/hook.md`. Báo chủ một dòng: ai giữ bản quay gốc và rủi ro bị báo bản quyền khi đăng (Facebook, Instagram, YouTube đều có Content ID / Rights Manager).
2. **Dịch đúng ý người nói.** Không thêm, không bớt ý làm đổi nghĩa, xưng theo người nói ("tôi"). Không sửa cho "hay hơn" bằng số hay chi tiết họ không nói. Chỗ whisper nghe không rõ → xem khung có phụ đề in sẵn; còn nghi thì ghi "nghe chưa rõ" cho chủ.
3. **Mọi dấu của kênh gốc phải đi:** logo, tên kênh, dấu chìm (`@kênh`), phụ đề in sẵn. Thay bằng avatar + tên KOL ✓, dấu chìm tên KOL đúng chỗ logo cũ. Không ghi tên kênh mẫu trong video lẫn caption. Ngoại lệ: chủ bảo giữ phụ đề in sẵn → không xoá dải chữ, phụ đề Việt đặt ngay dưới hoặc trên (`phu_de.top`, `giu_toi_cau_sau`).
4. **Brand KOL** từ `thuong-hieu.json` (khoi-tao.sh chép vào project): nền `mau_dam`, chữ trắng, `mau_chinh` cho ô từ khoá và dấu xác minh, nhãn `nhan`, chỉ Be Vietnam Pro, phụ đề hộp nền 46 px, đoạn kết 3 giây của KOL. Tony Trieu: nền Ink `#141210`, cam `#FA4616`, nhãn `TONY TRIEU / FREEDOM BUILDERS`.
5. **Không đăng, không duyệt thay chủ.** Skill chỉ lưu video vào thư viện KOL và tạo bài **chờ duyệt** trong KOL Studio; chủ duyệt caption ở đó, bộ đăng tự đăng đúng giờ hẹn. Trước khi tạo bài vẫn đưa caption cho chủ xem trong chat, kèm a / b / c.
6. **Giọng:** mặc định giọng thật của KOL qua HeyGen (`kol.json` → `giong`, MCP `create_speech_without_player`, **một lượt** cho cả lời — mỗi lượt trừ hạn mức). Chủ bảo hoặc HeyGen lỗi → LucyLab (`$K/scripts/lucylab-tts.py`, khoá trong `$K/.env`). Không API trả phí khác. Khoá không in ra. Nghe lại bằng whisper trên máy; chỗ còn nghi → nhờ chủ nghe bằng tai.
7. **Lưu:** project ở `$REEL_PROJECTS/lt-<tên>/` (`~/Github/freedom_os/kol-reel/projects`), bản giao ở `long_tieng.thu_muc_video/<YYYY-MM-DD>/<chủ đề>/` (MP4 + `Kịch bản.md` + `source/`). Video mẫu ở `~/Downloads` là của chủ, không xoá.
8. Báo số đo thật (thời lượng, độ to, phần nào mới kiểm bằng máy). Hỏi chủ luôn kèm a / b / c. Viết tiếng Việt.
9. **Chỉ dựng bằng khuôn của skill**: `khoi-tao.sh` → `build/cau-hinh.json` → `bash build/dung.sh` → `npx hyperframes render` → `ghep-outro.sh`. **Cấm tự viết script dựng riêng** (`mk.py`, `render.py`, ffmpeg overlay PNG tự vẽ…), kể cả khi mẫu là podcast ngang, không có tiêu đề, hay khó đo. Khuôn thiếu gì thì sửa `mau-build/` và ghi *Nhật ký*, không đi đường vòng. (Lỗi thật 24/11/2026, video Jensen "định nghĩa thông minh": logo dưới thanh trạng thái, chữ bị cắt mép, dải đen cắt ngang clip, câu slogan bị caption che. Xem `references/kinh-nghiem.md`, mục *Lỗi hiển thị 24/11*.)
10. **Concept chuẩn của Tony Trieu = bố cục `the`**, giống hệt project mẫu `~/Github/freedom_os/kol-reel/projects/tony-dario-amodei-niem-tin-project/` (mở `khung-moi-3-giay.jpg` để nhìn). Thứ tự từ trên xuống:
    - Nhãn chữ nhỏ `TONY TRIEU / FREEDOM BUILDERS`.
    - Hàng avatar "Tony Trieu ✓" (`kenh_top` 350).
    - Tiêu đề 2–3 dòng, có `**đậm**` tên người và 1–2 ô cam từ khoá (`tieu_de_top` 448).
    - Clip phủ ngang từ y ≈ 690 tới ≈ 1500. Thẻ "Tony Trieu" nằm góc trái trong clip (`dau_chim`), "Nguồn: …" nằm góc phải trong clip. Hộp phụ đề bo góc nằm trong đáy clip (`phu_de.top` ≈ 1335, hộp mờ, không phải dải đen kín bề ngang).
    - **Dưới clip để trống** (nền Ink).

    **Không có** khối logo ảnh, gạch cam trang trí, dải slogan "Đưa sức mạnh…" hay `@tonytrieu` ở đáy. Chỉ dùng `toan-man` khi chính mẫu phủ kín khung **và** chủ bảo "làm y hệt bố cục mẫu".
11. **Vùng an toàn điện thoại** (khung 1080 × 1920; app FB/IG cắt hai mép trên máy màn hình dài, và UI đè trên, dưới, phải). Chữ, logo, phụ đề, tên nguồn chỉ được nằm trong `x 90–990 · y 220–1540`. Cột nút bên phải (`x > 950`, `y 900–1540`) không đặt chữ. Bắt buộc soi bằng `scripts/soi-dien-thoai.sh` (bước 8) trước khi giao. Có chữ lọt vào vùng đỏ hoặc sọc tối thì sửa toạ độ rồi dựng lại.

## Quy trình

```bash
source ~/Github/freedom_os/kol-reel/env.sh       # K (mkt-reel-nhan-vat) · KOL_REEL · REEL_PROJECTS
KOL=tony-trieu; KD=$KOL_REEL/kol/$KOL; cat $KD/kol.json   # đọc mục giong + long_tieng
L=~/.claude/skills/mkt-long-tieng
P=$REEL_PROJECTS/lt-<tên> · NHAP=<scratchpad>/<tên> · C="<chủ đề tiếng Việt>"
T="$(eval echo $(jq -r .long_tieng.thu_muc_video $KD/kol.json))/$(date +%F)/$C"
```

1. **Tải** — `bash $K/scripts/tai-video.sh "<link>" --thu-muc $NHAP --caption $NHAP/caption-goc.txt` (720p H.264, vài giây). Link cả trang Reels → yt-dlp không đọc được; lấy danh sách Reel bằng trình duyệt (`references/kinh-nghiem.md` *Lần 8*) rồi hỏi chủ chọn.
2. **Đo mẫu**
   ```bash
   python3 -I $L/scripts/do-mau.py xem <mau.mp4> $NHAP            # tờ khung, vùng sáng, lời gốc từng chữ (whisper, --lang en)
   python3 -I $L/scripts/do-mau.py phong <mau.mp4> <giây> x,y,w,h $NHAP/z.png   # phóng một vùng để đọc logo / đo toạ độ
   python3 -I $L/scripts/do-mau.py dai <mau.mp4> x,y,w,h           # những giây phụ đề in sẵn hiện → "xoa_luc_hien.on"
   ```
   Ghi: bố cục (`the` = chữ trên + clip giữa · `toan-man` = clip phủ cả khung) · vùng clip (`cat`) · mọi dấu kênh gốc · dải phụ đề in sẵn. Dấu hiện suốt → `xoa_suot`; phụ đề in sẵn → `xoa_luc_hien`.
3. **Báo chủ 3 dòng**: giữ gì · đổi gì · phong cách, kèm a / b / c. Chủ đã nói "làm y hệt" → chọn a = bố cục mẫu trên nền brand KOL, ghi rõ đã chọn và làm tiếp.
4. **Tạo project** — `KOL=$KOL bash $L/scripts/khoi-tao.sh <tên> <mau.mp4> $NHAP/caption-goc.txt` → khuôn `build/` (`cau-hinh.json` đang là ví dụ Elon), font, avatar, `thuong-hieu.json`, `nguon/mau.mp4`. Chép `$NHAP/loi-goc.srt` thành `$P/nguon/loi-goc-en.srt`.
5. **Dịch → `$P/nguon/loi-thoai.txt`** — mỗi câu (ý) của người nói **một đoạn**, cách dòng trống, viết cho máy đọc (số bằng chữ, từ tiếng Anh viết theo âm: `ây ai`, `ây giần`, "skill" nói "kỹ năng" — xem `$K/references/freedom-os-kol.md` *Viết lời*). Mỗi câu Việt phải ngắn hơn khoảng của câu gốc tới câu sau; ước ≈ **ký tự ÷ 20 + 0,3 giây** với giọng HeyGen speed 1.0 (đo lại sau video đầu, ghi vào kinh-nghiem.md). Dài hơn thì rút câu ngay.
6. **Tạo giọng** (giọng KOL, `kol.json` → `giong`; speed `long_tieng.giong_speed`):
   ```bash
   python3 -I $K/scripts/giong-heygen.py chu $P/nguon/loi-thoai.txt          # in chữ gửi HeyGen
   # gọi MCP HeyGen create_speech_without_player MỘT lần: text = chữ vừa in, voiceId/language từ kol.json → audio_url (+ word_timestamps → $P/nguon/giong/heygen-moc.json)
   python3 -I $K/scripts/giong-heygen.py ghep $P/nguon/loi-thoai.txt --wav <audio_url> [--moc $P/nguon/giong/heygen-moc.json] --ra $P/nguon/giong --kiem
   ```
   Dự phòng LucyLab: `python3 -I $K/scripts/lucylab-tts.py $P/nguon/loi-thoai.txt --ra $P/nguon/giong --speed 1.12 --kiem`. So `kiem.txt` với lời theo ý.
7. **Điền `build/cau-hinh.json`** (bảng dưới) — `dat` lấy từ `tu.txt` (giây chữ đầu của câu gốc), `phu_de_cau` mỗi cụm ≤ 30 ký tự, ≤ 2 từ khoá mỗi câu. Rồi:
   ```bash
   cd $P && bash build/dung.sh              # cắt clip + xoá dấu → đặt giọng + hạ tiếng gốc → index.html → check
   bash build/dung.sh --giu-clip            # sửa lời / phụ đề / tiêu đề sau đó
   ```
   `dat-giong.py` tự tua câu dài tới 1,15×; quá nữa thì dừng và báo câu nào cần rút. `check` phải `OK`; cảnh báo `line_unread`, `nested_structure`, `track_too_dense` chấp nhận được.
8. **Soi khung** — chụp ở giữa mỗi câu, mọi khoảng phụ đề in sẵn tắt và giây cuối, ghép cặp với mẫu:
   ```bash
   npx hyperframes snapshot --at <các giây> --no-end -o $NHAP/snap
   python3 -I $L/scripts/do-mau.py so-sanh $P/nguon/mau.mp4 $NHAP/snap $NHAP/so-sanh.jpg
   ```
   Kiểm: tiêu đề đúng số dòng như mẫu, ô từ khoá không gãy dòng · không còn dấu kênh gốc · phụ đề che kín dải phụ đề cũ · không vệt trắng lúc người nói ngừng.

   **Soi như trên điện thoại** (luật 11), chạy trên bản render, bắt buộc trước bước 10:
   ```bash
   bash $L/scripts/soi-dien-thoai.sh $NHAP/<tên>-chinh.mp4 $NHAP/soi-dien-thoai.jpg 3 10 20 <giây cuối −2>
   bash $L/scripts/soi-dien-thoai.sh ~/Github/freedom_os/kol-reel/projects/tony-dario-amodei-niem-tin-project/Dario-Amodei-long-tieng-Tony.mp4 $NHAP/soi-chuan.jpg 10   # bản chuẩn để so
   ```
   Mở cả hai ảnh để nhìn. Đạt khi:
   - Không chữ nào lọt vùng đỏ hoặc sọc tối.
   - Bố cục giống bản chuẩn (nhãn → avatar → tiêu đề → clip → đáy trống).
   - Không dải đen kín bề ngang cắt clip.

   Gửi kèm ảnh soi khi báo chủ hoặc FreedomBot.
9. **Xuất + đóng gói**
   ```bash
   npx hyperframes render --crf 21 -o $NHAP/<tên>-chinh.mp4 > $NHAP/render.log 2>&1; grep -c PAGEERROR $NHAP/render.log   # phải 0
   mkdir -p "$T" && OUTRO=$KD/outro.mp4 bash $K/scripts/ghep-outro.sh $NHAP/<tên>-chinh.mp4 "$T/$C.mp4"
   ffmpeg -nostats -i "$T/$C.mp4" -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|Peak:"   # lệch −16 LUFS quá 0,5 → loudnorm, giữ hình
   ```
   Viết `$P/nguon/hook.md` (hook mẫu + **lệnh nguyên văn** của chủ cho luật 1), `nguon/kich-ban-doc.md` (bảng giây · lời gốc · phụ đề Việt), `nguon/caption-nhap.md`, `BRIEF.md` → `python3 -I $K/scripts/dong-goi.py $P "$T" --skill mkt-long-tieng` → `open "$T/$C.mp4"`.
10. **Thư viện KOL + bài chờ duyệt**
    - Caption theo `$KD/thuong-hieu.md` (Tony: xưng tôi, gọi anh chị / bạn, ≤ 2 emoji, không từ cấm): câu đầu = tiêu đề video · 2–3 câu kể chuyện · bài học Tony thấy · câu hỏi mời bình luận · hashtag `kol.json`. **Số nào cũng kiểm tại nguồn**, ghi nguồn ở cuối `caption-nhap.md`. Không viết câu công bố AI (KOL Studio tự gắn theo hồ sơ).
    - Đưa caption cho chủ: a. tạo bài chờ duyệt, hẹn giờ đề xuất · b. bản ngắn / bớt số · c. chỉ lưu thư viện.
    - Lưu thư viện (luôn làm), báo id tài sản:
      ```bash
      cd ~/Github/freedom_os && F="$T/$C.mp4" N="$C.mp4" node --input-type=module -e '
      const { initDatabase } = await import("./dist/db.js"); initDatabase();
      const { importAssetFromUpload } = await import("./dist/kol/assets.js");
      const a = await importAssetFromUpload("<persona_id>", process.env.F, { fileName: process.env.N, tags: <long_tieng.tag_thu_vien>, status: "approved" });
      console.log(a.id);'
      ```
    - Chủ chọn a → một bài cho cả hệ thống kênh (mỗi `long_tieng.kenh_dang` một `--account`):
      ```bash
      node dist/kol-cli.js post-add --persona <handle> --format reel --title "<C> (lồng tiếng)" --caption "<caption>" \
        --asset <id> --account <fb id> --account <ig id> --account <yt id> --title-youtube "<tiêu đề ≤ 100 ký tự> #Shorts" \
        --hashtag … --pillar "<long_tieng.pillar_mac_dinh>" --brief "Lồng tiếng: <link mẫu>" --schedule "YYYY-MM-DD HH:MM"
      ```
      Hẹn ít nhất 30 phút sau lúc chủ duyệt (duyệt sau giờ hẹn bị từ chối 409). YouTube hay hết hạn mức tải video trong ngày (lỗi 429) — tối đa 1–2 video YouTube mỗi ngày; nếu đã có video YouTube hẹn cùng ngày thì bỏ `--account` YouTube và báo chủ.
11. **Ghi lại** — dòng *Nhật ký* trong `references/kinh-nghiem.md` (KOL, số đo, tốc độ đọc HeyGen thật, lỗi mới).

## `build/cau-hinh.json`

Toạ độ `x, y, w, h` đo trên **khung mẫu gốc** (vd 720 × 1280); toạ độ chữ (`*_top`, `dau_chim`) theo khung ra 1080 × 1920. Clip phóng theo bề ngang: hệ số k = 1080 ÷ bề ngang `cat`.

| Trường | Nghĩa | Ví dụ Elon |
|---|---|---|
| `chu_de` · `mau` | tên video (= tên thư mục Drive) · link + kênh mẫu (chỉ để ghi, không hiện) | |
| `bo_cuc` | `the` (nhãn + hàng kênh + tiêu đề trên, clip giữa) · `toan-man` (clip phủ khung, dải tối mờ sau chữ phía trên) | `the` |
| `cat` | vùng clip trong khung mẫu `[w, h, x, y]`; `null` = cả khung | `[720, 542, 0, 461]` |
| `clip_top` | y của clip trong khung 1080 (= y mẫu × 1,5 với mẫu 720 px) | 692 |
| `clip_khung` | mẫu có clip dạng **thẻ bo góc có lề**: `{trai, rong, bo_goc}` theo khung 1080 (thường `rong` = bề ngang thẻ × 1,5) — cắt `cat` lùi vào 2 px mỗi bên để khỏi lộ viền tối góc bo; bỏ trống = clip phủ bề ngang 1080 | (Elon cật lực: 48 · 984 · 96) |
| `xoa_suot` | các vùng xoá suốt video (logo, `@kênh`) | logo + `@foundedceo` |
| `xoa_luc_hien` | `o`: dải phụ đề in sẵn · `on`: giây nó hiện (`do-mau.py dai`) | 4 đoạn |
| `kenh_top` · `tieu_de_top` · `tieu_de` | hàng avatar · tiêu đề (`**đậm**`, `` `ô tím` ``, ` ` giữ hai chữ một dòng) | 350 · 448 |
| `kenh` | `toan-man` có hiện hàng avatar không (`the` luôn hiện) | |
| `dau_chim` | `[x, y]` góc nền mờ (màu nền KOL) sau dấu chìm tên KOL trên clip (chữ lệch +12, +6 — đặt sao cho chữ trùng chỗ logo cũ) · `null` = không | `[95, 720]` |
| `phu_de` | `top` (bỏ trống = tự đè lên dải phụ đề in sẵn) · `rong_toi_thieu` (700 khi có dải xoá) · `giu_toi_cau_sau` (`true` = câu cuối mỗi khối giữ tới câu sau — khi không xoá phụ đề in sẵn và giọng Việt ngắn hơn giọng gốc; Bill Gates: `top` 1250, `true`) | 1150 · 700 |
| `tieng_goc` | `{volume, ratio}` — 0,5 · 2 = thấp hơn giọng Việt ≈ 11 dB lúc nghỉ, ≈ 20 dB lúc đọc · `null` = tắt hẳn | 0,5 · 2 |
| `dat` | khối SRT → giây đặt câu Việt (giây chữ đầu câu gốc) | 7 câu |
| `phu_de_cau` | khối → `[[chữ đọc, chữ hiện], …]`; `` `…` `` = từ khoá ô tím | |

## Liên quan

- `mkt-reel-nhan-vat` (`$K`: `tai-video.sh`, `giong-heygen.py`, `lucylab-tts.py`, `tai-san.sh`, `ghep-outro.sh`, `dong-goi.py`, `references/freedom-os-kol.md`) · `reel-tony` / `reel-genie` (Reel nhân vật tự viết lời) · `~/Github/freedom_os/kol-reel/README.md` (bảng KOL).
- Công cụ máy: `ffmpeg` (crop, delogo, sidechaincompress, loudnorm) · `whisper-cli` + `~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin` · `npx hyperframes` · `yt-dlp`.
- Bản gốc Tony Hoang (31/10/2026) để đối chiếu: `~/Github/freedom_os/kol-reel/goc/mkt-long-tieng-tony-hoang-goc.zip` (gói chủ gửi 15/11/2026).

# Freedom OS — làm Reel cho một KOL

Đọc file này khi làm video cho một KOL của Freedom OS. Đó là khi người dùng nêu tên KOL, gọi `/reel-tony` hoặc `/reel-genie`, hoặc khi template AI Video Studio truyền `kol=<slug>`. File này thay một số bước trong SKILL.md và thêm bước sau khi xuất.

## 0. Nạp KOL

```bash
source ~/Github/freedom_os/kol-reel/env.sh          # K · KOL_REEL · REEL_PROJECTS · CODEX_BIN · CODEX_MODEL
KOL=<slug>; KD=$KOL_REEL/kol/$KOL                   # tony-trieu | genie
cat $KD/kol.json                                    # mọi cấu hình riêng của KOL nằm ở đây
```

Bảng KOL và quy trình thêm KOL mới nằm ở `~/Github/freedom_os/kol-reel/README.md`.

Các khoá trong `kol.json` và chỗ dùng:

| Khoá | Dùng ở |
|---|---|
| `persona_id`, `handle` | lưu vào thư viện KOL, tạo bài |
| `loai` (`licensed` / `synthetic`) | KOL `synthetic` phải giữ dòng công bố AI trong KOL Studio |
| `nguoi_dan` (`hoat-hinh` / `anh-that`) | `anh-that` thì đọc thêm `references/nguoi-dan-anh-that.md` |
| `bo` | `BO=$KD/<bo>` |
| `giong` | bước 5: `voice_id`, `language`, `speed` |
| `xung_ho` | lời thoại và caption |
| `cong_bo_ai` | `false` thì không viết câu công bố vào lời, caption hay Kịch bản.md |
| `nhac_nen` | `true` thì phải có `assets/audio/bgm.wav` và ghi nguồn vào `NGUON-NHAC.md` |
| `outro` | bước 9: `OUTRO=$KD/<outro>` |
| `thu_muc_video` | `OUT=<thu_muc_video>/<YYYY-MM-DD>/<Chủ đề>` |
| `kenh_dang`, `tag_thu_vien`, `hashtag`, `pillar_mac_dinh` | lưu thư viện, tạo bài |
| `duyet_loi_truoc_giong` | `true` thì đưa lời cho chủ duyệt trước khi gọi HeyGen, trừ khi chủ đã nói "làm luôn" |

## Thay đổi so với SKILL.md

- **Bước 0:** đọc `$KD/thuong-hieu.md` thay cho `$K/thuong-hieu.md`. Đọc thêm brand gốc mà `thuong-hieu.md` trỏ tới (`~/Github/freedom_os/skills/brand-<slug>/`).
- **Biến:** `BO=$KD/bo` · `HF=$REEL_PROJECTS` · `P=$HF/<slug ngắn>-<chủ đề>`.
- **Bước 6:** chép `$KD/thuong-hieu.json` vào project. Có thể chép `build/dung.py` từ project gần nhất của cùng KOL (đã có các bản sửa), rồi chỉ thay khối NỘI DUNG.
- **Bước 5, giọng HeyGen:**
  1. Chạy `python3 -I $K/scripts/giong-heygen.py chu $P/nguon/loi-thoai.txt`.
  2. Gọi MCP `create_speech_without_player` **một lần**, với `text` là chữ vừa in ra, `voiceId`, `language` và `speed` lấy từ `kol.json`.
  3. Nếu mốc từ đủ tốt, ghi `word_timestamps` vào `$P/nguon/giong/heygen-moc.json`.
  4. Chạy `python3 -I $K/scripts/giong-heygen.py ghep … --wav <audio_url> [--moc …] --ra $P/nguon/giong --kiem`.
  5. Nghe lại bằng `mlx_whisper`. Gặp chỗ đọc sai thì sửa cách viết rồi hỏi chủ trước khi gọi lại, vì mỗi lượt trừ hạn mức.
- **Bước 9:** `OUTRO=$KD/outro.mp4 bash $K/scripts/ghep-outro.sh …`.

## Viết lời

- Chọn đúng **ý chính** của video mẫu, rồi lấy giá trị của đối tượng (repo, công cụ, tin) từ **chính nguồn đó**, ví dụ README hay bảng "Why …" của repo.
- Không tự đặt khung mới làm lệch ý. Lời và hình vẫn tự làm.
- Trước khi nói "chưa kiểm được" một ý, phải grep cả README, docs và guides. Ví dụ lần ECC: chuyện thắng hackathon và "10 tháng" nằm trong README và `the-shortform-guide.md`.
- Từ tiếng Anh viết theo âm cho máy đọc: `ây ai`, `ây giần`, `rì pô`, `Gít háp`, `Clốt Cốt`, `cốt`, `tô cần`. Riêng "skill" thì nói "kỹ năng", vì "sơ kiu" bị nghe thành "sơ cứu".

## Chuẩn dựng (lỗi `hyperframes check` đã gặp)

- **Nhãn chương:** tối đa khoảng 6 ký tự, ví dụ "REPO", "VẤN ĐỀ", "ĐỘI AI". Nhãn dài sẽ đè dòng nguồn (`text_occluded #cong`).
- **Thanh chương:** chỉ 4 mục có tên ngắn (`ngan`). Các chương còn lại để `None`, nếu không mục thứ 5 trở đi bị nhân vật che (`#kv4`).
- **Nét `hoi` (dấu ?):** đi với `nhun-vai` hoặc `suy-nghi` thì đè phụ đề. Dùng `None`.
- **Lệnh `gach` trong khung so:** gây lỗi `text_occluded`. Dùng `an`, hoặc thêm chip kết quả.
- **Khung `so` không dùng lệnh `ma`:** lệnh `ma` hiện mặt đất và chữ "PHẦN NỔI / PHẦN GỐC" của video OpenAI. Mỗi nút cần `day`; nút đầu dùng đoạn ngắn `M40 1350 L190 1350`.
- **Bìa:** mỗi dòng tối đa khoảng 14 ký tự hoa. Ví dụ "AGENT LÀM NHANH" (15 ký tự) đã tràn khung.

## Sau khi xuất (bắt buộc)

1. **Lưu vào thư viện KOL**, ngay khi sản xuất xong:
   ```bash
   cd ~/Github/freedom_os && F="<OUT>/<Chủ đề>.mp4" node --input-type=module -e '
   const { initDatabase } = await import("./dist/db.js"); initDatabase();
   const { importAssetFromUpload } = await import("./dist/kol/assets.js");
   const a = await importAssetFromUpload("<persona_id>", process.env.F, { fileName: "<Chủ đề>.mp4", tags: <tag_thu_vien>, status: "approved" });
   console.log(a.id);'
   ```
   Kiểm lại trong `kol_assets`: dòng mới phải đúng tên KOL, có tệp và có thumb (thumb là khung 0, tức ảnh bìa). Báo chủ id tài sản.
2. **Tạo bài chờ duyệt, chỉ khi chủ bảo:**
   ```bash
   node dist/kol-cli.js post-add --persona <handle> --format reel --title "<Chủ đề> (Reel nhân vật)" --caption "<caption>" --asset <id> --account <kenh_dang…> --hashtag … --pillar "…" --brief "…" --schedule "YYYY-MM-DD HH:MM"
   ```
   - Hẹn giờ ít nhất 30 phút sau lúc chủ duyệt. Duyệt sau giờ hẹn sẽ bị từ chối 409.
   - Dòng công bố AI do KOL Studio tự gắn theo hồ sơ KOL, nên đừng viết vào caption.
   - Làm lại video cho một bài đã có thì dùng `post-update <postId> --asset <id mới> --caption … --title …`. Chạy `--brief` riêng một lệnh khác.
3. **Không đăng, không duyệt thay chủ.** Chủ duyệt trong KOL Studio, rồi bộ đăng tự đăng đúng giờ hẹn.

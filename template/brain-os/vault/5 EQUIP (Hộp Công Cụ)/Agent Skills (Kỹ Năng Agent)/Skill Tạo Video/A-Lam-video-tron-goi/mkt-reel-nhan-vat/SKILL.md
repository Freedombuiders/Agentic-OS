---
name: mkt-reel-nhan-vat
description: Làm Reel / Short / TikTok 9:16 có nhân vật hoạt hình của chính người dùng dẫn — nhân vật gốc vẽ từ ảnh chân dung (ChatGPT / Codex vẽ), nhép môi theo giọng đọc (Rhubarb, miễn phí), chớp mắt, đổi tư thế và cảm xúc (vui, buồn, sốc, nhún vai) theo từng câu. Các kiểu dựng sẵn — "A thay B" (N repo GitHub thay phần mềm trả phí), "N công cụ cho một việc", "một công cụ điều khiển thiết bị" (điện thoại / laptop trông thật), "kể một chuyện thật" (có khung sơ đồ cây cho video giải thích hệ sinh thái), "N bước trên một thiết bị" — chữ khoá trong khối màu thương hiệu, ảnh chụp trang thật, kêu gọi bình luận chữ khoá; dựng bằng HyperFrames, mỗi video một thư mục (MP4 + Kịch bản.md có công thức hook + source để làm bản tiếng Anh). Dùng khi người dùng gửi Reel mẫu có nhân vật hoạt hình dẫn và nói "làm video giống vậy có nhân vật", "N repo / N công cụ thay phần mềm trả phí", "video có nhân vật của tôi nói", "cho nhân vật nhép môi", "tạo nhân vật hoạt hình của tôi", hoặc muốn thêm tư thế / dạng miệng / cảm xúc cho nhân vật.
---

# Reel có nhân vật hoạt hình dẫn

Skill của **Tony Hoang** (tác giả), chia sẻ ngày 31/10/2026. Đã làm thật 8 video 35–160 giây — 7 cái có ví dụ đầy đủ trong `references/vi-du/` (bảng *Kiểu video* bên dưới). "Người dùng" = người đang dùng skill này.

## Lần đầu dùng — kiểm 4 thứ trước

| Thiếu | Làm gì |
|---|---|
| Công cụ trên máy | đọc `$K/BAT-DAU.md` (cài, chạy thử, tạo nhân vật), hoặc chạy `bash cai-dat.sh --chi-kiem` trong gói |
| `$K/.env` (khoá giọng LucyLab) | nhờ người dùng chép `.env.mau` → `.env` và tự điền — AI không nhận khoá qua chat |
| Thương hiệu (`thuong-hieu.md` còn ví dụ của tác giả) | hỏi người dùng từng ô, kèm a / b / c; ghi vào `thuong-hieu.md` + `thuong-hieu.json` |
| Bộ nhân vật của người dùng | làm theo `references/tao-nhan-vat.md`; cần chạy thử ngay thì dùng `nhan-vat-mau/bo/` (nhân vật Tony Hoang — chỉ để thử, không đăng công khai) |

Chạy thử không cần khoá, không cần nhân vật: `du-an-mau/9-repo-thay-phan-mem/` trong gói (cách chạy trong `BAT-DAU.md`).

| Cần | Ở đâu |
|---|---|
| Thương hiệu, giọng văn, xưng hô | `thuong-hieu.md` · `thuong-hieu.json` |
| Tạo nhân vật, thêm tư thế / dạng miệng | `references/tao-nhan-vat.md` (prompt + 7 bước + code) |
| Bộ nhân vật mẫu (cấu trúc thư mục) | `nhan-vat-mau/` |
| Khuôn dựng | `mau-build/dung.py` — chỉ sửa khối NỘI DUNG · `mau-build/xem-thu.html` (xem nhép môi trong trình duyệt) |
| Bố cục, cảnh, chuẩn bị tài sản, kiểm nội dung, 8 điểm so mẫu | `references/khung-danh-sach.md` |
| Hook, kể chuyện (framework Kallaway) | `references/khung-hook.md` · `references/khung-ke-chuyen.md` |
| Viết lời cho máy đọc | `references/viet-cho-may-doc.md` |
| Số đo, lỗi đã gặp | `references/kinh-nghiem.md` — **đọc bảng lỗi trước mỗi lần làm** |
| Bản tiếng Anh | `references/lam-ban-tieng-anh.md` |
| Logo công cụ (109 tệp, có nguồn + giấy phép) | `assets/logos/` · `assets/logos/NGUON.md` |

## Luật — không được phá

1. **Video mẫu chỉ để học khung** (nhịp, số mục, bố cục, kiểu chuyển cảnh). Lời tự viết, hình tự dựng — không chép câu, không chép hình. Mọi điều video nói phải kiểm là đúng trước khi viết; không bịa số; số minh hoạ trên hình thì nói rõ là minh hoạ.
2. **Nhân vật là nhân vật gốc của người dùng** — vẽ từ chân dung của họ (hoặc người đã đồng ý). Chỉ học *phong cách* video mẫu; không chép mặt, không gắn ảnh nhân vật kênh khác cho AI vẽ.
3. **Miệng điềm tĩnh** — nhỏ, không há to thấy lưỡi, không chu môi (tác giả 29/10/2026: “miệng đang hơi to quá rồi, làm cho giống doanh nhân ý”). Prompt miệng trong `scripts/tao-prompt.py` đã có câu này.
4. **Có cảnh vui / buồn** như video mẫu: mỗi câu một tư thế, câu có cảm xúc thì thêm nét quanh đầu (`soc` · `buon` · `lap-lanh` · `hoi`).
5. **Màu nhấn = màu thương hiệu người dùng** (`thuong-hieu.json`) — chỗ video mẫu tô vàng thì khuôn tô khối màu chính chữ trắng; không chép tông màu video mẫu. Chỉ Be Vietnam Pro.
6. **Phần dưới màn không để trống** — khung nội dung kéo xuống gần đáy, nhân vật đè góc khung.
7. **So cạnh nhau với video mẫu trước khi giao** — `scripts/so-sanh.sh`, mở ảnh cho người dùng, tự chấm 8 điểm (`khung-danh-sach.md`).
8. **Repo không ghi giấy phép → "MÃ CÔNG KHAI"**, không nói "mã nguồn mở"; có điều kiện trả phí (khoá API, trả theo lượt) thì tem và lời thoại nói rõ.
9. **Logo mới** → tải vào `$K/assets/logos/`, ghi nguồn + giấy phép vào `NGUON.md` trước, rồi mới chép vào project.
10. **Mỗi video một thư mục** `<THƯ MỤC VIDEO>/<YYYY-MM-DD>/<Chủ đề>/`: mọi bản MP4 (bản cũ đổi tên `<Chủ đề> (v1).mp4`, không ghi đè) + `Kịch bản.md` (công thức hook · kịch bản · caption) + `source/` đủ để render lại — đóng gói bằng `scripts/dong-goi.py`. Bản render thử không phải bản giao → Thùng rác.
11. **Không đăng gì khi người dùng chưa bảo.** Không gọi API trả phí nào ngoài giọng đọc người dùng đã cấu hình. Khoá chỉ đọc từ `.env`, không in ra, không chép sang tệp khác.
13. **Bìa hook 3 giây, mọi video** (31/10/2026): khối NỘI DUNG có `BIA = dict(dong=[2–3 dòng, ≤ 16 ký tự/dòng, số + `chữ khoá`], dan="DẢI LỜI HỨA ≤ 30 ký tự", tu="soc", net="soc", het=1.2)`. Khung hình 0 = ảnh bìa (Facebook lấy làm thumbnail): nền mực, chữ cực to, nhân vật cỡ lớn; chữ + mặt nằm trong khung 4:5 giữa (y 285–1635). Câu lời 1 ≤ 8 từ, nói số / kết quả ngay — `dong` của bìa = ý câu 1. Bìa vụt lên ở `het` → cảnh mở. Giọng vào 0,12 s.
12. Báo số đo thật (thời lượng, dung lượng, độ to); chỗ chưa nghe bằng tai nói rõ "mới đo bằng máy". Hỏi người dùng luôn kèm a / b / c. Mỗi bước lớn xong nhắn một dòng tiến độ (lần đầu làm ≈ 40 phút).

## KOL của Freedom OS · người dẫn ảnh thật

- **KOL Freedom OS** (người dùng nêu tên KOL, gọi `/reel-tony` · `/reel-genie`, hoặc template AI Video Studio truyền `kol=<slug>`) → đọc `references/freedom-os-kol.md` trước bước 0. Mọi cấu hình riêng (giọng, người dẫn, công bố AI, nhạc nền, kênh đăng) nằm trong `~/Github/freedom_os/kol-reel/kol/<slug>/kol.json`; sau khi xuất **luôn lưu vào thư viện KOL**.
- **Người dẫn là ảnh thật** (`"nguoi_dan": "anh-that"`, vd Genie) → đọc `references/nguoi-dan-anh-that.md`.
- Mọi video (hoạt hình hay ảnh thật): có nhạc nền `assets/audio/bgm.wav` (HeyGen `search_audio_sounds` hoặc nhạc có giấy phép), ghi nguồn `NGUON-NHAC.md`.

## Quy trình

Đặt `K=<thư mục skill>` (vd `~/.claude/skills/mkt-reel-nhan-vat`) · `BO=<bộ nhân vật của người dùng>` (chưa có: `$K/nhan-vat-mau/bo`) · `HF=${REEL_PROJECTS:-$HOME/reel-projects}` · `P=$HF/<tên>` · `NHAP=<thư mục tạm>/<tên>` · `OUT=<THƯ MỤC VIDEO>/<YYYY-MM-DD>/<Chủ đề>`.

0. **Đọc** `thuong-hieu.md` + bảng lỗi `references/kinh-nghiem.md` + `references/khung-danh-sach.md`.
1. **Tải và soi video mẫu**
   ```bash
   bash $K/scripts/tai-video.sh "<link>" --ten <tên> --thu-muc $NHAP --caption $NHAP/caption-goc.txt
   ffmpeg -v error -y -i $NHAP/<tệp>.mp4 -ar 16000 -ac 1 $NHAP/mau.wav
   whisper-cli -m ~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin -l en -f $NHAP/mau.wav -osrt -of $NHAP/loi-mau   # mẫu tiếng Việt: -l vi
   ffmpeg -v error -y -i $NHAP/<tệp>.mp4 -vf "fps=1,scale=180:-1,tile=8x8" $NHAP/to-khung-%02d.jpg                    # tờ khung 1 hình / giây
   ```
   Đọc địa chỉ trên thanh URL từng mục (cắt vùng thanh địa chỉ, phóng to).
2. **Kiểm từng mục** — `gh api repos/<chủ>/<repo>` (sao, giấy phép, `pushed_at`, mô tả) + đọc README tìm điều kiện trả phí. Ghi giờ đếm sao.
3. **Báo người dùng 3 dòng** (giữ gì · đổi gì · phong cách) kèm a / b / c — mọi lựa chọn nằm trong thương hiệu của họ. Người dùng đã nói "làm luôn" thì chọn a và ghi rõ.
4. **Lời thoại** `$P/nguon/loi-thoai.txt` — đọc trước `references/khung-hook.md` (phần mở) và `references/khung-ke-chuyen.md` (thân, kết), viết xong chấm *Bảng kiểm* mục 5 của cả hai. Kiểu danh sách: đúng `4 + 2N` đoạn — 2 câu mở · mỗi mục "Số k: <tên>." + 1 câu mô tả · 2 câu kêu gọi. Xưng hô, câu kêu gọi theo `thuong-hieu.md`. Viết theo `references/viet-cho-may-doc.md`. Một sợi chỉ lợi ích từ hook tới câu cuối — không rẽ sang cấu hình, code. Đưa người dùng duyệt lời trước khi tạo giọng. Ghi **`$P/nguon/hook.md`**: công thức hook đã dùng · câu nào làm bước nào · vùng khoá cách mấy hoặc lý do bỏ · link video mẫu (mẫu: `references/vi-du/he-sinh-thai-openai/hook.md`).
5. **Giọng**
   ```bash
   python3 -I $K/scripts/lucylab-tts.py $P/nguon/loi-thoai.txt --ra $P/nguon/giong --speed 1.12 --kiem
   ```
   Ra `voice.wav` · `voice.srt` (một khối mỗi đoạn) · `kiem.txt` (whisper nghe lại). Chữ đọc sai → sửa cách viết, tạo lại. Lỡ ngắt giữa chừng → `--export-id <id>` tải lại, không tốn lượt mới.
6. **Dựng project**
   ```bash
   mkdir -p $HF && cd $HF && npx hyperframes init <tên> --example blank --resolution portrait --non-interactive
   bash $K/scripts/tai-san.sh $P
   mkdir -p $P/build $P/assets/nhan-vat $P/assets/logos $P/assets/web $P/assets/demo $P/assets/audio
   cp "$BO"/*.json $P/assets/nhan-vat/ && ls "$BO"/*.png | grep -v -- '-goc.png' | while read -r f; do cp "$f" $P/assets/nhan-vat/; done
   cp $P/nguon/giong/voice.wav $P/nguon/giong/voice.srt $P/assets/audio/
   bash $K/scripts/nhep-moi.sh $P/assets/audio/voice.wav $P/nguon/rhubarb.json
   cp $K/mau-build/dung.py $P/build/dung.py && cp $K/thuong-hieu.json $P/     # rồi sửa khối NỘI DUNG
   ```
   Logo, ảnh trang (`assets/web/r<k>.jpg`), ảnh sản phẩm (`assets/demo/d<k>.jpg`): bảng *Chuẩn bị tài sản* trong `khung-danh-sach.md`. Nhạc nền **tuỳ chọn**: đặt `$P/assets/audio/bgm.wav` (nhạc có giấy phép của người dùng, hoặc `npx hyperframes media-use resolve --type bgm …` nếu có tài khoản HeyGen); không có tệp thì video không có nhạc. Tư thế: chỉ dùng tư thế có khoá `<tư thế>-mieng-*` trong `vung.json`.
7. **Kiểm**
   ```bash
   cd $P && uv run -q --with numpy python3 build/dung.py && npx hyperframes check --json      # 0 lỗi; lỗi chồng chữ đọc "selector"
   npx hyperframes snapshot --at <giây> --no-end -o $NHAP/snap                                 # cảnh mở, giữa vài mục, chuyển cảnh, kêu gọi — mở xem từng ảnh
   ```
8. **So với video mẫu** — `bash $K/scripts/so-sanh.sh <mẫu.mp4> <bản mình> $NHAP/so-sanh.png 1.0:1.2 …` (8 cặp giây mẫu:mình), tự chấm theo bảng *8 điểm* trong `khung-danh-sach.md`, sửa trước khi giao.
9. **Xuất**
   ```bash
   npx hyperframes render --crf 21 -o $NHAP/<tên>-chinh.mp4
   bash $K/scripts/ghep-outro.sh $NHAP/<tên>-chinh.mp4 $NHAP/<tên>-ghep.mp4               # chưa có đoạn kết → chép nguyên
   mkdir -p "$OUT" && ffmpeg -v error -y -i $NHAP/<tên>-ghep.mp4 -c:v copy -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ar 48000 -c:a aac -b:a 192k -movflags +faststart "$OUT/<Chủ đề>.mp4"
   ffmpeg -v error -y -i "$OUT/<Chủ đề>.mp4" -frames:v 1 -q:v 2 "$OUT/Ảnh bìa.jpg"          # ảnh bìa = khung hình 0 (lớp BIA)
   python3 -I $K/scripts/dong-goi.py $P "$OUT" --skill mkt-reel-nhan-vat                    # Kịch bản.md + source/; mã 2 = thiếu nguon/hook.md
   open "$OUT/<Chủ đề>.mp4"                                                                 # Windows: start · Linux: xdg-open
   ```
   Bản render tạm → Thùng rác. Whisper nghe lại đoạn kết.
10. **Báo người dùng**: đường dẫn thư mục video (kèm danh sách tệp), thời lượng, dung lượng, độ to (LUFS), chỗ chưa nghe bằng tai, chỗ còn khác video mẫu, a / b / c bước tiếp.

## Kiểu video → lấy ví dụ ở đâu

`KIEU` đặt trong khối NỘI DUNG của `dung.py`. Kiểu khác `thay-the` thì chép khối NỘI DUNG từ ví dụ (mỗi ví dụ có `dung.py` · `loi-thoai.txt` · `hook.md`), rồi thay chữ.

| `KIEU` | Dùng khi | Ví dụ trong `references/vi-du/` |
|---|---|---|
| `thay-the` | N repo / công cụ thay N phần mềm trả phí (A → B, băng "ĐÃ HUỶ") | `9-repo-thay-phan-mem` (55,2 s) — khối NỘI DUNG mặc định của khuôn |
| `cong-cu` | N công cụ cho một việc (ô logo to giữa màn) | `7-skill-chong-ai-slop` (54,0 s) |
| `thiet-bi` | một công cụ điều khiển một thiết bị, N điểm (điện thoại / laptop trông thật: Codex vẽ màn xanh → `scripts/cat-thiet-bi.py`) | `artemis-dien-thoai-that` (35,2 s) |
| `ke-chuyen` | kể một chuyện thật theo chương (trước / sau, cách làm, vì sao an toàn) | `don-tv-buoi-chieu` (49,8 s) |
| `ke-chuyen` + khung `so` | giải thích một hệ sinh thái / sơ đồ N nhánh (cây mọc dần, máy quay lia theo nhánh) | `he-sinh-thai-openai` (159,3 s) |
| `buoc` | N bước làm trên một thiết bị (TV đổi màn theo bước, laptop + terminal, câu chốt an toàn) | `tv-3-buoc-claude-code` (42,7 s) |
| `ke-chuyen` + 5 khung riêng | video về app của chính người dùng, dùng ảnh chụp app (không video mẫu) | `famiu-choi-cung-con` (118,5 s) — **chép cả tệp `dung.py`**, 5 khung `dt` · `doi` · `gio` · `tin` · `hinh` chỉ có trong tệp này |

Ảnh vẽ bằng AI (thân máy, màn TV minh hoạ): `uv run -q --with pillow python3 $K/scripts/ve-anh.py --prompt <p.md> --ra <ra.png> --anh <ảnh bố cục>` (Codex CLI, gói ChatGPT; tên cũ trong nhật ký: `codex-anh.py`). Ảnh minh hoạ ghi "Ảnh minh hoạ", không chữ, không logo hãng — chữ đè bằng HTML.

## Đoạn kết 3 giây (tuỳ chọn, làm một lần)

Dựng một lần cho mỗi người dẫn: avatar + tên + nút màu chính "+ Theo dõi" được bấm → "✓ Đã theo dõi" + một câu kêu gọi + nhân vật vẫy chào nhép môi theo giọng đọc câu đó; 1080 × 1920, ≈ 3 giây, ≈ −16 LUFS.

```bash
uv run -q --with pillow python3 $K/scripts/dung-outro.py --bo $BO --thuong-hieu <thuong-hieu.json> --giong <câu-kết.wav> \
    --handle @<tên kênh> --cau 'Theo dõi để <lợi ích> | `<chữ khoá>` <phần còn lại>' --ra <outro.mp4>
```

Câu kết chuẩn của từng người dẫn ghi trong `thuong-hieu.json` (`cau_ket` · `cau_ket_doc` · `cau_ket_hien`) — tạo giọng từ `cau_ket_doc`, `dung-outro.py` tự lấy `cau_ket_hien`; đổi câu kết = sửa 3 khoá này rồi dựng lại đoạn kết. Lưu `$K/assets/outro.mp4` (một người dẫn) hoặc truyền `OUTRO=<tệp>` cho `ghep-outro.sh` (nhiều người dẫn) — tự ghép vào cuối video (hoà 0,3 giây). Chưa có thì bỏ qua.

## Thêm tư thế, dạng miệng, cảm xúc

`references/tao-nhan-vat.md` mục 12: vẽ tờ mới (Image 1 = tờ cũ, Image 2 = chân dung) → `scripts/cat-to.py` → `scripts/tao-prompt.py` + `scripts/ve-hang-loat.sh` → `scripts/khop.py --tu-the <mới>` → `scripts/soi.py` → chép vào bộ nhân vật, sửa bảng tư thế trong README của bộ.

## Cải tiến skill

Gặp lỗi mới hoặc người dùng đổi cách làm → thêm một dòng vào `references/kinh-nghiem.md` (bảng + *Nhật ký*) và sửa **đúng một chỗ** (khuôn · script · tệp này).

## Công cụ

`ffmpeg` · `uv` (Python) · Node + `npx hyperframes` (HeyGen, miễn phí) · Chrome · `whisper-cli` + mô hình `ggml-large-v3-turbo-q5_0.bin` · Rhubarb Lip Sync 1.14.0 · `codex` (Codex CLI đăng nhập ChatGPT — vẽ ảnh) · `yt-dlp` · `gh` (GitHub CLI) · tài khoản LucyLab. Skill HyperFrames (`npx skills add heygen-com/hyperframes`) cho tiếng hiệu ứng và tra cứu. Cách cài: `BAT-DAU.md`.

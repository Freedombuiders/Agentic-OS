---
name: kalodata-ra-video
description: Kalodata → video bán hàng chuyển đổi cao. Từ dữ liệu bán hàng thật của TikTok Shop (Kalodata), chọn video thắng theo ROAS, giải mã công thức bằng số đo (nhịp cắt, chữ/giây, giây giày lên chân, LUFS), viết kịch bản theo luật thương hiệu, sản xuất 100% AI trên 79AI hoặc Google Flow, tự kiểm rồi so lại với video gốc. Có 12 template dạng video đã chạy thật cho giày Bluewind German Trainer (mở hộp, cận tay lật đế, POV phối đồ, hai người trên sofa, soi chi tiết, trả lời bình luận, cầm sát mặt + chân từ sàn, hook lạ + lời dẫn có vần...). Dùng khi người dùng nói "làm video từ Kalodata", "học video bán chạy của đối thủ rồi làm lại", "giải mã công thức win", "video chuyển đổi cao cho sản phẩm X", "chạy thêm lượt video Bluewind", hoặc gọi tên skill.
---

# Kalodata → video chuyển đổi cao

Không đoán video nào hay. Học từ video **đã bán được thật**, đo công thức bằng số, làm lại cho đúng luật thương hiệu,
rồi đo lại thành phẩm xem có giống công thức không.

```
① Quét Kalodata → ② Chọn video thắng (ROAS) → ③ Giải mã bằng số → ④ Công thức + kịch bản
→ ⑤ Sản xuất AI (ảnh khoá → clip → dựng) → ⑥ Tự kiểm, so với video gốc, sửa → thư viện (chờ duyệt)
```

Chạy thật lần đầu: Bluewind German Trainer, 14–15/12/2026, 6 lượt, 12 video (V1–V12). Báo cáo từng lượt trong `references/`.

## Cần có

| Thứ | Dùng cho | Ghi chú |
|---|---|---|
| Skill `kalodata` (CLI `kalo.py`) + API key | ① ② tải video ③ | `kalo config` phải thấy `api_key`. Mỗi lệnh tốn điểm. **Không bấm "Tạo khoá"** trên Kalodata (vô hiệu key cũ) |
| 79AI (MCP `gommo`, token `~/.config/gommo/token`) | ⑤ ảnh khoá, clip có lời, giọng đọc | Omni Flash 1.2: 360 credit/giây. Hỏi người dùng trước mỗi lần tiêu credit |
| Google Flow qua `flow-mcp` | ⑤ clip rẻ (24–30 credit Flow/clip) | Tạo song song được (`parallel: true`) |
| Python có faster-whisper + opencv | `chep.py`, `kiem.py`, `dung.py` | Máy Windows: `~/.venvs/u40-asr/Scripts/python.exe -I` |
| ffmpeg | mọi bước video | |
| Bộ thương hiệu | ④ | Ảnh sản phẩm thật (hero, đế, màu 2), ảnh KOL (mặt, toàn thân), luật được/không được nói |

Đặt `S=~/.claude/skills/kalodata-ra-video/scripts`, `K="python3 ~/.claude/skills/kalodata/scripts/kalo.py"`,
`PY` = Python có whisper. Mọi lệnh Python chạy kèm `-I` và `PYTHONIOENCODING=utf-8`.

## ① Quét thị trường (khoảng 1 điểm Kalodata mỗi lệnh)

```bash
$K video rank --region VN --range last30Day --category <mã danh mục> --limit 50 --json > rank-<tên>.json
$K video rank --region VN --range last30Day --category <mã> --keyword "<từ khoá>" --limit 30 --json > rank-<tên>-kw.json
```
- Bluewind dùng danh mục 900488 Giày nữ, 900872 Sneaker nữ, 2151184 Sneaker thể thao; từ khoá "đức huấn", "đức",
  "german", "retro", "giày". Ra 238 video, 132 kênh.
- Mã danh mục: `$K video rank --help`, hoặc thử `--keyword` trước.

## ② Chọn video thắng: theo ROAS, không theo doanh thu

```bash
python -I $S/quet.py rank-*.json --roas 2.5 --min-dt 40
```
- **ROAS quảng cáo** (`ads_roas`) = tiền bán được trên 1 đồng ads. Doanh thu cao nhiều khi chỉ vì đốt nhiều ads.
- Lọc doanh thu ≥ 40 triệu: không lọc thì đầu bảng toàn video vài trăm view có ROAS 20 (số trần).
- Ưu tiên `ad_view_ratio` thấp: chính nội dung kéo người xem. `ad_revenue_ratio` = 80 là số trần, không phải số đo.
- Xem tiêu đề / ảnh, bỏ video khác ngành hàng. Bỏ dạng **xoay quanh giá** (đoán giá, "giá làm giật mình", "giỏ vàng rẻ")
  nếu thương hiệu cấm nói giá. Bỏ dạng **cần bằng chứng thật** (before/after chiều cao): làm bằng AI là bịa.
- Muốn làm video organic thì chọn theo view tự nhiên và GPM; muốn chạy ads thì chọn theo ROAS.
- Giữ 5–8 video để giải mã.

## ③ Giải mã bằng số

```bash
python -I $S/tai_video.py ~/.claude/skills/kalodata/scripts/kalo.py <id> <id> ... --ra videos
cd <thư mục làm việc> && $PY -I $S/giai_ma.py videos/*.mp4
```
- `tai_video.py` lấy link ngay trước khi tải (link sống ~5 phút), lỗi tần suất thì chờ 12 s thử lại, bỏ qua id đã có file.
- `giai_ma.py` ghi `giai-ma/<id>.json`: độ dài, số cảnh, giây mỗi cảnh, **chữ/giây**, giây bắt đầu nói, LUFS, lời theo
  câu; kèm `luoi-<id>.jpg` (1 khung/giây) và `hook-<id>.jpg` (3 s đầu, 4 khung/giây). Bỏ lời Whisper bịa khi chỉ có nhạc.
- Mở từng lưới khung, viết bảng **giây → hình → lời → vai trò** (mẫu: `references/luot4-giai-ma-roas.md` mục 2–3).
- Gom điểm chung thành luật. Luật đo được ở giày nữ VN (7 video ROAS 2,57–3,61):

| Luật | Có ở |
|---|---|
| Có hình/lời ngay 0,0 s, không chào hỏi | 7/7 |
| Sản phẩm chiếm ≥ 1/3 khung ngay khung đầu | 7/7 |
| Giày lên chân trong 5 s đầu | 5/7 |
| Lời chạy liền qua cảnh cắt | 4/4 video có lời |
| Nói ≥ 4 chữ/giây | 4/4 video có lời |
| Dài trên 40 s | 4/7 |

- So luật với video mình đã làm để biết lỗ hổng (Bluewind lượt 0–3: giày lên chân muộn, nói xong mới cắt, nói 3,5 chữ/giây).

## ④ Công thức + kịch bản: giữ cơ chế, đổi phần bị cấm

- Mỗi video thắng có một **cơ chế** (khung đầu lạ, mặt cạnh sản phẩm, bằng chứng cận, lời khuyên thật, vần đùa...).
  Giữ cơ chế, thay nội dung vi phạm luật. Ví dụ: dép nhét tiền (nói giá) → đế gum úp trên đĩa như bánh flan;
  "form nhỏ, tăng 1 size" (ngụ ý đã mang) → mẹo phối tất trắng cổ cao với jean.
- Chỉ dùng thông tin thật của sản phẩm. Mỗi clip tối đa 2 con số. KOL AI không nói đã mang/đã dùng.
- Viết kịch bản dạng bảng: giây thành phẩm | hình | lời | bám video gốc ở đâu. Mẫu: `templates/11-.../kich-ban.md`,
  `templates/12-.../kich-ban.md`.
- Chọn template gần nhất trong `templates/README.md`, chép `prompts.json` và `dung.json` rồi sửa.

## ⑤ Sản xuất

**Ảnh khoá** (79AI Nano Banana): khung đầu có KOL + sản phẩm đúng mẫu. Ảnh tham chiếu đưa vào `subjects`/`references`
(đưa vào `images` thì model bỏ qua). Ảnh do 79AI tạo đã có link CDN, dùng thẳng làm tham chiếu cho clip.

**Clip** (Omni Flash 1.2, 9:16, 720p): luật prompt đã kiểm qua 12 video:
- Đầu prompt: "Vertical 9:16 realistic smartphone video, one continuous shot with no cuts". Cuối: "No subtitles, no text".
- **Mỗi clip một động tác.** Hai động tác (đứng lên rồi bước, gõ chân rồi xoay) là hỏng nửa sau.
- Tả sản phẩm đầy đủ trong mọi prompt + "Do not redesign the shoes"; đặt ảnh sản phẩm hero **đầu** danh sách tham chiếu.
- Clip có lời: độ dài ≈ số chữ ÷ 3,9 + 0,8 s. Dài hơn lời thì Omni tự nói lặp câu.
- Muốn cùng phòng qua nhiều clip: lấy một khung của clip trước làm tham chiếu cho clip sau.
- Cảnh đế giày: làm clip cận đế riêng, đừng trông vào người mẫu lật giày (hay bị bỏ qua hoặc méo).
- Vật đặt sát vật có sẵn hay bị "nuốt": bày sẵn từ khung đầu, chỉ cho máy di chuyển.
- Hai người chung một khung trên Flow hay treo: tách mỗi người một clip.
- 79AI: `gommo_video_create` kèm `idempotency_key` riêng; chờ và tải bằng `$PY -I $S/may79.py cho <id_base> out.mp4 --phut 15`.
  Flow: `flow_generate` với `parallel: true`, tối đa 4 cảnh.

**Lời dẫn** (dạng không nhép môi): `gommo_tts_create`, model `eleven_v3_cheap` (0,35 credit/ký tự), giọng "Vy"
`zwB61aWIjhEvaXX7RPAC` (nữ miền Bắc), `speed` 1.15, thẻ `[excited]`. Công cụ này không nhân bản giọng mẫu.

**Dựng**:
- Có lời: `$PY -I $S/dung.py dung.json`: phụ đề từng chữ theo giọng, tô vàng `tu_khoa`, -14 LUFS, 1080×1920.
  Khoá `chen` thay hình bằng cảnh B tại giây `luc` (tiếng clip chính chạy liền): dùng để cắt sang chân/cận đúng chữ đang nói.
- Không lời: `$PY -I $S/dung_nhac.py dung.json` (nhạc + chữ to, khoá `y` đặt độ cao chữ).
- Lời dẫn + cắt nhanh: cắt hình theo mốc chữ của lời (`templates/12-.../cat_theo_loi.py`), rồi `dung.py` một clip.
- Nói chậm hơn video thắng thì tăng tốc 1,1–1,2 lần khi dựng (`atempo`, giữ cao độ).

## ⑥ Tự kiểm và so với video gốc (không bỏ bước này)

1. Từng clip: `$PY -I $S/kiem.py clip <mp4> --loi "<lời>"` (khớp lời, đọc số bằng chữ) và lưới 4 khung/giây: tay lạ,
   giày đổi mẫu, vật bay vào, chân bắt chéo. Đoạn lỗi thì cắt bỏ, chỉ làm lại khi cả clip hỏng.
2. Thành phẩm: `$PY -I $S/kiem.py thanh-pham <mp4>` (1080×1920, -14 LUFS, phụ đề một dòng không đè);
   dạng chữ trên hình thêm `--khung-nguyen`.
3. **Đo lại theo luật ở ③**: giây giày lên chân, chữ/giây (đếm chữ ÷ độ dài), số cảnh và giây mỗi cảnh
   (`ffmpeg -vf "select='gt(scene,0.2)',showinfo"`), chữ nói có khớp hình không. Lập bảng so với video gốc.
4. Lỗi chỉ cần dựng lại thì sửa luôn. Bluewind lượt 4–5 bắt được 3 lỗi kiểu này (giày lên chân ở 8,1 s; nói "hồng phấn"
   mà chỉ có hình be; chiếc hồng biến mất giữa hai cảnh), sửa không tốn credit.
5. Chưa nghe trực tiếp thì ghi rõ trong báo cáo.

## Giao

- Thư viện (nếu có hệ thống như Bluewind OS): mp4 + `poster.jpg` + `*.meta.json` gồm nguồn (link video gốc, số Kalodata),
  credit, QC, KOL, trạng thái "chờ duyệt".
- Báo cáo: kết quả, bảng so với video gốc, lỗi đã sửa, điểm còn yếu, chi phí, bước tiếp theo.
- Gắn nhãn "Nội dung do AI tạo" khi đăng. Không tự đăng, không chạy ads thay người dùng.
- Vòng sau: đăng thử 2 video cùng ngân sách nhỏ 3–5 ngày, so CTR, tỷ lệ xem 3 s, ROAS; video thắng thì làm biến thể,
  số liệu nạp lại vào ②–③.

## Chi phí đã đo (Bluewind)

| Máy | Một video | Ghi chú |
|---|---|---|
| 79AI, dạng nói 3 clip 10 s | 11.200–14.800 credit | 2 ảnh khoá 800 |
| 79AI, W1 người nói + cảnh chân | 16.200 credit | 2 ảnh Nano Banana Pro 1.800 |
| 79AI, W2 lời dẫn + 7 clip 4–5 s | 12.415 credit | giọng đọc 175 |
| Google Flow | 48–114 credit Flow | rẻ hơn khoảng 50 lần, tạo song song |
| Kalodata | khoảng 8,5 điểm một lượt quét + tải 8 video | |

## Tài liệu kèm

- `templates/README.md`: 12 dạng, học từ video nào, máy, credit, độ chắc ăn, lỗi hay gặp.
- `references/luat-va-bai-hoc.md`: toàn bộ bài học 6 lượt, gom theo bước.
- `references/luot0-*.md`, `luot1-3-*.md`, `luot4-*.md`: báo cáo gốc từng lượt (giữ nguyên số liệu Kalodata).

# Skill Reel có nhân vật hoạt hình dẫn — bắt đầu ở đây

*Gói chia sẻ bản 1.0 · 31/10/2026 · tác giả Tony Hoang.*

Bạn đưa link một Reel mẫu, AI làm ra Reel 9:16 của **bạn**: nhân vật hoạt hình vẽ từ ảnh chân dung của bạn đứng dẫn, **nhép môi theo giọng đọc**, chớp mắt, đổi tư thế và cảm xúc theo từng câu. Chữ khoá tô màu thương hiệu của bạn, có ảnh chụp trang thật, cuối video kêu gọi bình luận chữ khoá. Mỗi video ra một thư mục: MP4 + `Kịch bản.md` + `source/` để sửa hay làm bản tiếng Anh.

Tác giả đã làm thật 8 video bằng skill này (35–160 giây, kiểu danh sách repo, công cụ, kể chuyện, hướng dẫn từng bước, giải thích hệ sinh thái). Mỗi video ≈ 30–45 phút AI làm. Chi phí: phí giọng đọc LucyLab theo gói của bạn; vẽ ảnh dùng gói ChatGPT bạn đang có; mọi phần khác miễn phí.

## Trong gói có gì

```text
skill-reel-nhan-vat/
  BAT-DAU.md                  ← tệp này
  cai-dat.sh                  kiểm công cụ + cài skill
  mkt-reel-nhan-vat/          ← THƯ MỤC SKILL (cai-dat.sh chép vào ~/.claude/skills/)
    SKILL.md                  quy trình 10 bước + luật — AI đọc
    thuong-hieu.md · .json    thương hiệu của bạn (màu, tên, xưng hô) — điền một lần
    .env.mau                  mẫu khoá giọng LucyLab
    mau-build/                khuôn dựng video (dung.py) + xem-thu.html
    scripts/                  15 script: vẽ nhân vật, nhép môi, giọng, tải video mẫu, so mẫu, ghép đoạn kết, đóng gói
    references/               cách tạo nhân vật · bố cục · hook · kể chuyện · viết cho máy đọc · nhật ký lỗi · 7 ví dụ thật
    nhan-vat-mau/             bộ nhân vật mẫu (Tony Hoang, 20 tư thế) — CHỈ ĐỂ CHẠY THỬ
    assets/logos/             109 logo công cụ, có nguồn + giấy phép từng tệp
  du-an-mau/9-repo-thay-phan-mem/   project hoàn chỉnh — render ngay, không cần khoá
```

## 1. Cài công cụ (một lần)

Đã chạy thật trên **macOS (chip Apple) + Claude Code**. Linux, Windows (qua WSL) chưa thử — lệnh có thể khác.

```bash
brew install ffmpeg uv node python yt-dlp gh whisper-cpp
mkdir -p ~/.cache/whisper-cpp && curl -L -o ~/.cache/whisper-cpp/ggml-large-v3-turbo-q5_0.bin \
  https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin      # 574 MB
npm i -g @openai/codex && codex login          # đăng nhập tài khoản ChatGPT — để vẽ nhân vật
npx skills add heygen-com/hyperframes          # skill HyperFrames: tiếng hiệu ứng + tra cứu
gh auth login
```

**Rhubarb Lip Sync** (nhép môi, miễn phí): tải bản 1.14.0 cho máy mình ở <https://github.com/DanielSWolf/rhubarb-lip-sync/releases/tag/v1.14.0>, giải nén, thêm vào `~/.zshrc`:

```bash
export RHUBARB="$HOME/tools/Rhubarb-Lip-Sync-1.14.0-macOS/rhubarb"     # đường tới tệp rhubarb của bạn
```

Mac chip M cần Rosetta cho Rhubarb: `softwareupdate --install-rosetta`. Cần thêm: Chrome, Claude Code.

## 2. Cài skill

```bash
cd ~/Desktop/skill-reel-nhan-vat      # hoặc nơi bạn giải nén gói
bash cai-dat.sh                       # kiểm công cụ (✓ / ✗ kèm lệnh cài) rồi chép skill vào ~/.claude/skills
```

Rồi mở `~/.claude/skills/mkt-reel-nhan-vat/.env`, điền `LUCYLAB_API_KEY` và `LUCYLAB_VOICE_ID` (tài khoản LucyLab của bạn). Không gửi tệp `.env` cho ai.

## 3. Chạy thử ngay — không cần khoá, không cần nhân vật

```bash
cd ~/Desktop/skill-reel-nhan-vat/du-an-mau/9-repo-thay-phan-mem
uv run -q --with numpy python3 build/dung.py          # ra index.html từ khối NỘI DUNG
npx hyperframes check                                 # 0 lỗi
npx hyperframes render --crf 21 -o thu.mp4 && open thu.mp4
```

Ra video ≈ 52 giây "9 repo GitHub thay phần mềm trả phí" (không nhạc nền — xem mục 6). Thử đổi thương hiệu: chép `../../mkt-reel-nhan-vat/thuong-hieu.json` vào thư mục này, sửa `mau_chinh` (vd `"#E11D48"`) và `ten`, chạy lại 2 lệnh `dung.py` + `render` → mọi khối tím đổi sang màu của bạn.

## 4. Tạo nhân vật của bạn (một lần, ≈ 1 giờ kể cả duyệt ảnh)

Mở Claude Code ở thư mục bạn muốn lưu nhân vật (vd `~/reel-nhan-vat/`), gửi kèm 1 ảnh chân dung rõ mặt và gõ:

> Dùng skill mkt-reel-nhan-vat, tạo nhân vật hoạt hình của tôi theo references/tao-nhan-vat.md.

AI hỏi phiếu nhân vật (nét mặt, trang phục, màu thương hiệu, tính cách), vẽ 2 tờ × 6 tư thế qua Codex, bạn duyệt, rồi AI vẽ 8 dạng miệng + mắt nhắm cho từng tư thế, cắt miếng vá, soi, cho xem thử nhép môi. Không có Claude Code: kéo `mkt-reel-nhan-vat/references/tao-nhan-vat.md` vào ChatGPT và làm theo cách B trong đó.

## 5. Làm video đầu tiên

Trong Claude Code:

> /mkt-reel-nhan-vat làm video giống Reel này, nhân vật của tôi ở ~/reel-nhan-vat/bo: <link Reel mẫu>

Lần đầu AI hỏi thương hiệu của bạn (ghi vào `thuong-hieu.md`), rồi đi 10 bước: soi video mẫu → kiểm từng mục → báo 3 dòng kèm a / b / c → viết lời (bạn duyệt) → giọng → dựng → kiểm → so với mẫu → xuất → báo. Project nằm ở `~/reel-projects/<tên>/`.

## 6. Lưu ý

- **Nhân vật mẫu Tony Hoang chỉ để chạy thử.** Video đăng công khai dùng nhân vật của bạn.
- **Nhạc nền không kèm.** Đặt `assets/audio/bgm.wav` (nhạc bạn có quyền dùng) vào project nếu muốn có nhạc; không có thì video vẫn render, chỉ không có nhạc.
- **Đoạn kết 3 giây** (avatar + "Theo dõi"): tự dựng một lần, lưu `~/.claude/skills/mkt-reel-nhan-vat/assets/outro.mp4` — xem `SKILL.md` mục *Đoạn kết*. Chưa có thì bỏ qua.
- **Video mẫu chỉ để học khung** — lời tự viết, hình tự dựng, mọi điều nói phải kiểm là đúng.
- Logo các hãng thuộc về hãng — dùng để nhận diện công cụ, không làm như quảng cáo của hãng. Tiếng hiệu ứng: thư viện Pixabay qua skill HyperFrames. `khung-hook.md`, `khung-ke-chuyen.md`: ghi chép của tác giả về framework của Kallaway.
- Giọng trong `du-an-mau` là giọng LucyLab tác giả đã tạo cho video đó — dùng để chạy thử.

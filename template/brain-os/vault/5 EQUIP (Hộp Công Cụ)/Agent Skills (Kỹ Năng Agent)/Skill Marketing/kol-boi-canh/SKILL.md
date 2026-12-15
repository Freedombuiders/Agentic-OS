---
name: kol-boi-canh
description: Tạo ảnh bối cảnh quay video (9:16 TikTok/Reels/Shorts, 16:9 YouTube) giữ đúng khuôn mặt của nhân vật KOL trong app AIOS-Lite (KOL Studio), tạo giọng đọc mp3 bằng ElevenLabs, xem/sửa thông tin nhân vật. Dùng khi người dùng nói "tạo cảnh", "bối cảnh", "ảnh KOL", "ảnh của tôi ngồi ô tô / chạy bộ / bàn làm việc…", "chuẩn bị cảnh quay", "giọng đọc", "đổi kiểu tóc/trang phục của nhân vật", hoặc nhắc tên nhân vật (mặc định "Tony Hoang"). Ảnh tạo bằng Codex image_gen (gói ChatGPT) qua app, không đăng đi đâu.
---

# Bối cảnh KOL (kol-boi-canh)

App AIOS-Lite giữ **một nguồn duy nhất** cho nhân vật: ảnh khuôn mặt, ngoại hình, kiểu tóc, **chỉnh sửa cho đẹp** (da sạch mụn…), **quy tắc hình ảnh** (bảng màu, không logo…) và giọng ElevenLabs. Mỗi lần tạo ảnh, app tự ghép các thông tin đó vào prompt và gửi kèm ảnh khuôn mặt. Vì vậy:

- **Không tự viết lại ngoại hình hay khuôn mặt trong prompt.** Chỉ mô tả cảnh: nơi, hành động, trang phục, ánh sáng.
- Người dùng muốn đổi thông tin nhân vật ("đổi tóc thành vuốt ngược", "cho da sáng hơn") thì **sửa trong app** bằng `kol.sh set`, hoặc chỉ họ tab **Nhân vật**. Lần tạo sau tự dùng thông tin mới.

Công cụ: `~/.claude/skills/kol-boi-canh/scripts/kol.sh` (gọi API của app ở `http://127.0.0.1:4380`; đổi bằng biến `KOL_API`). Ảnh và mp3 tải về thư mục `$OUT` (mặc định `./kol-out`; nên đặt vào scratchpad hoặc thư mục người dùng chỉ định).

## Quy trình

1. **Kiểm app + nhân vật.** `kol.sh show "Tony Hoang"`. Nếu báo app chưa chạy, bảo người dùng mở AIOS-Lite và chạy `npm run dev`. Đọc kỹ `hair`, `retouch`, `visualRules` để không mô tả ngược lại.
2. **Chọn cảnh.** `kol.sh scenes` liệt kê cảnh có sẵn: `o-to`, `chay-bo`, `ban-lam-viec`, `podcast`, `van-phong`, `san-khau`, `quan-ca-phe`. Cảnh không có trong danh sách thì dùng `tu-viet` + `--custom "<mô tả tiếng Anh>"`. Muốn thêm chi tiết vào cảnh có sẵn thì vẫn dùng `--custom`.
3. **Tỉ lệ.** `9:16` cho TikTok/Reels/Shorts (người ở giữa, chừa chỗ phụ đề), `16:9` cho YouTube. Không nói thì làm cả hai: `9:16,16:9`.
4. **Tạo.** `kol.sh gen "Tony Hoang" o-to 9:16,16:9 [--outfit "..."] [--note "..."]` → in id từng ảnh. Mỗi ảnh khoảng 2–4 phút, app chạy lần lượt từng ảnh.
5. **Chờ.** Chạy `kol.sh wait <id> <id>…` **ở chế độ nền** (run_in_background) để không bị chặn. Không dùng `sleep` ở foreground.
6. **Xem.** `OUT=<thư mục> kol.sh fetch "Tony Hoang" <tag-cảnh> <số ảnh>` tải ảnh mới nhất về. Mở bằng Read để tự kiểm (mặt có giống không, có chữ/logo/xanh lá không), rồi `open -a Preview` cho người dùng xem. Nhắc họ ảnh cũng nằm ở app: `http://127.0.0.1:5173/m/kol/<id>?tab=scenes`.
7. **Lỗi.** `failed` với lỗi mạng (stream disconnected, broken pipe…) thì chạy lại đúng lệnh `gen` một lần. Lỗi 409 hết hạn mức ChatGPT trong ngày thì báo thẳng, không đổi model.

## Giọng đọc

- `kol.sh voice "Tony Hoang" "<lời đọc>"` → file mp3 (tối đa 5000 ký tự), lưu cả trong app ở tab **Giọng & video**.
- Cần voice ID ElevenLabs trong app (tab Giọng & video) và khoá ElevenLabs ở Kết nối › Integrations. Thiếu thì chỉ người dùng chỗ điền, không tự đoán ID.

## Sửa thông tin nhân vật

`kol.sh set "Tony Hoang" <trường> "<giá trị>"`. Các trường: `hair`, `skin`, `face`, `eyes`, `body`, `marks`, `signatureLook`, `retouch`, `visualRules`, `styleKeywords` (danh sách cách nhau bằng dấu phẩy). Viết giá trị bằng tiếng Anh, cụ thể. Đọc lại bằng `show` rồi báo người dùng đã đổi gì.

## Luật

- Nhân vật dựng từ người thật (`identitySource: licensed`) là chính người đó. Không tạo cảnh khẳng định chuyện chưa xảy ra như thể là thật (giải thưởng, gia đình, tài sản…) trừ khi người dùng yêu cầu đúng như vậy. Ảnh/video đăng ra ngoài phải kèm dòng công bố AI trong hồ sơ nhân vật.
- Không có gì được đăng từ app. Không nói một video "đã lên".
- Không logo, không chữ đọc được trong cảnh.
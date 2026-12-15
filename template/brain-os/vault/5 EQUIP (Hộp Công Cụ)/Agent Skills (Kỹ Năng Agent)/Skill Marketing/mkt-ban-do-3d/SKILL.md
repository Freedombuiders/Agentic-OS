---
name: mkt-ban-do-3d
description: "Làm video bản đồ 3D trên ảnh vệ tinh, khổ ngang 16:9 (khoảng 1–2 phút), có giọng LucyLab của Hoàng. Máy quay bay theo lời đọc, có thẻ số, phụ đề, HUD, đoạn kết Tony Hoang. Có 5 dạng. (1) `tuyen`: bay dọc tuyến hạ tầng (đường sắt, metro, cao tốc), đoàn tàu 3D chạy trên cầu cạn, đếm ga/km/tốc độ. (2) `du-an`: review một dự án bất động sản, ranh giới phát sáng, nhà 3D, máy quay bay vòng quanh. (3) `ket-noi`: tiện ích quanh dự án, vòng bán kính 1/3/5 km, đường lái xe vẽ dần tới trường, bệnh viện, siêu thị, ga, kèm số phút. (4) `so-sanh`: 2–4 dự án trên một bản đồ. (5) `don-song`: dự án đặt cạnh tuyến hạ tầng sắp mở. Dữ liệu miễn phí: OpenStreetMap (Overpass, Nominatim), OSRM, ảnh vệ tinh Esri, nhà 3D OpenFreeMap. Dựng bằng MapLibre + Three.js, chụp từng khung bằng puppeteer (3 trình duyệt song song), ghép bằng ffmpeg. Mỗi video một thư mục Drive \"Hoang Video/<ngày>/<chủ đề>/\". Đăng fanpage qua Rocket khi Hoàng bảo. Dùng khi Hoàng nói \"làm video bản đồ 3D\", \"bay dọc…"
---

Làm video bản đồ 3D trên ảnh vệ tinh, khổ ngang 16:9 (khoảng 1–2 phút), có giọng LucyLab của Hoàng. Máy quay bay theo lời đọc, có thẻ số, phụ đề, HUD, đoạn kết Tony Hoang. Có 5 dạng. (1) `tuyen`: bay dọc tuyến hạ tầng (đường sắt, metro, cao tốc), đoàn tàu 3D chạy trên cầu cạn, đếm ga/km/tốc độ. (2) `du-an`: review một dự án bất động sản, ranh giới phát sáng, nhà 3D, máy quay bay vòng quanh. (3) `ket-noi`: tiện ích quanh dự án, vòng bán kính 1/3/5 km, đường lái xe vẽ dần tới trường, bệnh viện, siêu thị, ga, kèm số phút. (4) `so-sanh`: 2–4 dự án trên một bản đồ. (5) `don-song`: dự án đặt cạnh tuyến hạ tầng sắp mở. Dữ liệu miễn phí: OpenStreetMap (Overpass, Nominatim), OSRM, ảnh vệ tinh Esri, nhà 3D OpenFreeMap. Dựng bằng MapLibre + Three.js, chụp từng khung bằng puppeteer (3 trình duyệt song song), ghép bằng ffmpeg. Mỗi video một thư mục Drive "Hoang Video/<ngày>/<chủ đề>/". Đăng fanpage qua Rocket khi Hoàng bảo. Dùng khi Hoàng nói "làm video bản đồ 3D", "bay dọc tuyến …", "toàn cảnh tuyến metro / đường sắt / cao tốc …", "làm video như Đình Văn Media", "review dự án … trên bản đồ", "video tiện ích quanh dự án", "so sánh mấy dự án trên bản đồ", "dự án đón sóng hạ tầng", "map 3D", hoặc gửi video mẫu flyover bản đồ vệ tinh. Skill marketing (tiền tố mkt-). Không dùng cho Reel 9:16 motion graphic (reel-motion-video) hay mind map vẽ tay (mkt-mindmap-ve-tay).

# Video bản đồ 3D trên ảnh vệ tinh

**Làm thật lần đầu ngày 11/11/2026:** video *Đường sắt cao tốc Hà Nội – Hạ Long*.
- Dài 104 giây, 3.052 khung.
- Đã đăng lúc 20:19 cùng ngày: https://www.facebook.com/reel/2993319377708004/
- Tệp ở Drive `Hoang Video/2026-11-11/Đường sắt cao tốc Hà Nội – Hạ Long/`.
- Video mẫu: Reel *Toàn cảnh tuyến Metro Số 2 qua 3D Map* của trang Đình Văn Media (`facebook.com/reel/2006277163341904`).

Hoàng tạo skill ngày 11/11/2026: "tao 1 skill de tao ra map nhu vay ? tao them cac dang khac cho rieng viec reviw bds".

| Cần | Ở đâu |
|---|---|
| Khuôn dựng: một trang HTML cho mọi dạng, chỉ đổi dữ liệu | [`engine/ban-do.html`](engine/ban-do.html) · `render.mjs` · `thu.mjs` |
| 5 dạng video: lớp dữ liệu, khung lời, kiểu máy quay, luật nội dung BĐS | [references/dang-video.md](references/dang-video.md) — **đọc trước khi viết kịch bản** |
| Số đo, lỗi đã gặp | [references/kinh-nghiem.md](references/kinh-nghiem.md) |
| Câu lệnh mẫu làm quà cho chữ khoá BẢN ĐỒ | [references/cau-lenh-mau.md](references/cau-lenh-mau.md) |
| Mẫu đầy đủ đã chạy thật | `vi-du/ha-noi-ha-long/` (dạng `tuyen`) · `vi-du/du-an-ocean-park/` (dạng `du-an` + `ket-noi`, chạy thử chưa có giọng) |

## Luật — không được phá

1. **Luật chung của `reel-motion-video` áp nguyên.** Đọc mục *Luật* trong `.claude/skills/reel-motion-video/SKILL.md`:
   - video mẫu chỉ để học khung;
   - lời tự viết theo Giọng Văn Tony (xưng Tony, gọi anh chị);
   - mọi con số kiểm ở nguồn và ghi link;
   - Hoàng duyệt lời trước khi tạo giọng;
   - mỗi video một thư mục Drive;
   - kết bằng đoạn kết 3 giây;
   - không đăng khi Hoàng chưa bảo, caption Hoàng duyệt trước;
   - chỉ dùng API trả phí LucyLab và ElevenLabs;
   - quà cho chữ khoá đưa lên trang `tranvanhoang.com/tai-lieu` (luật 12);
   - hỏi Hoàng luôn kèm a / b / c.
2. **Dữ liệu bản đồ chỉ lấy từ nguồn miễn phí, không cần khoá.** Gồm OpenStreetMap (Overpass, Nominatim), OSRM, ảnh vệ tinh Esri World Imagery, nhà 3D OpenFreeMap. Trên hình luôn có dòng ghi nguồn: "Ảnh vệ tinh: Esri, Maxar · … OpenStreetMap · Minh hoạ". Không dùng Google Maps, Mapbox hay Cesium có khoá.
3. **Số đo từ bản đồ chỉ là minh hoạ.** Chiều dài tuyến, ha ranh giới, phút lái xe đo trên OSM/OSRM chỉ dùng để đặt hình. Số nói trong lời phải lấy từ báo, quyết định hoặc chủ đầu tư. HUD đếm km theo số chính thức (`km_that`). Vị trí ga hay ranh giới gần đúng thì ghi "vị trí gần đúng".
4. **Số tiến độ phải mới nhất có ngày.** Tìm lại ngay trước khi tạo giọng, rồi tìm lại lần nữa trước khi đăng. Video Hà Nội – Hạ Long suýt đăng số mặt bằng 25,8% của tháng 7, trong khi tới 20/10 đã là 80,7%. Phát hiện ra thì sửa đúng câu đó bằng `tao-giong.py --cau N`, không làm lại cả giọng.
5. **Review bất động sản:** không hứa lợi nhuận, phải có điểm trừ, giá ghi kèm ngày. Video hợp tác ghi "Hợp tác". Chi tiết ở `references/dang-video.md`, mục *Luật nội dung BĐS*.
6. **Brand Tony Hoang:**
   - nền navy `#131628`, tím `#6F00FF` (≤ 10%), `#C9A7FF` trên nền tối, chữ trắng, một font Be Vietnam Pro;
   - nhãn "TONY HOANG / AI & GROWTH" ở góc trái trên;
   - phụ đề 46 px đậm trong hộp navy;
   - chữ không phát sáng; tuyến và viền vùng được phát sáng.
   - Khuôn đã làm sẵn những thứ trên, không đổi màu theo video mẫu.
7. **Không sửa `engine/ban-do.html` cho riêng một video.** Mọi thứ riêng nằm trong `canh.json` và `kich-ban.json`. Cần tính năng mới thì sửa khuôn trong skill, chạy lại `vi-du/ha-noi-ha-long` để chắc không hỏng, rồi ghi nhật ký.

## Quy trình

Đặt biến trước:
```bash
K=<vault>/.claude/skills/mkt-ban-do-3d
P=<project>        # Windows: scratchpad hoặc ~/Developer/hyperframes-projects/ban-do-<tên>; Mac: ~/Developer/hyperframes-projects/ban-do-<tên>
```

**0. Đọc brand và chọn dạng.** Đọc 3 note brand (như bước 0 của `reel-motion-video`) và `references/dang-video.md`. Video mẫu (nếu có) tải bằng `mkt-tai-video`, nghe bằng faster-whisper medium (Windows) hoặc whisper-cli (Mac) để học khung. Hỏi Hoàng a / b / c nếu chưa rõ dạng, khổ hay giọng.

**1. Lấy dữ liệu.**
```bash
bash $K/scripts/khoi-tao.sh $P [vi-du/ha-noi-ha-long]
python -X utf8 -I $K/scripts/lay-tuyen.py --tim "<tên tuyến>"            # tìm relation
python -X utf8 -I $K/scripts/lay-tuyen.py --relation <id> --ten … --km-that … --tau --cau --ga "Tên|Phụ|lat,lon" … --ra $P/tuyen.json
python -X utf8 -I $K/scripts/lay-du-an.py --tim "<tên dự án>" --ten … --phu … --vong 1,3,5 --duong 5 --ra $P/du-an.json
```
- Gộp các tệp trên thành `$P/canh.json`, thêm `hud`, `ghi_chu`, và `nha_3d` nếu là dạng BĐS.
- Đọc phần script in ra:
  - ga nào cách tuyến hơn 1 km thì ghi "vị trí gần đúng";
  - tuyến có chỗ hở là OSM thiếu đoạn;
  - tiện ích lấy về có thể sai tên hoặc đã đóng cửa, nên lọc tay.

**2. Lời thoại.**
- Viết `loi-hien.txt` (chữ hiện trên phụ đề, giữ chữ số) và `loi-thoai.txt` (chữ cho máy đọc: số viết bằng chữ, tiếng Anh viết theo âm, theo mục *Viết cho máy đọc* của `reel-motion-video`). Hai tệp có **cùng số đoạn**, mỗi câu một đoạn.
- Ước độ dài: số ký tự ÷ 22,8 + 0,3 giây mỗi đoạn.
- Đưa Hoàng duyệt kèm phần tự chấm (hook 3 bước, vùng khoá, nguồn từng số) và chụp vài khung thử (bước 4, chạy `lam-timeline.py --khong-giong 90` trước).

**3. Giọng.** `python -X utf8 -I $K/scripts/tao-giong.py $P` → `giong/voice.wav` + `voice.srt`.
- Nghe lại bằng whisper, chỗ nghi thì nhờ Hoàng nghe bằng tai.
- Sửa một câu: `tao-giong.py $P --cau N cau.txt`.

**4. Kịch bản máy quay.**
- Viết `kich-ban.json` (cú pháp ở đầu `scripts/lam-timeline.py` và trong `dang-video.md`), rồi chạy:
```bash
python -X utf8 -I $K/scripts/lam-timeline.py $P
bash $K/scripts/chup-thu.sh $P 4 10 24 31 46 62 82 98     # → $P/thu/to.jpg, đọc ảnh để soi
```
- Soi những lỗi hay gặp: nhãn bị HUD che hoặc tràn mép (lùi `z` 0,3), cầu hoặc tàu quá to ở zoom giữa, chữ chồng nhau, ô ảnh vệ tinh đen.
- Sửa cho tới khi cả tờ đều ổn.

**5. Render.** `bash $K/scripts/render.sh $P` (chạy nền). Khoảng 0,15 giây mỗi khung khi chạy 3 trình duyệt, tức 100 giây video mất khoảng 2,5 phút.
- Sửa sau khi đã render: xoá các khung từ giây đổi trở đi rồi chạy lại. Script chỉ làm những khung còn thiếu.
- Lấy vài khung ở đoạn bay nhanh ghép thành một tờ để kiểm.

**6. Ghép.** `bash $K/scripts/ghep.sh $P "<Drive>/Hoang Video/<ngày>/<chủ đề>" "<chủ đề>"`. Ra 3 bản:
- bản chính 1080p, có đoạn kết 16:9;
- bản `(25MB)` 720p;
- `$P/dang.mp4` (khoảng 95 MB, dưới 200 MB) để tải lên Rocket.

Âm lượng mục tiêu khoảng −16 LUFS. Mở video cho Hoàng xem (Windows: `Start-Process "<mp4>"`; Mac: `open`).

**7. Đóng gói Drive.**
- `Kịch bản.md` gồm: công thức hook, lời, bảng nguồn có link và ngày, caption nháp, cách render lại, mục *Tin nhắn riêng* nếu có chữ khoá.
- `source/` gồm `canh.json`, `kich-ban.json`, `timeline.json`, `loi-*.txt`, `giong/voice.srt` + `voice.wav.m4a`, và các tệp khuôn. Không chép thư mục `khung/` hay `node_modules`.
- Làm lại thì bản cũ đổi tên thành `(v1)`.

**8. Đăng** (chỉ khi Hoàng bảo; caption Hoàng duyệt trước):
1. Tìm lại số tiến độ lần cuối (luật 4).
2. `list_social_accounts` → fanpage **Tony Hoang AI For Business Growth** = `11776306019401728` (mã Rocket đổi ngày 11/11/2026; page_id Facebook vẫn là `704841222706761`).
3. `prepare_media_upload` (`dang.mp4`) → `curl -X PUT` kèm đúng các header được trả về → `finalize_media_upload`.
4. `schedule_post` với `confirm=false`, `publishNow: true`, caption ở `baseText`, `targets: [{socialAccountId, postType: "video", settings: {title}}]`.
5. Đưa Hoàng duyệt caption (AskUserQuestion, có ô xem trước).
6. Gọi lại cùng `requestKey` với `confirm=true`.
7. Khoảng 1–2 phút sau `get_post` → `permalink`.
8. Ghi link vào `Kịch bản.md`.

**9. Quà chữ khoá.** Video có "Bình luận <CHỮ KHOÁ>" thì làm theo luật 12 của `reel-motion-video`: thêm mục vào `tranvanhoang.com/lib/data/tai-lieu.ts`. Push chỉ khi Hoàng bảo. Cài luật tự trả lời bình luận (`create_comment_automation`) khi Hoàng duyệt.

## Máy Windows (đã chạy 11/11/2026)

- Python: chạy `python -X utf8 -I` để console in được chữ Việt. Riêng faster-whisper nằm ở user-site nên chạy **không có** `-I`.
- Chrome ở `C:/Program Files/Google/Chrome/Application/chrome.exe`, cờ `--use-angle=d3d11`. Trên Mac khuôn tự đổi sang `--use-angle=metal`.
- Drive ở `G:/My Drive/Hoang Video/`. Đoạn kết 16:9: `00 Dùng chung/TH_YouTube_Outro-Theo-Doi_16x9_v01_20261030.mp4`.
- Nhạc nền mặc định: `~/Developer/hyperframes-projects/vibe-coding-ve-tay/assets/audio/bgm.wav` (166 giây), âm lượng 0.15.
- Git Bash: Nominatim gọi bằng Python urllib, không gọi bằng curl, vì chữ Việt trong URL bị hỏng thành kết quả ở Tây Tạng.

## Cải tiến skill

Gặp lỗi mới hoặc Hoàng đổi cách làm:
1. Ghi một dòng vào `references/kinh-nghiem.md`, mục *Nhật ký*.
2. Sửa **đúng một chỗ** (script, khuôn hoặc tệp này).
3. Ghi System Update Log trong `README-10XOS.md` (luật 8.7).
# Social Analytics: đồng bộ nội dung, ghép với Obsidian, đo hook và traffic

Ngày lập: 01/12/2026. Vai: trưởng marketing kiêm phân tích. Trạng thái: đề xuất, chờ chủ chốt 4 câu ở mục 9.

## 1. Hiện trạng (đã kiểm, không đoán)

| Thứ | Thực tế |
|---|---|
| `/social` | Chỉ đếm bài đăng/ngày, sắp đăng, lỗi, tin nhắn đã gửi. Không có số đo bài |
| Nguồn dữ liệu | Rocket AI. `list_social_accounts` trả 5 Page Facebook, chưa nối Instagram, YouTube. TikTok Rocket không hỗ trợ |
| Số đo bài | **Không có.** `list_page_posts` (gọi thử 01/12, Page Tony Hoang, 100 bài) chỉ trả `id, message, createdTime, permalinkUrl`. Vì vậy `learn/metrics.ts` luôn nhận rỗng, task P5.6 (insights) chưa làm |
| SQLite | `mkt_posts` 242 bài Facebook (08/2025 → 30/11/2026). `learn_post_index` = 0, module Học chưa ghi chú nào |
| Kho trong app | `data/brain` (32 file mẫu). Module Học định ghi vào `noi-dung/bai/` với `loai: bai-dang` |
| Kho thật của chủ | `~/Developer/GitHub/tony-brain` (8.000 file). Nội dung ở `90 CONTENT/` |
| Hệ đăng bài trong Obsidian | Đã thiết kế từ 14/09: `Xưởng Content/` (nội dung gốc, 8 file) → `Đăng Bài/` mỗi kênh một file `type: dang-bai` với `up, kenh, loai, tru, dang, ngay_dang, link_dang, post_id, view_72h, view_7d, comment_72h, comment_7d, nhan, status`. `00 Đăng Bài Registry.base` đọc frontmatter. Luật nhãn R1: A = view ≥ 3× trung vị 30 bài gần nhất cùng kênh, C = dưới 1/3 |
| Hệ đó có chạy không | **Không.** 6 file `dang-bai`, cả 6 `status: cho-dang`, chưa điền số nào. Nhật Ký Content ghi "skill Composio riêng, chưa tồn tại" |

Kết luận: chủ đã có phương pháp đúng (một file mỗi lần đăng, nhãn theo trung vị từng kênh). Nó chết vì phải điền tay. Hai hệ đang lệch nhau (app ghi `noi-dung/bai` trong kho mẫu, chủ dùng `Đăng Bài/` trong `tony-brain`). Việc cần làm là **tự động hoá đúng hệ của chủ**, không đẻ thêm hệ thứ ba.

## 2. Nguyên tắc

1. Obsidian là nơi chủ đọc và viết. SQLite là nơi lưu chuỗi số theo thời gian. Ghi chú chỉ nhận số đã chốt ở mốc (72h, 7d, 28d) và một khối máy quản lý; phần chủ viết giữ nguyên từng byte (dùng lại `learn/fm.ts`: `setKeys`, `setBlock`).
2. Giữ đúng tên khoá chủ đã chọn (`view_72h`, `nhan`…) để Base của chủ chạy tiếp, không đổi tên.
3. So sánh luôn chuẩn hoá theo nền của kênh (trung vị 30 bài gần nhất cùng kênh, cùng định dạng). Số tuyệt đối giữa TikTok và Facebook không so được.
4. Số đếm bài/ngày là chỉ số đầu vào. Báo cáo chính là chỉ số đầu ra: giữ chân, chia sẻ, follow, click, tin nhắn, lead, đơn.
5. Thiếu số thì để trống, không ghi 0 (module Học đã theo luật này).
6. Nguồn miễn phí trước (API chính thức), dịch vụ trả phí (Apify, Treg) chỉ làm dự phòng.

## 3. Mô hình dữ liệu

```
Nội dung gốc (Xưởng Content/*.md)          content_id, hook, kieu_hook, tru, dang, loai
   │ 1 ─── n
   ▼
Lần đăng (Đăng Bài/*.md, type: dang-bai)   kenh, post_id, link_dang, ngay_dang, nhan
   │ 1 ─── 1 (khoá ghép)
   ▼
Bài trên nền tảng (mkt_posts, SQLite)      platform, external_post_id, permalink, text
   │ 1 ─── n
   ▼
Ảnh chụp số đo (mkt_post_metrics, SQLite)  captured_at, age_h, views, reach, avg_watch_s, ...
   │
   ▼
Traffic & chuyển đổi (SQLite)              utm_content = content_id → phiên web, tin nhắn, lead, đơn
```

Bảng mới (migration 016):

- `mkt_post_metrics(post_id, captured_at, age_h, milestone, views, reach, impressions, views_3s, avg_watch_s, watch_ratio, likes, comments, shares, saves, follows, profile_visits, link_clicks, raw_json)`. Mỗi lần đồng bộ thêm một dòng (không ghi đè): ra được đường cong tăng trưởng của từng bài. Cột `milestone` đánh dấu dòng gần mốc 1h/6h/24h/3d/7d/28d nhất (giữ mốc của `learn/format.ts`).
- `mkt_channel_daily(channel_id, day, followers, follows_gained, profile_visits, views, reach, link_clicks)`: số cấp kênh, để thấy kênh lớn lên.
- `content_links(post_id, note_path, content_id, method, confidence, confirmed_at)`: kết quả ghép. `method` = `post_id | link | ma | utm | fuzzy | tay`.
- `mkt_traffic_daily(day, source, medium, campaign, content, sessions, engaged_sessions, conversions)`: từ GA4 hoặc Umami.
- `mkt_attribution(event_id, kind[message|lead|order], content_id, channel, at, ref_raw)`: tin nhắn hay lead có dấu nguồn.

## 4. Ghép bài đăng với ghi chú Obsidian

### Khoá ổn định

Thêm vào nội dung gốc một khoá `content_id` ngắn, dạng `C2609-14a` (năm tháng, ngày, chữ thứ tự). App tự sinh và ghi vào frontmatter khi thấy note `Xưởng Content` chưa có. File `Đăng Bài/` kế thừa qua `up`.

### Thứ tự ghép (dừng ở tầng đầu tiên khớp)

| Tầng | Cách | Độ tin |
|---|---|---|
| 1 | `post_id` hoặc `link_dang` trong note khớp `external_post_id` / `permalink` | Chắc chắn |
| 2 | Bài lên lịch qua app: app biết note nguồn lúc đăng, ghi luôn `post_id`, `link_dang`, `ngay_dang`, `status: da-dang` vào note | Chắc chắn |
| 3 | Mã trong bài: `utm_content=C2609-14a` ở link, hoặc `?ref=C2609-14a` ở link m.me | Chắc chắn |
| 4 | Gần đúng: cùng kênh, ngày đăng lệch ≤ 3 ngày, độ giống chữ (câu đầu caption so với `hook` + thân note, trigram/Jaccard sau khi bỏ dấu) ≥ 0,6 | Đề xuất, chủ bấm xác nhận |
| 5 | Chủ chọn tay trong hàng "Chờ ghép" | Tay |

Tầng 4 không bao giờ tự ghi vào note; nó vào hàng "Chờ ghép" ở `/social`. Bài không có note nguồn (như loạt reel trích lời Naval, Zuckerberg) vẫn được đo, gắn nhãn "không có note" và có nút "Tạo note Đăng Bài" sinh file theo mẫu của chủ.

### Ghi ngược vào note

Khi có số ở mốc: điền `view_72h`, `comment_72h`, `view_7d`, `comment_7d`, `nhan` (A/B/C theo luật R1), `status: da-dang → da-chot` sau 7 ngày. Thêm khoá mới chỉ khi cần: `hook_rate_72h`, `giu_chan_72h`, `share_7d`, `follow_7d`, `click_7d`, `lead_7d`. Khối `<!-- aios:begin so-do -->` hiện bảng các mốc và đường cong. Note nội dung gốc nhận khối tổng hợp mọi kênh của nó.

## 5. Lấy số từng nền tảng

Chi tiết API và chỉ số đã kiểm: xem mục 10 (nghiên cứu).

| Nền tảng | Đường lấy số | Ghi chú |
|---|---|---|
| Facebook Page | **Composio** (chốt 01/12, xem mục 13). Rocket vẫn giữ để đọc danh sách bài, lịch đăng, tin nhắn, ads | Reels dùng `video_insights` |
| Instagram | Composio `INSTAGRAM_GET_IG_USER_MEDIA` + `INSTAGRAM_GET_IG_MEDIA_INSIGHTS` | Cần tài khoản Business/Creator |
| YouTube | YouTube Data API (đếm) + YouTube Analytics API (giữ chân, CTR ảnh bìa) bằng OAuth của chủ, miễn phí | Chỉ nền tảng này có đường giữ chân theo giây |
| TikTok | TikTok Display API (view, like, comment, share của video của chính mình), cần đăng ký app. Dự phòng: xuất CSV TikTok Studio, hoặc Apify khi chủ cho ngân sách | Không có giữ chân qua API cá nhân |
| Threads | Threads API insights | Chỉ khi chủ đăng Threads |

Lịch chạy: mỗi giờ cho bài < 24h, mỗi 6 giờ cho bài 1–7 ngày, mỗi ngày cho bài 7–28 ngày, sau đó dừng (trừ bài A, theo dõi tới 90 ngày). Số cấp kênh: mỗi ngày một lần.

## 6. Traffic và chuyển đổi

Đếm bài là chưa đủ. Phễu cho mỗi nội dung:

```
Hiển thị → Xem 3s (hook) → Xem hết/giữ chân → Tương tác, chia sẻ, lưu
        → Follow → Vào trang cá nhân / bấm link → Phiên web (UTM)
        → Tin nhắn Messenger/Zalo → Lead (Growth OS) → Đơn / hợp đồng
```

Cách nối từng nấc:

1. **Quy ước UTM** cho mọi link ra ngoài: `utm_source=<kenh>&utm_medium=social&utm_campaign=<tru hoặc chien-dich>&utm_content=<content_id>`. App sinh sẵn link khi lên lịch bài. Link ở bio dùng link rút gọn có `utm_content=bio`.
2. **Web**: GA4 Data API (`sessionManualAdContent` / `sessionSource`) hoặc Umami/Plausible API, kéo `mkt_traffic_daily` mỗi ngày. Chọn theo việc website đang cài gì (câu hỏi 3).
3. **Messenger**: link `m.me/<page>?ref=<content_id>`. Facebook gửi tham số `ref` theo cuộc hội thoại mới; Rocket cần lưu lại (cần kiểm Rocket có giữ `referral` không). Bài có CTA "nhắn tin" dùng link này.
4. **Zalo**: Zalo không mang tham số nguồn. Dùng câu nhắn soạn sẵn có mã (vd "Tony ơi gửi em tài liệu C2609"), bộ lọc ở Chăm sóc Zalo bắt mã và ghi `mkt_attribution`. Thêm câu hỏi "anh chị biết Tony qua đâu" vào kịch bản bot (ghi tay khi không có mã).
5. **Lead và đơn**: Growth OS (`95 BUSINESS/.../Leads`, `Customers`) thêm khoá `nguon_content: C2609-14a`. Báo cáo cộng ngược về nội dung.

Chỉ số ở `/social › Traffic`: phiên theo kênh, phiên theo nội dung, tỷ lệ click/1.000 view, tin nhắn và lead theo nội dung, chi phí trên lead (khi có ads), tuần này so tuần trước.

## 7. Phương pháp đọc số (để biết hook và nội dung có tiến bộ không)

### Chỉ số cho mỗi bài

| Chỉ số | Công thức | Đo cái gì |
|---|---|---|
| Điểm vượt nền | view_7d ÷ trung vị view_7d của 30 bài gần nhất cùng kênh, cùng định dạng, không tính chính bài đó | Bài này hơn bình thường bao nhiêu lần (luật R1: ≥ 3 là A, < 0,33 là C) |
| Tỷ lệ hook | view 3 giây ÷ hiển thị (hoặc ÷ reach) | Câu mở đầu giữ được người lướt không |
| Giữ chân | thời gian xem trung bình ÷ độ dài video | Thân bài có giữ được không |
| Tỷ lệ chia sẻ + lưu | (share + save) ÷ reach | Giá trị đủ để mang đi |
| Follow / 1.000 view | follows ÷ view × 1000 | Nội dung có xây kênh không |
| Click / 1.000 view, lead / 1.000 view | | Nội dung có kéo việc kinh doanh không |

Mọi tỷ lệ cũng được quy về nền kênh (chia trung vị) trước khi so giữa các kênh.

### Phân tích hook

- Lưu nguyên văn `hook` (câu đầu kịch bản hoặc 1–2 dòng đầu caption) và `kieu_hook`. Bộ kiểu hiện có trong app: câu hỏi, con số, tên sản phẩm, câu chuyện, chỉ lỗi sai. Đề xuất thêm: trích lời người nổi tiếng (loạt reel Naval, Zuckerberg đang chạy), tranh cãi/ngược số đông, kết quả trước. Bot gắn kiểu, chủ sửa được (đã có `learn_hook_cache`).
- Bài C được gắn thêm "vì sao hook hỏng" theo 4 lý do của hook-master-skill: chậm vào ý, gây rối, không liên quan người xem, không gây tò mò.
- Bảng "Hook Lab": mỗi kiểu một dòng, số bài, trung vị tỷ lệ hook, trung vị điểm vượt nền, % bài A. Kiểu chưa thử đủ 5 bài thì ghi "chưa đủ mẫu", không kết luận.
- So cặp: cùng nội dung gốc đăng nhiều kênh hoặc đăng lại với hook khác là thí nghiệm sạch nhất. App đánh dấu cặp như vậy và hiện chênh lệch.

### Tiến bộ theo thời gian

- Đường trung vị trượt 4 tuần của: điểm vượt nền, tỷ lệ hook, giữ chân, follow/1.000 view. Đường đi lên là đang tiến bộ.
- % bài A mỗi tháng và % bài C mỗi tháng.
- Đánh dấu ngày đổi chiến lược (vd 30/10 đổi xưng "Tony / anh chị") trên biểu đồ để thấy trước và sau.
- Cảnh báo cỡ mẫu: dưới 8 bài trong cửa sổ thì hiện xám.

### Nhịp làm việc

- Hằng ngày (2 phút): thẻ "Bài 24h qua" so nền, bài nào đang lên.
- Thứ Hai (20 phút): note tổng kết tuần tự sinh trong Obsidian (đã có `learn_weekly`): 3 bài tốt nhất, 3 bài kém nhất, kiểu hook thắng, một giả thuyết để thử tuần này. Chủ ghi kết luận vào note.
- Bài A: kiểm tệp người xem kéo về (luật R9 của chủ) rồi nhân bản sang kênh khác. Bài comment cao view thấp: ghi "định dạng đúng, phân phối chưa đẩy".

## 8. Màn `/social` sau khi làm

| Tab | Nội dung |
|---|---|
| Tổng quan | KPI đầu ra (view, follow mới, click, tin nhắn, lead) so kỳ trước; biểu đồ đầu vào (bài/ngày) giữ lại nhưng nhỏ |
| Nội dung | Bảng theo nội dung gốc (gộp mọi kênh): hook, kiểu hook, trụ, kênh, điểm vượt nền, nhãn A/B/C, nút mở note Obsidian |
| Bài đăng | Bảng hiện có + cột số đo, đường cong của từng bài trong Sheet |
| Hook Lab | Bảng kiểu hook, biểu đồ tiến bộ 4 tuần |
| Traffic | Phễu, phiên theo kênh/nội dung, tin nhắn/lead theo nội dung |
| Chờ ghép | Bài chưa ghép, đề xuất ghép gần đúng, nút xác nhận hoặc tạo note |

## 9. Cần chủ quyết

1. Kho: thêm `tony-brain` làm thư mục Kho kiến thức và ghi vào `90 CONTENT/**/Đăng Bài/` theo schema `dang-bai` của chủ, bỏ `noi-dung/bai` của module Học. (Khuyên: có.)
2. ~~Số đo lấy từ đâu~~. Chốt 01/12: Composio (Rocket thiếu `read_insights` và code, xem mục 12). Không Postiz.
3. Website đang dùng GA4, Umami hay Plausible? Đường link chính của CTA là web, Messenger hay Zalo?
4. TikTok: đăng ký TikTok developer app cho Display API (miễn phí, mất vài ngày duyệt) hay xuất CSV tay trước?

## 10. Nghiên cứu: mã nguồn mở và API

Kiểm 01/12/2026. Sao, giấy phép, ngày cập nhật lấy bằng `gh api`. Chỗ ghi "cần kiểm" là chưa xác minh được.

### Mã nguồn mở đáng học

| Repo | Sao / giấy phép | Lấy gì |
|---|---|---|
| [gitroomhq/postiz-app](https://github.com/gitroomhq/postiz-app) | 42,8k / AGPL-3.0 | Mẫu tốt nhất. Mỗi nền tảng có `analytics()` (cấp kênh) và `postAnalytics()` (cấp bài) trong `libraries/nestjs-libraries/src/integrations/social/*.provider.ts`, chú thích theo Graph v25. Gọi chỉ số mới tách riêng để Meta từ chối một chỉ số thì các chỉ số khác vẫn về. Bài feed dùng `/insights`, Reels dùng `/video_insights`. **Chỉ đọc để học, không chép** (AGPL) |
| [inovector/mixpost](https://github.com/inovector/mixpost) | 4,0k / MIT | Bảng số cấp kênh theo ngày `metrics(account_id, date, data JSON)`. Không có chuỗi số theo bài |
| [luoluo-121/neural-creator-dashboard](https://github.com/luoluo-121/neural-creator-dashboard) | 339 / phi thương mại | Gần ý tưởng nhất: đọc số bài từ frontmatter Markdown, hiện liên kết note ↔ bài. Chỉ học ý tưởng |
| [AmirhosseinHonardoust/Content-KPI-Monitor](https://github.com/AmirhosseinHonardoust/Content-KPI-Monitor) | 25 / MIT | Bảng `content_daily` + view SQL tính tỷ lệ. Mẫu tốt cho chỉ số suy ra |
| [Liamrjohnston/hook-master-skill](https://github.com/Liamrjohnston/hook-master-skill) | 43 / MIT | Bộ kiểu hook 6 dạng và 4 lý do hook hỏng (chậm, rối, không liên quan, không gây tò mò). Dùng làm cột "vì sao hỏng" khi review bài C |
| [shixinzhang/tiktok-viral-hooks](https://github.com/shixinzhang/tiktok-viral-hooks) | 59 | Mổ xẻ video: mở 3 giây, rồi các nhịp giữ chân ở giây 7, 14, 21 |
| [Forward-Future/outlier-tracker](https://github.com/Forward-Future/outlier-tracker), [shkuratovdesigner/yuben-app](https://github.com/shkuratovdesigner/yuben-app) | 7 / 21 | Cách tính điểm vượt nền và lịch sử view theo giờ |
| [umami-software/umami](https://github.com/umami-software/umami) | 40,5k / MIT | Đo web, có API tách theo UTM. Tự host được cạnh app |
| [cadenburleson/social-dash](https://github.com/cadenburleson/social-dash) | 4 / MIT | Cùng ngăn xếp (Vite, React 19, shadcn). Chỉ để tham khảo giao diện |

Không hợp: `qeeqbox/social-analyzer` (24,7k sao nhưng là công cụ OSINT tìm username, không có số đo), mẫu Metabase/Evidence, mẫu n8n (quá nhỏ).

**Obsidian:** đã rà toàn bộ danh sách plugin cộng đồng. Không có plugin nào kéo số bài của chính mình về note. Hướng "frontmatter + Base" của chủ là đúng và hiện chưa ai làm sẵn.

### API chính thức (cuối 2026)

**Facebook Page (Graph v25).** Mọi chỉ số `*_impressions*` đã bỏ, gọi sẽ lỗi. Theo bài dùng:
- `post_media_view` (lượt xem, tách được từ quảng cáo / từ người theo dõi)
- `post_total_media_view_unique` (reach)
- `post_clicks`, `post_clicks_by_type` (có click link)
- `post_reactions_by_type_total`
- Reels: `/{video-id}/video_insights` với `total_video_views`, `fb_reels_total_plays`, `post_video_social_actions`

Cấp Page: `page_media_view`, `page_total_media_view_unique`, `page_follows`, `page_daily_follows`, `page_post_engagements`. Không còn chỉ số reach lan truyền / không lan truyền, `page_fan_adds`. Đường giữ chân Facebook: cần kiểm. Cần Page token có `read_insights`.

**Instagram.** Reels: `views, reach, likes, comments, saved, shares, reposts, total_interactions, ig_reels_avg_watch_time, ig_reels_video_view_total_time, reels_skip_rate`. Reels **không** trả `follows`, `profile_visits` (bài feed thì có). `impressions`, `plays`, `video_views` đã bỏ từ 21/04/2025. Số trễ tới 48 giờ. Cấp tài khoản: `profile_links_taps`, `follows_and_unfollows` (cần ≥ 100 follower). Story chỉ sống 24 giờ, phải bắt qua webhook.

**TikTok.**
- Display API (tài khoản cá nhân dùng được): `view_count, like_count, comment_count, share_count` từng video và số follower. Không có reach, thời gian xem, giữ chân, lưu.
- Business API (phải chuyển tài khoản Business): `reach, average_time_watched, full_video_watched_rate, total_time_watched`, chỉ là tổng trọn đời, trễ 24–48 giờ. Tên trường lấy từ tài liệu bên thứ ba, cần kiểm.
- Cả hai cần TikTok duyệt app. Dự phòng: xuất từ TikTok Studio, hoặc bot trình duyệt GenBot đọc TikTok Studio.

**YouTube.** Analytics API: `views, engagedViews, estimatedMinutesWatched, averageViewDuration, averageViewPercentage, subscribersGained, shares`. Giữ chân theo từng video: `audienceWatchRatio` và `relativeRetentionPerformance` (0,5 = trung vị YouTube) theo `elapsedVideoTimeRatio`. Hiển thị và CTR ảnh bìa không có trong Analytics API, chỉ có trong Reporting API dạng báo cáo hàng loạt.

**Threads.** Theo bài: `views, likes, replies, reposts, quotes, shares`. Click link chỉ có cấp tài khoản.

### Hệ quả cho thiết kế

1. "Tỷ lệ hook" không đo được giống nhau ở mọi nơi. Dùng chỉ số thay thế theo kênh: Instagram `1 − reels_skip_rate`; YouTube `audienceWatchRatio` ở khoảng giây thứ 3; TikTok Business `full_video_watched_rate`; Facebook Reels `fb_reels_total_plays` ÷ reach. Chỉ so trong cùng kênh.
2. Click theo bài trên Instagram và TikTok không có qua API. Cách bù: link rút gọn riêng cho mỗi bài (`/go/<content_id>`) ghi lại lượt bấm rồi chuyển hướng kèm UTM. App chạy ở `127.0.0.1` nên điểm chuyển hướng phải đặt ở nơi công khai (Cloudflare Worker hoặc domain có sẵn), số bấm kéo về app mỗi ngày.
3. Điểm vượt nền phải tính **loại trừ chính bài đó**, cùng tuổi bài (so 72h với 72h), và luôn hiện trung vị bên cạnh.
4. Facebook là nguồn chính hiện nay và đủ số tốt (view, reach, click, reaction, Reels plays). YouTube cho giữ chân tốt nhất. TikTok cá nhân yếu nhất: chỉ có đếm.

## 11. Lộ trình

| Bước | Việc | Xong khi |
|---|---|---|
| S1 | Migration 016; client Composio + số đo Facebook (mục 13); lịch chụp số; `mkt_post_metrics` có chuỗi số | 242 bài có ít nhất một ảnh chụp; test ánh xạ trường |
| S2 | Ghép: thêm `tony-brain`, đọc `dang-bai` + `Xưởng Content`, 5 tầng ghép, hàng Chờ ghép, ghi ngược khoá vào note | 6 note `dang-bai` cũ được ghép hoặc báo rõ chưa đăng; Base của chủ hiện số |
| S3 | Điểm vượt nền, nhãn A/B/C tự động, tab Nội dung + Hook Lab + đường tiến bộ | Ảnh chụp màn; số khớp tính tay trên 10 bài |
| S4 | UTM sinh tự động, nguồn web (theo câu 3), `ref` Messenger, mã Zalo, `nguon_content` ở Growth OS, tab Traffic | Một bài thử đi hết phễu từ view tới tin nhắn có mã |
| S5 | Instagram, YouTube (giữ chân), TikTok (theo câu 4) | Mỗi kênh có số trong `mkt_post_metrics` |
| S6 | Tổng kết tuần mới (hook, phễu), cảnh báo bài A/C | Note tuần đầu tiên sinh ra trong `tony-brain` |

## 12. Rocket AI: vì sao không lấy được số (để đội Rocket làm sau nếu muốn)

### Chẩn đoán 01/12/2026 (đã đọc code `rocket-ai-global/rocketchat`, commit `e3b7bf7`, 15/11/2026)

`rocketai.chat` chỉ là landing page; `app/api` có hai route chuyển tiếp sang `aios.rocketai.dev` (webchat, guest messages). Backend thật là repo `rocket-ai-global/rocketchat`.

Kết luận: **thiếu cả quyền lẫn code.**

| Chỗ | Thực tế trong code |
|---|---|
| Quyền Facebook (`integrations/messenger/src/apis/auth.ts`, `MESSENGER_SCOPES`) | Có `pages_read_engagement`, `pages_read_user_content`, `pages_manage_posts`… **Không có `read_insights`**. Vì vậy dù có code cũng không đọc được view, reach, click |
| Quyền Instagram (`integrations/instagram-facebook/src/apis/auth.ts`) | Không có `instagram_manage_insights` |
| Quyền YouTube (`docs/social-publishing.md`) | `youtube.upload`, `youtube.readonly`, `youtube.force-ssl`. Không có `yt-analytics.readonly` (giữ chân, thời gian xem). `youtube.readonly` đủ đọc view, like, comment |
| Quyền TikTok (`integrations/tiktok/src/apis/auth.ts`) | `user.info.stats` và tin nhắn. Không có `video.list`, nên không đọc được số từng video |
| Code lấy bài (`integrations/messenger/src/apis/post.ts`) | `listPublishedPosts` gọi `/{page}/posts` với `fields=id,message,full_picture,created_time,permalink_url`. `listReelsPosts` gọi `/{page}/video_reels` tương tự. Không xin trường đếm, không gọi `/insights` |
| Công cụ MCP (`apps/api/src/modules/public-mcp/tools/content.ts`) | `list_page_posts` trả nguyên danh sách trên. Không có công cụ số đo bài |
| Số tương tác | Có thể lấy **ngay, không cần xin quyền mới**: `shares`, `reactions.summary(total_count)`, `comments.summary(total_count)` chỉ cần `pages_read_engagement`, quyền đã có |
| Messenger `ref` | `integrations/messenger` đã xử lý `referral` khi tin đến. Cần kiểm nó có lưu vào hội thoại và trả qua API không |
| Hành động của chủ sau khi thêm quyền | Mỗi Page phải nối lại (Rocket dùng `auth_type: rerequest`). Quyền `read_insights` có thể cần Meta App Review nếu app ở chế độ Live |

### Yêu cầu

0. Làm trước, không cần quyền mới: thêm `shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)` vào `fields` của `listPublishedPosts` và `listReelsPosts` (`integrations/messenger/src/apis/post.ts`). App có ngay số tương tác cho 242 bài.
1. Thêm `read_insights` vào `MESSENGER_SCOPES`, `instagram_manage_insights` vào `INSTAGRAM_SCOPES`, `yt-analytics.readonly` cho YouTube, `video.list` cho TikTok. Ghi scope thật vào `grantedScopes` / `missingScopes` của `list_social_accounts` để app báo cho chủ biết khi thiếu.
2. Công cụ `get_post_insights({ inboxId, postIds[] ≤ 50 })`, trả mỗi bài:
   - Đếm: `/{post-id}?fields=shares,reactions.summary(total_count),comments.summary(total_count)`.
   - Insights: `/{post-id}/insights?metric=post_media_view,post_total_media_view_unique,post_clicks,post_clicks_by_type,post_reactions_by_type_total`.
   - Reels/video: `/{video-id}/video_insights` với `total_video_views, fb_reels_total_plays, post_video_avg_time_watched, post_video_social_actions` (chỉ số nào Meta còn trả).
   - Gọi từng nhóm chỉ số riêng, nhóm nào lỗi thì trả `null` kèm `errors[]`, không làm hỏng cả lượt. Không có số thì `null`, không trả 0.
   - Kèm `fetchedAt` để app lưu thành ảnh chụp theo tuổi bài.
3. Công cụ `get_page_insights({ inboxId, since, until })`, theo ngày: `page_media_view, page_total_media_view_unique, page_follows, page_daily_follows, page_post_engagements`.
4. Instagram (khi nối): `list_ig_media` + `get_ig_media_insights` với `views, reach, likes, comments, saved, shares, total_interactions, ig_reels_avg_watch_time, reels_skip_rate`, và `profile_visits, follows` cho bài feed.
5. Messenger: lưu tham số `ref` của link `m.me/<page>?ref=<mã>` (sự kiện `messaging_referrals`) vào hội thoại, và trả nó qua `list_conversations` / `get_contact`. Đây là cách nối bài viết → tin nhắn.
6. `list_page_posts` thêm `postType` (reel, video, photo, link, status) và `videoId` cho Reels, để app biết gọi `video_insights` cho bài nào.

App đã sẵn chỗ nhận: `learn/metrics.ts` đọc số ở gốc hoặc trong `insights/metrics/stats`, nhận nhiều kiểu tên trường. Khi Rocket có công cụ mới, chỉ cần thêm một lời gọi.

## 13. Lấy số qua Composio (đã chốt 01/12/2026)

### Vì sao chắc chạy được

- Bộ scope mặc định của toolkit Facebook trên Composio có `read_insights` (Rocket thì không).
- Bản cũ (`old/modules/marketing/server/analytics/`, ~5.000 dòng có test) đã lấy số Facebook qua Composio: `FACEBOOK_GET_PAGE_POSTS` (đếm), `FACEBOOK_GET_POST_INSIGHTS` (reach, view), `/video_insights` cho Reels bằng token Page, `FACEBOOK_GET_PAGE_INSIGHTS` (số Page theo ngày). Đã xử lý việc Meta đổi tên chỉ số 2025: hỏi từng nhóm chỉ số, nhóm lỗi thì bỏ qua, không hỏng cả lượt. Viết lại theo kiến trúc mới, giữ logic này.

### Công cụ dùng (tên lấy từ docs.composio.dev, đã kiểm 01/12)

| Nền tảng | Công cụ | Lấy được |
|---|---|---|
| Facebook | `FACEBOOK_GET_PAGE_POSTS` với `fields=id,message,created_time,permalink_url,status_type,attachments,reactions.summary(true),comments.summary(true),shares` | Danh sách bài + đếm tương tác, một lần gọi 100 bài |
| | `FACEBOOK_GET_POST_INSIGHTS` (`post_media_view`, `post_total_media_view_unique`) | View, reach từng bài |
| | `FACEBOOK_LIST_PAGE_REELS` + Graph `/{video}/video_insights` bằng token Page (Composio chưa có công cụ video insights) | Lượt phát Reels, thời gian xem |
| | `FACEBOOK_GET_PAGE_INSIGHTS` (`page_follows`, `page_daily_follows_unique`, `page_media_view`, `page_total_media_view_unique`, `page_post_engagements`) | Số Page theo ngày, tối đa 90 ngày một lần |
| Instagram | `INSTAGRAM_GET_IG_USER_MEDIA`, `INSTAGRAM_GET_IG_MEDIA_INSIGHTS` (`views, reach, saved, shares, total_interactions, ig_reels_avg_watch_time, reels_skip_rate`), `INSTAGRAM_GET_USER_INSIGHTS` | Số từng bài, số tài khoản |
| YouTube | `YOUTUBE_LIST_CHANNEL_VIDEOS`, `YOUTUBE_GET_VIDEO_DETAILS_BATCH` (50 video/lần), `YOUTUBE_QUERY_ANALYTICS` (`filters=video==ID`, `dimensions=elapsedVideoTimeRatio` cho giữ chân) | Đếm, giữ chân. Scope Analytics cần kiểm khi nối |
| TikTok | `TIKTOK_LIST_VIDEOS`, `TIKTOK_QUERY_VIDEOS`, `TIKTOK_GET_USER_STATS` | Đếm từng video (cần kiểm có trả view không), số follower. **Composio không có OAuth sẵn cho TikTok: phải tạo app TikTok riêng** |
| Web | `GOOGLE_ANALYTICS_RUN_REPORT` theo `sessionSource`, `sessionCampaignName`, `sessionManualAdContent` (kiểm bằng `GOOGLE_ANALYTICS_GET_METADATA`) | Phiên theo UTM |

### Cách app gọi

- Server gọi REST Composio (`tools/execute`) bằng API key Composio, lưu mã hoá trong `settings` như token Rocket (P0.6 `crypto.ts`). Không gọi qua CLI. Không log key, không log nội dung.
- Màn `/marketing/channels` thêm thẻ "Composio": dán API key, hiện các tài khoản đã nối (facebook, instagram, youtube, tiktok, google_analytics), nút Kiểm tra.
- Ghép Page Composio với kênh Rocket theo `page_id` (Rocket trả `externalAccountId`), nên bài Rocket đã đồng bộ (`mkt_posts.external_post_id`) nhận số Composio trực tiếp.
- Lỗi phân loại như bản cũ: hết hạn kết nối, giới hạn tốc độ, sai key thì dừng cả lượt và báo Cần bạn; lỗi một chỉ số thì bỏ chỉ số đó.
- Đếm lượt gọi mỗi ngày, có trần (Composio tính theo lượt gọi).

### Chủ cần làm

1. `composio login` lại (key trên máy đã bị thu hồi).
2. Nối trên Composio: Facebook (5 Page), YouTube, Google Analytics; Instagram nếu có tài khoản Business; TikTok sau khi có app TikTok.
3. Dán API key Composio vào app.

## 14. Mục tiêu giao diện: ngang Freedom OS `/social` (chủ chốt 01/12/2026)

Nguồn tham khảo: `ssh freedom-mac-mini`, `~/Github/freedom_os/web/src/pages/SocialHome.tsx`, `pages/fb/FbChannel.tsx`, `pages/fb/FbPosts.tsx`, `components/fb/posts/PostDetail.tsx`, `lib/fbstudio.ts` (commit `32d39c4`). Freedom OS dựng trên ClaudeClaw (giấy phép thương mại): **chỉ học ý tưởng và bố cục, không chép code**.

| # | Tính năng Freedom OS | Ở app này | Trạng thái |
|---|---|---|---|
| 1 | Dải kênh (mọi nền tảng, avatar, trạng thái kết nối) + nút Kết nối kênh | Bộ lọc Fanpage/nền tảng + Cài đặt › Composio | Có một phần; thêm dải kênh có avatar + số follower |
| 2 | KPI kênh có so kỳ trước + sparkline: follower (tăng ròng), reach, ER, tương tác, tỷ lệ chia sẻ, bình luận/bài | Tổng quan | Thiếu |
| 3 | Reach mỗi ngày; follow mới / bỏ follow theo ngày | `mkt_channel_daily` (agent A) | Dữ liệu đang làm, biểu đồ thiếu |
| 4 | Phễu tương tác (hiển thị → reach → tương tác → hành động) và cơ cấu tương tác (cảm xúc/bình luận/chia sẻ/click) | Tổng quan | Thiếu (cần thêm `post_clicks`) |
| 5 | Hiệu quả theo trụ: % bài vs % tương tác, chỉ số, ER trung vị, kết luận (thắng, hứa hẹn, tốt, giữ, sửa, cắt) | Trụ từ phân tích GenBot (agent B) | Thiếu phần tổng hợp |
| 6 | ER trung vị theo định dạng; **Giờ vàng**: lưới thứ × khung giờ theo ER | Tổng quan | Thiếu |
| 7 | Top 3 bài theo ER, bài kém nhất | Tổng quan | Thiếu |
| 8 | **Kết luận của Analyst**: tóm tắt + việc nên làm, do agent viết | GenBot vai trò nội dung | Thiếu |
| 9 | Bảng bài: chọn mốc (24h/7d/28d/mới nhất), chỉ số so trung vị Page, thời gian xem TB, xuất CSV, dạng lưới/danh sách | Tab Bài đăng (agent C: lưới, lọc hook/công thức/nhãn) | Thiếu mốc, CSV, dạng danh sách |
| 10 | Chi tiết bài: đường reach theo mốc so với đường trung vị Page, xem 3s, xem TB, độ dài, follow, bình luận đã trả lời | Sheet chi tiết (agent C: đường view theo tuổi) | Thiếu đường trung vị, xem 3s, xem TB |
| 11 | Sắp đăng | Tab Kiểm duyệt (agent B + C) | Đang làm, mạnh hơn (có kiểm duyệt hook) |
| 12 | YouTube kênh + thư viện video | Composio có 4 tài khoản YouTube ACTIVE | Thiếu |

Những thứ app này có thêm so với Freedom OS: hook nguyên văn + kiểu hook + công thức của chủ, kiểm duyệt bài sắp đăng, nhãn A/B/C theo luật R1, ghép với ghi chú Obsidian (mục 4).

Số đo cần thêm cho mục 4 và 10: `post_clicks` (insights bài), `/{video}/video_insights` (xem 3s, thời gian xem TB) gọi Graph bằng token Page lấy từ `FACEBOOK_LIST_MANAGED_PAGES` (chỉ giữ trong bộ nhớ, như bản cũ `old/modules/marketing/server/analytics/sync.ts`). ER = (cảm xúc + bình luận + chia sẻ) ÷ reach.

Đợt 2 (sau khi 3 agent đợt 1 xong): agent D làm số đo bổ sung + API tổng hợp kênh (KPI có delta, phễu, cơ cấu, trụ, định dạng, giờ vàng, top/bottom, đường trung vị); agent E làm Analyst (GenBot) + YouTube; agent F làm giao diện Tổng quan kiểu Freedom OS, mốc/CSV/danh sách ở Bài đăng, đường trung vị ở chi tiết bài.

# Đề xuất: Thiết lập thương hiệu, kênh và nhân vật

Ngày khảo sát: 02/12/2026. Đã triển khai phần thiết lập và nguồn chuẩn bị video vào ứng dụng cùng ngày. Các mục bên dưới giữ bối cảnh đề xuất; phạm vi thực tế ở phần này.

## Phạm vi đã triển khai

- `/marketing/setup`: tạo/sửa thương hiệu, gán kênh thật, chọn nhân vật mặc định; thư viện nhân vật có nhiều diện mạo và giọng đọc; logo, chân dung và tài sản tham chiếu từ Brain hoặc tải lên Brain.
- Một brand có nhiều nhân vật, một nhân vật có thể được nhiều brand sử dụng. Giọng văn/nhận diện lấy từ brand; diện mạo/giọng đọc được chọn riêng cho từng video. Hỗ trợ không có người dẫn.
- Dữ liệu hồ sơ nằm trong một ghi chú `marketing/ho-so.md` của kho Brain được chọn. Thuộc tính `ho_so` là dữ liệu có cấu trúc, không có bảng SQLite riêng cho brand/nhân vật. Chỉ con trỏ chọn kho nằm trong settings. Ghi atomic, kiểm hash chống ghi đè; giữ ghi chú ngoài khối máy quản lý.
- `/marketing/video`: chọn brand/kênh/nhân vật/diện mạo/giọng, nhập mục tiêu và kịch bản, xem bối cảnh và nguồn; lưu `marketing/video/v-<uuid>.md` với bản chụp hồ sơ và nguồn. Kịch bản của bản mới nằm trong khối `video-script` ở thân note, có thể sửa trực tiếp trong Brain. Bộ nguồn đã chụp không tự đổi theo hồ sơ mới.
- Bản đã lưu có thể tải xuống, chép bối cảnh hoặc đưa kịch bản vào Kho nội dung. Liên kết `brain://<folder>/<path>` giữ dấu vết nguồn. Gửi lại cùng bản không tạo trùng nội dung.
- MCP cho GenBot: `marketing_workspace`, `video_context`, `video_brief_create`, `video_brief_get`. Luồng này cung cấp đầu vào cho sản xuất, chưa gọi dịch vụ render/TTS/HeyGen hoặc đăng bài.
- Nhập hồ sơ Tony Hoang, hai diện mạo hoạt hình/truyện tranh và guideline Rocket AI từ vault có sẵn trên máy. Giữ trạng thái nháp, không tự gán kênh hay tự chọn giọng chưa xác minh. Tài liệu gốc và ảnh vẫn ở Tony Brain; hồ sơ vận hành lưu trong Brain của app.
- Menu và thanh luồng Marketing: thiết lập nguồn → nghiên cứu/ý tưởng → chuẩn bị video → kho nội dung → đăng/đo lường → học lại. Phân tích và bài học cũ vẫn theo module hiện có; chưa chuyển toàn bộ dữ liệu lịch sử sang cơ chế học theo brand.

## Quyết định đề xuất

Thêm **Trung tâm thương hiệu** tại `/brands`, có lối vào từ Marketing và Cài đặt. Một nơi thiết lập dùng chung cho Social, Nội dung, Quảng cáo, Học từ bài đăng và các luồng sản xuất video về sau.

Mỗi thương hiệu có nhiều kênh. Nhân vật là một hồ sơ riêng có thể được thương hiệu sử dụng, mỗi lần dùng có vai trò và cách xưng hô cụ thể. Diện mạo hoạt hình, người dẫn HeyGen và giọng đọc là các lựa chọn của hồ sơ nhân vật, không tạo thêm thương hiệu cho từng lựa chọn này.

Tony Hoang, Rocket AI và BIM Speed là các hồ sơ độc lập được đề xuất để bắt đầu. Đây không phải xác nhận đã có đầy đủ cấu hình hoặc đã gán các tài khoản mạng xã hội. Không tự suy ra quan hệ brand cha/con từ tên công ty, chủ sở hữu hay người đại diện.

## Căn cứ đã xem

| Nguồn | Đã thấy | Ý nghĩa cho thiết kế |
|---|---|---|
| `packages/shared/src/marketing.ts`, `apps/web/src/features/marketing/channels-page.tsx` | Kênh đã có mã nền tảng, mã ngoài, bật/tắt và nhãn tự do | Có thể quản lý nhiều kênh; nhãn chưa phải hồ sơ thương hiệu |
| `apps/web/src/features/settings/settings-page.tsx` | Cài đặt có kết nối, hệ thống, giao diện | Thêm lối vào rõ cho thiết lập brand và nhân vật |
| `apps/server/src/marketing/analysis/taxonomy.ts` | Bộ trụ mặc định mang nội dung Tony; ghi đè qua một `learn.folder` chung | Cần tách trụ, luật và bài học theo brand để tránh dùng chéo |
| `apps/server/src/learn/service.ts`, `data/brain.yaml` | Một thư mục học chung; cấu hình hiện tại chỉ có Kho chính `data/brain` | Tony Brain tồn tại trên máy nhưng chưa được khai báo trong cấu hình Kho kiến thức này |
| `apps/server/src/marketing/youtube/sync.ts`, `instagram/sync.ts` | Đã duyệt nhiều connected accounts và ghép theo mã kênh | Giữ ánh xạ tài khoản thật, bổ sung brand ở trên lớp kênh |
| `apps/server/src/migrations/023_mkt_content.sql` | Nội dung đã lưu kênh, tài sản và đường dẫn note | Bổ sung brand, nhân vật và phiên bản cấu hình cho nội dung |
| `old/modules/video/web/components/video-studio/ProfileModal.tsx` | Hồ sơ video cũ có brand, kho kiến thức, âm thanh, gu và kênh tham khảo | Có yêu cầu thật để tham khảo; không bê nguyên modal nhiều tab vào app mới |
| Tony Brain: `90 CONTENT/Thương Hiệu Cá Nhân/Brand Tony Hoang/` | Guideline, giọng văn và quy tắc video riêng | Nối tới các note chuẩn thay vì tạo thêm bản nguồn |
| Tony Brain: `_ASSETS/Attachments/Brand/Tony Hoang/09-nhan-vat/` | Có bộ nhân vật Reel dọc và bộ truyện tranh ngang, kèm lớp miệng/mắt | Một nhân vật Tony, nhiều bộ diện mạo và tài sản |
| Tony Brain: `95 BUSINESS/Brand Guideline — Rocket AI.md` | Logo, bảng màu và luật khác brand Tony | Không tự kế thừa màu hoặc giọng Tony sang Rocket AI |
| SSH `freedom-mac-mini`: `~/Github/freedom_os/docs/map/brand.md`, `web/src/pages/BrandCenter.tsx`, `src/brand/{context,schema}.ts`, `web/src/components/kol/PersonaFields.tsx` | Brand Center, liên kết brand với Page/persona/video, bối cảnh dùng chung, nhận diện nhân vật | Học cách tổ chức và các tình huống sử dụng, triển khai riêng theo React + Hono của app này |

Kho Tony Brain: `/Users/tonyhoang/Developer/GitHub/tony-brain`. Chỉ đọc tài liệu phục vụ khảo sát. Không sửa vault hay cấu hình trên Freedom Mac mini trong đợt này.

## 1. Chỗ thiết lập

Menu Marketing thêm **Thương hiệu & nhân vật**. Cài đặt thêm thẻ dẫn tới cùng màn hình; không duy trì hai bộ form.

Đầu các màn Marketing có bộ chọn **Tất cả thương hiệu / Tony Hoang / Rocket AI / BIM Speed**. Phạm vi chọn được ghi trong địa chỉ trang để mở link vẫn ra đúng bối cảnh. Đây là bộ lọc làm việc; không tự trở thành ranh giới phân quyền của cả hệ thống CRM hay Sales.

Trung tâm gồm bốn khu:

1. **Thương hiệu**: danh sách và hồ sơ từng brand.
2. **Kênh đăng**: tài khoản thật, brand sở hữu, người dẫn mặc định và trạng thái kết nối.
3. **Nhân vật & giọng đọc**: thư viện người đại diện dùng chung, các diện mạo và giọng.
4. **Nguồn & kết nối**: liên kết kho kiến thức và dịch vụ; API key vẫn ở kho bí mật của server.

Trong một brand dùng năm tab: **Tổng quan · Giọng & nhận diện · Kênh đăng · Nhân vật · Nguồn kiến thức**. Cho thấy phần thiết lập còn thiếu ngay trên Tổng quan, mở mục chi tiết khi cần.

## 2. Một brand cần lưu gì?

| Nhóm | Trường đề xuất |
|---|---|
| Danh tính | Tên hiển thị, mã ổn định, loại cá nhân/công ty/sản phẩm, mô tả, ngôn ngữ, trạng thái nháp/đang dùng/tạm ngưng |
| Chiến lược | Đối tượng, vấn đề, định vị, sản phẩm/dịch vụ liên quan, trụ nội dung, lời kêu gọi hành động và liên kết đích |
| Giọng | Cách xưng/gọi, nét giọng, từ dùng/tránh; quy tắc riêng cho viết, nói và trả lời khách |
| Hình | Logo, màu, font, mẫu ảnh/video, vùng an toàn phụ đề, tài sản được dùng |
| Vận hành | Nhân vật mặc định, thư mục nội dung, thư mục lần đăng, nơi giao sản phẩm, bài học của riêng brand |
| Nguồn | Liên kết note guideline, giọng văn, trụ nội dung, ảnh tham chiếu; thời điểm và phiên bản đọc gần nhất |

Không bắt điền tất cả mới lưu nháp. Chỉ yêu cầu cấu hình cần thiết khi thực hiện tác vụ, ví dụ phải chọn được kênh và kết nối có quyền đăng trước khi phân phối.

## 3. Nhiều kênh hoạt động thế nào?

- Một brand có nhiều kênh, kể cả nhiều kênh cùng nền tảng. Mỗi kênh có một brand quản lý chính ở bản đầu.
- Phân biệt **tài khoản kết nối dịch vụ** với **kênh đăng**: một tài khoản Facebook có thể quản lý nhiều Page; hai kênh YouTube có thể cần hai tài khoản kết nối khác nhau.
- Kênh lưu mã nền tảng thật, kết nối dùng cho từng khả năng đăng/đọc số/tin nhắn, ngôn ngữ, định dạng, người dẫn mặc định và điều chỉnh giọng nếu cần.
- Nhập kênh từ kết nối xong sẽ có bước gán brand; kênh chưa rõ nằm ở **Chưa phân loại**. Không tự gán chỉ vì tên giống nhau.
- Ví dụ minh hoạ: Tony có Facebook + TikTok + YouTube; Rocket có Facebook + YouTube; BIM Speed có Facebook + YouTube. Đây là cấu trúc gợi ý, chưa xác minh danh sách kênh thực tế.
- Chế độ Tất cả thương hiệu phục vụ tổng hợp. Khi tạo nội dung phải chọn một brand cụ thể, sau đó mới chọn kênh thuộc brand đó. Chiến dịch hợp tác dùng biến thể riêng cho từng brand.

## 4. Nhân vật ảo của Tony

Tạo hồ sơ **Tony Hoang — người đại diện**, rồi gắn các lựa chọn thể hiện bên dưới:

| Lựa chọn | Đã xác minh | Cần thiết lập |
|---|---|---|
| Hoạt hình Reel dọc | Có ảnh thân, miệng, mắt, tư thế và dữ liệu vùng neo trong `09-nhan-vat/bo/` | Chọn bộ được dùng, ánh xạ tư thế/cảm xúc, preset 9:16 |
| Truyện tranh ngang | Có bộ chuẩn v2 và cảnh mẫu trong `09-nhan-vat/ngang-truyen-tranh/` | Preset 16:9; giữ khuôn mặt, cho đổi trang phục theo cảnh |
| Người dẫn HeyGen | Workflow/skill cục bộ có nhắc tới HeyGen | Chưa xác minh tài khoản hay avatar đang khả dụng; lưu connection + avatar/look ID sau khi đối chiếu |
| Giọng đọc | Skill ElevenLabs cục bộ có cấu hình giọng Hoàng; note giọng văn nhắc tới LucyLab | Xác minh giọng đang dùng; hỗ trợ nhiều giọng theo nhà cung cấp, không coi cấu hình skill là xác nhận truy cập được |

Trong hồ sơ có ảnh chuẩn, mô tả khuôn mặt, các bộ diện mạo, quy tắc giữ/đổi ngoại hình, giọng đọc, cách phát âm tên riêng và bản xem trước.

Một nhân vật có thể đại diện nhiều brand qua liên kết có chủ đích. Ví dụ Tony nói trên kênh Rocket với vai trò đã chọn; logo, CTA và kiến thức lấy từ Rocket, không tự kéo đời tư hay toàn bộ kho Tony sang. Mỗi brand chọn được nhân vật mặc định; từng nội dung có thể chọn diện mạo và giọng khác trong các lựa chọn được phép.

Tách rõ ba khái niệm trên giao diện: **giọng văn** là cách nói; **giọng đọc** là âm thanh; **nhân vật** là người xuất hiện. Chọn một mục không tự thay hai mục còn lại.

## 5. Lấy lại thiết lập từ Tony Brain

1. Thêm Tony Brain vào Kho kiến thức hiện có theo đường dẫn thật; từng brand chỉ định các note/thư mục được phép dùng.
2. Hồ sơ Tony trỏ tới `00 Brand Tony Hoang.md`, `Giọng Văn — Tony Hoang.md`, `Brand Guideline — Tony Hoang v1.0.md`, `Brand Trong Video.md` và thư viện nhân vật hiện có.
3. Rocket trỏ tới guideline riêng. Với BIM Speed, đọc các nguồn liên quan trong `90 CONTENT/BIM Speed/`, phần thiếu giữ là chưa có.
4. AI đề xuất dữ liệu trích xuất, hiện nguồn từng trường và các điểm xung đột; người dùng chọn áp dụng. Bộ brand cũ không tự lấn bản đang dùng.
5. Tài liệu trong vault là nguồn chuẩn cho nội dung brand đã có. Cơ sở dữ liệu lưu liên kết, chỉ mục và cấu hình vận hành. Form hiển thị dữ liệu đã đọc cùng nguồn của nó; muốn sửa note chuẩn thì xem thay đổi trước và ghi đúng note, tránh hai bản nguồn cạnh tranh.
6. Sửa thiết lập không tự thay nội dung đã tạo hay bài đã lên lịch. Muốn áp bản mới vào một bản nháp có nút áp lại rõ ràng.

Không cần chuyển lại cấu trúc `Xưởng Content/` và `Đăng Bài/` mà Tony đang dùng. Cấu hình đường dẫn theo brand thay vì tạo cấu trúc kho thứ ba.

## 6. Luồng dùng hằng ngày

**Chọn brand → chọn mục tiêu nội dung → chọn nhân vật/diện mạo nếu có → tạo bản nháp → xem biến thể theo kênh → duyệt và phân phối.**

Trước khi tạo, hiện một thẻ ngắn: brand nào, viết cho ai, xưng hô gì, dùng nhân vật/giọng nào, kênh nào, nguồn nào. Nút **Xem bối cảnh AI sẽ dùng** giải thích nguồn và các điều chỉnh có hiệu lực.

Bối cảnh được ghép từ: hồ sơ brand + vai trò nhân vật trong brand + điều chỉnh theo kênh + yêu cầu nội dung. Luật bắt buộc và giới hạn tài sản của brand không bị ghi đè ngầm. Nếu chọn nhiều kênh có cấu hình khác nhau thì tạo biến thể, hiển thị khác biệt.

Nội dung lưu `brand_id`, `persona_id` nếu có, `look_id`, `voice_profile_id`, phiên bản thiết lập và nguồn. Job nền sử dụng các mã này đã lưu, không đọc brand đang được chọn trên trình duyệt tại thời điểm job chạy.

Số liệu vẫn tính nền theo từng kênh/định dạng. Bài học và trụ nội dung theo brand; chỉ đưa kinh nghiệm của brand khác vào khi người dùng chủ động chọn làm tham khảo.

## 7. Phần kỹ thuật cần làm

Đề xuất các bảng `brands`, `brand_sources`, `personas`, `persona_looks`, `voice_profiles`, `brand_personas`; bổ sung `brand_id` và cấu hình kênh vào `mkt_channels`, lưu ánh xạ kết nối theo khả năng trong `channel_connections`. Nội dung tham chiếu các mã đã chọn cùng bản chụp phiên bản cấu hình.

Một bộ phân giải bối cảnh chung được dùng bởi các luồng tạo nội dung, phân tích, học và công cụ MCP cho GenBot. Tránh để mỗi module tự đọc một cấu hình giọng riêng. Tách `learn.folder` và taxonomy chung hiện tại thành cấu hình theo brand; giữ đường chuyển tiếp rõ cho dữ liệu cũ chưa gán.

Không tự sửa ID kênh hiện có. Giữ nhãn tự do như nhãn bổ sung. Chỉ đề xuất chuyển nhãn thành brand khi người dùng xác nhận cách ghép. Dùng cơ chế migration hiện có của app, chọn số migration còn trống lúc triển khai.

Các khả năng video/HeyGen/giọng đọc trong đề xuất là cấu hình dự kiến. Việc có form setup không đồng nghĩa đã có đầy đủ bộ máy sản xuất video trong bản React mới.

## 8. Thứ tự triển khai và nghiệm thu

| Đợt | Phạm vi | Kết quả kiểm được |
|---|---|---|
| 1 | Trung tâm brand, gán kênh, chọn brand trong Marketing, nguồn Tony Brain | Tạo hai brand, nhiều kênh cùng nền tảng; tải lại vẫn đúng gán; không lẫn nội dung khi lọc; dữ liệu cũ chưa gán vẫn truy cập được |
| 2 | Thư viện nhân vật, diện mạo, giọng, xem trước bối cảnh; nối vào tạo nội dung và GenBot | Cùng Tony có hai diện mạo; chọn giọng không đổi mặt; Rocket không tự lấy màu/CTA của Tony; kết nối avatar chưa kiểm được hiện đúng trạng thái |
| 3 | Phân tích và bài học theo brand, mẫu theo kênh, kế thừa có chọn lọc nếu thật sự cần | Trụ Tony không chấm bài BIM Speed; job đã lên lịch giữ đúng brand khi đổi bộ lọc; một bài nhiều kênh không bị cộng trùng thành nhiều nội dung gốc |

Ưu tiên làm đợt 1 và cấu trúc nhân vật ở đợt 2. Quan hệ cây brand chỉ thêm khi có nhu cầu kế thừa rõ; các hồ sơ độc lập đã đáp ứng việc nhiều brand và nhiều kênh.

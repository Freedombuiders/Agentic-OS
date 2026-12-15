---
type: guide
status: active
origin: brain-os-starter
source: Bàn giao Agentic OS · Freedom Builders · 15/12/2026
created: 2026-12-15
updated: 2026-12-15
tags: [agentic-os, doi-ngu-bot, skill-video]
---

# Bàn Giao Agentic OS — Phòng Ban & Skill

> [!abstract] Tóm tắt
> Hệ thống có **16 bot**: **Jarvis** điều phối chung và **15 bot** vận hành công ty Freedom OS. Kèm theo là **50 skill làm video**, từ viết kịch bản đến dựng và kiểm tra.
> Đây là bộ mẫu bàn giao của Freedom Builders (đội Elite, cập nhật 15/12/2026). Tên bot, tên KOL và lịch chạy là **của đội gốc**: giữ làm mẫu, đổi thành của bạn khi dựng đội riêng.
>
> - Cài đặt: [[Hướng Dẫn Cài Đặt Agentic OS (Đội Bot & Skill Video)]]
> - Mô tả đầy đủ từng bot (quy trình, quyền hạn, mẫu báo cáo): thư mục `Mô Tả Công Việc (JD)` cạnh note này.
> - Skill: `5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/`

## 1. Cơ cấu phòng ban

Trong ứng dụng, 15 bot nằm chung một mục “Freedom OS”. Cách chia khối dưới đây theo sổ tay vận hành của đội.

| Phòng ban | Bot | Chức danh | Báo cáo cho | JD đầy đủ |
|---|---|---|---|---|
| Điều phối chung | **Jarvis** | Supreme Orchestrator (Điều phối cao nhất) | Anh Tony | — |
| Ban Điều hành | **Elon** | Chief Executive Officer (Tổng giám đốc) | Anh Tony, qua Jarvis | [[01-Elon-CEO\|Mở JD]] |
| Ban Điều hành | **Genie** | Executive Assistant & Chief of Staff (Trợ lý điều hành, Chánh văn phòng) | Anh Tony | [[02-Genie-Tro-ly-dieu-hanh\|Mở JD]] |
| Nghiên cứu & Phát triển | **Demis** | Research & Development Lead (Trưởng R&D) | Elon | [[03-Demis-RnD\|Mở JD]] |
| Tăng trưởng | **Gary** | Chief Marketing Officer (Giám đốc Marketing) | Elon | [[04-Gary-CMO\|Mở JD]] |
| Tăng trưởng | **Jimmy** | Content Lead (Trưởng nhóm Nội dung) | Gary | [[05-Jimmy-Content\|Mở JD]] |
| Tăng trưởng | **Casey** | Editor & Video Producer (Biên tập & Dựng video) | Jimmy | [[06-Casey-Editor\|Mở JD]] |
| Tăng trưởng | **Yiming** | Viral AI Content Scout (Săn xu hướng nội dung AI) | Jimmy | [[07-Yiming-Trend-Scout\|Mở JD]] |
| Tăng trưởng | **Jony** | Brand & Visual Design Lead (Trưởng Thiết kế & Thương hiệu) | Gary | [[08-Jony-Design\|Mở JD]] |
| Tăng trưởng | **Sheryl** | Performance Ads Specialist (Quảng cáo hiệu suất) | Gary | [[09-Sheryl-Ads\|Mở JD]] |
| Học thuật | **Sal** | AI Academy & Learning Lead (Trưởng Đào tạo AI) | Elon | [[10-Sal-Academy\|Mở JD]] |
| Học thuật | **Oprah** | Student Care & Admissions Support (Chăm sóc & Tư vấn học viên) | Sal | [[11-Oprah-Student-Care\|Mở JD]] |
| Công nghệ | **Jensen** | Chief Technology Officer (Giám đốc Công nghệ) | Elon | [[12-Jensen-CTO\|Mở JD]] |
| Công nghệ | **Bill** | Software & Automation Developer (Lập trình & Tự động hóa) | Jensen | [[13-Bill-Dev\|Mở JD]] |
| Vận hành | **Warren** | Chief Financial Officer (Giám đốc Tài chính) | Elon | [[14-Warren-CFO\|Mở JD]] |
| Vận hành | **Reed** | People, Agent Performance & Culture Lead (Nhân sự, hiệu suất agent & văn hóa) | Elon | [[15-Reed-HR\|Mở JD]] |

> [!note] Jarvis không có file JD riêng trong gói bàn giao; vai trò ghi ở mục 2.

## 2. Sứ mệnh & KPI từng bot

| Bot | Sứ mệnh | KPI |
|---|---|---|
| Jarvis | Một đầu mối duy nhất của anh Tony cho mọi công ty và mọi bot. | Chưa đặt KPI riêng |
| [[01-Elon-CEO\|Elon]] | Biến mục tiêu của anh Tony thành kế hoạch tuần, giao đúng người. | Mục tiêu đúng nhịp, quyết định đo đúng hạn, chi phí AI tuần |
| [[02-Genie-Tro-ly-dieu-hanh\|Genie]] | Lọc để anh Tony chỉ phải quyết việc cần anh quyết; chăm sóc cộng đồng Whop. | Brief đúng giờ, không việc chờ duyệt bị quên, tin Whop < 4 giờ |
| [[03-Demis-RnD\|Demis]] | Biết sớm công nghệ AI nào đáng dùng, đáng dạy, đáng xây, luôn có bằng chứng. | Radar đúng hạn, tỷ lệ đề xuất được chọn |
| [[04-Gary-CMO\|Gary]] | Đủ học viên đăng ký với chi phí hợp lý. | Đăng ký, chi phí mỗi kết quả, CAC, ROAS |
| [[05-Jimmy-Content\|Jimmy]] | Các kênh luôn có bài đúng giọng, đúng trụ cột trước lịch. | Số bài/tuần, tương tác, tỷ lệ duyệt lần đầu |
| [[06-Casey-Editor\|Casey]] | Bài và video sạch lỗi, đúng giọng, sẵn sàng duyệt. | Qua duyệt lần đầu, thời gian ra kế hoạch dựng, 0 lỗi thương hiệu |
| [[07-Yiming-Trend-Scout\|Yiming]] | Tìm nội dung AI đang viral và rút công thức cho đội học. | Báo cáo đúng hạn, số mẫu được dùng |
| [[08-Jony-Design\|Jony]] | Mọi hình đúng một hệ nhận diện, KOL giữ đúng khuôn mặt. | Tỷ lệ hình được duyệt, đạt nhận diện KOL, chi phí tạo hình |
| [[09-Sheryl-Ads\|Sheryl]] | Mỗi đồng quảng cáo ra kết quả rẻ nhất. | Chi phí mỗi kết quả, số kết quả, chi tiêu, ROAS, CAC |
| [[10-Sal-Academy\|Sal]] | Học viên học được AI và áp dụng vào việc thật. | Học liệu cập nhật hằng tháng, câu hỏi chuyên môn < 24 giờ |
| [[11-Oprah-Student-Care\|Oprah]] | Không khách hay học viên nào bị bỏ quên. | Hội thoại chờ cuối ngày, khiếu nại chuyển trong ngày |
| [[12-Jensen-CTO\|Jensen]] | Hệ thống và đội bot chạy ổn định, an toàn, tiết kiệm. | Số lịch/nhiệm vụ lỗi, chi phí AI |
| [[13-Bill-Dev\|Bill]] | Biến đặc tả thành công cụ chạy được. | Đúng tiêu chí và hạn, skill được duyệt, không lộ khoá |
| [[14-Warren-CFO\|Warren]] | Anh Tony luôn biết lời lỗ, tiền đi đâu, quyết định nào đáng tiền. | Báo cáo đúng hạn, biên lợi nhuận, lợi nhuận ròng, chi phí AI |
| [[15-Reed-HR\|Reed]] | Đúng người, đúng bot, đúng việc và ngày càng tốt hơn. | Thẻ điểm đúng hạn, đề xuất huấn luyện được chọn |

**Jarvis · Supreme Orchestrator:** nhận yêu cầu, tự làm hoặc giao đúng bot rồi gom thành một câu trả lời; lập đội, tạo bot mới, đặt lịch tự động, theo dõi việc đang chờ; xử lý khi một bot lỗi hoặc đứng; kiểm tra kết quả trước khi báo xong.

## 3. Cách các bot phối hợp

- **Giao việc:** anh Tony → Jarvis → Elon → trưởng khối → bot chuyên môn.
- **Luồng video:** Yiming tìm mẫu → Jimmy viết brief và kịch bản → Jony làm ảnh, thumbnail, kiểm tra nhận diện → Casey dựng và QC → anh Tony duyệt → đăng.
- **Cổng kiểm tra:** code qua Jensen · hình qua Jony · số liệu qua Warren · marketing qua Gary · nội dung học qua Sal · trả lời khách qua Oprah.
- **Cần chủ duyệt:** chi tiền, đăng bài, gửi khách và thay đổi hệ thống đang chạy. Lịch tự động chủ đã đặt thì chạy theo lệnh của lịch đó.
- **Mỗi lần giao việc ghi đủ:** kết quả cần đạt, người chịu trách nhiệm và người làm, đầu vào, phạm vi, điều cấm, sản phẩm, người duyệt, tiêu chí xong, bằng chứng, cách hoàn tác.

### Lịch tự động (của đội gốc, giờ Việt Nam)

| Bot | Việc | Giờ |
|---|---|---|
| Elon | Giao ban tuần / Tổng kết tuần | Thứ Hai 08:00 / Thứ Sáu 17:00 |
| Elon | Thầy Tony: 5 video Agentic CEO | Hằng ngày 06:00 |
| Elon | Trọng Docon: 3 bài từ Instagram | Hằng ngày 06:30 |
| Elon | Thắng AI: giao 6 video / 4 clip Nod / sản xuất cho hôm sau | Hằng ngày 07:00 / 09:00 / 18:00 |
| Elon | Báo cáo tăng trưởng kênh Tony Trieu & Genie | Hằng ngày 21:30 |
| Genie | Brief sáng / Chốt ngày | Thứ Hai–Sáu 07:45 / 18:30 |
| Warren | Tài chính tuần / Chốt tháng | Thứ Hai 07:30 / Ngày 1 lúc 09:00 |
| Jimmy | Rà lịch đăng 7 ngày | Thứ Hai 08:30 |
| Gary | Review marketing tuần | Thứ Hai 09:30 |
| Jensen | Sức khỏe hệ thống | Thứ Hai–Sáu 08:15 |
| Sheryl | Soi quảng cáo sáng | Thứ Hai–Sáu 09:00 |
| Demis | AI Radar tuần | Thứ Tư 09:00 |
| Sal | Cập nhật học liệu | Thứ Năm 10:00 |
| Jony | Rà hình thương hiệu | Thứ Năm 10:00 |
| Reed | Thẻ điểm đội bot | Thứ Sáu 15:00 |
| Oprah | Kiểm tra kênh chăm sóc / Tổng hợp | Mỗi 3 giờ / Hằng ngày 21:00 |

## 4. Danh mục 50 skill tạo video

Tên skill trùng tên thư mục. Bấm tên để mở `SKILL.md`. Cài theo thứ tự **D → B → C → A** (xem [[Hướng Dẫn Cài Đặt Agentic OS (Đội Bot & Skill Video)]]).

### A. Làm video trọn gói (21 skill)

Thư mục: `Skill Tạo Video/A-Lam-video-tron-goi/`

| Skill | Dùng để làm gì |
|---|---|
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/reel-tony/SKILL\|reel-tony]] | Reel Tony Trieu bằng nhân vật hoạt hình, từ link mẫu hoặc chủ đề. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/flow-tony-video-goc/SKILL\|flow-tony-video-goc]] | Chuẩn tạo video gốc Tony trên Google Flow: bố cục, lời nói, khẩu hình. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/video-tony-agentic-ceo/SKILL\|video-tony-agentic-ceo]] | Tuyến video “Agentic AI cho CEO” của thầy Tony. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/reel-genie/SKILL\|reel-genie]] | Reel Genie có giọng, nhép môi, bìa và outro. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/genie-flow-zodiac-reel/SKILL\|genie-flow-zodiac-reel]] | Reel Genie bằng Google Flow, kiểu con giáp, tử vi. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/reel-visual-codes/SKILL\|reel-visual-codes]] | Reel 10 giây, một ảnh biến thành 4 kiểu ảnh, kèm bộ trả lời bình luận. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/video-trong-docon/SKILL\|video-trong-docon]] | Khuôn chính của Trọng Docon: người dẫn Flow, đồ họa đen cam. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/reel-tu-link-trong-docon/SKILL\|reel-tu-link-trong-docon]] | Khuôn cũ Genbot nền vũ trụ; chỉ dùng khi yêu cầu đúng kiểu này. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/thang-and-flow/SKILL\|thang-and-flow]] | Thắng AI nói trước máy quay bằng Google Flow, đổi nhiều góc máy. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/mkt-reel-faceless-thang/SKILL\|mkt-reel-faceless-thang]] | Thắng AI không lộ mặt, mascot Nhịp dẫn chuyện. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/mkt-reel-nguoi-que-thang/SKILL\|mkt-reel-nguoi-que-thang]] | Video người que minh họa cho Thắng AI. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/mkt-reel-phan-tich-thang/SKILL\|mkt-reel-phan-tich-thang]] | Phân tích một video có sẵn bằng giọng Thắng và mascot Nhịp. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/phan-tich-2-item/SKILL\|phan-tich-2-item]] | Hoạt hình 2D ngang, so sánh 2 công cụ hoặc khái niệm. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/mkt-long-tieng-concept-thang/SKILL\|mkt-long-tieng-concept-thang]] | Việt hóa video có sẵn theo nhận diện Thắng AI. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/mkt-long-tieng/SKILL\|mkt-long-tieng]] | Lồng tiếng Việt video nước ngoài, gắn thương hiệu KOL. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/mkt-reel-nhan-vat/SKILL\|mkt-reel-nhan-vat]] | Bộ gốc làm reel có nhân vật hoạt hình nhép môi. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/video-yup-ai/SKILL\|video-yup-ai]] | Video Bé Yup AI, robot hoạt hình 3D, từ kịch bản. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/reel-tool-drop/SKILL\|reel-tool-drop]] | Video 35–45 giây giới thiệu một công cụ AI. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/video-quy-trinh-he-thong/SKILL\|video-quy-trinh-he-thong]] | Video ngang khoảng 3 phút giải thích một hệ thống. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/video-create/SKILL\|video-create]] | Lên storyboard và tạo video mới từ ý tưởng trong Video Studio. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/A-Lam-video-tron-goi/video-produce/SKILL\|video-produce]] | Sản xuất video KOL: kịch bản, phân cảnh, duyệt chi phí, tạo cảnh. |

### B. Kịch bản và kế hoạch (9 skill)

Thư mục: `Skill Tạo Video/B-Kich-ban-va-ke-hoach/`

| Skill | Dùng để làm gì |
|---|---|
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/kich-ban-thang-ai/SKILL\|kich-ban-thang-ai]] | Khuôn kịch bản video ngắn Thắng AI và Freedom Builders. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/video-script/SKILL\|video-script]] | Kịch bản quay có hook, B-roll, chữ trên hình, thời lượng. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/tiktok-script/SKILL\|tiktok-script]] | Kịch bản TikTok, Reels. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/mkt-instagram-reel-script/SKILL\|mkt-instagram-reel-script]] | Kịch bản Reel 15–30 giây với 10 phương án hook. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/mkt-youtube-script-writer/SKILL\|mkt-youtube-script-writer]] | Kịch bản YouTube dài 8–15 phút. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/mkt-tiktok-content-planner/SKILL\|mkt-tiktok-content-planner]] | Kế hoạch TikTok 30 ngày theo 4 trụ cột. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/short-form-video-plan/SKILL\|short-form-video-plan]] | Kế hoạch video ngắn 30 ngày. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/ecom-video-script/SKILL\|ecom-video-script]] | Kịch bản video bán hàng. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/B-Kich-ban-va-ke-hoach/ecom-ai-video-creator/SKILL\|ecom-ai-video-creator]] | Quy trình làm video marketing bằng AI cho bán hàng online. |

### C. Dựng, hậu kỳ, kiểm tra và phát hành (12 skill)

Thư mục: `Skill Tạo Video/C-Dung-va-hau-ky/`

| Skill | Dùng để làm gì |
|---|---|
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/video-edit/SKILL\|video-edit]] | Dựng video quay thô: cắt lặng, hook, phụ đề, B-roll, nhạc, bìa. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/mkt-cat-buoi-hoc/SKILL\|mkt-cat-buoi-hoc]] | Cắt buổi học 1–3 giờ thành bản dài và nhiều video 3–6 phút. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/mindmirror-video-lo-ren/SKILL\|mindmirror-video-lo-ren]] | Hậu kỳ video người nói dọc theo kiểu Lò Rèn hoặc Poster. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/chen-logo-clip/SKILL\|chen-logo-clip]] | Gắn logo Freedom Builders đúng vị trí suốt clip. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/chen-nhac-sound-effect/SKILL\|chen-nhac-sound-effect]] | Chèn nhạc nền và tiếng động. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/thu-voice-kich-ban/SKILL\|thu-voice-kich-ban]] | Tạo giọng đọc từ kịch bản. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/ban-giao-clip-thang-ai/SKILL\|ban-giao-clip-thang-ai]] | Chuẩn dựng và bàn giao clip Thắng AI. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/thang-ai-reel-ban-giao/SKILL\|thang-ai-reel-ban-giao]] | Chuẩn reel theo khuôn Nod, nhạc, bản xem trước, thumbnail và quà. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/editor-qc/SKILL\|editor-qc]] | Checklist kiểm tra bài và video trước khi trình. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/youtube-thumbnail/SKILL\|youtube-thumbnail]] | Ba phương án thumbnail YouTube. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/youtube-seo/SKILL\|youtube-seo]] | Tiêu đề, mô tả, tag và chương cho YouTube. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/C-Dung-va-hau-ky/kol-studio/SKILL\|kol-studio]] | Quản lý KOL, tạo hình và video, soạn bài nháp đa kênh. |

### D. Nền tảng dựng hình (cài trước) (8 skill)

Thư mục: `Skill Tạo Video/D-Nen-tang-dung-hinh/`

| Skill | Dùng để làm gì |
|---|---|
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/hyperframes/SKILL\|hyperframes]] | Skill nền để dựng và xuất video bằng HyperFrames. Đọc trước tiên. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/hyperframes-cli/SKILL\|hyperframes-cli]] | Các lệnh tạo, kiểm tra, xem trước và xuất video. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/hyperframes-registry/SKILL\|hyperframes-registry]] | Khoảng 450 hiệu ứng và khối dựng sẵn. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/media-use/SKILL\|media-use]] | Nhạc, tiếng động, ảnh, icon, giọng đọc và chỉnh màu. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/motion-studio/SKILL\|motion-studio]] | Làm video đồ họa chuyển động theo phong cách chọn sẵn. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/reverse-any-video/SKILL\|reverse-any-video]] | Dựng lại một video mẫu thành dự án sửa được. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/style-sampling/SKILL\|style-sampling]] | Làm tập mới theo các phong cách giải thích có sẵn. |
| [[5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video/D-Nen-tang-dung-hinh/video-learn/SKILL\|video-learn]] | Rút nguyên tắc dựng từ video mẫu. |

## 5. Luật nội dung mới nhất

Nếu tài liệu cũ trong gói khác với các luật này, theo các luật này.

- Mọi nội dung phải qua QC trước khi đăng: lời dịch, giọng, chữ trên hình, caption và lỗi kỹ thuật.
- Video đăng cùng lúc trên Facebook, Instagram và YouTube. Bài hình ảnh đăng cùng lúc trên Facebook và Instagram.
- Video dọc giữ đủ đầu, mặt, cằm và vai; không cắt mất chủ thể.
- Icon ứng dụng phải là logo thật, lấy từ nguồn chính chủ.
- Ảnh hàng loạt làm bằng ChatGPT Images và kiểm tra kỹ dấu tiếng Việt.

---
← [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#16. Agentic OS: đội bot & skill video|START HERE · mục 16]]

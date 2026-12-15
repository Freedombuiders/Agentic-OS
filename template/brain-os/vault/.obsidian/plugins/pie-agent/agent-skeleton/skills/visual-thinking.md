---
name: visual-thinking
trigger: "visual thinking / sketchnote / book on a page / BoaP / thinking map / tóm tắt sách bằng hình / tóm tắt một trang bằng hình / minh hoạ ý / vẽ ý tưởng / atomic visual"
requires: ""
mutates: true
default_read_limit: "_agent/skills/visual-thinking.md + chỉ file _agent/skills/visual-thinking-refs/ nào cần (mindset-framework.md, thinking-maps.md, color-wheel.md)"
desc: "Tư duy bằng hình theo phương pháp Visual Thinking Workshop của Zsolt Viczián: triết lý, framework MindSET, phương pháp vẽ (7 bước, 5 kiểu minh hoạ, icon, màu, cỡ, Thinking Maps), dựng Book-on-a-Page"
llm_managed: true
slash: visual-thinking
slash_expand: "vẽ visual thinking {nội dung}"
---

# Visual Thinking

Biến sách, khoá học, ghi chú, ý tưởng thành **hình để hiểu và để nhớ**: minh hoạ một ý (atomic visual), Thinking Map, một-trang-tóm-tắt (Book-on-a-Page). Theo phương pháp của **Zsolt Viczián** (Visual Thinking Workshop, visual-thinking-workshop.com). Sơ đồ kỹ thuật / lập luận thì dùng skill `excalidraw-diagram`.

**Cách vẽ trong Pie:** chỉ dùng `EXCALIDRAW_WRITE` (mới: `elements`; sửa: `operations` sau `EXCALIDRAW_READ`). Plugin lo định dạng file, gắn nhãn và mũi tên, co hộp vừa chữ, gỡ chồng, né hình, chấm lỗi ("Chất lượng: N lỗi" — sửa bằng `operations` tới 0). Đặt hình bằng `at` (rightOf / below / inside / near …), không tự tính x, y. Lần ghi chính đặt `preview: true` và so ảnh với kế hoạch. Icon: tìm trong thư viện icon của vault bằng `LIST` thư mục icon rồi chọn theo từ khoá trong tên file, chèn bằng phần tử ảnh khi tool có; chưa có thì dùng icon Lucide (`icons` / `op lucide`). Vẽ lớn thì dựng khổ nền trước, rồi thêm từng vùng bằng `op add`. Dùng `frame` thì tạo frame ở lệnh trước, kẻ đường theo nó ở lệnh sau (`at` trỏ frame vừa tạo trong cùng lần gọi bị từ chối).

NHÃN NGƯỜI DÙNG ĐƯA: người dùng nêu tên bước / nhãn / thuật ngữ cụ thể thì ghi NGUYÊN VĂN từng chữ trong label.text hoặc text (giữ dấu, hoa thường, không viết tắt, không dịch, không đổi chữ); KHÔNG thêm tiền tố kiểu "TẦNG 1:" hay chú thích ngoặc vào chính nhãn đó, muốn đánh số hay chú thích thì dùng chữ rời riêng.

**Tài liệu kèm** (cài cùng skill vào `_agent/skills/visual-thinking-refs/`; `READ` file cần dùng, không nạp hết):

| File | Khi nào READ |
|---|---|
| `mindset-framework.md` | cần chọn / liệt kê thẻ phương pháp theo chặng (cột nền + 6 chặng, 35 thẻ) |
| `thinking-maps.md` | vẽ một Thinking Map: khung, câu hỏi cốt lõi, cách dựng bằng `EXCALIDRAW_WRITE` |
| `color-wheel.md` | chọn màu: bánh xe RYB, quy tắc một / hai / ba màu, mã hex |

---

## 1. Triết lý

1. **Vẽ là để hiểu, không phải để trang trí.** Vẽ một ý là nội hoá nó và nói lại bằng giọng của mình, vượt hẳn việc chép trích dẫn. Chính việc phải vẽ lọc ra ý nào đáng giữ thành ghi chú vĩnh viễn, ý nào chỉ "thú vị". *(Visuals as Permanent Notes)*
2. **Hình chính là ghi chú vĩnh viễn.** Atomic visual = một ghi chú Zettelkasten; "mặt sau" của hình (phần markdown của file Excalidraw) chứa metadata: nguồn, tóm tắt bằng lời, liên kết tới ý giống / ngược. *(Visuals as Permanent Notes — "Flipping the Library Card")*
3. **Tư duy không gian.** Não có sẵn hệ định vị; ngoại hoá ý ra mặt phẳng (bảng, canvas) làm rõ bản đồ trong đầu; dùng được kỹ thuật cung điện trí nhớ. Ngôn ngữ của ta vốn đã mang không gian. *(Spatial thinking)*
4. **Làm ghi chú chủ động, không sưu tầm.** NoMa của Nick Milo: thấy "hay đấy" → "cái này làm mình nhớ tới…" → "giống vì… / khác vì…" → "quan trọng vì…". Ghi chú là tài sản liên kết được, không phải kho chứa. *(The NoMa method)*
5. **Ít mà chọn lọc.** Giữ 10–15% nội dung sách; "less is usually more"; chỉ chi tiết cốt yếu với mục đích của người làm. *(Clippings Checklist, Narrative Thread)*
6. **Đừng chờ cảm hứng, đừng dựa ảnh stock.** Có quy trình và luyện mỗi ngày; ảnh stock dẫn tới ý tầm thường lạc thông điệp. *(7 Steps Concept Visuals)*
7. **Tái sử dụng như LEGO.** Ý lớn ghép từ khối nhỏ (icon → ý nguyên tử → câu chuyện → BoaP); tách nhỏ để dùng lại và để các ý tự nối với nhau. *(LEGOized Ideas)*
8. **Thiết kế cho lúc tìm lại.** Lưu với tâm thế "sau này mình sẽ tìm nó thế nào"; nhiều lối vào (vị trí, chữ cái, thời gian, nhóm, cấp bậc). *(LATCHing, After Action Review)*
9. **Câu hỏi mở là động cơ may mắn.** 12 câu hỏi yêu thích (Feynman) định hướng đọc và lọc ghi chú. *(12 Favorite Problems)*

---

## 2. Framework MindSET (cột nền + 6 chặng, 35 thẻ)

Bản đồ của workshop: cột nền Visual Thinking, rồi sáu chặng **Consuming Knowledge** (đọc, nghe, xem) · **Visualizing Key Ideas** (minh hoạ ý chính) · **Structuring Your Notes** (ghi chú vĩnh viễn) · **Connecting and Exploring** (nối ý) · **Sharing Your Insight** (chia sẻ, kể chuyện) · **Organizing Your Ideas** (sắp xếp, tìm lại). Danh sách đủ 35 thẻ theo cột: `READ _agent/skills/visual-thinking-refs/mindset-framework.md` khi cần liệt kê hoặc chọn thẻ. Tên thẻ là tên phương pháp, không phải file để tìm trong vault.

**Dùng thế nào:** xác định người dùng đang ở chặng nào rồi chọn phương pháp của chặng đó. Vd "vẽ giúp ý chính chương 3" = Visualizing (7 bước + kiểu minh hoạ); "gom cả cuốn thành một trang" = Sharing (Book-on-a-Page); "ý này liên quan gì tới ghi chú khác" = Connecting (Idea Compass, so sánh); "lưu hình này làm ghi chú" = Structuring.

---

## 3. Phương pháp vẽ

### 3.1. 7 bước minh hoạ một ý *(7 Steps Concept Visuals)*
1. **Viết ra thông điệp** muốn truyền (một câu).
2. **Liệt kê từ khoá** (có thể nhờ AI sinh).
3. **Chọn kiểu minh hoạ** (3.2).
4. **Tìm cảm hứng** — xem hình, icon.
5. **Tìm icon trong thư viện của mình** hợp nhất (3.3).
6. **Vòng lặp nhận thức** — thử, xem lại, chỉnh.
7. **Luyện mỗi ngày.**

### 3.2. Năm kiểu minh hoạ *(Illustration archetypes, Brick Road)*
**Chỉ chữ** · **Hình + chữ** · **Sơ đồ** · **Cảnh** (scene — một tình huống có nhân vật) · **Chỉ hình**. Mỗi "viên gạch" chọn đúng một kiểu.

### 3.3. Icon: Link & Think Icons *(Link & Think Icons, Session 3)*
- Xây **thư viện icon** riêng; dùng lại icon cũ, biến tấu / ghép icon có sẵn trước khi tạo mới → hình thành **từ vựng hình** riêng.
- Cùng một icon cho cùng một nghĩa ở mọi bản vẽ → **liên kết ngầm giữa các ý** (tìm ngược "icon này xuất hiện ở đâu" = may mắn bất ngờ).
- **Đặt tên:** `Icon - từ khoá, từ khoá - nguồn` (nguồn để ghi công khi xuất bản). Loại file: `Icon`, `Logo`, `Stickfigure`, `LN`, `Summary`, `BoaP`, `Illustration`, `Book Cover`.
- **Ưu tiên SVG / Excalidraw** (phóng to không vỡ, sửa được) hơn PNG / JPG.
- Thư viện icon (file riêng, có liên kết, tìm được) hơn thư viện stencil (dán vào mất liên kết); stencil linh hoạt hơn nhưng mất "may mắn bất ngờ".
- Giữ **màu và cỡ icon nhất quán**.

### 3.4. Màu: Simple Colors
- **Một bảng màu chung** cho mọi bản vẽ → đẹp và dùng lại được.
- Chọn theo lý thuyết màu trên **bánh xe RYB**: **một màu** với các sắc độ; **hai màu** bổ túc hoặc liền kề; **ba màu** tam giác. Tối đa 3 màu.
- Mã hex cụ thể (bánh xe 12 hue, bảng sắc độ của workshop): `READ _agent/skills/visual-thinking-refs/color-wheel.md` khi cần chọn màu.
- Màu để **tăng tương phản và cấu trúc**, cân bằng hình và chữ.
- Màu là **công cụ tư duy**: quy trình ghi chú ba màu, mỗi màu một vai trò cố định.

### 3.5. Cỡ: Standard Proportions
- **Lưới cỡ (size guide)** để mọi vật cùng loại cùng cỡ.
- **Bốn cỡ chữ cố định**: XL tiêu đề phần · L phần con · M phần phụ · S chi tiết.
- Hình con (LEGOized) nhúng vào bản vẽ khác ở **100%**, không co kéo tay → ghép lại vẫn khớp.

### 3.6. Khung tư duy có sẵn

8 Thinking Maps (David Hyerle), mỗi map cho một việc tư duy; ghép tự do. Mỗi map có một **khung** và một **câu hỏi cốt lõi** ghi ở đỉnh khung:

| Việc tư duy | Map |
|---|---|
| Định nghĩa trong bối cảnh | **Circle** (danh từ quanh chủ đề) |
| Mô tả thuộc tính | **Bubble** (tính từ quanh chủ đề) |
| So sánh, đối chiếu | **Double-Bubble** |
| Phân loại, nhóm | **Tree** |
| Bộ phận của tổng thể | **Brace** (tổng bên trái, phần bên phải) |
| Trình tự | **Flow** (storyboard, lịch, luồng lập luận, luồng của cuốn sách) |
| Nguyên nhân và hệ quả | **Multi-Flow** |
| Ví von | **Bridge** ("A với B NHƯ C với D", nhân tố nối thường là động từ) |

Dựng khung từng map bằng `EXCALIDRAW_WRITE` (`at`, không toạ độ): `READ _agent/skills/visual-thinking-refs/thinking-maps.md` trước khi vẽ một map.

Ba công cụ nối ý khác:

- **Idea Compass** (Vicky Zhao): Bắc = nguồn gốc, phạm trù lớn · Nam = ý con, đóng góp, dẫn tới · Tây = ý giống, hỗ trợ · Đông = ý đối lập, cạnh tranh, biến đổi.
- **IBIS** (lập luận): Vấn đề (?) → Phương án → Lý lẽ ủng hộ (+) / phản bác (−) → Bằng chứng → Quyết định. *(Storyboard 4)*
- **Concept map / mind map** cho Ideas Atlas: ý chính → ý phụ → ý ngoại vi; mỗi khái niệm: tên, định nghĩa, câu hỏi.

### 3.7. "Ăn gian" hợp lệ: Cheating
Không giỏi vẽ vẫn được: **đồ lại** ảnh tham khảo · **chuyển SVG thành nét Excalidraw** rồi sửa · **sinh icon bằng AI** rồi tách nền · **ghép nhiều icon**, che bớt bằng mảng màu, thêm vài nét cho riêng, **đổi màu** theo bảng màu.

---

## 4. Dựng một trang (Book-on-a-Page)

### 4.1. Bố cục *(Narrative Thread, Storyboard 4)*
Câu hỏi đầu tiên:
- Cấu trúc tổng thể là gì? **Theo chương** hay **theo chủ đề**?
- Có **cảnh neo** không (một vật / tình huống xuyên suốt sách) → dùng làm **vật chứa** các ý.
- Có **một hình mạnh duy nhất** không?
- Chi tiết nào cốt yếu?
- Mình có sống khác đi sau khi đọc không? (cái "take a stand")

Kiểu bố cục: **ý lõi ở giữa, các phần vây quanh** (nhiều biến thể 4–9 phần) · **bố cục truyện tranh** (ô theo hàng) · **intro → các phần → kết luận** · mind map · flowchart.
**Dẫn đường cho mắt:** đường kẻ ngăn · tiêu đề phần có màu / nền · nền khối · mũi tên.
**Hình mở đầu thật mạnh** làm điểm vào, gợi nhớ toàn bộ chi tiết. *(Iterative Reading)*

### 4.2. Gạch và thẻ *(Brick Road, Card Forcing Function)*
- Lấp trang **từng viên gạch**: mỗi hình chữ nhật **một ý**, cao rộng tuỳ ý, viên mới **chạm** viên đã có.
- **Khung cỡ chuẩn** (thẻ, giấy note) cho mỗi chương → buộc phải chắt ý; các thẻ như bộ slide trình bày.

### 4.3. Trường, hình, dòng *(Forms, fields and flows — Dave Gray)*
- **Field (trường):** chọn khổ trước — A4, Letter, 16:9 trình chiếu, hay cuộn (scroll); dọc / ngang; khung cố định, khoá lại.
- **Forms (hình):** xếp thẻ / ô / khối LEGO vào trường.
- **Flows (dòng):** nối các hình theo kiểu chuyển cảnh.

### 4.4. Chuyển cảnh và khoảng trống *(Transitions and Gutters — Scott McCloud)*
Sáu kiểu chuyển giữa các ô: khoảnh khắc→khoảnh khắc · hành động→hành động · chủ thể→chủ thể · cảnh→cảnh · **khía cạnh→khía cạnh (phổ biến nhất ở BoaP)** · phi logic (hiếm). Khoảng trống giữa ô (gutter) để người xem tự nối — dùng có chủ đích.

### 4.5. Kể chuyện *(Storytelling Secret — South Park)*
Nối các nhịp bằng **NHƯNG / VÌ VẬY / BỞI VÌ / TUY NHIÊN**, không bằng "VÀ RỒI" (nhàm). Có thể chia ba hồi.

---

## 5. Quy trình 6 buổi của workshop (từ sách tới trang)

| Buổi | Việc |
|---|---|
| 1. Intro & Highlights | Đọc có mục đích ("đọc sách này để làm gì?"); đánh dấu tiêu đề chương; **chờ một khẳng định** ("vì thế này thế kia"); điều bất ngờ / ngược trực giác; không đánh dấu điều đã biết; ≤ 10–15%; ghi 1–2 câu "vì sao hay, gợi nhớ gì, ý minh hoạ"; gắn thẻ `.quote .example .context .keyPoint .research .furtherReading .illustration` |
| 2. Map out your workflow | Mỗi sách một thư mục; quy ước tên (`LN -`, `Summary -`, `IIB -`, `BoaP -`, `Icon -`); lưới cỡ, quy tắc cỡ chữ, bảng màu; lỗi hay gặp: cỡ hình lệch nhau, icon tên "paste image 123", nhồi nhiều ý vào một hình |
| 3. Processing Literature Notes | Thư viện icon (LEGO); mỗi chương: đánh dấu → **hình nguyên tử thô** → **chương-trên-một-trang**; xây góc nhìn rộng (podcast, phỏng vấn); khuôn NoMa cho mỗi ghi chú: `OwnWords, ImportantWhy, Tags, CompareTo, ContrastsTo, RetrievalContext, Metaphor, Questions` |
| 4. Building the BoaP | Cốt truyện, bố cục (4.1–4.5), IBIS |
| 5. Visual Zettelkasten | Chọn hình thành ghi chú vĩnh viễn; tách hình lớn thành các khối nhỏ để dùng lại (script "Deconstruct selected elements into new drawing" trong Script Library của plugin Excalidraw, người dùng tự cài; Pie không gọi được script, chỉ làm theo ý: cắt phần cần dùng lại thành bản vẽ riêng); nối bằng Idea Compass |
| 6. Final Showcase | Trình bày |

Tóm tắt nhiều lớp (Tiago Forte): lớp 0 nguyên văn → đánh dấu → in đậm → tóm tắt → hình; chỉ đi sâu tới lớp cần thiết.

---

## 6. Áp vào một yêu cầu (làm theo thứ tự)

1. **Nguồn:** người dùng đưa ghi chú / file → đó là nguồn; không thì tra vault (`SEARCH` / `READ`, ưu tiên ghi chú đọc sách / tóm tắt sách nếu có), rồi mới web. Ghi nguồn.
2. **Chặng MindSET** nào → chọn phương pháp (mục 2).
3. **Một ý:** chạy 7 bước (3.1): viết thông điệp một câu → từ khoá → kiểu minh hoạ (3.2) → icon từ thư viện (3.3) → vẽ → xem ảnh → sửa.
4. **Một trang:** trả lời các câu hỏi bố cục (4.1), chọn khổ (field) bằng một rectangle nền (`backgroundColor: "transparent"`) làm khổ, xếp gạch / thẻ (4.2), nối bằng NHƯNG / VÌ VẬY (4.5), hình mở đầu mạnh.
5. **Hình thức:** một bảng màu ít màu (mực đen + một màu nhấn), 4 cỡ chữ (XL / L / M / S), icon cùng cỡ, chữ rời ngắn 2–6 từ cạnh icon (`at: {near | below}`), nét tay.
6. **Soát:** "Chất lượng: 0 lỗi"; ảnh có trả lời được thông điệp ở bước 1 không; mỗi ý chính có icon; ít mà chọn lọc.
7. **Mặt sau:** khi tạo atomic visual để lưu làm ghi chú vĩnh viễn, đề xuất metadata NoMa (OwnWords, ImportantWhy, CompareTo, ContrastsTo, Questions) và liên kết theo Idea Compass.

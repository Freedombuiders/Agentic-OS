# Phụ đề tiếng Việt: chia chữ, tô từ khoá, từ cần giữ

Máy dựng phụ đề từ **lời chép đã cắt** (mỗi từ có mốc thời gian) bằng chữ HTML theo hồ sơ kênh và phong cách. Bạn quyết định bốn thứ: `styleId`, `position`, `maxWordsPerChunk`, `highlight`.

## Chia chữ (`maxWordsPerChunk`)

Một khối phụ đề hiện cùng lúc tối đa `maxWordsPerChunk` từ.

| Nhịp / loại video | `maxWordsPerChunk` |
|---|---|
| Nhanh, gắt (`fast`, TikTok, công nghệ, bán hàng) | 2 đến 3 |
| Bình thường (`normal`) | 3 đến 4 |
| Chậm, bài giảng (`calm`), đoạn dài | 5 đến 6 (câu đầy đủ) |
| Karaoke / từng từ (`/podcast`) | theo từng từ, chunk 4 đến 6 |

Tiếng Việt: mỗi **tiếng** là một từ trong lời chép (whisper tách theo âm tiết), nên "dựng video" là 2 từ. Quy tắc chia mà máy theo và bạn cần nhớ khi chọn con số:

- Khối không **vắt qua ranh giới đoạn cắt**: sau điểm cắt luôn bắt đầu khối mới, để chữ không nhảy giữa hai cảnh.
- Khối nên ngắt ở chỗ nghỉ tự nhiên (dấu phẩy, "và", "nhưng", "vì") khi có thể; không để dính một tiếng lẻ cuối câu (VD "dựng video" + "nhanh" rời nhau là xấu).
- Giữ cụm không tách: số + đơn vị ("50 %", "100 W", "3 bước"), họ tên, tên sản phẩm, từ cần giữ nguyên.
- Mỗi khối hiện ít nhất khoảng 0,4 giây; nhanh hơn thì người xem không đọc kịp, khi đó tăng `maxWordsPerChunk`.

## Vị trí (`position`)

- `bottom`: mặc định, dưới khung nhưng **trên vùng giao diện của nền tảng** (xem `covers.md` về vùng an toàn: khoảng 25% dưới cùng bị nút và caption đăng bài che trên TikTok/Reels).
- `middle`: video có mặt người ở nửa trên và chữ cần nổi, hoặc phong cách điện ảnh/hài.
- `behind`: chữ nằm **sau lưng người nói** (cần tách nền). Chỉ dùng khi phong cách đòi hỏi và người nói chiếm khung rõ ràng; nếu không chắc, dùng `bottom`.
- Nhìn khung hình (D9): chữ không được che mặt, miệng, vật đang nói tới.

## Từ nhấn (`highlight`)

`highlight` là danh sách từ hoặc cụm sẽ được tô màu nhấn (màu `accent` của hồ sơ, hoặc `highlight` của phong cách) và phóng nhẹ.

- Chọn **thuật ngữ, con số, tên công cụ, lợi ích, từ cảm xúc chính**. Không chọn từ chức năng ("là", "và", "thì").
- Tối đa khoảng **8 đến 12 từ cho cả video**. Nhấn nhiều thì không còn là nhấn (validate cảnh báo trên 12).
- Ghi **đúng như trong lời chép** (khớp không phân biệt hoa thường). Cụm nhiều tiếng ghi nguyên cụm: `"3 bước"`.
- Mỗi lần xuất hiện của từ đó trong video đều được tô; nếu chỉ muốn nhấn một lần thì dùng hiệu ứng `keyword-pop` thay vì `highlight`.
- Ưu tiên nhấn từ mà **người nói cũng nhấn giọng**; nghe qua lời chép tìm chỗ "lên giọng" hoặc lặp lại.

## Từ cần giữ nguyên (`profile.keepWords`)

Tên sản phẩm, thương hiệu, tên riêng, thuật ngữ người nói đã chọn. Quy tắc cứng:

1. Chữ đó trong phụ đề, `highlight`, `overlays[].props`, `hook.text`, `meta` phải **giống từng ký tự** với `keepWords` (dấu, hoa thường, dấu cách).
2. **Không "sửa chính tả"**. Nếu whisper chép "frido os" mà `keepWords` có "FreedomOS", chữ hiển thị là "FreedomOS" (máy đã dùng `keepWords` làm gợi ý khi chép; nếu vẫn sai, **báo cho chủ kênh** thay vì tự đoán, hoặc sửa bằng cách đưa đúng từ vào `props` của hiệu ứng).
3. Không dịch, không viết tắt, không đổi sang chữ thường, không tách hoặc nối.
4. Khi không chắc một từ lạ có phải tên riêng không: giữ nguyên như lời chép và hỏi chủ kênh một câu.

## Kiểu chữ (`styleId`)

Mã kiểu chữ trong kho (`caption:*`), mặc định theo phong cách (cột "phụ đề" ở `styles.md`): `highlight-bar`, `bottom-clean`, `outline-highlight`, `boxed`, `karaoke`, `pair-words`, `bold-uppercase`... Hồ sơ kênh có thể ép font phụ đề riêng (luôn dùng font hỗ trợ tiếng Việt đầy đủ dấu). Đừng tự chọn kiểu chữ trái luật kênh (VD kênh cấm chữ đỏ).

## Bổ sung: caption đăng bài và nhịp chữ (tham khảo kho mẫu, đã viết lại)

Phần trên là **phụ đề trên hình**. Caption đăng bài (`meta`) khác: một bài một việc.

- **Một caption, một hành động**: bình luận, lưu, chia sẻ hoặc bấm link. Có hai việc thì chọn một.
- **Dòng đầu phải sống sót khi bị cắt** ("xem thêm"): khoảng 125 ký tự đầu của Instagram/Facebook, phần đầu của TikTok. Hook nằm ở đây, không để lời chào chiếm chỗ.
- **Độ dài gợi ý**: TikTok 50 đến 150 ký tự; Reels/Instagram 150 đến 300; Facebook 100 đến 250; YouTube Shorts: tiêu đề ngắn, mô tả một hai câu. Hashtag 3 đến 5 cho TikTok, 5 đến 15 cho Instagram, 0 đến 2 cho Facebook. Đây là mức gợi ý, kênh có số đo riêng thì theo số đo của kênh.
- **Cấu trúc**: hook → một hai câu giá trị → một CTA → hashtag. Viết như người nói, không như bản tin.
- **Quá giới hạn thì cắt phần giữa**, không cắt hook và CTA.
- **Một thông điệp, nhiều nền tảng**: viết bản đầy đủ nhất trước, rồi rút gọn cho từng nơi; không dùng chung một chuỗi hashtag.
- **Link**: Instagram và TikTok không bấm được link trong caption, nên ghi "link ở bio" khi đúng thật; không ghi gì mà kênh không có.
- **Nguồn nhạc, ảnh, clip có yêu cầu ghi nguồn** (CC-BY) phải nằm trong caption (xem `audio.md`).
- **Tin AI**: ghi tên model, ngày công bố và nguồn (blog hoặc trang chính thức) ở dòng cuối; chưa xác minh thì viết "chưa xác minh".

### Nhịp chữ trên hình cho video ngắn (≤ 60 giây)

- Cứ **2 đến 3 giây** có một thay đổi nhìn thấy (đổi cảnh, chữ mới, zoom nhẹ); đoạn demo thao tác được giữ lâu hơn (xem `lessons/nhip-cat-theo-phong-cach.md`).
- **Chữ lớn ngắn 3 đến 7 từ**, hiện cùng lúc người nói nhắc đúng ý đó; chữ nhắc lại nguyên lời đang nghe thì rút xuống từ khoá.
- **Không có giây chết**: mỗi giây có hình hoặc âm động; khoảng lặng chỉ giữ khi có chủ đích (trước câu chốt).
- **CTA hiện trên hình** ở 2 đến 3 giây cuối, cùng lúc người nói nói ra; đặt trong vùng an toàn (`covers.md`).
- **Từ gợi giữ chân** ("đoạn này mới quan trọng", "chờ chút") dùng tiết kiệm, một lần mỗi video, và chỉ khi sau đó thật sự có điều đáng chờ.

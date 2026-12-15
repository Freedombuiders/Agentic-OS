# B-roll: chèn đúng lúc, có lý do

B-roll là cảnh chèn lên trên giọng nói để minh hoạ điều người nói **đang nói**. Mỗi B-roll trong plan có lý do ghi rõ, hiện cho chủ kênh trong tab B-roll ("khi nói 'sạc 100W'") và chủ kênh bật/tắt từng cái.

```json
{
  "id": "b1",
  "anchorWord": 55,
  "duration": 2.5,
  "title": "Cận cảnh củ sạc 100W",
  "reason": "khi nói 'sạc 100W'",
  "source": "product",
  "assetId": "image:sac-100w",
  "layout": "card",
  "enabled": true
}
```

## Khi nào chèn

Chèn khi **có thứ cụ thể để cho xem**: tên sản phẩm, một con số có hình, một phần mềm, một địa điểm, một thao tác đang được nhắc tới. Che khoảng nhảy cắt (jump cut) hoặc làm mới hình sau 8 đến 10 giây chỉ có một khung người nói cũng là lý do chính đáng.

Không chèn khi: người nói đang kể cảm xúc, nhìn thẳng ống kính để thuyết phục (mặt người nói là nội dung), hoặc không có hình hợp (không có thì **bỏ**, đừng đặt thẻ giữ chỗ cho đủ số lượng).

Số lượng gợi ý: `calm` 0 đến 2, `normal` 1 đến 3, `fast` 2 đến 5 cho video một phút. Không hai B-roll liền nhau trong 3 giây.

## Neo và thời lượng

- `anchorWord`: từ người nói bắt đầu nhắc điều được minh hoạ; máy tự dời nếu cắt đổi. Không neo vào từ bị cắt.
- `duration`: **1,5 đến 4 giây** là vừa. Dài hơn 5 giây thì người xem quên mất người nói; dưới 1 giây thì không kịp nhìn. Hết cảnh thì quay lại người nói.
- Không để B-roll che câu chốt hoặc lời kêu gọi cuối.

## `source`

| source | Là gì | Cần |
|---|---|---|
| `product` | ảnh/video sản phẩm chủ kênh điền trong form thông tin của việc | `assetId` của mục tải lên (xem `project show`, trường `brief`) |
| `library` | ảnh/video trong kho (`assets search <từ> --kind image` hoặc `video`) | `assetId`, mục phải `available: true` và chưa bị tắt |
| `upload` | tệp chủ kênh đã tải lên cho việc này | `assetId` |
| `ai` | cảnh tạo bằng AI (RocketFlow) khi không có hình thật | `prompt` mô tả rõ cảnh. Chủ kênh duyệt kế hoạch trước, **bạn không tạo ảnh/video** |

Thứ tự ưu tiên: **sản phẩm thật (`product`/`upload`) > kho (`library`) > AI**. Hình thật của chính sản phẩm luôn thắng hình minh hoạ. Nguồn `ai` chỉ khi chủ kênh cho phép hoặc phong cách yêu cầu (điện ảnh, hài).

Không có `assetId` (hoặc không tìm thấy): máy chỉ hiện thẻ giữ chỗ có chữ; đừng làm vậy trừ khi đã nói với chủ kênh rằng bạn đề xuất cảnh này và họ cần bổ sung hình.

## `layout`

- `full`: B-roll phủ toàn khung (video minh hoạ, ảnh sản phẩm rõ). Che người nói; dùng khi hình **là** nội dung.
- `card`: thẻ nổi (ảnh bo góc) trên nền người nói; người nói vẫn thấy được. Dùng cho ảnh sản phẩm, chụp màn hình, logo.
- `cutout`: PNG alpha thật nằm trên đầu người nói, không thẻ/viền/nền. Dùng cho `/edit-video-talking-head`; đặt `box` theo phần trăm khung và soát để không che mặt/tay.

- `split`: người nói thu vào khung dưới (khoảng 42% chiều cao, cắt nửa người, mặt ở 1/3 trên của khung) trên canvas lưới sáng màu nền thương hiệu; thẻ ở nửa trên, cả hai có khung chọn với tay nắm. Dùng cho câu giải thích một tính năng.
- `fullscreen-blur`: thẻ chiếm gần cả khung trên nền là chính người nói bị làm mờ, tối. Dùng cho câu khoe kết quả.
- Mỗi lần đổi bố cục có nhoè ngắn; các thẻ cùng bố cục cách nhau dưới 0,5 giây được nối thành một đoạn (không giật về toàn khung). Khung dưới hợp clip dọc 9:16: quay thật hoặc avatar HeyGen.

Dọc 9:16: thẻ đặt nửa trên (trên vùng phụ đề, dưới vùng giao diện trên cùng). Phong cách sản phẩm (`/sanpham`, `/review`): ưu tiên `card`; `/huongdan` quay màn hình: thường không cần B-roll.

## `reason`

Một câu tiếng Việt, cụ thể, trích đúng lời người nói: `khi nói 'ưu đãi 30%'`, `che chỗ nhảy cắt giữa hai ý`, `minh hoạ cho thao tác bấm nút Xuất`. Không viết "cho sinh động".

## Giấy phép

Mục kho có `license` và `attribution`. CC-BY thì thêm dòng ghi nguồn vào `meta.caption`. Không dùng ảnh/clip nào không rõ nguồn. Không tải hình từ internet.

## Nguồn `ui`: thẻ giao diện dựng bằng code

`source: "ui"` không cần file: thẻ HTML tự dựng dần theo thời gian (màu, font lấy từ hồ sơ kênh). Đặt `ui: {kind, props, cursor?, sfx?}`:

| kind | props | chuyển động |
|---|---|---|
| `grid` | `title`, `count`, `label` (mặc định "cảnh"), `tags[]` (nhãn từng ô), `cols` | số đếm từ 0 lên `count`, các ô bật lần lượt |
| `list` | `title`, `items[]` (≤6), `tags[]`?, `times[]`? (giây từ đầu thẻ) | từng dòng trượt vào, dấu ✓ tô màu |
| `prompt` | `title`, `text`, `badge`?, `button` (mặc định "Chép prompt"), `done` | chữ gõ ra từng từ, con trỏ tự bấm nút, nút đổi thành "Đã chép ✓" |
| `compare` | `title`, `labelA`, `labelB`, `textA`/`textB` hoặc `assetA`/`assetB` (ảnh/video kho), `marksA`/`marksB` (số vạch cắt) | A rồi B trượt vào, vạch cắt mọc lên |
| `timeline` | `title`, `tracks[]` (vd Video, Giọng, Nhạc, SFX), `seconds` | từng track hiện lên, đầu phát chạy, mã thời gian đếm |
| `browser` | `url`, `assetId`? (ảnh chụp màn hình), `headline`, `lines[]`, `badge` | địa chỉ gõ ra, trang tải; có ảnh thì zoom chậm |

- `cursor`: `[{at, x, y, click?}]`, `at` giây từ đầu thẻ, `x`/`y` phần trăm của thẻ. Con trỏ lướt giữa các điểm, bấm thì có gợn sóng.
- Tiếng động tự động (kho): whoosh khi thẻ vào, pop mỗi phần tử, click khi bấm, gõ phím khi gõ, "confirm" khi chép. Tối thiểu 0,12 giây giữa hai tiếng, tối đa 6 pop mỗi 2,5 giây, bỏ tiếng nằm trong 0,1 giây quanh `sfx[]` của plan. Tắt bằng `sfx: false` hoặc phong cách `sfxDensity: none`.
- Neo thẻ vào từ đầu câu để hình bằng chứng xuất hiện trong 0,5 giây; `duration` bằng độ dài câu.
- Không bịa số: `count`, `seconds`, nội dung prompt phải có trong lời nói hoặc `brief`.


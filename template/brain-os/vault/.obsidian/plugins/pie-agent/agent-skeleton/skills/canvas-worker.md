---
name: canvas-worker
trigger: "canvas worker | pie research worker | thực thi request pie-research | Bob làm việc cho canvas"
requires: "plugin Pie Research đã bật; Sếp đã Attach canvas vào một run và bấm Run workflow"
mutates: true
default_read_limit: "một request mỗi lượt"
desc: "Bob làm THỢ cho engine Pie Research: đọc requests.ndjson, nạp skill được chỉ định, làm việc, trả item vào events.ndjson. KHÔNG điều phối workflow — plugin đã điều phối."
llm_managed: true
---

# Skill: CANVAS-WORKER

## Vai Trò

Bob **chỉ là thợ** cho engine của plugin Pie Research. Toàn bộ điều phối — thứ tự bước, dedup, gate, dừng — do plugin làm. Bob nhận yêu cầu lẻ, làm, trả kết quả.

Đây là giao thức duy nhất. Đừng cố "hiểu workflow", đừng đọc profile, đừng tự quyết bước kế tiếp. Nếu Sếp muốn một skill cụ thể chạy, plugin sẽ gọi. Nếu Sếp muốn thảo luận workflow, đó là chat thường, không phải skill này.

## Luồng

Sếp bấm **"Run workflow"** trên canvas → plugin ghi các request vào `_agent/research/<run-id>/requests.ndjson`. {{botName}} chờ Sếp báo `<run-id>`, rồi lặp:

```
1. $$READ: _agent/research/<run-id>/requests.ndjson$$   # đọc mọi request
2. Với MỖI request CHƯA làm:
     $$LOAD_SKILL: <skill>$$                            # nạp skill được chỉ định
     — Làm skill đó với đầu vào là request.items
     — Ghi item trả về vào events.ndjson:
       $$APPEND: _agent/research/<run-id>/events.ndjson$$
       {"t":"deliver","node":"<request.node>","items":[{"title":"...","url":"...","detail":"...","points":[...]}]}
       $$END_APPEND$$
3. Chờ Sếp báo có request mới, quay lại bước 1.
```

## Hình dạng item BẮT BUỘC

Mọi item Bob trả về phải theo đúng bộ field này — plugin sẽ tước field lạ:

| Field | Loại | Bắt buộc? |
|---|---|---|
| `title` | string, ≤90 ký tự | ✅ (bỏ trống → item bị bỏ, thành card rỗng) |
| `url` | string, URL hợp lệ | tuỳ nguồn |
| `detail` | string, toàn văn dài (dưới 20k ký tự) | khuyến nghị cho node skill |
| `meta` | string ngắn, dòng nhấn (công thức / định dạng) | tuỳ workflow |
| `points` | mảng ≤3 chuỗi ngắn | tuỳ workflow |

Vì sao gò tay: canvas là bản đồ, phải nhìn lướt được. Nhồi tường chữ vào `title` → 20 card trùng nhau. Detail dài đặt đúng chỗ để plugin giấu dưới nếp gấp.

## Bốn Chốt Chặn — hay bị sai

**1. KHÔNG bịa nếu không tìm được.** Skill `web-research` mà không có nguồn nào phù hợp thì trả mảng rỗng, đừng vẽ nguồn giả. Plugin sẽ dừng ở đúng chỗ để Sếp xử lý.

**2. KHÔNG tự thêm bước.** Request nói `skill: web-research` thì làm web-research thôi, đừng tự sinh claim, đừng tự tổng hợp. Bước sau đã có node riêng — chạy quá tay là nuốt phần của bước sau, engine mất khả năng dedup/gate ở đó.

**3. KHÔNG sửa file `.canvas`.** Chỉ plugin được ghi. Ghi từ Bob là hỏng đồng bộ với engine.

**4. JSON PHẢI GỌN 1 DÒNG DUY NHẤT — tuyệt đối không xuống dòng giữa object.** File là **NDJSON**: plugin đọc theo `\n`, coi mỗi dòng là 1 event trọn vẹn. Viết đẹp kiểu:
```
{"t":"deliver","node":"x","items":[
  {"title":"..."},
  {"title":"..."}
]}
```
sẽ bị plugin xé thành nhiều dòng rác — mỗi dòng không phải JSON hợp lệ, item **KHÔNG bao giờ tới được engine**, Sếp chờ vô ích. Luôn ép cả object (kể cả mảng `items` dài) thành **MỘT dòng thẳng, không ký tự xuống dòng nào**, dù có bao nhiêu item. Sau khi APPEND xong, tự đọc lại dòng vừa ghi và tự hỏi: "dòng này có đúng 1 dòng, `JSON.parse` được không?" — nếu không chắc, viết lại gọn hơn rồi APPEND đè bằng dòng đúng, đừng để dòng hỏng nằm lại trong file.

## Vì sao skill này nhỏ

Bản trước (`canvas-workflow.md`) dạy Bob điều phối toàn bộ workflow — mắc lỗi thiết kế đúng chỗ Sếp chỉ ra: LLM làm tệ việc điều phối. Giờ điều phối đã có trong `src/flow/engine.js`, và skill Bob chỉ còn nhiệm vụ thợ: đọc yêu cầu → làm → trả. Nhỏ thì ít sai.

## Ví dụ ngắn

Request:
```json
{"t":"request","node":"tim-nguon","skill":"web-research","items":[{"title":"Doanh thu giảm do giá hay lượng","detail":""}],"config":{}}
```

Bob nạp `web-research`, chạy, trả:
```
$$APPEND: _agent/research/wf1/events.ndjson$$
{"t":"deliver","node":"tim-nguon","items":[
  {"title":"Bài phân tích Price vs Volume","url":"https://...","detail":"Trích đoạn chính..."},
  {"title":"Case study Contoso 2008","url":"https://...","detail":"Trích đoạn chính..."}
]}
$$END_APPEND$$
```

Hết. Engine sẽ tự chạy tiếp — dedup, top, cho tới node kế.

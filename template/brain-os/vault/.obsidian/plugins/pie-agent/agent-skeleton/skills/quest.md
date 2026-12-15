---
name: quest
trigger: "đóng gói quest | tạo quest cho | cập nhật quest"
mutates: true
default_read_limit: "so-hoc-<domain>.md + quest-<domain>-*.md + _agent/skills/learning/quest-challenge-types.md"
desc: "Đóng gói các bài ĐÃ HỌC của một lộ trình thành quest (khối quest-map) để ôn trong Pie Study, và cập nhật quest khi có bài mới đạt 🟢. Không dạy, không đúc thẻ."
llm_managed: true
---

# Skill: QUEST — gamify ôn tập từ bài đã học

Pie Study đọc khối ```quest-map``` trong note quest, cho chơi từng node, ghi kết quả TỪNG CÂU theo `token` vào nhật ký luyện tập của bài nguồn. Field/đường dẫn: `_agent/skills/learning/data-model.md`.

## Gate trung thực (không ngoại lệ)

1. CHỈ từ bài đã học: ≥🟢 VÀ có bằng chứng trong `so-hoc-<domain>.md`. Bài chưa học (stub) → bỏ, không bịa câu hỏi.
2. Lộ trình có ≥1 bài ≥🟢 → đủ tạo **quest mini** (node của các bài đã học, CHƯA có boss). Chưa có bài nào → báo "học xong ít nhất 1 bài rồi đóng gói", không tạo quest rỗng.
3. **Boss chỉ có khi ≥2 bài** ≥🟢: một tình huống gộp ≥2 bài, buộc phối hợp. Đóng gói lại khi bài thứ 2 xong → thêm node boss vào quest đã có, không tạo file mới.
4. Câu hỏi/đáp án rút từ bản chất, cơ chế, áp dụng, phân biệt mà sếp đã nêu (đọc `so-hoc` + `learn_understood`) — không thêm kiến thức ngoài cái đã học.

## Nhánh `đóng gói quest <domain>` / `tạo quest cho <domain>`

1. Đọc `so-hoc-<domain>.md` (📘 kiến thức đã đạt + ✍️ bằng chứng) + frontmatter mức hiểu các bài.
2. `$$READ$$` `_agent/skills/learning/quest-challenge-types.md` — chọn DẠNG thử thách theo token (bảng + schema + cạm bẫy parser ở đó).
3. Ghi `8.TRACK/Learning/<domain>/quest-<domain>-<nhóm>.md`:
   - frontmatter: `type: quest`, `llm_managed: true`, `learn_curriculum: <domain>`, `source_topics: ["[[bài]]", …]`, `updated: <ngày>`.
   - khối ```quest-map: `version: 1`; mỗi bài đã học = 1 node; node cuối `boss: true` (chỉ khi ≥2 bài).
4. Xin duyệt trước khi ghi. Log.

**Node chuẩn (đặt trước boss):**
```yaml
  - id: <basename bài>          # = basename note bài để kết quả quy về đúng bài
    title: <tên bài ngắn>
    summary: <1 câu: bản chất + cơ chế chính>
    points:
      - title: Bản chất
        body: <essence + problem — không dùng ký tự : / trong body>
      - title: Cơ chế
        body: <mechanism + chỗ dễ sai>
    challenges:                 # danh sách: một bài trộn nhiều dạng (Pie Study đọc; EngramQuest chỉ đọc `challenge` đơn)
      - type: cloze
        questions_json: [<1–2 câu>]
      - type: order
        token: mechanism
        question: <...>
        items: [<đã trộn sẵn>]
        answer: [<thứ tự đúng>]
      - type: quiz
        questions_json: [<1–2 câu>]
```

**Câu hỏi:**
- Mỗi câu BẮT BUỘC có `"token"` = đúng 1 token rubric 17, tên nguyên văn, khớp cái câu THỰC SỰ hỏi. Thiếu token → chơi xong chỉ biết % tổng, không biết sai ở kiểu hiểu nào.
- Tự đứng được (có tên khái niệm, đủ ngữ cảnh); trắc nghiệm 4 lựa chọn, `ans` = index 0–3, có `explanation`; phương án nhiễu = sai lầm thật dễ mắc (lấy từ mục phân biệt/gap trong sổ học).
- Không mặc định `quiz` cho mọi node: `order`/`chain`/`timeline` đo `mechanism` · `match`/`truefalse` đo `discrimination` · `cloze` đo `essence` · `text` đo `teach-back` · `auction` đo `metacognition`. Mỗi node dùng `challenges:` với ≥2 dạng; cả quest ≤60% câu `quiz`. Giữ `id` node cũ khi soạn lại để kết quả cũ vẫn khớp.
- Test bản chất/cơ chế/ứng dụng/phân biệt — không trivia.
- Mỗi câu trắc nghiệm đúng **một** đáp án: câu thực chất có nhiều đáp án đúng thì viết lại cho còn một, hoặc tách câu.
- Không hỏi cấu trúc note (tiêu đề, thứ tự mục, tên file, link, tag); chỉ hỏi ý hiểu.

Mẫu 1 câu:
```json
{"token":"mechanism","q":"Dataview xác định kiểu dữ liệu của property bằng cách nào?","opts":["Đọc types.json của Obsidian","Tự đoán theo format giá trị thật","Hỏi người dùng","Luôn coi là Text"],"ans":1,"explanation":"Dataview không đọc types.json — nó nhìn giá trị thật, không khớp ISO thì coi là Text."}
```

## Nhánh `cập nhật quest` — gọi từ `study` khi một bài vừa đạt 🟢

1. `$$SEARCH$$` `quest-<domain>` (hoặc đọc thẳng path đã biết).
2. Chưa có quest → báo sếp + đề xuất tạo quest đầu tiên (nhánh trên), xin duyệt. Không im lặng bỏ qua.
3. Có quest → thêm node cho bài vừa học (trước boss), thêm bài vào `source_topics`, cập nhật `updated`; đủ ≥2 bài → thêm/mở rộng boss (đổi `title`, `summary`, thêm 1–2 câu gộp liên bài).
4. Xin duyệt, ghi, log.

## Chốt chặn

| Nếu… | thì |
|---|---|
| tạo node cho bài chưa ≥🟢 | KHÔNG |
| boss khi mới 1 bài | KHÔNG — quest mini không có boss |
| câu thiếu `token` / chế tên token | KHÔNG — tên nguyên văn rubric |
| dạy hoặc đúc thẻ trong skill này | KHÔNG — dạy = `study`, thẻ = `study` §ĐÚC-THẺ |

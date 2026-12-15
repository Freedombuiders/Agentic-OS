---
name: cham-hieu
trigger: "kiểm tra nhanh | chấm bài tự luận | tôi biết rồi kiểm tra tôi"
mutates: true
default_read_limit: "1 topic note + _agent/skills/learning/ghi-mastery.md"
desc: "Chấm mức hiểu không qua buổi dạy: kiểm nhanh 5 core cho bài sếp nói đã biết, hoặc chấm một bài tự luận gửi từ Pie Study. Tick token chỉ khi có bằng chứng và sếp duyệt."
llm_managed: true
---

# Skill: CHẤM HIỂU — lối tắt vào bước chấm, không dạy

Tiêu chí từng token: `learning-mode` §Rubric (không tự chế). Field: `_agent/skills/learning/data-model.md`. Ghi: `_agent/skills/learning/ghi-mastery.md`.

**Luật chung:** chỉ tick token có bằng chứng là LỜI SẾP trong phiên này · đề xuất trước, sếp duyệt rồi mới ghi (GATE C, không ngoại lệ) · không tick từ câu "tôi biết rồi".

## Nhánh `kiểm tra nhanh [[<slug>]]` — bài sếp nói đã biết

1. `$$READ$$` đúng note `<slug>`. Note chưa có `learn_curriculum` (parked) → hỏi có đưa vào lộ trình không (`study` GATE A). Note chưa tồn tại → báo, hỏi research trước hay tạo stub.
2. Hỏi **5 câu, mỗi lượt MỘT câu**: `essence` → `mechanism` → `application` → `discrimination` → `teach-back`. Câu dựng từ nội dung note. Không gợi ý, không giảng, không sửa câu trả lời. Sếp nói "không biết" → ghi chưa đạt, hỏi câu kế.
3. Xong câu 5 → bảng 5 dòng: token · đạt/chưa · câu sếp nói làm bằng chứng · chỗ thiếu so với note. Xin duyệt.
4. Duyệt → ghi theo `ghi-mastery` ①②③ (không có buổi dạy → bỏ ④). Đủ 5 core và sếp muốn → `$$LOAD_SKILL: study$$` §ĐÚC-THẺ / `$$LOAD_SKILL: quest$$`.
5. Chưa đủ 5 core → nói token nào thiếu rồi HỎI: học phần thiếu ngay (`study`, vào `learning-mode`, bắt đầu từ token thiếu) hay để sau. Không tự vào dạy.

## Nhánh `chấm bài tự luận [[<slug>]] — token: <token>` (kèm `Đề:` và `Bài làm:`)

1. `$$READ$$` đúng note `<slug>` để đối chiếu.
2. Chấm theo tiêu chí đúng token đó: **Đạt / Chưa đạt**, trích 1–2 câu bài làm làm bằng chứng, chỉ chỗ thiếu/sai so với note, gợi 1 câu hỏi đào tiếp nếu chưa đạt.
3. **Đạt** → hỏi duyệt tick `<token>` (1 câu). Lọc theo `study` §LỌC-BẰNG-CHỨNG: đúng chỉ sau gợi ý, hoặc nhại ví dụ vừa cho → coi là chưa đạt (sổ học ghi "cần đào thêm"). Duyệt → ghi `ghi-mastery` ① (thêm token theo `ghi-mastery` §CHẾ-ĐỘ-KIỂM: CÓ kiểm → `learn_pending`, KHÔNG → `learn_understood`; `learn_reviewed` = hôm nay; `learn_next` theo interval nếu ≥🟢) + ② + ③ một dòng + K (chỉ chế độ CÓ kiểm). Bỏ ④.
4. **Chưa đạt** → không ghi. Token đó đang có trong `learn_understood` mà bài làm sai → ĐỀ XUẤT HẠ (sếp duyệt mới hạ). Duyệt → ghi `ghi-mastery` ① (bỏ token khỏi `learn_understood`; `learn_reviewed` = hôm nay; bài tụt khỏi 🟢 → `learn_next` = hôm nay + 1 ngày) + ② + ③ một dòng. Bỏ ④.
5. Bài làm rỗng/lạc đề → nói thẳng, không chấm.

## Chốt chặn

| Nếu… | thì |
|---|---|
| tick khi chưa có câu trả lời của sếp | KHÔNG |
| ghi trước khi sếp duyệt | KHÔNG |
| giảng/gợi ý trong lúc kiểm nhanh | KHÔNG — chỉ hỏi |
| tự vào dạy khi thiếu core | KHÔNG — hỏi trước |

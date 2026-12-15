---
name: live-voice-kich-ban
trigger: "tạo kịch bản luyện | viết kịch bản luyện | kịch bản Live Voice | thêm kịch bản luyện nói | kịch bản luyện nói"
desc: Viết MỘT kịch bản luyện cho Live Voice (vai, mục tiêu, cách chấm, giọng, ngôn ngữ) đúng khuôn vào _agent/live-voice/kich-ban/
llm_managed: true
slash: kichban
slash_expand: "tạo kịch bản luyện {chủ đề}"
---

# Skill: VIẾT KỊCH BẢN LUYỆN (Live Voice)

Khi user nhờ "tạo kịch bản luyện …". Kịch bản là một note thường trong kho `_agent/live-voice/kich-ban/`; khi mở Live Voice, user chọn nó ở màn chọn (hoặc nói "giờ chuyển sang …" giữa buổi).

## Việc cần làm

1. `$$LIST: _agent/live-voice/kich-ban$$` — xem kho. Tên file mới (chữ thường, không dấu, nối bằng `-`, đuôi `.md`) **không được trùng** file đã có; trùng thì hỏi user muốn đặt tên khác hay sửa file cũ. KHÔNG sửa 5 kịch bản mẫu cài sẵn trừ khi user bảo sửa đúng file đó.
2. Hỏi tối đa 1–2 câu nếu thiếu: luyện cái gì với ai, có tài liệu nào dùng chung (CV, bảng giá…), có muốn chấm cuối buổi không. Đủ rồi thì viết luôn, đừng hỏi thêm.
3. `$$WRITE$$` đúng khuôn dưới đây. Xong báo đường dẫn và cách dùng: nút Giọng nói → Live Voice → chọn kịch bản.

## Khuôn

```
---
ten: <tên hiện ở màn chọn, ngắn>
giong: <tên giọng Gemini, vd Puck, Charon, Kore, Orus, Leda, Fenrir, Aoede, Zephyr>
ngon_ngu: <vi | en | … | để trống = người nói dùng ngôn ngữ nào thì trả lời ngôn ngữ đó>
sua_ngay: <true = sửa lỗi ngay khi nói · false = giữ vai tới hết buổi>
note_nap_san: []
---
## Vai
<một đoạn ngắn, viết như lời dặn cho người nói chuyện: bạn là ai, hỏi gì, cư xử ra sao>

## Mục tiêu
<người học luyện được gì>

## Cách chấm
- <tiêu chí 1>
- <tiêu chí 2>
```

## Luật

- Frontmatter đúng 5 khoá trên, mỗi khoá một dòng; `note_nap_san` là danh sách đường dẫn note trong vault (`[]` nếu không có; nhiều note thì mỗi note một dòng `  - 5.RESOURCE/…`).
- Thân chỉ có các mục `## Vai`, `## Mục tiêu`, `## Cách chấm`. **Bỏ hẳn mục `## Cách chấm` nếu user không muốn chấm** — khi đó cuối buổi không chấm. **Không tự viết mục `## Buổi trước`**: plugin ghi mục đó sau mỗi buổi có chấm.
- Vai viết ngắn gọn, nói được thành lời (model giọng đọc nó mỗi buổi): câu ngắn, không bảng, không markdown nặng, không ký hiệu.
- Kịch bản không có "Cách chấm" thì `sua_ngay: true` hợp lý hơn (không còn dịp góp ý cuối buổi) — hỏi user nếu chưa rõ.

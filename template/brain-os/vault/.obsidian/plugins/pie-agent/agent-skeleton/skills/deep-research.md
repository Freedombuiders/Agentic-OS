---
name: deep-research
trigger: "deep research [topic] | research sâu [topic] | research kỹ [topic] | nghiên cứu sâu [topic] | tìm hiểu toàn diện [topic] | research đầy đủ [topic] | phân tích đa góc [topic] | nghiên cứu chuyên sâu [topic]"
requires: "web.enabled = true (Settings → Web Search) + Deep Research (Settings)"
mutates: "ghi 1 report note + workspace _agent/research/<run-id>/ (không hỏi vì tạo file mới; cổng confirm chỉ áp lệnh phá huỷ)"
desc: "Chế độ Deep Research: 1 lệnh $$DEEP_RESEARCH$$ → leader chia nhiều góc → subagent tìm web song song → report nhiều mục có citation + cổng độ tin cậy, đáp vào KM"
llm_managed: true
slash: deep-research
slash_expand: "$$DEEP_RESEARCH: {topic}$$"
---

# Skill: DEEP-RESEARCH (entry)

## Mục Tiêu
Khi user muốn nghiên cứu SÂU một chủ đề (nhiều góc, report có dẫn nguồn), phát **MỘT lệnh** — phần điều phối (chia góc, spawn subagent web song song, tổng hợp, kiểm chứng, ghi report) do CODE lo, không phải bạn tự làm từng bước.

## Cách dùng — CHỈ 1 LỆNH
Phát đúng lệnh này (thay `<chủ đề>` bằng chủ đề của user):

```
$$DEEP_RESEARCH: <chủ đề>$$
```

Hệ thống sẽ tự: sinh 4 góc (3 persona + 1 nền) → mỗi góc 1 subagent tìm web (search→fetch có kỷ luật, ngân sách trong Settings) → gom brief → tổng hợp report nhiều mục, citation nội tuyến `[citation:Tiêu đề](url)` → chạy **cổng độ tin cậy** (closed-corpus + quote-anchor + phân hạng nguồn; citation ma bị gỡ, nguồn yếu bị đánh dấu) → ghi report vào vault (`2.INPUT/Research/` hoặc `<dự án>/docs/`) + References do code sinh + faithfulness ledger.

## KHÔNG làm
- KHÔNG tự chạy `$$WEB_SEARCH$$`/`$$WEB_FETCH$$` từng bước rồi tự viết report — đó là việc của `$$DEEP_RESEARCH$$` (điều phối + cổng tin cậy). Chỉ khi user muốn tra cứu NHANH 1 câu thì mới dùng skill `web-research`.
- KHÔNG tự viết mục References/ledger — code sinh.
- Sau khi lệnh chạy xong: chỉ **tóm tắt ngắn** cho user + link tới report note; đừng chép lại toàn bộ report.

## Ngân sách & tuỳ chọn
Số góc / song song / vòng / trần thời gian / model subagent / verify-pass (LLM-judge chống bịa) — chỉnh ở **Settings → Deep Research**. Lệnh chủ động: KHÔNG tự chạy trong lượt goal tự động.

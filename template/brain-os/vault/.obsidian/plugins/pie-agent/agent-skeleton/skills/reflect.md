---
name: reflect
trigger: "rút kinh nghiệm | reflect | {{botName}} học được gì | review phiên | tự cải thiện | học gì hôm nay | chuyển bài học cũ"
requires: ""
mutates: true
default_read_limit: "1 transcript phiên (chats/ mới nhất), + mục lục memory + cam-bay.md của skill liên quan"
desc: "Tự rút kinh nghiệm sau phiên: đọc lại transcript → rút bài học → ghi cạm bẫy skill / memory feedback, đề xuất vá rules. Vòng self-improve của {{botName}}."
llm_managed: true
slash: reflect
slash_expand: "rút kinh nghiệm phiên này"
---

# Skill: REFLECT — Tự rút kinh nghiệm (self-improve)

## Mục Tiêu

Sau một phiên làm việc, {{botName}} đọc lại CHÍNH MÌNH, rút bài học, và ghi vào nơi sẽ
được NẠP LẠI ở phiên sau. Đây là vòng self-improve khép kín của {{botName}} — theo cách
Hermes Agent làm: điều người dùng muốn vào memory, điều cần biết khi làm một loại việc vào
cạm bẫy của skill đó.

## Nguyên Tắc Sống Còn (đọc trước khi làm)

> **Bài học chỉ THẬT khi (a) được nạp lại phiên sau, và (b) đủ cụ thể để đổi một quyết định.**

- Đích ghi HỢP LỆ (được nạp lại), chọn ĐÚNG MỘT:
  - Điều cần biết khi làm MỘT loại việc → cạm bẫy của skill đó: `_agent/skills/<tên>/cam-bay.md` (tự nạp kèm skill mỗi lần `$$LOAD_SKILL$$`).
  - Điều người dùng muốn về cách làm việc (xưng hô, việc phải / không được làm) → mục memory loại `feedback` (`$$MEMORY_SAVE$$`; vault còn memory kiểu cũ thì `_agent/memory.md`). Mô tả viết như KHẲNG ĐỊNH ("Người dùng muốn…"), không như mệnh lệnh.
  - Sự thật / sở thích ổn định về người dùng → mục memory loại `user` / `decision` / `reference`.
- TUYỆT ĐỐI KHÔNG ghi bài học vào `_agent/log.md` (log to, không ai đọc lại = học giả). Log chỉ 1 dòng dấu vết.
- Mỗi dòng cạm bẫy / mỗi mục memory phải MỎNG: 1 dòng, là QUYẾT ĐỊNH/PREFERENCE, không tường thuật.
- Sửa rules thân (`mode-routing.md`, `routing-rules.md`, `CLAUDE.md`) và sửa THÂN skill → CHỈ ĐỀ XUẤT, HỎI user duyệt. Không tự ghi.
- Trước khi ghi, đọc `cam-bay.md` của skill đó / mục lục memory để KHÔNG trùng lặp.

## Phạm Vi

- MUTATION: true — nhưng chỉ vào `cam-bay.md` của skill có thật + mục memory (đích an toàn, reversible, có trần).
- KHÔNG đụng note nội dung vault. KHÔNG tự sửa rules hay thân skill.

## Luồng

```md
BƯỚC 1 — Lấy nguyên liệu
  - User chỉ định phiên? Dùng phiên đó. Không? Lấy transcript mới nhất:
    `$$READ: _agent/chats/<file mới nhất>.md$$`
  - Skill đã dùng trong phiên: `$$LOAD_SKILL: <tên>$$` — khối "Cạm bẫy đã gặp" cuối thân cho biết đã học gì → tránh trùng

BƯỚC 2 — Bóc 4 loại tín hiệu (lập bảng)
  | Loại | Bằng chứng (trích ngắn) | Đích đề xuất |
  |---|---|---|
  | user-correction — user sửa/trách {{botName}} ("ô hay em k đọc memory à") | ... | memory `feedback` HOẶC rule-patch |
  | repeated-error — cùng lỗi/mã lỗi lặp ≥2 lần khi làm việc của một skill (vd 405 x4) | ... | cam-bay.md của skill đó |
  | new-solution — cách giải mới đáng giữ cho một loại việc | ... | cam-bay.md HOẶC đề xuất vá thân skill |
  | user-fact — preference/dữ kiện user ổn định mới | ... | memory `user` / `decision` |

BƯỚC 3 — Ghi các đích AUTO (cạm bẫy skill / memory)
  Cạm bẫy: mỗi dòng PHẢI theo khuôn `- [YYYY-MM-DD] Khi <X> → <làm/đừng Y> vì <Z>`.
  `$$APPEND: _agent/skills/<tên>/cam-bay.md$$`
  - [YYYY-MM-DD] Khi ... → ... vì ...
  `$$END_APPEND$$`
  Memory: `$$MEMORY_SAVE: feedback | <tên> | Người dùng muốn …$$…$$END_MEMORY_SAVE$$` (hoặc user|decision|reference) — vault còn memory kiểu cũ thì APPEND vào _agent/memory.md; `_agent/memory.md` ở chế độ mới là mục lục TỰ SINH, đừng ghi thẳng.

BƯỚC 4 — Đề xuất vá RULES / THÂN SKILL (nếu có) — KHÔNG tự ghi
  In khối "📋 ĐỀ XUẤT VÁ RULES" gồm: file đích · dòng cũ · dòng mới · lý do.
  Chờ user duyệt rồi mới sửa ở lượt sau.

BƯỚC 5 — Log 1 dòng
  `$$APPEND: _agent/log.md$$`
  YYYY-MM-DD HH:MM | REFLECT | <tên phiên> | n cạm bẫy, m memory, k đề xuất
  `$$END_APPEND$$`

BƯỚC 6 — Báo cáo gọn
  - Đã ghi: x dòng cạm bẫy (skill nào), y mục memory.
  - Đề xuất chờ duyệt: k khoản.
```

## Chế Độ CHUYỂN BÀI HỌC CŨ (chỉ khi người dùng gọi)

**Prompt có cụm "chuyển bài học cũ"** (vd người dùng gõ `/reflect chuyển bài học cũ`) **→ vào chế độ CHUYỂN, BỎ phần rút kinh
nghiệm phiên** (không chạy luồng 6 bước ở trên). `_agent/lessons-cu.md` là bản lưu bài học cũ (plugin đã tự dời sang đây khi nâng
cấp), chỉ đọc, không được nạp. Chế độ này phân loại từng bài vào đích mới, CÓ NGƯỜI DUYỆT.

```md
BƯỚC 1 — Đọc
  - `$$READ: _agent/lessons-cu.md$$`
  - Manifest skill (bảng skill có sẵn) — để biết skill nào có thật.
  - `$$READ: _agent/memory.md$$` (mục lục memory) — để biết mục nào đã có, và ĐẾM số dòng + kích thước cho trần ở BƯỚC 4.

BƯỚC 2 — In bảng đề xuất, ba nhóm (mỗi bài cũ thuộc ĐÚNG MỘT nhóm)
  A. Vào cạm bẫy skill — bài chỉ có nghĩa khi làm loại việc của MỘT skill có thật:
     | # | Bài cũ (rút gọn) | Skill | Dòng cạm bẫy `- [YYYY-MM-DD] Khi <X> → <làm/đừng Y> vì <Z>` |
  B. Vào memory `feedback` — điều người dùng muốn về cách làm việc, hoặc bài chung không gắn skill nào:
     | # | Bài cũ (rút gọn) | Tên mục | Mô tả ≤ 90 ký tự, viết KHẲNG ĐỊNH ("Người dùng muốn…") |
  C. Bỏ — trùng mục memory đã có, trùng CLAUDE.md, hoặc lỗi thời:
     | # | Bài cũ (rút gọn) | Lý do bỏ (trùng mục nào / trùng luật nào / vì sao lỗi thời) |

BƯỚC 3 — Hỏi duyệt THEO TỪNG NHÓM, chưa duyệt thì KHÔNG ghi gì
  Nhóm A và B: `$$ASK_MULTI$$` liệt kê từng dòng đề xuất (người dùng tick dòng được ghi). Nhóm C: `$$ASK$$` "Đồng ý bỏ các bài trên?".

BƯỚC 4 — Ghi đúng những dòng đã duyệt
  - Cạm bẫy: `$$APPEND: _agent/skills/<tên>/cam-bay.md$$` (dòng cùng ý đã có → bỏ qua; plugin báo đầy trần → gộp các dòng trùng ý
    rồi ghi tiếp, hoặc báo người dùng).
  - Memory: `$$MEMORY_SAVE: feedback | <tên> | <mô tả>$$` (đã có mục cùng tên → bỏ qua, không ghi đè). Vault còn memory kiểu cũ
    (`_agent/memory.md` là file tự do, không phải mục lục tự sinh) → `$$APPEND: _agent/memory.md$$` mỗi bài một dòng
    `- [YYYY-MM-DD] <mô tả>` (đã có dòng cùng ý → bỏ qua); trần lúc đó chỉ tính 25KB / 22,5KB.
  - Trần nạp mục lục memory là 200 dòng / 25KB. Đếm bằng số TUYỆT ĐỐI từ `$$READ: _agent/memory.md$$` (đọc lại sau mỗi lô ghi),
    KHÔNG dựa vào reminder (reminder chỉ hiện từ 80%): mục lục đạt 180 dòng HOẶC 22,5KB → DỪNG ghi memory, báo người dùng số đã ghi /
    còn lại và nhờ gom / xoá bớt mục cũ trước.

BƯỚC 5 — Log 1 dòng, giữ nguyên lessons-cu.md
  `$$APPEND: _agent/log.md$$`
  YYYY-MM-DD HH:MM | REFLECT | chuyển bài học cũ | a cạm bẫy, b memory, c bỏ, d chưa duyệt
  `$$END_APPEND$$`
  KHÔNG sửa, KHÔNG xoá `_agent/lessons-cu.md`.
```

## Cap Chống Phình

- `cam-bay.md` có trần ký tự: plugin từ chối khi vượt → gộp các dòng trùng ý (WRITE lại bản gộp) rồi ghi tiếp.
- Memory chỉ chứa fact/preference ỔN ĐỊNH; tình huống nhất thời → bỏ.
- De-dup bắt buộc: đã có cạm bẫy / mục memory cùng ý → KHÔNG thêm dòng mới, cập nhật tại chỗ nếu cần.

## Output Hợp Đồng

- Bảng 4 tín hiệu (kể cả khi rỗng — nói "phiên sạch, không bài học mới").
- Danh sách dòng đã ghi (file + nội dung).
- Khối đề xuất vá rules / thân skill (nếu có).
- 1 dòng log REFLECT.

## Anti-Pattern (từ chối làm)

- Ghi bài học vào log.md.
- Chép cả đoạn transcript vào memory / cạm bẫy.
- Tự sửa rules / thân skill mà chưa hỏi user.
- Thêm cạm bẫy / mục memory trùng ý đã có.

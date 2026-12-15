---
title: Brain OS không phải nơi lưu trữ
type: knowledge
status: evergreen
tags:
  - brain-os
  - pkm
  - pcm
related:
  - "[[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#0. Brain OS không phải nơi lưu trữ|START HERE · mục 0]]"
  - "[[Brain OS Architecture & Rules (Cấu Trúc & Quy Tắc Tổng Thể)]]"
  - "[[_agent/routing-rules]]"
created: 2026-12-14
updated: 2026-12-14
---

# Brain OS không phải nơi lưu trữ

> [!abstract] Một câu
> Drive giữ file. Brain OS giữ cách bạn nghĩ, để AI làm việc như bạn.

Nếu chỉ để cất file, vault không khác gì Google Drive, Dropbox hay Notion. Sức mạnh của Brain OS nằm ở **tư duy cấu trúc** và **cách tổ chức dữ liệu**: mỗi note nằm đúng tầng, có thuộc tính rõ, nối với mục tiêu, để cả bạn và AI cùng dùng được.

![[so-do-3-tang-brain-os.png|900]]

## 3 tầng: Lưu trữ → PKM → PCM

| Tầng | Câu hỏi | Ở đâu trong vault |
|---|---|---|
| **1. Lưu trữ** (Storage) | "File để đâu?" | Không phải việc của vault. Dùng Drive, Dropbox, Notion |
| **2. PKM** (Personal Knowledge Management, quản lý tri thức cá nhân) | "Mình hiểu gì, dùng vào việc gì?" | `1 INBOX (Thu Thập)` → `2 REFINE (Tinh Lọc)` → `3 CORE (Chuyển Hoá)` |
| **3. PCM** (Personal Context Management, quản lý ngữ cảnh cho AI) | "Agent cần biết gì để làm đúng ý mình?" | `0 COMPASS (La Bàn)`, `_agent/routing-rules.md` (quy tắc cho agent), frontmatter (thuộc tính đầu mỗi note), `5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)` |

Tầng trên mạnh hơn tầng dưới: lưu trữ chỉ giúp tìm lại, PKM giúp bạn hiểu và dùng, PCM giúp AI làm thay bạn.

## Drive/Notion và Brain OS

| Tiêu chí | Drive / Notion (lưu trữ) | Brain OS (PKM + PCM) |
|---|---|---|
| Cách tổ chức | Theo loại file, dự án, ngày tạo | Theo tầng xử lý (thu → lọc → lõi → làm) và theo mục tiêu |
| Mục đích | Tìm lại file khi cần | Ra quyết định, tạo sản phẩm, học lại từ kết quả |
| AI dùng được không | Đọc được từng file, không biết file nào quan trọng hay dùng vào việc gì | Đọc được mục tiêu, quy tắc, thuộc tính và liên kết nên làm đúng ý bạn |

## 3 nguyên tắc tự kiểm tra

1. **Lưu theo mục đích dùng, không theo loại file.** Trước khi lưu, hỏi "note này để làm gì?", rồi chọn tầng.
2. **Tri thức phải qua tinh lọc mới lên CORE.** Thứ mới vào `1 INBOX`, viết lại bằng lời của bạn ở `2 REFINE`, đã kiểm chứng mới lên `3 CORE`.
3. **Mọi thứ AI cần biết phải viết ra thành chữ.** Mục tiêu, quy tắc lưu, cách bạn muốn làm việc: chưa viết vào vault thì AI không biết.

---
**Liên quan:** [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#0. Brain OS không phải nơi lưu trữ|START HERE · mục 0]] · [[Brain OS Architecture & Rules (Cấu Trúc & Quy Tắc Tổng Thể)|Cấu trúc & Quy tắc tổng thể]] · [[_agent/routing-rules|Quy tắc lưu file cho agent]] · [[README - 0 COMPASS (La Bàn)|0 COMPASS]] · [[README - Agent Skills (Kỹ Năng Agent)|Agent Skills]]

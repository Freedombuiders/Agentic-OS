---
type: guide
title: Brain OS — Cấu trúc & Quy tắc tổng thể
audience: học viên Brain OS · Pie Agent · Claude/ChatGPT · đội bot MausBot
version: 1.0
status: active
origin: brain-os-starter
created: 2026-12-14
updated: 2026-12-14
aliases: [Hiến pháp Brain OS, Quy tắc tổng thể, Brain OS Rules, Cấu trúc phân quyền, Hệ thống nhân sự AI]
tags: [huong-dan, brain-os, quy-tac, phan-quyen, doi-ngu-ai, chuyen-giao]
related: "[[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)]]"
---

# 🏛️ Brain OS — Cấu trúc & Quy tắc tổng thể

> [!abstract] Tài liệu này là "hiến pháp" của Brain OS
> [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)|START HERE]] chỉ bạn cách **cài và dùng**. File này nói rõ **luật chơi**: cấu trúc, quy tắc đặt tên, các cổng duyệt, phân quyền, và cách dựng đội nhân sự AI.
> Chọn **con đường** hợp với công cụ bạn có ở [[#1. Chọn con đường của bạn]]. Phần 2–6 thì con đường nào cũng phải theo.

## Mục lục
1. [[#1. Chọn con đường của bạn]]
2. [[#2. 12 quy tắc gốc (bất biến)]]
3. [[#3. Cấu trúc chuẩn]]
4. [[#4. Quy ước đặt tên & thuộc tính]]
5. [[#5. Ba cổng duyệt & vòng đời note]]
6. [[#6. Phân quyền bộ não]]
7. [[#7. Con đường A — Obsidian + Pie Agent]]
8. [[#8. Con đường B — Claude Desktop / ChatGPT Desktop]]
9. [[#9. Con đường C — MausBot: hệ thống nhân sự AI]]
10. [[#10. Kiểm tra cuối: Brain OS đạt chuẩn chưa?]]

---

## 1. Chọn con đường của bạn

| | **A. Obsidian + Pie Agent** | **B. Claude / ChatGPT Desktop** | **C. MausBot (đội bot)** |
|---|---|---|---|
| Hợp với | Người mới, làm một mình | Đã quen chat với Claude hoặc ChatGPT | Chủ doanh nghiệp muốn có đội nhân viên AI |
| AI làm việc thế nào | 1 trợ lý nằm ngay trong vault | 1 trợ lý đọc vault qua quyền truy cập thư mục | Nhiều bot, mỗi bot một vai trò, có cấp bậc |
| Phân quyền | Bằng luật (lời dặn) | Bằng luật + chọn thư mục cho AI truy cập | **Bằng quyền thật** (thư mục làm việc + khoá hệ điều hành) |
| Cần thêm | Pie Agent + key AI | Claude Desktop hoặc ChatGPT Desktop | OpenMausBot + tài khoản Claude |
| Làm theo | Mục 7 | Mục 8 | Mục 9 |

Cả 3 con đường dùng **cùng một vault, cùng cấu trúc, cùng luật**. Bạn đi A hoặc B trước, sau này lên C vẫn giữ nguyên mọi thứ.

---

## 2. 12 quy tắc gốc (bất biến)

1. **Vault là nguồn sự thật duy nhất.** AI đọc vault trước. Chỉ lấy thông tin ngoài (web, file khác) khi chủ yêu cầu.
2. **Markdown là bản chính.** App, ngân hàng, đồng hồ chỉ là nguồn thô. Con số quan trọng phải được ghi về vault.
3. **La Bàn trước, công cụ sau.** Mọi hệ thống, dự án, nội dung phải truy ngược được về `0 COMPASS` (một miền, một mục tiêu, hoặc một vấn đề).
4. **Chủ giữ 3 cổng:** Định hướng · Tri thức · Hệ thống. AI đề xuất, chủ quyết.
5. **AI ghi nháp trước.** Mọi kết quả của AI vào `1 INBOX/05 AI Conversations` (hoặc `6 BUSINESS BRAIN/00 Nháp`). Chủ duyệt rồi mới chuyển lên.
6. **Vùng riêng tư 🔒 không tự mở:** Identity, Daily, Reviews, Tracking, People. AI chỉ đọc khi chủ cho phép, cho một việc cụ thể.
7. **Hỏi trước việc không hoàn tác:** xoá, gửi, đăng, mua, chi tiền, sửa note quy tắc.
8. **Sao lưu trước khi sửa lớn.** Đổi cấu trúc, sửa hàng loạt, sửa cài đặt.
9. **Không xây tool khi chưa có vấn đề.** Có Problem Card → đăng ký System Card → đặc tả → mới xây. **Tối đa 1–2 hệ thống đang xây** cùng lúc.
10. **Không bịa.** Không bịa số liệu, tiến độ hay kết quả. Chưa có dữ liệu thì ghi "chưa có" và đưa vào việc còn mở.
11. **Kết quả phải quay về.** Kết quả thật đi thành note Evidence → tinh luyện → nâng framework. Không có bằng chứng thì không nâng version.
12. **Không tạo tầng mới.** Muốn thêm gì thì thêm thư mục con bên trong 7 tầng CIRCLE, đặt tên đúng quy ước.

---

## 3. Cấu trúc chuẩn

![[so-do-cau-truc-chuan.png|900]]

Chi tiết từng thư mục: xem mục 7 của [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)|START HERE]].

Vì sao cấu trúc này không phải chỗ cất file: xem [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)#0. Brain OS không phải nơi lưu trữ|START HERE · mục 0]].

**Bản vẽ · Brain OS: Bên trong × Bên ngoài**
![[so-do-vault-brain-os.png|900]]

**Hai nửa và một vòng:**
- **Bên trong (tri thức):** INBOX → REFINE → CORE.
- **Bên ngoài (kiến tạo):** Problems → Systems → Projects → Business Brain → Kết quả.
- **Vòng học:** Kết quả → Evidence → Distillation → Knowledge Core → Framework Master lên version → cập nhật System Spec.

---

## 4. Quy ước đặt tên & thuộc tính

**Đặt tên**

| Loại | Quy ước | Ví dụ |
|---|---|---|
| Thư mục | `Số English (Tiếng Việt)` | `03 Future Self (Con Người Tương Lai)` |
| Note Compass | `<Phần> (<Tên Việt>) — YYYY-MM` | `Current Reality (Hiện tại 15 miền) — 2027-01` |
| Problem Card | `P01 - English (Tiếng Việt)` | `P01 - Unstable Income (Thu nhập không ổn định)` |
| System Card | `SYS-001 - <Tên hệ thống>` | `SYS-001 - Expense Tracking (Ghi thu chi)` |
| Bản vẽ | `Framework - <Tên>.excalidraw.md` trong `3 CORE/03 Frameworks` | `Framework - Vòng CIRCLE` |
| Note giải thích bản vẽ | `<Tên>.md` trong `3 CORE/02 Knowledge Core`, có nhúng bản vẽ | `Vòng CIRCLE.md` |
| MOC | `MOC - <Chủ đề>` trong `3 CORE/01 Maps` | `MOC - Tài Chính` |
| README thư mục | `README - <Tên thư mục>` | `README - 05 Problems (Vấn Đề)` |

**Thuộc tính (frontmatter) dùng chung**

| Thuộc tính | Ý nghĩa | Giá trị |
|---|---|---|
| `type` | Loại note | capture · source · distillation · knowledge · framework · compass · problem · system · project · evidence · guide · readme |
| `status` | Trạng thái | draft → review → approved / active → archived |
| `domain` | Thuộc miền nào trong 15 miền | `"10 Tài Chính"` |
| `privacy` | Riêng tư | `🔒` (bỏ trống = bình thường) |
| `origin` | Ai tạo | `human` · `ai-<tên>` |
| `version` · `updated` | Phiên bản, ngày sửa | `0.2` · `2027-01-15` |
| `moc` | Gắn vào bản đồ chủ đề | `["[[MOC - Tài Chính]]"]` |
| `up` · `source` | Note cha · nguồn gốc | `"[[README - …]]"` |

Note quan trọng nào cũng có mục **`## Human Review`** ở cuối, với ô `- [ ] Duyệt`. Chỉ chủ tích ô này.

---

## 5. Ba cổng duyệt & vòng đời note

| Cổng | Chủ giữ cái gì | Đi qua khi nào |
|---|---|---|
| 🧭 **Định hướng** | Mọi note trong `0 COMPASS` | Chủ chọn hoặc duyệt (AI chỉ hỏi và đề xuất) |
| 📚 **Tri thức** | Lên `3 CORE` hoặc `6 BUSINESS BRAIN` phòng 01–09 | Qua cổng **"Đủ mạnh chưa?"**: có nguồn · có bằng chứng · dùng lại được · chủ đồng ý |
| ⚙️ **Hệ thống** | Xây tool, mini app, quy trình tự động | Có Problem Card → System Card đã chấm Priority → Spec được duyệt |

**Chấm ưu tiên hệ thống (Priority /25):** Impact + Bottleneck + Unlock + Urgency + Readiness, mỗi tiêu chí 1–5. Xây hệ thống điểm cao nhất trước.

**Vòng đời hệ thống:** Idea → Discovery → Designing → Approved → Building → Testing → Active → Improving → Archived.

**Vòng đời vấn đề:** Đã đăng ký → Đang phân tích → Đã có hệ thống → Đã giải quyết.

---

## 6. Phân quyền bộ não

**Nguyên tắc:** ranh giới dựng **bằng quyền truy cập**, không chỉ bằng lời dặn. Mỗi AI chỉ mở đúng thư mục nó cần.

| Nhóm | COMPASS | INBOX · REFINE | CORE | LAUNCH | BUSINESS BRAIN | 🔒 Riêng tư | Code |
|---|---|---|---|---|---|---|---|
| 👑 **Chủ bộ não** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 🏛️ **Điều hành** (Chủ tịch, CEO) | ✅ trừ Identity | ✅ | ✅ | ✅ | ✅ | ❌ (chỉ khi chủ cho phép) | 🟡 chỉ xem |
| 🤵 **Trợ lý bộ não** (quản vault) | ✅ trừ Identity | ✅ | ✅ | ✅ | ✅ | ❌ | — |
| 🤖 **Agent kinh doanh** (Marketing, Sales…) | ❌ | ❌ | ❌ | ❌ | ✅ đọc 01–09, ghi `00 Nháp` | ❌ | — |
| 🛠️ **Dev** | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

✅ được vào · 🟡 chỉ xem · ❌ không có quyền · — không liên quan

**Luồng nháp:** Agent ghi vào `6 BUSINESS BRAIN/00 Nháp` → Chủ hoặc CEO duyệt → xuất bản vào phòng 01–09, có ghi `version` và `updated`.

**Mức khoá theo con đường:**
- **A và B:** khoá bằng luật (mục 2) và bằng việc chỉ chọn đúng thư mục cho AI truy cập.
- **C (MausBot):** khoá 2 lớp. Xem [[#9. Con đường C — MausBot: hệ thống nhân sự AI]].

---

## 7. Con đường A — Obsidian + Pie Agent

1. Cài theo 9 bước trong [[START HERE - Brain OS Guide (Hướng Dẫn Brain OS)|START HERE]].
2. Nói với Pie: *"Đọc START HERE và Brain OS Architecture & Rules, rồi làm theo luật trong đó."*
3. Dựng Compass: nói *"thiết lập Compass"*. Pie làm theo skill `5 EQUIP/Agent Skills (Kỹ Năng Agent)/thiet-lap-compass/SKILL.md`.
4. Mỗi ngày: Daily Hub + Capture Hub. Mỗi tuần: nhờ Pie dọn INBOX và kiểm tra sức khoẻ vault (lint).

---

## 8. Con đường B — Claude Desktop / ChatGPT Desktop

> Mục tiêu: một trợ lý AI thường cũng vận hành được Brain OS chuẩn, nhờ **một file chỉ dẫn** và **quyền đọc thư mục vault**.

### 8.1 Cho AI đọc được vault
| Công cụ | Cách làm |
|---|---|
| **Claude Desktop** | Settings → Extensions (hoặc Connectors) → bật **Filesystem**, rồi chỉ cho nó đúng thư mục vault. Tạo một **Project** tên "Brain OS", dán khối chỉ dẫn ở 8.2 vào *Project instructions*. |
| **Claude Code / Codex** (dòng lệnh) | Mở terminal ngay trong thư mục vault. Lưu khối 8.2 thành file `CLAUDE.md` (Claude) hoặc `AGENTS.md` (Codex) ở gốc vault, AI sẽ tự đọc mỗi lần mở. |
| **ChatGPT Desktop** | Tạo một **Project** "Brain OS", dán khối 8.2 vào *Instructions*. Đưa file vào bằng cách tải lên các note cần thiết (START HERE, file này, note Compass), hoặc dùng tính năng làm việc với app/thư mục nếu bản của bạn có. ChatGPT thường **không tự ghi** vào vault, nên bạn dán kết quả vào note thủ công. |

> [!warning] Chỉ cho AI truy cập thư mục vault, không cho truy cập cả ổ đĩa. Nếu muốn AI không thấy vùng 🔒, hãy tạo vault riêng cho phần chia sẻ, hoặc không cấp quyền vào các thư mục đó.

### 8.2 Khối chỉ dẫn mẫu (copy nguyên văn)
```markdown
# Bạn là trợ lý Brain OS của tôi
Vault Obsidian của tôi là bộ não thứ hai, cấu trúc CIRCLE 7 tầng:
0 COMPASS (La Bàn) · 1 INBOX (Thu Thập) · 2 REFINE (Tinh Lọc) · 3 CORE (Chuyển Hoá) · 4 LAUNCH (Kiến Tạo) · 5 EQUIP (Hộp Công Cụ) · 6 BUSINESS BRAIN (Não Công Ty).

Trước khi làm việc, đọc "START HERE - Brain OS Guide (Hướng Dẫn Brain OS).md" và "Brain OS Architecture & Rules (Cấu Trúc & Quy Tắc Tổng Thể).md" ở gốc vault.

Luật bắt buộc:
1. Vault là nguồn chính; chỉ dùng web khi tôi yêu cầu.
2. Không mở vùng riêng tư 🔒 (02 Identity, 04 Daily, 05 Reviews, 03 Tracking, 04 People) trừ khi tôi cho phép cho việc cụ thể.
3. Kết quả của bạn ghi nháp vào "1 INBOX (Thu Thập)/05 AI Conversations"; tôi duyệt rồi mới chuyển lên tầng trên.
4. Tôi giữ 3 cổng: định hướng, tri thức, hệ thống. Bạn đề xuất, tôi quyết.
5. Hỏi trước khi xoá, gửi, đăng, mua, đổi tên/di chuyển thư mục, sửa note quy tắc.
6. Đặt tên theo kiểu "English (Tiếng Việt)", thêm frontmatter type/status/domain/origin, cuối note có "## Human Review".
7. Không bịa số liệu hay tiến độ. Không xây tool khi chưa có Problem Card.
8. Khi tôi nói "thiết lập Compass": làm theo "5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/thiet-lap-compass/SKILL.md", hỏi trắc nghiệm tối đa 4 câu mỗi lượt.
Trả lời ngắn, nói kết quả trước, bằng tiếng Việt.
```

### 8.3 Đóng vai "đội nhân sự" khi chỉ có 1 trợ lý
Không có đội bot thì bạn vẫn tách vai được bằng **nhiều Project**. Mỗi Project là một vai, có chỉ dẫn riêng và chỉ được cấp đúng thư mục của vai đó.

| Project | Vai | Thư mục được cấp |
|---|---|---|
| Brain OS — Trợ lý | Quản vault, Compass, tri thức | Cả vault (trừ 🔒) |
| Brain OS — Marketing | Viết nội dung theo Business Brain | Chỉ `6 BUSINESS BRAIN` |
| Brain OS — Sales | Kịch bản, chăm sóc khách | Chỉ `6 BUSINESS BRAIN` |

Kết quả các vai ghi vào `00 Nháp`, bạn duyệt. Khi việc nhiều lên thì chuyển sang con đường C.

---

## 9. Con đường C — MausBot: hệ thống nhân sự AI

> Dùng **OpenMausBot**: mỗi bot là một nhân viên AI, có vai trò, kỹ năng, cấp bậc, thư mục làm việc và quyền riêng.

### 9.1 Mô hình tổ chức chuẩn (holding)
![[so-do-to-chuc-holding.png|900]]

**Quy tắc tổ chức:**
1. **Một đầu mối:** chủ chỉ nói với Chủ tịch (bàn hệ thống) hoặc CEO (bàn vận hành).
2. **Mỗi bot giữ 1–3 vai trò.** Bắt đầu nhỏ. Phòng chạy ổn rồi mới tách thêm bot.
3. **Mỗi công ty có CEO và Dev riêng.**
4. **Báo cáo theo cấp:** nhân viên → trưởng phòng → CEO → Chủ tịch → chủ. Chỉ báo "xong" khi kết quả thật đã về.

### 9.2 Chọn cỡ đội
| Cấp | Khi nào | Vai trò |
|---|---|---|
| **Starter 6** | Cá nhân, doanh nghiệp nhỏ | Điều phối · Vận hành · Nội dung & Tăng trưởng · Bán hàng & CSKH · Sản phẩm · Kỹ thuật & QC |
| **Growth 10** | Nhiều kênh | + Tài chính · Thiết kế · Dựng video · CSKH riêng |
| **Full 16** | Nhiều phòng ban, nhiều sản phẩm | Theo skill `xay-doi-ngu-bot-doanh-nghiep` |

Skill dựng đội đầy đủ: `5 EQUIP/Agent Skills (Kỹ Năng Agent)/xay-doi-ngu-bot-doanh-nghiep`.

### 9.3 Hồ sơ mỗi bot (SOUL)
Mỗi bot có hồ sơ gồm 5 phần:
1. **Tên · chức danh** (ví dụ: `Gary · CMO`).
2. **Việc chính:** 3–5 dòng.
3. **Báo cáo cho ai, giao việc cho ai.**
4. **Đọc tri thức ở đâu:** phòng nào trong Business Brain.
5. **Giới hạn:** không đăng bài, không chi tiền, không gửi khi chưa được duyệt.

### 9.4 Khoá quyền thật (2 lớp)
1. **Lớp 1, thư mục làm việc:** trong cài đặt từng bot, đặt thư mục làm việc đúng theo bảng ở mục 6. Agent kinh doanh chỉ dùng `6 BUSINESS BRAIN`.
2. **Lớp 2, khoá hệ điều hành:** bọc lệnh chạy engine AI bằng sandbox của hệ điều hành, theo danh sách bot (`bots.txt`), để agent kinh doanh **không đọc được** thư mục ngoài Business Brain, dù đổi model.
   - Luôn có file hoàn tác.
   - Sau mỗi lần cập nhật engine phải **kiểm tra lại** khoá, vì bản cập nhật có thể ghi đè.
3. **Kiểm tra:** mở thread mới của một agent kinh doanh, nhờ nó đọc và ghi thử trong `3 CORE`. Phải **bị chặn cả hai**; trong `00 Nháp` thì vẫn ghi được.

Muốn dựng khoá 2 lớp, nhờ bot Dev của bạn làm theo đúng 3 ý trên và luôn kiểm tra lại sau khi cập nhật.

### 9.5 Vận hành đội hằng ngày
| Việc | Cách làm |
|---|---|
| Giao việc | Chủ → Chủ tịch/CEO → trưởng phòng → nhân viên. Không giao vượt cấp trừ việc gấp |
| Theo dõi việc | Mỗi việc là 1 thẻ trên bảng **Pie Tasks** ở `6 BUSINESS BRAIN/06 Vận hành/Việc Đội Ngũ` (dùng cho đội bot; bảng việc cá nhân ở `4 LAUNCH/Bảng Việc (Pie Tasks).md`), ghi ai làm, note nào được tạo |
| Hiệu suất | Một tự động chạy mỗi tối, tính bảng hiệu suất đội từ bảng việc |
| Sự cố | Bot lỗi hoặc treo → báo Chủ tịch/CEO → thử lại tối đa 2 lần → báo chủ nếu cần đăng nhập, khoá hay quyết định |
| Bài học | Ghi vào `09 Bộ Não AI` để cả đội học |
| Tự động | Việc lặp lại theo lịch thì cài tự động (automation), không nhắc tay |

### 9.6 Thứ tự dựng (đừng đảo)
**Bộ não (CIRCLE) → Compass → Hệ tri thức (MOC, framework) → Thiết kế tổ chức + bảng phân quyền → Dựng bot → Khoá quyền → Bảng việc → Trang điều hành web (tuỳ chọn).**

Đội bot không có bộ não thì giống nhân viên không có tài liệu.

---

## 10. Kiểm tra cuối: Brain OS đạt chuẩn chưa?

- [ ] Đủ 7 tầng CIRCLE, tên đúng quy ước
- [ ] AI (Pie, Claude, ChatGPT hoặc bot) đã đọc START HERE và file này, trả lời đúng câu: *"Bộ não của tôi là gì, bạn được đọc đâu, không được đọc đâu?"*
- [ ] Có 5 note Compass đã duyệt và ít nhất 1 Problem Card
- [ ] AI ghi nháp đúng chỗ (`05 AI Conversations` hoặc `00 Nháp`)
- [ ] Vùng 🔒 không bị AI tự mở
- [ ] *(Con đường C)* Có sơ đồ tổ chức, bảng phân quyền, khoá 2 lớp đã thử chặn, bảng việc đội đang chạy

---

## Nhật ký thay đổi
- **1.0 · 14/12/2026:** bản Starter. Gồm 12 quy tắc gốc, cấu trúc, quy ước tên, 3 cổng, phân quyền, và 3 con đường (Pie Agent · Claude/ChatGPT Desktop · MausBot).

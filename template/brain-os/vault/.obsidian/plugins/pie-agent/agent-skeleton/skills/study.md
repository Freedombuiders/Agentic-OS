---
name: study
trigger: "học tiếp | ôn bài | ôn tập | topic nào tới hạn | tiến độ học | bắt đầu học | học theo lộ trình | học có hệ thống"
requires: "learning-mode"
mutates: true
default_read_limit: "learning-progress.md + curriculum MOC + 1 topic note đang học"
desc: "Điều phối buổi học theo lộ trình: chọn bài → learning-mode dạy → chấm mức hiểu có bằng chứng → ghi (frontmatter, progress, sổ học, buổi) → đúc thẻ / cập nhật quest khi đạt 🟢."
llm_managed: true
slash: study
slash_expand: "học tiếp {lĩnh vực}"
---

# Skill: STUDY — điều phối buổi học theo lộ trình

`study` là cụm **điều phối + ghi** của một máy; KHÔNG tự dạy. Chỉ có MỘT Bob: ở state nào làm việc của state đó. `learning-mode` là phần dạy của cùng máy.

## Chỉ đường

| Việc | Đi đâu |
|---|---|
| Buổi học / ôn / chọn bài tiếp | máy trạng thái dưới đây |
| Lĩnh vực mới chưa có lộ trình | `$$LOAD_SKILL: curriculum$$` |
| `kiểm tra nhanh [[…]]` · `chấm bài tự luận [[…]]` | `$$LOAD_SKILL: cham-hieu$$` |
| `quiz note [[…]]` · `ra đề tự luận [[…]]` | đọc file hướng dẫn ghi trong lệnh (`theo hướng dẫn "…"`) và làm theo |
| `làm bài cuối lộ trình [[…]]` (kiểm mục tiêu, không dạy) | `$$LOAD_SKILL: muc-tieu$$` §5 |
| Đóng gói / cập nhật quest | `$$LOAD_SKILL: quest$$` |
| Field `learn_*`, đường dẫn file | `$$READ$$` `_agent/skills/learning/data-model.md` |

**Không dùng khi:** hỏi nhanh 1 khái niệm (→ `query`); học chủ đề rời không gắn lộ trình (→ `learning-mode`).

**Phân quyền:** study chỉ ghi field mức hiểu (`learn_understood`/`learn_pending`/`learn_reviewed`/`learn_next`, theo chế độ ở `ghi-mastery` §CHẾ-ĐỘ-KIỂM) + `learn_sections_left` (học theo note) + file kiểm `.check.md` (chỉ chế độ CÓ kiểm); giữ nguyên `learn_curriculum`, `learn_order` và mọi field khác. Ngoại lệ: activate bài parked (GATE A); `learn_level` của file lộ trình khi còn trống (`ghi-mastery` L, sau khi sếp duyệt). Thứ tự học lấy từ DAG trong file lộ trình, không từ `learn_order`. Rubric 17 token + 5 core: `learning-mode` §Rubric (không chép lại). 🟢 = đủ 5 core trong `learn_understood`; ✅ = đủ 17. Có Pie Study kiểm độc lập → chấm đạt trong buổi chỉ là đạt TẠM → `learn_pending` (`ghi-mastery` §CHẾ-ĐỘ-KIỂM). Icon trạng thái và cờ "cần ôn" do dashboard tự tính — không ghi tay.

---

## Máy trạng thái — nguồn quy trình duy nhất

**Kiểu state:** **(D) DỪNG-CHỜ** kết bằng 1 câu hỏi rồi hết lượt · **(A) ACTION** chạy rồi đi tiếp cùng lượt.

```
S0 CHỌN_LĨNH_VỰC ▶ S1 MENU_TOPIC ──GATE A──▶ [learning-mode dạy] ──GATE B──▶ S2 CHẤM ──GATE C──▶ S3 GHI ▶ S4 CHỐT_PHIÊN
```

| State | Kiểu | Đọc TỐI ĐA | Hành động | GATE / nhánh |
|---|---|---|---|---|
| **S0 CHỌN_LĨNH_VỰC** | A | các file `curriculum-<domain>` | Hiện danh sách lĩnh vực → S1. | Lĩnh vực MỚI → `$$LOAD_SKILL: curriculum$$` trước, rồi quay lại. |
| **S1 MENU_TOPIC** | D | `learning-progress.md` + file lộ trình; nghi cũ → ≤1–2 frontmatter ứng viên | Menu = bài có `learn_curriculum`. Chia 3 nhóm (đang dở / tới hạn / học mới; bài còn `learn_sections_left` là đang dở kể cả đã 🟢); bài có token sai ở nhật ký (§TÍN-HIỆU-NGƯỢC) gắn ⚠ + tên token. ĐỀ XUẤT theo DAG — lộ trình lớn thì đề xuất bài kế + đếm số, KHÔNG liệt kê hết. **Khoá theo DAG** (đọc "cần (n)" như Pie Study): n = số thứ tự dòng trong mục `## Lộ trình học` của file lộ trình (`cần (1)`, `cần (1,3)`). Bài có "cần (n)" mà bài n ĐÃ CÓ note và chưa đủ 5 core (tính cả `learn_pending`) hoặc còn `learn_sections_left` (bảng progress ghi `· đủ 5 lõi tạm` / `· còn N mục`) → KHÔNG đề xuất, gắn 🔒 + bài n. Bài n chưa có note → không khoá (không biết được). Bài đã đủ 5 core (🟢 trở lên) → không khoá. Sếp tự xin học bài đang khoá → nói bài n còn thiếu core nào rồi HỎI quay lại bài n hay vẫn học (ghi chú vào sổ học). Bài parked không ở menu; sếp muốn học → activate (GATE A). | KHÔNG đọc thân note để dựng menu · KHÔNG `$$SEARCH$$` khi file lộ trình đã có link · KHÔNG đọc `.base`. |
| → **GATE A** | | | có bài + đã `$$READ$$` ĐÚNG 1 note (hoặc biết note CHƯA tồn tại) | ① note active đủ liệu → vào dạy. ② **parked** (có note, thiếu `learn_curriculum`) → activate: `$$REPLACE$$` set `learn_curriculum` + `learn_order = max+1`; `$$APPEND$$` 1 dòng DAG vào file lộ trình (sổ học ở S3). ③ **chưa có note** (chỉ có link trong DAG) → không báo lỗi; đề xuất research trước (`custom-research-pipeline`, đúng folder dimension) HOẶC stub tạm (`$$WRITE$$` frontmatter `learn_curriculum`+`learn_order` + heading) — HỎI sếp. Note stub/mỏng → BÁO "sẽ dạy bằng kiến thức chung tạm" + HỎI học tạm hay research trước. |
| **[DẠY]** | | đúng 1 note | Lập danh sách mục của note (heading `##` có nội dung để học; bỏ mục nguồn, liên kết, sơ đồ, flashcards), thêm `Bài tổng hợp` làm mục cuối (`learning-mode` §Các nước đi), rồi `$$LOAD_SKILL: learning-mode$$`, dạy từng mục theo nhịp của nó (§Nhịp cốt lõi: mỗi lượt một ý, không giảng cả mục rồi hỏi một câu), đánh dấu mục đã dạy. Học tiếp bài dở → lấy mục còn lại từ `learn_sections_left` của note (vắng → chat đang mở hoặc dòng "mục chưa dạy" trong sổ học). | Không in lại luật dạy, không trả lời nhanh thay dạy. |
| → **GATE B** | | | phiên kết: đủ 5 core / sếp dừng. Học theo note: đủ 5 core CHƯA đủ, còn phải dạy hết các mục — còn mục chưa dạy → dạy tiếp mục đó. KHÔNG tự kết vì "xong một mảng": còn thiếu core → quay lại dạy, hỏi core thiếu (`learning-mode` §Ghi vào vault) | → S2 |
| **S2 CHẤM** | D | nhật ký Pie Study của bài (§TÍN-HIỆU-NGƯỢC) | TRƯỚC: đọc tín hiệu ngược → token đang tick mà thực chiến yếu → ĐỀ XUẤT HẠ. Rồi ĐỀ XUẤT token đạt — map bằng chứng trong buổi (learning-mode trả về kèm câu của sếp) vào rubric 17 token; không tự chế tiêu chí, không suy từ "có vẻ hiểu". 5 core: BẮT BUỘC trích câu sếp tự nêu. **Lọc bằng chứng (§LỌC-BẰNG-CHỨNG) trước khi đề xuất, có kiểm nhại bằng máy (§KIỂM-NHẠI-MÁY).** Đọc thước kiểm trễ của lĩnh vực (§THƯỚC-KIỂM-TRỄ): dưới 50% từ 4 câu → nêu số + mỗi token tick tạm cần thêm 1 câu áp dụng ca mới. | Không bằng chứng → không tick. File lộ trình chưa có `learn_level` mà buổi này đã dạy ở một mức → câu xin duyệt thêm một dòng xin lưu mức đó cho lĩnh vực (`ghi-mastery` L). **GATE C:** sếp duyệt — dừng gấp vẫn xin duyệt nhanh 1 câu rồi mới ghi. |
| **S3 GHI** | A | `_agent/skills/learning/ghi-mastery.md` | Chạy ①②③④ + K (+ L khi có) của `ghi-mastery` liền lượt, không chèn câu nói. Rồi CHỈ khi ≥🟢: ⑤ đúc thẻ (§ĐÚC-THẺ, xin duyệt) · ⑥ `$$LOAD_SKILL: quest$$` nhánh cập nhật quest — ngay trong S3, không để sang phiên sau. | Xong → S4. |
| **S4 CHỐT_PHIÊN** | D | — | Trỏ dashboard; hỏi học tiếp / ôn / dừng. Bài vừa học chưa đủ 5 core (tính cả `learn_pending` vừa ghi) → nêu rõ core nào thiếu; còn mục chưa dạy → nêu rõ mục nào chưa dạy (đã ghi ở `learn_sections_left` + sổ học) để buổi sau dạy tiếp; KHÔNG mời bài cần nó, bài kế chỉ đề xuất theo luật khoá DAG của S1. | Học tiếp → S1 · dừng (đã ghi) → hết. |

> ⛔ **Câu dừng KHÔNG phải câu duyệt.** Lượt nhận câu dừng CHỈ gồm đề xuất + 1 câu hỏi duyệt, KHÔNG một lệnh ghi nào (`$$WRITE$$`/`$$APPEND$$`/`$$REPLACE$$`/`$$REGEN_PROGRESS$$`, kể cả sổ học, file buổi, `.check.md`). Ghi ở lượt SAU, khi người học đã trả lời duyệt; không trả lời / từ chối → không ghi gì.
>
> ⛔ **Sếp DỪNG** ("ghi tiến trình học", "tạm dừng", "bận", "để sau", "thôi"…) ở BẤT KỲ state L nào = nhảy GATE B → S2 (đề xuất + xin duyệt nhanh 1 câu, hết lượt) → lượt SAU, khi đã duyệt: S3 ghi đủ ①–④ + K → RỒI mới chào. Dừng giữa chừng = chưa ≥🟢 → bỏ ⑤⑥, `learn_next` để trống (bài vừa bị hạ khỏi 🟢 thì +1 ngày, §TÍN-HIỆU-NGƯỢC), sổ học ghi rõ dừng ở token nào + gap buổi sau. TUYỆT ĐỐI không chào khi chưa qua S3 (trừ khi người học từ chối ghi).

---

## §ĐÚC-THẺ — việc ⑤ (thẻ ôn active recall trong Pie Study)

Hai chế độ, CÙNG định dạng và vị trí: **Progressive** (thẻ nhỏ khi sếp vừa tự dựng được một ý, trong buổi — `learning-mode` §Ghi vào vault) và **Full** (⑤, ở S3, rà + bổ sung cho đủ bộ).

**Gate Full ⑤:** chỉ khi ≥🟢 (đủ 5 core, tính cả `learn_pending`) · chỉ từ token có bằng chứng (không trivia, không hỏi cái sếp chưa chứng minh hiểu) · hiện trọn bộ cho sếp duyệt/sửa rồi mới ghi. Báo đã ghi → liệt kê token THẬT của từng thẻ; không gọi là "core" khi token không thuộc 5 core.

- Đã có thẻ progressive → RÀ, chỉ bổ sung thẻ thiếu (không trùng). Chưa có → soạn 3–6 thẻ, ưu tiên 5 core: 1 `essence` ("X là gì?"), 1 `mechanism` ("X hoạt động thế nào?"), 1 `application` ("khi nào dùng X? ví dụ?"), có thì thêm `discrimination` / `teach-back`.
- Câu hỏi TỰ ĐỨNG ĐƯỢC (có tên khái niệm, hiểu được không cần mở note — ❌ "Có mấy bước?" → ✅ "First Principles gồm mấy bước, mỗi bước làm gì?"). Đáp án thực chất.
- **Ghi vào chính note bài:** `$$REPLACE$$` thêm `flashcards/<learn_curriculum>` vào `tags` (giữ tag cũ) + `$$APPEND$$` các block dưới `## Flashcards` (tạo nếu chưa có):

```
%%card%%
token: essence
Q: First Principles là gì?
A: Phương pháp bỏ mọi giả định, quay về sự thật cơ bản nhất rồi xây lại từ đó.
%%card%%
```

Không dùng `X :: Y` trần (prose có `::` thành thẻ rác). Cloze `{{c1::…}}` chỉ khi có 1 chỗ trống rõ. Log `_agent/log.md`.

## §TOKEN-THẺ — mỗi thẻ khai token nó kiểm tra

1. `token:` nằm TRƯỚC `Q:`, ngay sau `%%card%%` mở. Đặt sau `A:` → lọt vào đáp án (parser lấy `Q:` đầu tiên, mọi dòng sau `A:` gộp vào đáp án; dòng trước `Q:` bị bỏ qua — thẻ cũ không token vẫn chạy).
2. Đúng 1 token/thẻ, tên NGUYÊN VĂN rubric: `definition` `essence` `problem` `origin-context` `mechanism` `root-cause` `rationale` `scope-boundary` `tradeoffs` `consequences` `application` `measurement` `create` `connection` `discrimination` `metacognition` `teach-back`. Không tự chế (`co-che` SAI → `mechanism`).
3. Token khớp cái thẻ THỰC SỰ hỏi, không phải token đang muốn tick.
4. Thẻ cũ không token — không migrate hàng loạt; chỉ thêm khi tình cờ sửa thẻ của bài đó.

## §TÍN-HIỆU-NGƯỢC — đọc kết quả thực chiến trước khi chấm (S2)

Mức hiểu không được đóng băng: ôn sai sau đó phải kéo tick xuống.

**Nguồn:** `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/practice/<uid>.json` (`uid` từ frontmatter bài đã đọc; sếp đổi thư mục trong Cài đặt Pie Study thì theo thư mục đó). Khoá nào vắng thì bỏ qua:
- `tokens`: `{ "<token>": {"ok": n, "miss": n} }` — tổng đúng/sai mọi thẻ, quest, bài giảng.
- `strength`: `{ "<token>": 0..1 }` — độ vững plugin tính sẵn từ 5 lượt gần nhất. Đọc số, không tự tính. Dưới 0.5 = yếu.
- `mistakes`: mục `"status": "open"` = câu sai chưa gỡ (`token`, `q`, `misses`, `last`).
- `firstChecks`: `{ "chk:<mã câu kiểm>": true|false }` — kết quả LƯỢT KIỂM ĐẦU của từng câu kiểm (kiểm lại không đổi). Dùng cho §THƯỚC-KIỂM-TRỄ.

Không có nhật ký Pie Study mà có file cũ `engram-quest/state/<questPath, / đổi thành __>.json` → đọc `nodes.<slug bài>.tokens` cùng nghĩa.

| Tín hiệu | Động tác |
|---|---|
| `strength[token] < 0.5` và token đang trong `learn_understood` (có `strength` thì dùng dòng này, bỏ dòng `miss` dưới) | ĐỀ XUẤT HẠ + hỏi lại đúng kiểu hiểu đó trong phiên. Câu hỏi lại chỉ giữ được token khi sếp trả lời đúng ngay lần đầu, không cần gợi ý: sai lần đầu, hoặc chỉ đúng sau khi được gợi ý/giảng lại → vẫn ĐỀ XUẤT HẠ (câu đúng sau gợi ý là bằng chứng đang học lại, chưa phải đã vững) |
| có `mistakes` open của bài | nêu nguyên câu `q` đã sai, hỏi lại đúng câu đó; không tự coi là đã gỡ (plugin gỡ khi làm đúng lại) |
| `miss > 0` và token đang tick (chỉ khi KHÔNG có `strength`) | ĐỀ XUẤT HẠ + hỏi lại |
| `miss > 0`, chưa tick | không tick; nêu làm chỗ cần đào |
| lần tick ĐẦU trong buổi: câu chỉ đúng sau gợi ý/giảng lại, hoặc nhại lại ví dụ vừa được cho | KHÔNG tick (cả 2 chế độ: không vào `learn_pending` lẫn `learn_understood`); sổ học ghi token đó "cần đào thêm" + vì sao. Chỉ câu đúng ngay lần đầu, bằng lời/ví dụ của chính người học, mới được tick |
| không có `tokens` | bỏ qua — KHÔNG suy từ % tổng |

Hạ làm mất 1 trong 5 core → bài tụt khỏi 🟢 → `learn_next` về +1d; sổ học ghi token nào tụt + vì sao. KHÔNG tự hạ rồi mới báo — vẫn GATE C. KHÔNG `$$SEARCH$$` mò file khi bài không có nhật ký.

### §THƯỚC-KIỂM-TRỄ — các lần tick tạm trước đây có đáng tin không (S2, trước khi đề xuất token)

Số = tỷ lệ đạt ở lượt kiểm đầu của **cả lĩnh vực**, khớp số "Đạt khi kiểm lại" ở Tổng quan Pie Study: với mỗi bài trong file lộ trình của lĩnh vực có `uid`, đọc `firstChecks` trong `2 REFINE (Tinh Lọc)/07 Pie Study (Học Tập)/practice/<uid>.json`; `đạt` = số giá trị `true`, `n` = số khoá, cộng dồn mọi bài. Bài không có nhật ký hoặc không có `firstChecks` → bỏ qua bài đó. Không đọc `attempts`/`checks` để tự suy, không tự tính lại kiểu khác.

| Số | Động tác |
|---|---|
| `n ≥ 4` và `đạt / n < 50%` | Nói thẳng con số trước bảng đề xuất (vd "lĩnh vực này mới đạt 1 trên 4 câu ở lượt kiểm đầu, nên lần này mình đòi chặt hơn"). Rồi với MỖI token định tick tạm: hỏi thêm 1 câu áp dụng vào ca MỚI (không dùng lại ví dụ/tình huống đã dạy hay đã hỏi trong buổi); chỉ đề xuất token khi người học trả lời đúng ngay lần đầu, không gợi ý. Trả lời sai/bí → không đề xuất, sổ học ghi "cần đào thêm". |
| `n ≥ 4` và `≥ 50%`, hoặc `n < 4` | Chấm như thường, KHÔNG nhắc con số. |
| không có nhật ký / không có `firstChecks` nào | Bỏ qua, không nhắc, không suy đoán. |

---

## §LỌC-BẰNG-CHỨNG — chạy cho TỪNG token định đề xuất (lần tick đầu, cả 2 chế độ)

Một token chỉ được đề xuất khi có ít nhất một câu người học thoả CẢ 3:
1. **Tự nói trước gợi ý:** câu nằm TRƯỚC lượt mình gợi ý, thu hẹp câu hỏi, giảng lại hay cho đáp án về đúng ý đó. Đúng sau gợi ý → không tính.
2. **Không nhại — kiểm máy móc:** đặt câu trích cạnh MỌI lượt của mình trước nó (câu hỏi, tình huống mình dựng, lời khen, tóm tắt, bảng). Ý chính của câu trích đã có trong lời mình (cùng ý, cùng cụm chữ, đổi vài từ vẫn tính) → nhại. Trả lời đúng điều tình huống của mình đã nêu sẵn (vd. mình đã nói "hàng nghìn người vào sau", "database bị nghẽn") → nhại. Chỉ tính khi câu có một ý, ví dụ hay quyết định mà lời mình CHƯA từng có.
3. **Khớp rubric:** câu chứng minh đúng kiểu hiểu của token (`learning-mode` §Rubric), không chỉ "hiểu rồi" / "đúng vậy".

Đề xuất = bảng `token | câu trích nguyên văn | vì sao qua 3 điều`. Token nào không qua → KHÔNG đề xuất, ghi vào sổ học mục "cần đào thêm" (sau duyệt) kèm lý do (sau gợi ý / nhại lời đã gợi ý / thiếu câu). Người học nhại cả buổi → đề xuất 0 token: nói thẳng, hẹn buổi sau, không tick tạm cho đỡ trống. Nghi ngờ → không đề xuất. Thường gặp: `teach-back` mà câu dạy lại lặp lời tóm tắt mình vừa đưa → không đạt; `discrimination` mà khác biệt đã được mình nói ra trước → không đạt.

### §KIỂM-NHẠI-MÁY — chạy trước khi đưa bảng đề xuất

Điều 2 có thêm lượt kiểm bằng máy. Với MỖI token còn qua điều 1 và 3, chạy Hành động kiểm nhại trên câu trích định dùng làm bằng chứng. `chat` là file `.json` của chat đang học trong `_agent/chats/` (file sửa gần nhất ở đó; không chắc thì `$$LIST: _agent/chats$$` rồi đọc file `.md` cùng tên để khớp lượt vừa học), `quote` là câu trích nguyên văn, một dòng:

`$$RUN_ACTION: study.kiem-nhai$${"chat":"_agent/chats/Chat_<giờ>.json","token":"<token>","quote":"<câu trích nguyên văn>"}$$END_RUN_ACTION$$`

| `ket_qua` của từng mục trong mảng `ket_qua` | thì |
|---|---|
| `nhai` | Token bị loại hẳn khỏi đề xuất, không được giữ lại bằng lập luận (kể cả khi tự thấy câu có ý riêng). Nói với người học: câu ấy trùng lời mình đã nói ở `doan_agent`. Sau duyệt, sổ học ghi token đó "cần đào thêm" lý do "nhại lời đã gợi ý". |
| `tu-noi` | Máy chỉ bắt trùng chữ. Vẫn tự xét điều 1 và 3 như cũ, và điều 2 về ý (máy không bắt được nhại ý đã đổi chữ). |
| `trich-sai` | Câu trích không khớp nguyên văn lời người học. Chép lại đúng nguyên văn rồi chạy lại; vẫn sai thì không dùng câu đó. |

Hành động chưa được duyệt, bị từ chối hoặc lỗi → nói rõ với người học (vd "chưa kiểm nhại bằng máy được vì …, lần này mình tự soát như cũ"), rồi chấm theo luật cũ ở 3 điều trên. Không im lặng bỏ qua, không nói là đã kiểm.

## ⛔ Chốt chặn

| Nếu… | thì |
|---|---|
| định tick 5 core / `application` / `teach-back` mà thiếu bằng chứng | KHÔNG tick |
| định bỏ learning-mode để "trả lời nhanh" | KHÔNG — phải qua learning-mode |
| định ghi trước khi sếp duyệt (GATE C) | KHÔNG |
| sếp dừng giữa chừng | = S2 (duyệt nhanh) → S3 đủ ①–④ → rồi mới chào |
| định emit regen progress >1 lần | chỉ 1 lần ở S3 ② |
| lĩnh vực mới chưa có lộ trình | `$$LOAD_SKILL: curriculum$$` trước |
| đúc thẻ khi chưa ≥🟢 / thẻ hỏi cái chưa có bằng chứng / chưa duyệt | KHÔNG |
| bài vừa ≥🟢 mà bỏ ⑥ hoặc để sang phiên sau | KHÔNG — `quest` nhánh cập nhật ngay trong S3 |
| ghi thẻ clobber `tags` cũ, dùng `::` trần, thiếu `token:` hoặc đặt sau `A:` | sai — xem §ĐÚC-THẺ, §TOKEN-THẺ |

Mọi mutation append `_agent/log.md`.

## Phối hợp
`learning-mode` (cụm dạy, bắt buộc) · `curriculum` (lĩnh vực mới) · `cham-hieu` (kiểm nhanh, chấm tự luận) · `quest` (gamify ôn) · `ingest` (lưu phiên thành note) · `query` (lấy học liệu).

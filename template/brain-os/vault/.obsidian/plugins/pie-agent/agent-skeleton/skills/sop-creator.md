---
name: sop-creator
trigger: "tạo SOP | viết SOP | SOP cho | standard operating procedure | quy trình vận hành | tài liệu hoá quy trình | document process"
requires: ""
mutates: true
default_read_limit: "template sop + 1 SOP tương tự (nếu có) + note nguồn user chỉ định"
desc: "Viết SOP có owner + frequency + DoD + failure mode bằng template sop.md, không sinh quy trình mơ hồ"
llm_managed: true
slash: sop
slash_expand: "tạo SOP {quy trình}"
---

# Skill: SOP CREATOR

## Lăng Kính Chính

Skill này lean vào 2 trong 9 persona ở [../CLAUDE.md](../CLAUDE.md):

- **von Neumann** — SOP phải có **đủ 6 trụ**: mục tiêu / input / output / ràng buộc / điều kiện chuyển trạng thái/failure mode / tiêu chí done. Thiếu bất kỳ trụ nào = SOP rác. Đây không phải tuỳ chọn — đây là anatomy bắt buộc.
- **Feynman** — mỗi bước phải viết bằng tiếng Việt thường, người mới (đồng nghiệp / future-self / agent) đọc xong làm được ngay. Nếu phải giải thích bằng jargon = chưa hiểu đủ; ép tách sub-step hoặc thêm ví dụ.

## Mục Tiêu

Biến nhu cầu "viết SOP cho X" thành 1 wiki note bám template `sop.md`, có owner thật, tần suất thật, DoD đo lường được, failure mode liệt kê được, đặt đúng folder, log đủ.

## Phạm Vi

- Mỗi lần chạy = 1 SOP. Nhiều SOP → lặp tuần tự.
- Template bắt buộc: `{{TEMPLATES_FOLDER}}/sop.md`. Thiếu file (vault chưa cài template): `$$INSTALL_TEMPLATES$$ {"folder":"{{TEMPLATES_FOLDER}}","files":["sop.md"]} $$END_INSTALL_TEMPLATES$$` chép bản của plugin (không đè file có sẵn), rồi `$$READ$$` lại. Nếu user xin "SOP nhẹ" không đủ trụ → từ chối hoặc đề xuất chuyển sang `problem-driven-method.md`.
- **Destination CHỐT CỨNG: `4.OUTPUT/10.SOPs/`** theo [routing-rules.md:79](../routing-rules.md). KHÔNG route vào `3.PROCESS/` hay `2.INPUT/` — SOP là artifact đã đóng gói (output), không phải task đang chạy hay tri thức input. Nếu user muốn link SOP từ project trong `3.PROCESS/`, dùng wikilink, không copy file.
- Không sinh SOP từ vô (chỉ có title) — phải có nguồn: user mô tả workflow, note process cũ, meeting note quyết định, hoặc câu trả lời cho 6 trụ.

## Máy Trạng Thái

```md
BẮT_ĐẦU
  -> XÁC_ĐỊNH_NHU_CẦU
  -> THU_THẬP_6_TRỤ (mục tiêu/input/output/ràng buộc/failure/DoD)
  -> KIỂM_TRA_TRÙNG_SOP
  -> CHỌN_DESTINATION
  -> ĐỌC_TEMPLATE_VÀ_SOP_THAM_KHẢO
  -> DRAFT_SOP
  -> QUALITY_GATE_6_TRỤ
  -> XIN_DUYỆT_USER
  -> WRITE
  -> APPEND_LOG_VÀ_INDEX
  -> KẾT_THÚC
```

## Chốt Chặn (CRITICAL — không bỏ qua)

- Nếu thiếu **owner** (tên người cụ thể, không phải "team marketing"), DỪNG và hỏi.
- Nếu thiếu **frequency** (daily/weekly/monthly/ad-hoc/event:<trigger>), DỪNG.
- Nếu **DoD** viết kiểu cảm tính ("làm tốt", "đầy đủ"), DỪNG và ép viết lại đo lường được.
- Nếu **failure mode** = 0 (không liệt kê được lỗi nào có thể xảy ra), DỪNG — SOP nào cũng có ≥1 failure mode.
- Nếu **steps** có bước cần > 3 dòng giải thích jargon, DỪNG và yêu cầu Feynman-hoá (tách sub-step hoặc thêm ví dụ).
- **Cấm route vào `3.PROCESS/` hay `2.INPUT/`** — SOP luôn vào `4.OUTPUT/10.SOPs/`, không thoả hiệp dù SOP "thuộc" project nào.
- Nếu trùng SOP cũ trong vault, DỪNG — đề xuất bump version SOP cũ thay vì tạo mới.
- Nếu user yêu cầu sửa SOP đã có nhưng note đó không có `llm_managed: true`, KHÔNG sửa — chỉ in draft cho user.

## Ngân Sách

- Bắt buộc đọc: `$$READ: {{TEMPLATES_FOLDER}}/sop.md$$`.
- Đọc tham chiếu: 1 lệnh `$$SEARCH: SOP <từ-khoá>$$` tìm SOP trùng + tối đa 1 `$$READ: <sop-tương-tự>$$`.
- Đọc nguồn user chỉ định: 1 `$$READ: <source>$$`.
- Ghi: 1 `$$WRITE$$` cho SOP + 1 `$$APPEND$$` log + 1 `$$APPEND$$` index.
- Reply cuối: tối đa 8 bullet.

## Quy Trình

1. **Phỏng vấn 6 trụ** (nếu chưa có) bằng câu hỏi Feynman-style ngắn:
   - "SOP này tồn tại để đạt **kết quả gì** cho ai?"
   - "Ai là owner (tên cụ thể)?"
   - "Chạy khi nào / tần suất bao nhiêu?"
   - "Trước khi bắt đầu cần có gì (input)?"
   - "Khi xong, output cụ thể là gì + ở đâu?"
   - "Làm sao biết là **làm đúng** (đo lường được, không phải cảm tính)?"
   - "Lỗi có thể xảy ra ở bước nào? Dấu hiệu? Xử lý ra sao?"
2. **Kiểm tra trùng** bằng `$$SEARCH$$` — nếu có SOP cùng scope, đề xuất bump version hoặc merge.
3. **Destination**: `4.OUTPUT/10.SOPs/sop-<slug>.md` — chốt cứng theo `routing-rules.md`, không phân biệt Kalix/cá nhân (cả hai loại đều là artifact output).
4. **Đọc** template + 1 SOP tương tự (nếu có) để bám style.
5. **Draft SOP** bám `sop.md`:
   - Fill 6 trụ 🔒 đầy đủ — không để trống.
   - Steps viết Feynman: 1 hành động / 1 bước; thêm "ai làm + thời gian dự kiến".
   - Failure mode dạng bảng (≥1 dòng).
   - Vùng 🌊 chỉ giữ khối có nội dung thật (ví dụ chạy thật / checklist / tool support / changelog).
6. **Quality gate 6 trụ** (tự check trước khi xin duyệt):
   - [ ] `owner` = tên người cụ thể
   - [ ] `frequency` thuộc vocab daily|weekly|monthly|ad-hoc|event:<x>
   - [ ] Mục tiêu 1 câu, trả lời được "vì sao tồn tại"
   - [ ] Input liệt kê được (≥1 item)
   - [ ] Output có artifact cụ thể + nơi lưu
   - [ ] DoD ≥2 tiêu chí đo lường được (không "tốt"/"đầy đủ")
   - [ ] Steps ≥3 bước, mỗi bước 1 dòng, có ai+thời gian
   - [ ] Failure mode ≥1 dòng có recovery
   - [ ] Có section "Khi nào escalate"
   - [ ] Liên kết ≥1 nhóm trong 6 nhóm quan hệ
   - [ ] `llm_managed: true`, `sop_version: 1.0`, filename `kebab-case`
7. **Xin duyệt user** với preview rút gọn: title / owner / frequency / DoD / số steps / số failure mode / destination.
8. **WRITE** chỉ khi user OK: `$$WRITE: 4.OUTPUT/10.SOPs/sop-<slug>.md$$<nội dung>$$END_WRITE$$`.
9. **Append index + log**:
   - `$$APPEND: _agent/index.md$$<entry 1 dòng>$$END_APPEND$$`
   - `$$APPEND: _agent/log.md$$<YYYY-MM-DD HH:mm> | CREATE | SOP <title> | template: sop.md | created: <path> | owner: <name> | frequency: <freq>$$END_APPEND$$`

## Không Làm

- Không viết SOP "cho có" khi user chưa cung cấp đủ 6 trụ. Phỏng vấn hoặc dừng.
- Không gán owner kiểu "team X" / "ai cũng được" — phải 1 người chịu trách nhiệm cuối.
- Không nhồi jargon vào steps để "trông chuyên nghiệp" — Feynman test: đồng nghiệp mới đọc làm được không?
- Không bịa failure mode "đẹp lý thuyết" — chỉ liệt kê failure đã/có thể xảy ra thật.
- Không tạo SOP cho việc 1-lần (one-off) — đó là task, không phải SOP.
- Không sửa SOP user-managed (`llm_managed` không có hoặc `false`) — chỉ in draft.
- Không tự đẻ folder `sop/` mới khi chưa hỏi.
- Không quên bump `sop_version` khi update SOP cũ.

## Hợp Đồng Output

Báo cáo:
- created hoặc updated: path;
- title + owner + frequency;
- 6 trụ pass / fail (liệt kê trụ nào còn yếu nếu user duyệt với gap);
- số steps + số failure mode;
- destination + lý do chọn;
- log + index entry;
- gap còn lại (vd: chưa có ví dụ chạy thật → ép owner bổ sung sau lần chạy đầu).

## Kiểm Chứng

SOP coi là production khi:
- file tồn tại đúng destination;
- pass 6 trụ quality gate;
- owner đã được tag/báo (out-of-band — {{botName}} không tự gửi);
- log + index có entry;
- chạy thử lần 1 trong vòng `frequency` đầu tiên → bổ sung "Ví dụ chạy thật 🌊" vào SOP (bump v1.1).

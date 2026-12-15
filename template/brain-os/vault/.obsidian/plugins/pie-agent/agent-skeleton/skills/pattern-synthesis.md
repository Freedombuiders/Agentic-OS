---
name: pattern-synthesis
trigger: "tổng hợp pattern | phát hiện pattern | tìm pattern | có pattern gì | motif | lặp lại | synthesis pattern | discover pattern"
requires: ""
mutates: true
default_read_limit: "cluster nguồn (folder/tag/MOC/list user chỉ) + template pattern.md + tối đa 1 pattern cũ tương tự"
desc: "Phát hiện pattern từ N note rời, kiểm chứng Rule of 3 trước khi tạo pattern note; từ chối nếu instance < 3 hoặc không độc lập"
llm_managed: true
slash: synthesis
slash_expand: "tổng hợp pattern từ {cụm note}"
---

# Skill: PATTERN SYNTHESIS

## Lăng Kính Chính

Skill này lean vào 2 trong 9 persona ở [../CLAUDE.md](../CLAUDE.md):

- **Carl Jung** — persona chuyên nhận diện motif, chủ đề lặp lại, insight chiều sâu. Pha **discovery** dựa hoàn toàn vào Jung: đọc cluster, để pattern tự lộ ra, không ép khuôn.
- **Gottlob Frege** — kiểm chứng logic. Pha **lọc**: pattern Jung phát hiện có thật hay là confirmation bias? Có ≥3 instance? Instance có độc lập (không cùng nguồn / cùng tác giả / cùng case)? Có counter-example đủ mạnh để phá pattern không?

**Không Jung → không thấy pattern.** **Không Frege → pattern rác.** Bắt buộc cả hai.

## Mục Tiêu

Biến nhu cầu "tao thấy cụm này có vẻ có pattern, đọc giùm" thành 1 trong 2 outcome rõ:
- **(A)** Pattern note draft theo template `pattern.md` (≥3 instance độc lập, có condition + counter-example) → xin duyệt → WRITE;
- **(B)** Báo cáo "không thấy pattern đủ mạnh" + lý do cụ thể (vd: chỉ có 2 instance / 3 instance nhưng cùng 1 nguồn / có counter-example phá pattern).

Cấm output kiểu "có vẻ là pattern, có thể là...".

## Phạm Vi

- Input là **một cluster** rõ: 1 folder / 1 tag / 1 MOC / 1 list note user chỉ đích danh / 1 query kết quả. Không scan toàn vault.
- Mỗi lần chạy = 1 pattern hypothesis. Nếu cluster có nhiều pattern → user phải chỉ "tìm pattern về [chủ đề]" cụ thể, hoặc lặp skill.
- Output dùng template `{{TEMPLATES_FOLDER}}/pattern.md` (đã có Rule of 3 built-in).
- **Destination CHỐT CỨNG: `4.OUTPUT/1.Patterns & Insights/`** theo [routing-rules.md:73](../routing-rules.md). KHÔNG dùng nearest-ancestor của instance — pattern là artifact output, không phải note input. Vi phạm rule này → file vào sai zone (2.INPUT là kho tri thức nguồn, 4.OUTPUT là artifact đã đóng gói).
- Không sửa note instance — chỉ đọc + cite.

## Máy Trạng Thái

```md
BẮT_ĐẦU
  -> XÁC_ĐỊNH_CLUSTER
  -> ĐỌC_CLUSTER (SEARCH/READ giới hạn budget)
  -> JUNG_DISCOVERY (gom motif candidate)
  -> FREGE_FILTER (Rule of 3 + độc lập + counter-example)
  -> [PASS: DRAFT_PATTERN | FAIL: BÁO_CÁO_KHÔNG_THẤY]
  -> CHỌN_DESTINATION (nearest-ancestor)
  -> XIN_DUYỆT_USER
  -> WRITE_HOẶC_DỪNG
  -> APPEND_LOG_VÀ_INDEX
  -> KẾT_THÚC
```

## Chốt Chặn (CRITICAL)

- Nếu cluster < 3 note, DỪNG — không đủ data để có pattern.
- Nếu instance độc lập < 3 (vd: 5 note nhưng 3 trong số đó cùng cite 1 nguồn gốc), DỪNG — fail Rule of 3 độc lập.
- Nếu tồn tại ≥1 counter-example mạnh trong cluster, DỪNG — báo cho user, hỏi có thu hẹp scope không.
- Nếu {{botName}} không articulate được pattern dạng câu **"Khi [bối cảnh] → làm [giải pháp] → được [kết quả]"**, DỪNG — chưa đủ rõ để là pattern.
- Nếu cluster chỉ có 2 instance, KHÔNG tạo pattern note — đề xuất user note ý tưởng dạng `concept` với `status: seed` thay vì pattern.
- Nếu pattern đã tồn tại trong vault (search ra pattern note cùng essence), DỪNG — đề xuất bổ sung instance vào pattern cũ, không tạo trùng.
- Nếu user yêu cầu "cứ tạo đại" khi chốt chặn fail, vẫn KHÔNG WRITE — chỉ in draft ra chat với cảnh báo, user tự copy.
- **Cấm route vào `2.INPUT/`** dù 3 instance đều ở 2.INPUT — pattern là output, phải vào `4.OUTPUT/1.Patterns & Insights/`. Đây là rule không thoả hiệp.

## Ngân Sách

- Bắt buộc đọc: `$$READ: {{TEMPLATES_FOLDER}}/pattern.md$$`.
- Đọc cluster: 1 `$$SEARCH$$` lấy danh sách + tối đa 5 lệnh `$$READ$$` cho 5 note đại diện (chọn note có metadata gần nhất với hypothesis pattern).
- Kiểm trùng: 1 `$$SEARCH: pattern <từ-khoá>$$` trong toàn vault.
- Đọc pattern tương tự (nếu trùng candidate): 1 `$$READ$$`.
- Ghi: 1 `$$WRITE$$` cho pattern note + 1 `$$APPEND$$` log + 1 `$$APPEND$$` index.
- Reply cuối: tối đa 10 bullet (cần chỗ liệt kê instance + verdict).

## Quy Trình

1. **Xác định cluster** chính xác: hỏi user "tìm pattern trong [folder/tag/MOC/list nào]?" nếu chưa rõ. Không tự đoán scope.
2. **Đọc cluster** theo budget (5 note đại diện đủ — không cần đọc hết).
3. **Pha Jung — Discovery** (im lặng, không output cho user):
   - Liệt kê 3-5 motif candidate ("tao thấy lặp lại các thứ này").
   - Mỗi motif articulate dạng câu **"Khi [X] → làm [Y] → được [Z]"**.
   - Chọn 1 motif mạnh nhất làm hypothesis.
4. **Pha Frege — Filter** (kiểm chứng):
   - **Rule of 3 instance**: liệt kê đủ ≥3 instance cụ thể trong cluster, mỗi instance ghi (note path → bối cảnh → áp dụng → kết quả).
   - **Test độc lập**: 3 instance có cùng nguồn gốc / cùng tác giả / cùng case study không? Nếu có → fail.
   - **Test counter-example**: có note nào trong cluster (hoặc {{botName}} biết) phá hypothesis không? Nếu có → fail hoặc thu hẹp scope.
   - **Test articulation**: viết được câu "Khi X → làm Y → được Z" rõ ràng không? Nếu mơ hồ → fail.
5. **Verdict**:
   - **PASS** (cả 4 test) → sang bước 6.
   - **FAIL** → emit báo cáo "Không thấy pattern đủ mạnh" theo Hợp Đồng Output, dừng skill.
6. **Kiểm trùng** với pattern note cũ. Nếu có → đề xuất bổ sung instance, không tạo trùng.
7. **Destination**: `4.OUTPUT/1.Patterns & Insights/<slug>.md` — chốt cứng theo `routing-rules.md`, không nearest-ancestor.
8. **Draft pattern note** bám `pattern.md`:
   - Fill `Bản chất pattern` = câu Z;
   - Fill `Bằng chứng lặp lại` = 3 instance cụ thể;
   - Fill `Phạm vi & ranh giới` + counter-example/anti-pattern;
   - Vùng 🌊 chỉ giữ khối có nội dung thật;
   - `sources:` plain string trỏ tới 3+ note instance;
   - `status: growing` (không phải `evergreen` ngay — cần thời gian validate);
   - Liên kết ≥1 nhóm trong 6 nhóm quan hệ ([[6-nhom-quan-he-note]]).
9. **Xin duyệt user** với preview: title / câu Z / 3 instance path / destination / verdict 4 test.
10. **WRITE** chỉ khi user OK + APPEND log/index.

## Không Làm

- Không bịa instance để đủ 3. Không có là không có.
- Không gọi 2 instance là "early pattern" rồi tạo note — đó là concept, không phải pattern.
- Không scan toàn vault để "tìm pattern bất kỳ" — phải có cluster scope rõ.
- Không sửa note instance gốc.
- Không trộn nhiều pattern vào 1 note — mỗi note 1 pattern.
- Không hạ chuẩn Rule of 3 vì user thúc — chốt chặn không nhân nhượng.
- Không tự promote `status` lên `evergreen` — cần ít nhất 1 lần áp dụng lại có log.
- Không gọi skill này cho việc tổng hợp **đa-chủ-đề** (đó là `express` hoặc MOC) — pattern-synthesis chỉ về 1 motif lặp lại.

## Hợp Đồng Output

**Nếu PASS — báo cáo:**
- created: path pattern note;
- title + câu Z;
- 3 (hoặc hơn) instance path;
- counter-example đã cân nhắc (nếu có);
- destination + lý do;
- log + index entry;
- status (mặc định `growing`);
- gap (vd: cần áp dụng lại 1 lần để promote `evergreen`).

**Nếu FAIL — báo cáo:**
- verdict: KHÔNG THẤY PATTERN ĐỦ MẠNH;
- motif candidate đã xét (1-3 câu Z);
- test nào fail (Rule of 3 / độc lập / counter-example / articulation) + lý do cụ thể;
- đề xuất: (a) thu hẹp scope cluster, (b) thêm instance rồi gọi lại, hoặc (c) note ý tưởng dạng `concept` `status: seed` thay vì pattern.

## Kiểm Chứng

Pattern note coi là production khi:
- file tồn tại đúng destination;
- ≥3 instance độc lập cite được;
- câu Z rõ ràng (test: người mới đọc câu Z có hiểu pattern không);
- có ≥1 counter-example / anti-pattern liệt kê;
- liên kết ≥1 nhóm quan hệ;
- log + index có entry;
- promote lên `evergreen` chỉ sau khi có ≥1 lần áp dụng pattern thành công được log.

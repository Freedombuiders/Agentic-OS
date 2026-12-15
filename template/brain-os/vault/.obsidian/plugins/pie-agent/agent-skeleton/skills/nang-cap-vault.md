---
name: nang-cap-vault
trigger: "nâng cấp vault | nang cap vault | cập nhật luật v4.6 | cập nhật luật mới | cập nhật CLAUDE.md theo bản mới"
requires: ""
mutates: true
default_read_limit: "_agent/skills/vault-upgrade-refs/*-rules.md + _agent/CLAUDE.md"
desc: "Nâng cấp vault theo luật bản mới: so _agent/CLAUDE.md với file luật tham chiếu (vault-upgrade-refs), liệt kê mục thiếu/khác + bù _agent/source-tiers.md; CHỈ ghi khi user đồng ý, chèn/thay đúng đoạn, chạy lại không làm gì."
llm_managed: true
---

# Skill: NÂNG CẤP VAULT — đưa luật bản mới vào `_agent/CLAUDE.md`

## Mục Tiêu

Plugin cập nhật code ngay khi cài bản mới, nhưng `_agent/CLAUDE.md` của vault thì KHÔNG tự đổi (để giữ phần user tự viết). Skill này so `_agent/CLAUDE.md` với file luật tham chiếu do plugin kèm theo, cho user thấy mục nào **thiếu / khác**, rồi chèn hoặc thay **đúng đoạn đó** khi user đồng ý.

## Nguyên Tắc Sống Còn

- **Chỉ sửa `_agent/CLAUDE.md`, không sửa file gốc.** `CLAUDE.md` / `AGENTS.md` ở GỐC vault được sinh lại từ `_agent/CLAUDE.md` bằng `/sync-context` (và bước bảo trì) — sửa thẳng vào đó sẽ bị lần sync sau ghi đè. Cập nhật luật xong thì nhắc user chạy `/sync-context`.
- **Quyền ghi do Settings của user quyết** ("File CẤM sửa", "Folder CẤM sửa", Ask Permission). Plugin báo file bị cấm sửa → dừng mục đó, báo user, không thử đường khác.
- **KHÔNG ghi gì trước khi user đồng ý rõ ràng** ("ok", "đồng ý", "làm đi", chọn mục cụ thể…). Im lặng / hỏi lại / "để xem" = CHƯA đồng ý.
- **Chỉ chạm đúng đoạn của mục luật.** Phần user tự viết (persona, bảng vault, luật riêng…) giữ nguyên từng chữ. KHÔNG `$$WRITE$$` đè cả `_agent/CLAUDE.md`. KHÔNG sửa khối `AUTO:SNAPSHOT`.
- **Idempotent:** mục nào đã có (khớp "Dấu nhận biết") thì bỏ qua. Không còn gì thiếu → báo "Vault đã cập nhật luật mới, không có gì làm." và **0 lệnh ghi** (kể cả log).
- `_agent/source-tiers.md` đã có → **không đụng** (đó là override của user).
- File trong `_agent/skills/vault-upgrade-refs/` là tham chiếu chỉ đọc — không sửa.

## Phạm Vi

- MUTATION: true — chỉ `_agent/CLAUDE.md` (đúng đoạn), `_agent/source-tiers.md` (tạo khi thiếu), 1 dòng `_agent/log.md`.

## Luồng

```md
BƯỚC 1 — Đọc
  - $$LIST: _agent/skills/vault-upgrade-refs$$ → READ mọi file `v*-rules.md` (mỗi file = luật của 1 bản; đọc theo thứ tự phiên bản tăng dần).
  - `_agent/CLAUDE.md` đã nằm trong context — dùng trực tiếp; cần nguyên văn 1 đoạn để thay thì $$FIND: _agent/CLAUDE.md$$<cụm từ>$$END_FIND$$ hoặc $$READ$$.
  - Kiểm tra `_agent/source-tiers.md` có tồn tại không ($$FIND$$/$$READ$$; lỗi "không tồn tại" = thiếu).

BƯỚC 2 — So từng mục (R1, R2, …) theo "Dấu nhận biết" trong file tham chiếu
  - ĐÃ CÓ → bỏ qua. Khớp "Dấu nhận biết" mà chữ khác "Đoạn chuẩn" (user đã tuỳ biến) vẫn là ĐÃ CÓ — KHÔNG đề xuất thay.
  - THIẾU → cần CHÈN "Đoạn chuẩn" ở đúng "Vị trí".
  - KHÁC (khớp mô tả "Đoạn cũ") → cần THAY đoạn cũ bằng "Đoạn chuẩn" (hoặc XOÁ nếu tham chiếu nói vậy).
  - Một mục có thể cần NHIỀU thao tác (vd R2: CHÈN mục mới + XOÁ bullet cũ trong `## Bất Biến`). Liệt kê ĐỦ mọi thao tác
    của mục đó theo "Đoạn cũ" trong tham chiếu; khi áp thì áp trọn cả nhóm, không áp nửa vời.
  - Trong CLAUDE.md đã có đoạn cùng CHỦ ĐỀ (nói về `uid`/định danh note, hay confidence do máy ghi) nhưng chữ khác
    "Dấu nhận biết" → coi là KHÁC (đề xuất THAY đoạn đó), KHÔNG coi là THIẾU. Không bao giờ để 2 luật cùng chủ đề song song.
  - Đoạn chuẩn còn `{{botName}}` (file chép thô) → thay bằng tên agent đang dùng trong `_agent/CLAUDE.md`.

BƯỚC 3 — Không thiếu gì?
  - Trả lời: "Vault đã cập nhật luật mới (v…), không có gì làm." → DỪNG. Không ghi, không log.

BƯỚC 4 — Trình bày + HỎI (1 lần, gom mọi mục)
  - Liệt kê: `R1 — <tên> · THIẾU → chèn cuối mục Bất Biến` / `R2 — … · KHÁC → thay đoạn cũ` / `source-tiers.md · THIẾU → tạo từ mẫu`.
  - Với mỗi mục: trích đoạn sẽ chèn (và đoạn cũ sẽ bị thay/xoá nếu có).
  - Hỏi: "Anh/chị đồng ý áp mục nào? (tất cả / chọn R… / không)". DỪNG chờ trả lời.

BƯỚC 5 — Ghi (chỉ các mục user đồng ý)
  - Nếu user bật Ask Permission, mỗi lệnh dưới vào `_agent/CLAUDE.md` sẽ bật hộp thoại xác nhận — nói trước cho user biết.
  - CHÈN: $$REPLACE: _agent/CLAUDE.md$$<dòng neo nguyên văn>$$WITH$$<dòng neo + đoạn chuẩn>$$END_REPLACE$$
    (neo = dòng liền trước vị trí chèn, vd bullet cuối của `## Bất Biến`; hoặc `## Nguồn Điều Hướng` → thay bằng `<mục mới>\n\n---\n\n## Nguồn Điều Hướng`). Neo phải là dòng DUY NHẤT trong file.
  - THAY: $$REPLACE: _agent/CLAUDE.md$$<đoạn cũ nguyên văn>$$WITH$$<đoạn chuẩn>$$END_REPLACE$$. XOÁ: thay bằng chuỗi rỗng.
  - source-tiers: READ `_agent/skills/vault-upgrade-refs/source-tiers.template.md` → $$WRITE: _agent/source-tiers.md$$<nguyên văn mẫu>$$END_WRITE$$ (chỉ khi file chưa có).
  - Log 1 dòng: $$APPEND: _agent/log.md$$- <ngày> nang-cap-vault: áp <R1, R2, source-tiers> theo luật v…$$END_APPEND$$

BƯỚC 6 — Kiểm lại
  - Đối chiếu lại "Dấu nhận biết" → mọi mục đã áp phải thành ĐÃ CÓ. Báo kết quả ngắn: đã áp mục nào, bỏ qua mục nào.
```

## Lỗi Thường Gặp

- `$$REPLACE$$` báo không khớp → text cũ chưa nguyên văn: $$FIND$$ lấy lại đúng dòng rồi thử lại; KHÔNG chuyển sang $$WRITE$$ đè cả file.
- Bị chặn (file cấm sửa) / user bấm Huỷ ở hộp thoại → dừng mục đó, báo user; KHÔNG ghi vào `CLAUDE.md`/`AGENTS.md` ở gốc để "bù".
- Ghi xong các mục → nhắc user chạy `/sync-context` để `CLAUDE.md` / `AGENTS.md` ở gốc cập nhật theo.
- Neo xuất hiện nhiều lần → chọn neo dài hơn (gồm cả dòng kế bên) cho duy nhất.
- User chỉ đồng ý một phần → chỉ áp phần đó; mục còn lại để lần sau (chạy lại skill sẽ đề xuất tiếp).
- Chèn mục mới nhưng quên xoá/thay đoạn cũ cùng chủ đề → CLAUDE.md có 2 luật mâu thuẫn. Trước khi báo xong, $$FIND$$ lại
  từ khoá chủ đề (`uid`, `confidence`) và chắc chắn mỗi chủ đề chỉ còn ĐÚNG 1 đoạn.

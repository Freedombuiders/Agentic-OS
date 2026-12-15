---
name: skill-creator
trigger: "tạo skill | skill mới | sửa skill | harden skill | tối ưu skill"
requires: ""
mutates: true
default_read_limit: "_agent/skills.md + 1-2 skill tương tự + spec nếu user chỉ định"
desc: "Tạo mới hoặc chỉnh sửa skill cho {{botName}} theo kiến trúc lazy-load của vault; dùng khi user muốn biến workflow/spec thành skill thực dụng dùng ngay"
llm_managed: true
slash: skill
slash_expand: "tạo skill {mô tả}"
---

# Skill: SKILL CREATOR

## Mục tiêu

Tạo skill mới hoặc chỉnh sửa skill hiện có cho {{botName}} theo đúng kiến trúc lazy-load của vault này.

Skill này dùng khi user muốn:
- tạo skill mới từ một workflow;
- chuyển một prompt/spec dài thành skill;
- harden một skill hiện có;
- thêm reference cho skill;
- chỉnh trigger/mô tả để skill dễ được gọi đúng hơn;
- chuẩn hoá skill cho hợp với hệ `_agent/skills.md`.

Skill này **practical-first**: ưu tiên tạo ra skill dùng được ngay trong vault, thay vì dựng benchmark/eval pipeline phức tạp.

---

## Khi nào dùng

Dùng skill này khi user nói kiểu:
- "tạo skill mới cho em"
- "biến workflow này thành skill"
- "sửa skill X"
- "harden skill Y"
- "thêm trigger cho skill"
- "tạo skill có refs"
- "chuẩn hoá skill theo vault này"

Không dùng skill này khi user chỉ muốn:
- tạo note template → dùng `template-creator`
- tạo note thường → dùng `ingest`
- kiểm tra health vault → dùng `lint`

---

## Input tối thiểu cần rõ

Trước khi mutation, cần làm rõ tối thiểu:
1. tên skill
2. skill để làm gì
3. khi nào skill nên trigger
4. output mong muốn
5. skill mới hay sửa skill cũ
6. có cần reference file riêng không
7. có cần đăng ký manifest ngay không

Nếu thiếu phần quan trọng và không thể suy ra an toàn, hỏi lại trước khi write.

---

## Output contract

### Option A — tạo skill mới
Tạo:
- `_agent/skills/<name>.md` (PHẢI có frontmatter `name` + `trigger` + `desc` — đây là nguồn chân lý của manifest)
- (tuỳ chọn) thêm `slash` + `slash_expand` vào frontmatter → plugin **tự sinh slash-command** trong chat {{botName}} (`_loadSkillSlashCommands`), KHÔNG cần sửa code
- refs phụ nếu cần: `_agent/skills/<name>/refs/...`
- emit `$$REGEN_SKILLS$$` để plugin tự dựng lại bảng manifest (KHÔNG thêm dòng tay)
- append log

### Option B — sửa/harden skill cũ
- đọc skill hiện tại
- xác định vấn đề
- sửa nội dung skill
- nếu cần thì thêm/sửa refs
- nếu thay đổi `trigger`/`desc` trong frontmatter → emit `$$REGEN_SKILLS$$` để đồng bộ manifest
- append log

### Option C — draft trước, chưa mutation
Nếu scope chưa rõ:
- trả draft skill trong chat
- nêu trigger đề xuất
- nêu tên file đề xuất
- chờ user duyệt rồi mới write

---

## Quy trình thực thi

### Bước 1 — capture intent
Làm rõ:
- skill giải quyết việc gì
- ranh giới của skill
- trigger phrase user thường nói
- kết quả đầu ra mong muốn
- skill này khác gì so với skill sẵn có

Nếu workflow đã nằm sẵn trong hội thoại, ưu tiên trích xuất từ hội thoại trước khi hỏi thêm.

### Bước 2 — kiểm tra đụng/chồng skill
Đọc `_agent/skills.md` để xem:
- đã có skill tương tự chưa
- có nên mở rộng skill cũ thay vì tạo skill mới không
- trigger có chồng lấn quá mạnh với skill khác không

Nếu chỉ là biến thể nhỏ của skill cũ, nên đề xuất sửa skill cũ thay vì đẻ thêm skill mới.

### Bước 3 — thiết kế skill ở mức tối giản hữu dụng
Mỗi skill nên có:
- mục tiêu
- khi nào dùng
- input tối thiểu cần rõ
- output contract
- quy trình thực thi
- chốt chặn / không làm
- reference cần đọc khi cần

Ưu tiên:
- ngắn
- rõ
- ít token khi load
- đủ guard để tránh mutation sai

### Bước 4 — tách reference nếu cần
Nếu có nội dung dài / chuyên sâu / ít khi cần toàn bộ:
- tách ra `_agent/skills/<name>/refs/...`
- trong skill chính chỉ nói khi nào cần đọc ref nào

Không nhét mọi thứ vào 1 file skill nếu làm skill phình to vô ích.

### Bước 5 — viết hoặc sửa skill
Rule viết:
- dùng tiếng Việt tự nhiên
- imperative, thực chiến
- giải thích vừa đủ vì sao rule quan trọng
- không quá học thuật
- không copy nguyên xi spec môi trường khác nếu vault này không có capability tương ứng

### Bước 6 — quality gate
Trước khi write, tự kiểm:
1. tên skill có rõ không
2. trigger có quá rộng hoặc quá chồng không
3. skill có đụng với skill sẵn có không
4. có chỉ rõ khi nào **không** dùng không
5. mutation path có đúng `_agent/skills/` không
6. manifest line có ngắn, rõ, thực dụng không
7. nếu có refs, đường dẫn có nhất quán không

### Bước 7 — đồng bộ manifest (KHÔNG sửa bảng tay)
Bảng trong `_agent/skills.md` (block `AUTO:SKILLS`) là **sản phẩm phái sinh** từ frontmatter của các file trong `_agent/skills/`. KHÔNG bao giờ thêm/sửa dòng bảng bằng tay.

Thay vào đó, sau khi đã ghi xong file skill, **emit directive**:

```
$$REGEN_SKILLS$$
```

Plugin sẽ đọc `name` + `trigger` + `desc` từ frontmatter MỌI skill, sort theo `name`, dựng lại toàn bộ bảng. Lưới an toàn: kỳ bảo trì cũng tự regen, nên dù quên emit thì manifest cũng tự đồng bộ trong vòng 1 kỳ bảo trì.

→ Vì vậy chất lượng manifest = chất lượng frontmatter. `trigger` phải đủ "pushy" để dễ trigger đúng, `desc` rõ ràng nhưng không mơ hồ đến mức cướp việc skill khác. Field phân tách bằng ` | ` trong frontmatter; bảng tự đổi sang ` / `.

### Bước 8 — gợi ý test prompt thủ công
Sau khi tạo/sửa skill, đề xuất 2–4 test prompt thực tế để user thử.
Không bắt buộc dựng benchmark automation.
Mục tiêu là test nhanh:
- trigger có đúng không
- output có đúng không
- skill có bị quá rộng / quá hẹp không

### Bước 9 — append log
Mọi mutation phải append `_agent/log.md`.

---

## Chốt chặn

- Không tự tạo skill mới nếu thực ra chỉ cần mở rộng skill cũ mà user chưa đồng ý.
- Không bê nguyên spec từ môi trường khác vào nếu vault này không có hạ tầng chạy.
- Không thêm script/eval pipeline/browser workflow giả định nếu chưa có capability thật.
- Không sửa hàng loạt nhiều skill cùng lúc nếu user chưa yêu cầu rõ.
- Không viết manifest mơ hồ kiểu "dùng cho nhiều thứ".
- Không để trigger quá rộng khiến skill cướp việc skill khác.
- Không mutation khi tên skill / mục tiêu / ranh giới còn mơ hồ.

---

## Không làm

- Không tự benchmark định lượng nếu user không yêu cầu.
- Không dựng automation eval phức tạp chỉ để "cho ngầu".
- Không tạo folder con ngoài `_agent/skills/<name>/refs/` nếu chưa cần thật.
- Không đổi tên skill cũ đang chạy ổn chỉ vì stylistic preference.
- Không copy-paste nguyên văn file spec dài nếu có thể nén thành bản thực chiến ngắn hơn.

---

## Hợp đồng trả lời

Khi hoàn tất, báo ngắn:
- created/updated file nào
- đã thêm/sửa refs nào
- manifest đã cập nhật ra sao
- 2–4 test prompt nên thử
- gap còn lại nếu có

Nếu chưa đủ rõ để mutation, dừng ở:
- câu hỏi cần chốt
- draft cấu trúc skill đề xuất
- plan mutation ngắn

---

## Test prompt gợi ý mẫu

Khi cần, có thể đề xuất test prompt theo form:
1. "{{botName}}, tạo skill mới để ..."
2. "{{botName}}, sửa skill X để ..."
3. "Workflow này đang lặp lại, biến nó thành skill giúp anh"
4. "Harden skill Y để giảm lỗi ở case ..."

Mục tiêu là test cả:
- trigger
- routing
- guard trước mutation
- chất lượng output

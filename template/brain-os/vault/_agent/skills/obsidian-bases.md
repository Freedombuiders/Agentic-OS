---
name: obsidian-bases
trigger: "tạo base / .base file / obsidian bases / database view / table view / card view / group by / filter formula / bases / cơ sở dữ liệu note"
requires: ""
mutates: true
default_read_limit: "_agent/skills/obsidian-bases.md"
desc: "Tạo và chỉnh sửa file Obsidian Bases (.base) với views, filters, formulas, summaries — database-like view của notes"
llm_managed: true
slash: base
slash_expand: "tạo base {mô tả view}"
---

# Obsidian Bases Skill

## Workflow

1. **Tạo file**: Tạo file `.base` với YAML hợp lệ
2. **Định scope**: Thêm `filters` để chọn notes (theo tag, folder, property, date)
3. **Thêm formulas** (tuỳ chọn): Định nghĩa computed properties trong `formulas`
4. **Configure views**: Thêm views (`table`, `cards`, `list`, `map`) với `order`
5. **Validate**: YAML hợp lệ, không lỗi syntax. Mọi `formula.X` trong `order` phải có định nghĩa trong `formulas`
6. **Test trong Obsidian**: Mở file `.base` để xác nhận render đúng

---

## Schema

```yaml
# Global filters — áp dụng cho MỌI view
filters:
  and: []
  or: []
  not: []

# Computed properties
formulas:
  formula_name: 'expression'

# Display names cho properties
properties:
  property_name:
    displayName: "Display Name"
  formula.formula_name:
    displayName: "Formula Display Name"

# Custom summary formulas
summaries:
  custom_summary_name: 'values.mean().round(3)'

# Views
views:
  - type: table | cards | list | map
    name: "View Name"
    limit: 10
    groupBy:
      property: property_name
      direction: ASC | DESC
    filters:
      and: []
    order:
      - file.name
      - property_name
      - formula.formula_name
    summaries:
      property_name: Average
```

---

## Filter Syntax

```yaml
# Single filter
filters: 'status == "done"'

# AND
filters:
  and:
    - 'status == "done"'
    - 'priority > 3'

# OR
filters:
  or:
    - 'file.hasTag("book")'
    - 'file.hasTag("article")'

# NOT
filters:
  not:
    - 'file.hasTag("archived")'

# Nested
filters:
  or:
    - file.hasTag("tag")
    - and:
        - file.hasTag("book")
        - file.hasLink("Textbook")
```

### Filter Operators

| Operator | Mô tả |
|----------|-------|
| `==` | bằng |
| `!=` | khác |
| `>` `<` `>=` `<=` | so sánh số |
| `&&` `\|\|` `!` | logic |

---

## Properties

### 3 loại properties

1. **Note properties** — từ frontmatter: `status`, `author`, `due`
2. **File properties** — metadata file: `file.name`, `file.mtime`, `file.size`
3. **Formula properties** — computed: `formula.my_formula`

### File Properties

| Property | Type | Mô tả |
|----------|------|-------|
| `file.name` | String | Tên file |
| `file.basename` | String | Tên file không có extension |
| `file.path` | String | Đường dẫn đầy đủ |
| `file.folder` | String | Folder cha |
| `file.ext` | String | Extension |
| `file.size` | Number | Kích thước bytes |
| `file.ctime` | Date | Ngày tạo |
| `file.mtime` | Date | Ngày sửa |
| `file.tags` | List | Tất cả tags |
| `file.links` | List | Internal links |
| `file.backlinks` | List | Files link đến note này |

---

## Formula Syntax

```yaml
formulas:
  # Arithmetic
  total: "price * quantity"

  # Conditional
  status_icon: 'if(done, "✅", "⏳")'

  # String
  formatted_price: 'if(price, price.toFixed(2) + " đồng")'

  # Date
  created: 'file.ctime.format("YYYY-MM-DD")'

  # Duration — PHẢI access .days (không round trực tiếp)
  days_old: '(now() - file.ctime).days'

  # Null-safe
  days_until_due: 'if(due_date, (date(due_date) - today()).days, "")'
```

### Key Functions

| Function | Mô tả |
|----------|-------|
| `date(string)` | Parse string → date |
| `now()` | Ngày giờ hiện tại |
| `today()` | Ngày hiện tại (time = 00:00) |
| `if(cond, true, false?)` | Conditional |
| `duration(string)` | Parse duration |

### Duration — Lưu ý quan trọng

```yaml
# ĐÚNG
"(date(due_date) - today()).days"         # Returns number
"(now() - file.ctime).days.round(0)"     # Round sau khi lấy .days

# SAI
"(now() - file.ctime).round(0)"          # Duration không round trực tiếp được
```

---

## View Types

### Table View
```yaml
views:
  - type: table
    name: "Tasks"
    order:
      - file.name
      - status
      - due_date
    summaries:
      price: Sum
```

### Cards View
```yaml
views:
  - type: cards
    name: "Gallery"
    order:
      - file.name
      - cover_image
      - description
```

### List View
```yaml
views:
  - type: list
    name: "Simple List"
    order:
      - file.name
      - status
```

---

## Default Summaries

| Name | Input | Mô tả |
|------|-------|-------|
| `Average` | Number | Trung bình |
| `Sum` | Number | Tổng |
| `Min` / `Max` | Number | Nhỏ nhất / Lớn nhất |
| `Median` | Number | Trung vị |
| `Earliest` / `Latest` | Date | Sớm nhất / Muộn nhất |
| `Checked` / `Unchecked` | Boolean | Đếm true/false |
| `Empty` / `Filled` | Any | Đếm rỗng/có giá trị |
| `Unique` | Any | Đếm unique |

---

## Complete Examples

### Task Tracker
```yaml
filters:
  and:
    - file.hasTag("task")

formulas:
  days_until_due: 'if(due, (date(due) - today()).days, "")'
  priority_label: 'if(priority == 1, "🔴 High", if(priority == 2, "🟡 Medium", "🟢 Low"))'

properties:
  formula.days_until_due:
    displayName: "Days Until Due"
  formula.priority_label:
    displayName: Priority

views:
  - type: table
    name: "Active Tasks"
    filters:
      and:
        - 'status != "done"'
    order:
      - file.name
      - status
      - formula.priority_label
      - due
      - formula.days_until_due
    groupBy:
      property: status
      direction: ASC
```

### Reading List
```yaml
filters:
  or:
    - file.hasTag("book")
    - file.hasTag("article")

formulas:
  status_icon: 'if(status == "reading", "📖", if(status == "done", "✅", "📚"))'

views:
  - type: cards
    name: "Library"
    order:
      - cover
      - file.name
      - author
      - formula.status_icon
```

### Daily Notes Index
```yaml
filters:
  and:
    - file.inFolder("9. TRACK/Daily")

formulas:
  word_estimate: '(file.size / 5).round(0)'
  day_of_week: 'date(file.basename).format("dddd")'

views:
  - type: table
    name: "Recent"
    limit: 30
    order:
      - file.name
      - formula.day_of_week
      - formula.word_estimate
      - file.mtime
```

---

## Embedding

```markdown
![[MyBase.base]]
![[MyBase.base#View Name]]
```

---

## YAML Quoting Rules

- Single quotes cho formulas chứa double quotes: `'if(done, "Yes", "No")'`
- Double quotes cho strings thông thường: `"My View Name"`
- Strings chứa `:`, `{`, `}`, `[`, `]`, `#` → phải quote

## Troubleshooting

```yaml
# WRONG — colon in unquoted string
displayName: Status: Active

# CORRECT
displayName: "Status: Active"

# WRONG — double quotes inside double quotes
label: "if(done, "Yes", "No")"

# CORRECT
label: 'if(done, "Yes", "No")'
```

---
type: domain
cluster:
score_current:
score_target:
priority: false   # true nếu là 1 trong 3 yếu tố ưu tiên của quý
---

# {{title}}

## Hiện tại
<!-- Mình đang ở đâu với yếu tố này? Viết bằng sự thật và con số nếu có. -->

## Future Self
<!-- Con người tương lai của mình ở yếu tố này trông thế nào? -->

## Khoảng cách
<!-- Thiếu gì giữa hiện tại và Future Self? -->

## Phân luồng
- **Cần làm đều** (→ thói quen, Life Engine):
- **Cần lời giải mới** (→ Sổ vấn đề, Solution Engine):

## Mọi thứ liên quan tới yếu tố này
```base
filters:
  and:
    - file.hasLink(this.file)
views:
  - type: table
    name: Liên quan
    order:
      - file.name
      - type
      - status
```

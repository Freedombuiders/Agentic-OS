# Khung prompt

Điền mọi `[…]`. Giữ nguyên các khối viết hoa — chúng là những luật đã được kiểm chứng qua nhiều vòng thử.

```text
Use the imagegen skill (built-in image_gen tool, NOT the CLI fallback) to generate ONE infographic image.
TITLE FIRST: reserve the top 14–17% of the canvas for the complete, large, verbatim title "[tên giai đoạn / tiêu đề]". Never omit, crop, abbreviate or put the hero over this band. Keep the logo and series badge small inside this band.
[Tạo mới:] There is NO layout reference image — design it from the specification below.
[Chuyển ảnh:] Image 1 = SOURCE CONTENT REFERENCE ([tên], [W]x[H]): extract its framework and preserve its aspect ratio; replace its brand, colors and people as specified. If a note says something different, keep Image 1's content for this comparison.

## Attached images — roles
For a new image: Image 1 = Rocket AI LOGO; Image 2 = R MARK; Image 3 = Rocket AI Brand Guideline.
For converting a source image: Image 1 = SOURCE; Image 2 = Rocket AI LOGO; Image 3 = R MARK; Image 4 = Rocket AI Brand Guideline.
Write the actual roles in the final prompt and pass images in exactly that order; never assume a named local file is attached without passing it.

## PURPOSE — COMPLETENESS FIRST
Show the WHOLE framework: [liệt kê các khối nội dung]. Every chain/workflow is DRAWN as a diagram (boxes + arrows, trees, loops, chips), never written as a sentence. Readability through hierarchy, not by cutting content.

## Format
[Use the source image's aspect ratio when comparing; otherwise square 1:1 by default. Request high-resolution readable text.] Below the reserved title band, put hero and character at the CENTER; content cards wrap around both sides and below. Premium Vietnamese educational poster, dense but orderly.

## OPAQUE OUTPUT
The final image must be fully opaque — no transparent or semi-transparent areas anywhere.

## CONTRAST FIRST (UI/UX standard — mandatory)
- All information cards use NEAR-OPAQUE dark backgrounds (#0B0D14–#111318, ≥90% opacity) with thin purple #A78BFA borders.
- NO haze, fog, glow or bright scenery behind any text. Vivid scene color lives ONLY in the hero area and at the image edges.
- Body text white / #E6E6E8, titles bold white; small labels ≥4.5:1 contrast. Nothing faded. Warnings in red #F87171.

## Scene & layout
- Hero ([x]% of canvas): [bối cảnh + ẩn dụ mang cấu trúc framework + Kiến trúc sư đang làm gì].
- [Dải %: TITLE BAND 0–16%: small logo top-left, complete large headline center, small badge top-right · HERO starts below 16% · CARDS … · CLOSING … · FOOTER last 4%].
- Palette: [dán 1 khối phối màu từ visual-library.md].
[Dán khối logo góc trên từ signature-kit.md]

## Authentic logos/icons
For every company or product mark shown, use that brand's own supplied reference asset exactly: correct geometry, wordmark, color and aspect ratio. Do not invent a mark from memory or blend the source author's logo into Rocket AI. If no verified asset is attached, use the product/company name as plain text instead of a fake logo. List each attached logo file and its role explicitly.

[Dán khối TONY HOANG SIGNATURE KIT từ signature-kit.md]

## TEXT RULES
Render ONLY the text below; props, walls, books and screens are unlettered abstract surfaces with no other readable words. Each STEP NUMBER badge appears exactly once and step numbers are digits (numbers that are part of the content, like "2–6 ý" or "3 sai lầm", are fine). Sub-lists inside a card (insights, wrong-way steps, checklist items) use bullets or icons — not big numbered badges — so they never collide with the main step numbers. Correct Vietnamese diacritics; English terms in CAPS with Vietnamese in parentheses exactly as written.

## Exact text and diagrams
Series badge: "TONY HOANG · SYSTEMS #[N]"
Headline line 1: "[…]"
Headline line 2: "[…]"
Subtitle: "[…]"
CARD "[tiêu đề]" — [kiểu sơ đồ theo bảng Nội dung → hình vẽ]: "[mục 1]" → "[mục 2]" → …
[… mọi card, mọi mục trong bảng kiểm kê …]
Closing line: "[câu chốt]"

## Avoid
Unrequested brands' logos or slogans, redrawn/misspelled Rocket AI wordmark or tinted logo, invented decorative text, haze behind text, big footer bar, a man just standing and gazing, watermarks. Show a requested company/product logo only when its verified asset is attached.

## After generating
Copy the image to: [thư mục ra]/[tên file].png
Do not modify any other file. Print the saved path.
```

## Prompt sửa (edit) — cho lỗi cục bộ

```text
Use the imagegen skill (built-in image_gen tool) in EDIT mode.
Image 1 is the EDIT TARGET. Keep EVERYTHING identical and change ONLY:
1. [vị trí] must read exactly "[chữ đúng]".
2. [mũi tên / chi tiết cần sửa].
Do not add any new text. Copy the result to: [đường dẫn]-sửa.png
```

## Ví dụ đã đạt (vòng 1, 2026-09-23)
Framework "Dependency Map" → bản A: bối cảnh bệ phóng lúc bình minh; **tên lửa 4 tầng = thứ tự xây FOUNDATION → EXECUTION → SYSTEMS → IMPACT**, đèn hiệu R ở mũi; Kiến trúc sư đứng trên giàn, vẽ bản thiết kế tên lửa; hai cột card VÍ DỤ 1 (7 hộp) và VÍ DỤ 2 (5 hộp) vẽ flowchart dọc; thanh cảnh báo đỏ; bảng TƯ DUY SAI / ĐÚNG; NGUYÊN LÝ "DEPENDENCY > URGENCY"; 4 chip lợi ích; câu chốt; footer 1 dòng. Điểm: đầy đủ 10 · workflow 10 · tương phản 9 · đẹp 10 · dấu ấn 10.

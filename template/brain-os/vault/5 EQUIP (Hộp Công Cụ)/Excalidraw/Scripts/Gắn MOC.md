/*
Gắn bản vẽ đang mở vào một hoặc nhiều MOC chủ đề trong "3 CORE (Chuyển Hoá)/01 Maps (Bản Đồ)".
- Bấm từng chủ đề để bật ☑️ / tắt ⬜, chọn "✅ Xong" để lưu.
- "➕ Tạo MOC chủ đề mới": tạo MOC mới (có sẵn bảng tự động), MOC tổng tự thấy nó.
Viết cho Brain OS, 03/12/2026.
*/
const MAPS = "3 CORE (Chuyển Hoá)/01 Maps (Bản Đồ)";
const FW = "3 CORE (Chuyển Hoá)/03 Frameworks (Khung Tư Duy)";
const KC = "3 CORE (Chuyển Hoá)/02 Knowledge Core (Tri Thức Lõi)";
const file = ea.targetView?.file;
if (!file) { new Notice("Mở một bản vẽ Excalidraw trước đã."); return; }

const listMocs = () => app.vault.getMarkdownFiles()
  .filter(f => f.path.startsWith(MAPS + "/") && f.basename.startsWith("MOC - ") && !f.basename.includes("Bản Đồ Tổng"))
  .map(f => f.basename).sort((a, b) => a.localeCompare(b, "vi"));

const fm0 = app.metadataCache.getFileCache(file)?.frontmatter?.moc;
const cur = new Set([].concat(fm0 || []).map(s => String(s).replace(/^\[\[|\]\]$/g, "").split("|")[0]));

const newMoc = (name) => `---
type: moc
status: proposed
created: ${window.moment().format("YYYY-MM-DD")}
tags: [moc]
up: "[[MOC - Frameworks (Bản Đồ Tổng)]]"
---

# ${name}

↑ [[MOC - Frameworks (Bản Đồ Tổng)]]

Câu hỏi của chủ đề: **...**

## Nên đọc theo thứ tự
1. 

## 📋 Tự động: mọi framework gắn MOC này
\`\`\`base
filters:
  and:
    - or:
        - file.inFolder("${FW}")
        - file.inFolder("${KC}")
    - 'moc.toString().contains("${name}")'
formulas:
  loai: 'if(file.inFolder("${FW}"), "🎨 Bản vẽ", "📝 Note giải thích")'
views:
  - type: table
    name: Framework trong chủ đề
    groupBy:
      property: formula.loai
      direction: ASC
    order:
      - file.name
      - moc
      - file.mtime
\`\`\`

## Chủ đề liên quan
- 
`;

while (true) {
  const mocs = listMocs();
  const items = [...mocs, "__new", "__done"];
  const display = [
    ...mocs.map(n => (cur.has(n) ? "☑️ " : "⬜ ") + n.replace(/^MOC - /, "")),
    "➕ Tạo MOC chủ đề mới",
    `✅ Xong (${cur.size} chủ đề)`,
  ];
  const pick = await utils.suggester(display, items, "Bấm chủ đề để bật/tắt · chọn ✅ Xong để lưu");
  if (!pick) { new Notice("Đã huỷ, chưa lưu gì."); return; }
  if (pick === "__done") break;
  if (pick === "__new") {
    const raw = await utils.inputPrompt("Tên chủ đề mới (không cần gõ 'MOC - ')");
    if (!raw || !raw.trim()) continue;
    const name = "MOC - " + raw.trim().replace(/^MOC\s*-\s*/i, "");
    const path = `${MAPS}/${name}.md`;
    if (!app.vault.getAbstractFileByPath(path)) await app.vault.create(path, newMoc(name));
    cur.add(name);
    continue;
  }
  cur.has(pick) ? cur.delete(pick) : cur.add(pick);
}

await app.fileManager.processFrontMatter(file, fm => {
  fm.moc = [...cur].map(n => `[[${n}]]`);
  if (!fm.type) fm.type = "framework";
});
new Notice(cur.size ? `Đã gắn vào: ${[...cur].map(n => n.replace(/^MOC - /, "")).join(", ")}` : "Đã bỏ hết MOC, bản vẽ sẽ nằm ở ⚠️ Chưa phân loại.");

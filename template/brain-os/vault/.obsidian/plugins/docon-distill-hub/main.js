"use strict";
// Distill Hub v0.1.0 — Distillation System (Tầng tinh luyện) · SYS-003.3 · Brain OS
// Spec: 0 COMPASS (La Bàn)/05 Systems (Hệ Thống)/Learning Engine/Distillation System/02 Distillation System — System Spec.md
const { Plugin, PluginSettingTab, Setting, ItemView, Modal, Notice, normalizePath, debounce, setIcon } = require("obsidian");

const BOARD_VIEW = "docon-distill-board";
const STUDIO_VIEW = "docon-distill-studio";
const DISTILL_ROOT = "2 REFINE (Tinh Lọc)/02 Distillation (Tinh Luyện)";
const SOURCES_FOLDER = "2 REFINE (Tinh Lọc)/01 Sources (Nguồn)";
const EVIDENCE_FOLDER = "2 REFINE (Tinh Lọc)/03 Evidence (Bằng Chứng)";
const FRAMEWORKS_FOLDER = "3 CORE (Chuyển Hoá)/03 Frameworks (Khung Tư Duy)";
const PROJECTS_FOLDER = "4 LAUNCH (Kiến Tạo)/1 Projects (Dự Án)/Personal";
const CONTENT_FOLDER = "4 LAUNCH (Kiến Tạo)/3 Resources (Tài Nguyên)/Content Drafts (Nháp nội dung)";
const REVIEWS_FOLDER = "10 Distillation Reviews (Rà soát)";

// ---------- 9 loại note (ảnh 4, 15) ----------
const NOTE_TYPES = [
  { key: "summary", folder: "01 Source Summaries (Tóm tắt nguồn)", label: "Source Summary", vi: "Tóm tắt nguồn", q: "Tác giả nói gì?", ic: "book-open", deep: true },
  { key: "learning", folder: "02 Learning Notes (Bài học)", label: "Learning Note", vi: "Bài học", q: "Tôi học được gì?", ic: "graduation-cap" },
  { key: "insight", folder: "03 Insights (Hiểu biết)", label: "Insight", vi: "Hiểu biết sâu sắc", q: "Tôi vừa nhìn thấy điều gì?", ic: "lightbulb", deep: true },
  { key: "question", folder: "04 Questions (Câu hỏi)", label: "Question", vi: "Câu hỏi", q: "Tôi còn chưa hiểu gì?", ic: "help-circle" },
  { key: "reflection", folder: "05 Reflections (Suy ngẫm)", label: "Reflection", vi: "Suy ngẫm", q: "Điều này phản chiếu gì về tôi?", ic: "user" },
  { key: "comparison", folder: "06 Comparisons (So sánh)", label: "Comparison", vi: "So sánh", q: "Các cách nhìn khác nhau thế nào?", ic: "scale" },
  { key: "synthesis", folder: "07 Synthesis Notes (Tổng hợp)", label: "Synthesis", vi: "Tổng hợp", q: "Tôi có thể kết hợp chúng thành gì mới?", ic: "layers" },
  { key: "contradiction", folder: "08 Contradictions (Mâu thuẫn)", label: "Contradiction", vi: "Mâu thuẫn", q: "Điều gì đang mâu thuẫn?", ic: "alert-triangle" },
  { key: "unresolved", folder: "09 Unresolved Ideas (Ý tưởng chưa rõ)", label: "Unresolved Idea", vi: "Ý tưởng chưa rõ", q: "Có một thứ mới đang hình thành?", ic: "cloud" },
];
const STATUSES = [
  { key: "candidate", label: "Candidate", vi: "Ứng viên", ic: "inbox" },
  { key: "distilled", label: "Distilled", vi: "Đã viết bằng chữ mình", ic: "pen-line" },
  { key: "reviewed", label: "Reviewed", vi: "Đã chốt", ic: "check-circle" },
  { key: "developing", label: "Developing", vi: "Đang phát triển", ic: "trending-up" },
  { key: "promoted", label: "Promoted", vi: "Đã nâng tầng", ic: "star" },
  { key: "archived", label: "Archived", vi: "Lưu trữ", ic: "archive" },
];
const ORIGINS = [
  { key: "daily", label: "Daily Note", vi: "Nhật ký ngày" },
  { key: "weekly", label: "Weekly Review", vi: "Tổng kết tuần" },
  { key: "business", label: "Business Result", vi: "Kết quả kinh doanh" },
  { key: "coaching", label: "Coaching", vi: "Buổi huấn luyện / khách hàng" },
  { key: "observation", label: "Observation", vi: "Quan sát chính mình" },
];

// ---------- 10 ô người viết (video Lương Trainer) ----------
const BOXES = [
  { n: 1, key: "statement", title: "Phát biểu một câu (Statement)", hint: "Một câu khẳng định, không phải một chủ đề. Đọc lên phải cãi lại được.",
    good: "Thiếu một năng lực trong ba thì đòn bẩy bằng 0, không phải một phần ba.", bad: "Ba năng lực quan trọng thời đại AI.",
    test: "Có ai có thể CÃI LẠI câu này không? Không cãi được thì nó là chủ đề, chưa phải phát biểu.", ai: ["soi", "hoi", "goiy"] },
  { n: 2, key: "ownwords", title: "Cách hiểu bằng ngôn ngữ riêng (In my words)", hint: "Viết như đang giải thích cho một người bạn qua điện thoại. Không dùng lại chữ của nguồn.",
    good: "Ba cái này nhân với nhau chứ không cộng. Giỏi nghề 10 điểm mà không dựng được hệ thống thì nhân với 0 vẫn ra 0.", bad: "Domain Expertise × Software × AI-Native = Leverage.",
    test: "Che nguồn đi, nói lại bằng miệng cho người chưa đọc nguồn. Họ hiểu ngay là đạt.", ai: ["soi", "hoi"] },
  { n: 3, key: "why", title: "Vì sao điều này quan trọng với tôi (Why it matters)", hint: "Nối vào mục tiêu, nỗi đau hoặc quyết định đang treo của chính anh.",
    good: "Tôi đang bán giờ dạy; nếu không dựng hệ thống thì 2031 vẫn đổi thời gian lấy tiền.", bad: "Rất quan trọng cho sự nghiệp.",
    test: "Có tên một quyết định hoặc một con số của đời anh trong câu không?", ai: ["soi", "hoi"] },
  { n: 4, key: "mechanism", title: "Cơ chế — vì sao nó đúng (Mechanism)", hint: "Giải thích cái gì gây ra cái gì. Không chỉ “đúng vì tác giả nói thế”.",
    good: "Khách mua kết quả; kết quả cần hệ thống thực thi; thiếu hệ thống thì tri thức không ra kết quả nên không ai trả tiền.", bad: "Vì Hormozi là chuyên gia.",
    test: "Câu có chữ “vì / nên / dẫn tới” và mỗi mắt xích đều kiểm tra được?", ai: ["soi", "hoi", "goiy"] },
  { n: 5, key: "example", title: "Ví dụ đời tôi (My example)", hint: "Một chuyện đã xảy ra với anh, có thời gian và kết quả.",
    good: "2017 tôi tập trung rèn kỹ năng xây đội nhóm; thu nhập nhảy từ X lên Y trong 18 tháng.", bad: "Tôi cũng từng thấy vậy.",
    test: "Có năm, có người, có kết quả đo được không?", ai: ["soi", "hoi"] },
  { n: 6, key: "fails", title: "Điều này sai khi nào (When it fails)", hint: "Điều kiện biên: ở đâu, với ai, lúc nào phát biểu này không còn đúng.",
    good: "Sai với nghề đổi giờ lấy tiền đã bão hoà, nơi khách không trả cho kết quả mà trả cho sự có mặt.", bad: "Lúc nào cũng đúng.",
    test: "Nếu không tìm được trường hợp sai, phát biểu đang quá rộng.", ai: ["soi", "hoi", "goiy"] },
  { n: 7, key: "evidence", title: "Bằng chứng đang có (Evidence)", hint: "Ghi HAI chỗ, mỗi chỗ một dòng, có con số càng tốt. Hai chỗ không lấy tin từ nhau.",
    good: "1. Thu nhập của tôi 2024–2025: hai lần nghỉ dạy, thu nhập đều rơi trên 80%. 2. Hỏi 20 học viên K12: 17 người làm lịch nhưng nghỉ là mất thu nhập.", bad: "Nhiều người đều nói vậy.",
    test: "Chỉ ra được MẤY chỗ? Không kể tên ra được hai chỗ riêng biệt thì ô này coi như còn trống.", ai: [], noai: "Ô này AI không gợi ý — viết hộ ô này là BỊA BẰNG CHỨNG. Hàng nặng hơn để trống." },
  { n: 8, key: "counter", title: "Bằng chứng ngược (Counter-evidence)", hint: "Thứ chống lại phát biểu này. Tìm thật, không tìm cho có.",
    good: "Một coach tôi biết không có hệ thống vẫn thu 200 triệu/tháng nhờ thương hiệu cá nhân.", bad: "Không có bằng chứng ngược.",
    test: "Người ghét ý này nhất sẽ đưa ra chuyện gì?", ai: ["soi", "hoi"] },
  { n: 9, key: "action", title: "Từ giờ tôi sẽ làm khác đi điều gì (What changes)", hint: "Một hành động cụ thể, có thời hạn, làm được trong 2 tuần.",
    good: "Tuần này viết Spec cho Distillation System thay vì học thêm khoá mới.", bad: "Sẽ chú ý hơn đến hệ thống.",
    test: "Thứ Hai tới anh làm gì khác hôm nay? Không có gì thì insight này chưa đổi hành vi.", ai: ["soi", "hoi", "goiy"] },
  { n: 10, key: "name", title: "Tên gọi ngắn (Short name)", hint: "Đặt SAU khi viết xong mọi ô ở trên. Bốn chữ, danh từ. Plugin chép vào aliases.",
    good: "Đòn bẩy nhân, không cộng.", bad: "Năng lực.",
    test: "Tên phải gọi ĐÚNG điều này, không gọi được mười điều khác. Chung chung thì sáu tháng sau chính anh cũng không nhớ.", ai: ["goiy"] },
];
const BOX_AI = {
  soi: { label: "Soi ô này", ic: "search", code: "SOI", vi: "AI soi riêng ô này: chỗ mơ hồ, chỗ còn là chữ của nguồn, chỗ chưa qua phép thử" },
  hoi: { label: "Hỏi tôi 3 câu", ic: "help-circle", code: "HOI", vi: "AI hỏi 3 câu để anh tự viết sâu hơn" },
  goiy: { label: "Gợi ý 3 cách", ic: "wand-2", code: "GOIY", vi: "AI đưa 3 cách trả lời để anh chọn rồi viết lại bằng lời mình" },
};

// ---------- khối AI (Challenger) ----------
const BLOCKS = [
  { code: "CAND", sec: 0, group: "origin", title: "Tóm ứng viên", sub: "AI đọc nguồn, tóm ứng viên insight và note có thể liên quan", pre: true },
  { code: "ASK", sec: 12, group: "ask", title: "Chỗ phát biểu còn mơ hồ", sub: "AI hỏi vặn, không viết thay bạn" },
  { code: "COUNTER", sec: 12, group: "ask", title: "Phản ví dụ AI tìm được", sub: "Trường hợp làm insight này sai" },
  { code: "SCOPE", sec: 12, group: "ask", title: "Điều kiện biên còn thiếu", sub: "Đúng trong phạm vi nào" },
  { code: "DUP", sec: 13, group: "check", title: "Insight cũ có thể trùng", sub: "Chỉ báo cáo, không xử lý" },
  { code: "DIEM", sec: 13, group: "check", title: "Điểm chất lượng", sub: "Chấm 5 tiêu chí, mỗi cái 1–5 (tổng 25)" },
  { code: "READY", sec: 13, group: "check", title: "Đủ điều kiện lên tầng 40 chưa", sub: "AI chỉ nhận định, không quyết" },
  { code: "HUONG", sec: 14, group: "suggest", title: "Gợi ý quyết định", sub: "AI nghĩ nên chốt hướng nào — bạn vẫn là người chốt" },
  { code: "NHANH", sec: 14, group: "suggest", title: "Gợi ý hướng đi tiếp", sub: "AI nghĩ nên mở nhánh nào trong bảy nhánh" },
];
const GROUPS = { ask: "AI hỏi khó", check: "Đối chiếu", suggest: "Gợi ý của AI — bạn vẫn là người chốt" };

const DECISIONS = [
  { key: "keep-30", label: "Giữ ở tầng 30", vi: "đã đủ dùng để dạy và viết", needsEvidence: true, status: "reviewed" },
  { key: "need-evidence", label: "Cần thêm Evidence trước khi đi tiếp", vi: "insight hay nhưng chưa có bằng chứng", status: "developing" },
  { key: "propose-40", label: "Đề xuất lên 40 KNOWLEDGE CORE", vi: "đúng ở nhiều bối cảnh, có bằng chứng, dùng lại được", needsEvidence: true, status: "reviewed", promotion: "promote-to-principle" },
  { key: "reject", label: "Từ chối", vi: "nghĩ lại thấy không đúng", status: "archived" },
];
const DIRECTIONS = [
  { key: "research", label: "Research", vi: "cần nghiên cứu thêm", stub: false, ic: "search" },
  { key: "evidence", label: "Evidence", vi: "cần đi tìm bằng chứng → 45 EVIDENCE", stub: true, ic: "bar-chart-3" },
  { key: "framework", label: "Framework", vi: "đáng dựng thành khung → 50 FRAMEWORKS (proposed)", stub: true, ic: "box" },
  { key: "self", label: "Self Update", vi: "đề xuất cập nhật 35 SELF KNOWLEDGE (chỉ ghi đề xuất)", stub: false, ic: "user" },
  { key: "organization", label: "Organization Update", vi: "đề xuất sửa 36 ORGANIZATIONS (chỉ ghi đề xuất)", stub: false, ic: "building-2" },
  { key: "project", label: "Project", vi: "mở thành việc phải làm → 70 PROJECTS", stub: true, ic: "target" },
  { key: "content", label: "Content", vi: "viết thành bài → 90 CONTENT", stub: true, ic: "megaphone" },
];

// ---------- khung mục ----------
const INSIGHT_SECTIONS = [
  { n: 0, title: "Nguồn hình thành (Origin)", layer: "Plugin + AI", hint: "Bóc tách từ đâu, AI tóm ứng viên này là gì. AI được ghi vào đây." },
  ...BOXES.map(b => ({ n: b.n, title: b.title, layer: "Của anh · AI không chạm", hint: b.hint })),
  { n: 11, title: "AI soi từng ô (AI box feedback)", layer: "AI", hint: "Kết quả Soi ô / Hỏi 3 câu / Gợi ý 3 cách. Đánh dấu *(AI)*." },
  { n: 12, title: "AI hỏi khó (AI challenges)", layer: "AI", hint: "ASK · COUNTER · SCOPE. AI hỏi vặn, không viết thay." },
  { n: 13, title: "Đối chiếu (AI cross-check)", layer: "AI", hint: "DUP · DIEM · READY. AI chỉ báo cáo và nhận định." },
  { n: 14, title: "Gợi ý của AI (AI suggestions)", layer: "AI", hint: "HUONG · NHANH. Bạn vẫn là người chốt." },
  { n: 15, title: "Kết luận của tôi (My verdict)", layer: "Của anh · AI không chạm", hint: "Mức tin cậy, quyết định, lý do. Plugin ghi theo lựa chọn của anh." },
  { n: 16, title: "Hành động sinh ra (Actions)", layer: "Plugin", hint: "Stub đã tạo, đề xuất đã ghi. AI không chạm." },
  { n: 17, title: "Liên kết (Related)", layer: "Của anh", hint: "Note, nguyên lý, framework liên quan." },
];
const SUMMARY_SECTIONS = [
  { n: 0, title: "Nguồn hình thành (Origin)", layer: "Plugin + AI", hint: "Tóm tắt từ nguồn nào." },
  { n: 1, title: "Tóm tắt nguồn (Source Summary)", layer: "AI", hint: "Nguồn NÓI GÌ — chưa phải điều bạn hiểu ra. 5–10 gạch đầu dòng, trung lập." },
  { n: 2, title: "Ý chính theo tôi (My key points)", layer: "Của anh · AI không chạm", hint: "3 ý anh giữ lại, bằng lời anh." },
  { n: 3, title: "Dùng lại khi nào (When to reuse)", layer: "Của anh · AI không chạm", hint: "Tình huống nào anh sẽ mở lại bản tóm tắt này." },
  { n: 4, title: "Liên kết (Related)", layer: "Của anh", hint: "Insight, Evidence, Framework sinh ra từ nguồn này." },
];
const GENERIC_SECTIONS = [
  { n: 0, title: "Nguồn hình thành (Origin)", layer: "Plugin + AI", hint: "Từ đâu mà có note này." },
  { n: 1, title: "Nội dung (Content)", layer: "Của anh · AI không chạm", hint: "Viết bằng lời anh theo câu hỏi của loại note này." },
  { n: 2, title: "AI đối chiếu (AI cross-check)", layer: "AI", hint: "Note liên quan, mâu thuẫn, gợi ý. Đánh dấu *(AI)*." },
  { n: 3, title: "Liên kết (Related)", layer: "Của anh", hint: "" },
];
const FRAMES = {
  insight: { sections: INSIGHT_SECTIONS, protectedSecs: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 16, 17], aiSecs: [0, 11, 12, 13, 14] },
  summary: { sections: SUMMARY_SECTIONS, protectedSecs: [2, 3, 4], aiSecs: [0, 1] },
  generic: { sections: GENERIC_SECTIONS, protectedSecs: [1, 3], aiSecs: [0, 2] },
};
function frameOf(noteType) { return FRAMES[noteType === "insight" || noteType === "summary" ? noteType : "generic"]; }

const SETTINGS_DEFAULT = { theme: "mid", fx: true, wide: false, aiSketch: true, claudePath: "claude", claudeConfirmed: false, claudeTimeout: 300 };
const THEME_LABELS = { mid: "Indigo × Silver (trung tính) — mặc định", dark: "Deep Indigo (nền tối)", light: "Soft Pearl (nền sáng)", auto: "Tự động theo Obsidian" };
const AI_FM = ["ai_run_at", "ai_blocks", "ai_quality", "ai_ready", "ai_decision", "ai_directions", "summary_done", "updated"];

// ---------- helpers ----------
function ico(parent, name, cls) { const el = parent.createSpan({ cls: "dd-ic" + (cls ? " " + cls : "") }); setIcon(el, name); return el; }
function pad(n) { return String(n).padStart(2, "0"); }
function today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function nowStamp() { const d = new Date(); return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function safeName(text) {
  const clean = String(text || "").replace(/[\\/:*?"<>|#^[\]\n\r]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > 80 ? clean.slice(0, 80).trim() : clean;
}
function yq(v) { return JSON.stringify(String(v == null ? "" : v)); }
function yarr(arr) { return "[" + (arr || []).map(yq).join(", ") + "]"; }
function typeOf(key) { return NOTE_TYPES.find(t => t.key === key) || null; }
function statusOf(key) { return STATUSES.find(s => s.key === key) || null; }
function decisionOf(key) { return DECISIONS.find(d => d.key === key) || null; }
function parseDate(value) {
  if (!value) return null;
  const m = String(value).match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] || 0), Number(m[5] || 0)) : null;
}
function daysSince(value, fallbackMs) {
  const d = parseDate(value) || (fallbackMs ? new Date(fallbackMs) : null);
  if (!d) return 0;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
}
function linksOf(fm) {
  const out = [];
  const push = v => { if (!v) return; const m = String(v).match(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/); out.push(m ? m[1].trim() : String(v).trim()); };
  if (Array.isArray(fm && fm.source_notes)) fm.source_notes.forEach(push);
  else if (fm && fm.source_notes) push(fm.source_notes);
  if (fm && fm.source) push(fm.source);
  return [...new Set(out.filter(Boolean))];
}
function asList(v) { return Array.isArray(v) ? v.map(String) : (v ? [String(v)] : []); }

// section helpers: "## N. Title"
function findSection(content, n) {
  const re = new RegExp(`^##\\s+${n}\\.\\s[^\\n]*\\n?`, "m");
  const m = re.exec(content);
  if (!m) return null;
  const bodyStart = m.index + m[0].length;
  const next = /^##\s+/m.exec(content.slice(bodyStart));
  const end = next ? bodyStart + next.index : content.length;
  return { start: m.index, bodyStart, end };
}
function rawSection(content, n) { const s = findSection(content, n); return s ? content.slice(s.bodyStart, s.end) : null; }
function getSection(content, n) {
  const raw = rawSection(content, n);
  return raw == null ? "" : raw.replace(/<!--[\s\S]*?-->/g, "").trim();
}
function sectionBlock(sec) { return `## ${sec.n}. ${sec.title}\n<!-- ${sec.layer}${sec.hint ? " · " + sec.hint : ""} -->\n`; }
function setRawSection(content, n, raw, sections) {
  const s = findSection(content, n);
  if (!s) {
    const sec = (sections || INSIGHT_SECTIONS).find(x => x.n === n) || { n, title: `Mục ${n}`, layer: "", hint: "" };
    return content.replace(/\s*$/, "\n\n") + sectionBlock(sec) + (raw || "") + "\n";
  }
  return content.slice(0, s.bodyStart) + raw + content.slice(s.end);
}
function setSectionText(content, n, text, sections) {
  const raw = rawSection(content, n) || "";
  const cm = raw.match(/^\s*<!--[\s\S]*?-->\s*\n?/);
  const comment = cm ? cm[0].replace(/\s*$/, "\n") : "";
  return setRawSection(content, n, comment + String(text || "").replace(/\s*$/, "") + "\n\n", sections);
}
function appendToSection(content, n, line, sections) {
  const s = findSection(content, n);
  if (!s) {
    const sec = (sections || INSIGHT_SECTIONS).find(x => x.n === n) || { n, title: `Mục ${n}`, layer: "", hint: "" };
    return content.replace(/\s*$/, "\n\n") + sectionBlock(sec) + line + "\n";
  }
  const body = content.slice(s.bodyStart, s.end).replace(/\s*$/, "");
  return content.slice(0, s.bodyStart) + body + (body ? "\n" : "") + line + "\n\n" + content.slice(s.end).replace(/^\s*/, "");
}
function restoreProtected(before, after, secs, sections) {
  const restored = [];
  let out = after;
  for (const n of secs) {
    const a = rawSection(before, n);
    if (a === null) continue;
    const b = rawSection(out, n);
    if (b === null || b.trim() !== a.trim()) { out = setRawSection(out, n, a, sections); restored.push(n); }
  }
  return { content: out, restored };
}
function aiWrote(before, after, aiSecs) {
  return aiSecs.some(n => (rawSection(before, n) || "").replace(/<!--[\s\S]*?-->/g, "").trim() !== (rawSection(after, n) || "").replace(/<!--[\s\S]*?-->/g, "").trim());
}
function boxesDone(content) { let k = 0; for (const b of BOXES) if (getSection(content, b.n)) k++; return k; }
function boxText(content, n) { return getSection(content, n); }

// khối AI trong note: "### 10X_INS_CODE · Tên *(AI, time)*" hoặc "### 10X_BOX_3_SOI · ..."
function parseBlocks(content) {
  const out = { ins: {}, box: {} };
  const re = /^###\s+10X_(INS|BOX)_([A-Z0-9_]+)[^\n]*\n/gm;
  const hits = [];
  let m;
  while ((m = re.exec(content))) hits.push({ kind: m[1], code: m[2], start: m.index, bodyStart: m.index + m[0].length, head: m[0] });
  hits.forEach((h, i) => {
    const next = content.slice(h.bodyStart).search(/^##{1,3}\s+/m);
    const end = next >= 0 ? h.bodyStart + next : content.length;
    const body = content.slice(h.bodyStart, end).trim();
    const at = (h.head.match(/\(AI,\s*([^)]+)\)/) || [])[1] || "";
    const rec = { body, at };
    if (h.kind === "INS") out.ins[h.code] = rec; // lần sau đè lần trước
    else { const bm = h.code.match(/^(\d+)_(SOI|HOI|GOIY)$/); if (bm) { out.box[bm[1]] = out.box[bm[1]] || {}; out.box[bm[1]][bm[2]] = rec; } }
  });
  return out;
}
function parseAiFields(blocks) {
  const f = {};
  const diem = blocks.ins.DIEM && blocks.ins.DIEM.body;
  if (diem) { const m = diem.match(/T(?:ổ|o)ng\s*(?:đ|d)i(?:ể|e)m\s*[:：]\s*(\d{1,2})\s*\/\s*25/i); if (m) f.ai_quality = Number(m[1]); }
  const ready = blocks.ins.READY && blocks.ins.READY.body;
  if (ready) { const m = ready.match(/K(?:ế|e)t\s*lu(?:ậ|a)n\s*[:：]\s*(đủ|du|gần đủ|gan du|chưa đủ|chua du)/i); if (m) { const v = m[1].toLowerCase(); f.ai_ready = v.startsWith("g") ? "gan-du" : v.startsWith("c") ? "chua-du" : "du"; } }
  const huong = blocks.ins.HUONG && blocks.ins.HUONG.body;
  if (huong) { const m = huong.match(/AI\s*(?:đ|d)(?:ề|e)\s*xu(?:ấ|a)t\s*[:：]\s*(keep-30|need-evidence|propose-40|reject)/i); if (m) f.ai_decision = m[1].toLowerCase(); }
  const nhanh = blocks.ins.NHANH && blocks.ins.NHANH.body;
  if (nhanh) { const m = nhanh.match(/nh(?:á|a)nh\s*[:：]\s*([a-z ,]+)/i); if (m) f.ai_directions = m[1].split(/[ ,]+/).map(s => s.trim().toLowerCase()).filter(k => DIRECTIONS.some(d => d.key === k)); }
  return f;
}
function svgOf(content) {
  const raw = rawSection(content, 0) || "";
  const m = raw.match(/```svg\s*\n([\s\S]*?)\n```/);
  return m ? m[1].trim() : null;
}
const SVG_TAGS = new Set(["svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "text", "tspan", "title"]);
const SVG_ATTRS = new Set(["viewbox", "width", "height", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "points", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "font-size", "font-family", "font-weight", "text-anchor", "transform", "opacity", "xmlns"]);
function sanitizeSvg(str) {
  try {
    const doc = new DOMParser().parseFromString(str, "image/svg+xml");
    const root = doc.documentElement;
    if (!root || root.nodeName.toLowerCase() !== "svg" || doc.querySelector("parsererror")) return null;
    const walk = el => {
      for (const child of [...el.childNodes]) {
        if (child.nodeType === 1) {
          if (!SVG_TAGS.has(child.nodeName.toLowerCase())) { child.remove(); continue; }
          for (const a of [...child.attributes]) { const nm = a.name.toLowerCase(); if (!SVG_ATTRS.has(nm) || /url\(|javascript/i.test(a.value)) child.removeAttribute(a.name); }
          walk(child);
        } else if (child.nodeType !== 3) child.remove();
      }
    };
    for (const a of [...root.attributes]) { const nm = a.name.toLowerCase(); if (!SVG_ATTRS.has(nm) || /url\(|javascript/i.test(a.value)) root.removeAttribute(a.name); }
    walk(root);
    if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", "0 0 320 160");
    root.removeAttribute("width"); root.removeAttribute("height");
    return root;
  } catch (e) { return null; }
}
function defaultSketch(leftLabel, midLabel, rightLabel) {
  return `<svg viewBox="0 0 320 160" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    `<circle cx="52" cy="46" r="11"/><path d="M52 57v34M52 70l-16 18M52 70l16 18M52 91l-12 26M52 91l12 26"/>` +
    `<rect x="84" y="70" width="40" height="22" rx="3"/><path d="M84 81h40M104 70v22"/>` +
    `<path d="M20 120h120"/><path d="M150 84h58M198 74l12 10-12 10"/>` +
    `<circle cx="266" cy="84" r="22"/><circle cx="266" cy="84" r="12"/><circle cx="266" cy="84" r="3" fill="currentColor"/><path d="M226 120h74"/>` +
    `<text x="70" y="146" font-size="12" text-anchor="middle" fill="currentColor" stroke="none">${leftLabel}</text>` +
    `<text x="179" y="68" font-size="12" text-anchor="middle" fill="currentColor" stroke="none">${midLabel}</text>` +
    `<text x="264" y="146" font-size="12" text-anchor="middle" fill="currentColor" stroke="none">${rightLabel}</text></svg>`;
}
function mountSvg(parent, str) {
  const doc = new DOMParser().parseFromString(str, "image/svg+xml");
  parent.appendChild(document.importNode(doc.documentElement, true));
}
function isoSvg() {
  const cx = 96, W = 78, H = 31, T = 11;
  const slab = (cy, base) => {
    const top = `${cx - W},${cy} ${cx},${cy - H} ${cx + W},${cy} ${cx},${cy + H}`;
    const left = `${cx - W},${cy} ${cx},${cy + H} ${cx},${cy + H + T} ${cx - W},${cy + T}`;
    const right = `${cx + W},${cy} ${cx},${cy + H} ${cx},${cy + H + T} ${cx + W},${cy + T}`;
    return `<polygon points="${left}" style="fill:color-mix(in srgb,${base} 100%,#000 10%)"/><polygon points="${right}" style="fill:color-mix(in srgb,${base} 100%,#000 38%)"/><polygon points="${top}" style="fill:color-mix(in srgb,${base} 100%,#fff 22%);stroke:color-mix(in srgb,${base} 100%,#fff 55%);stroke-width:.8"/>`;
  };
  return `<svg class="iso" viewBox="0 0 400 138" xmlns="http://www.w3.org/2000/svg"><ellipse cx="${cx}" cy="124" rx="92" ry="12" style="fill:var(--stage)"/>` +
    slab(96, "var(--l1)") + slab(66, "var(--l2)") + slab(36, "var(--l3)") +
    `<g transform="translate(${cx},6)"><polygon points="0,-9 8,0 0,9 -8,0" style="fill:var(--amber)"/><polygon points="0,-9 8,0 0,0" style="fill:#fff;opacity:.35"/><polygon points="0,9 8,0 0,0" style="fill:#000;opacity:.18"/></g>` +
    `<g class="leader"><path d="M${cx + W + 4},36 H196"/><path d="M${cx + W + 4},66 H196"/><path d="M${cx + W + 4},96 H196"/></g>` +
    `<g class="lbl"><text x="204" y="40"><tspan class="k">S3 </tspan><tspan class="v">DECIDED · ROUTED</tspan></text><text x="204" y="70"><tspan class="k">S2 </tspan><tspan class="v">WRITTEN · CHALLENGED</tspan></text><text x="204" y="100"><tspan class="k">S1 </tspan><tspan class="v">CANDIDATE</tspan></text></g></svg>`;
}

// ---------- dựng note ----------
function buildFrontmatter(d) {
  const t = typeOf(d.noteType) || typeOf("insight");
  const lines = [
    "---", "type: distillation", `note_type: ${t.key}`, "status: candidate", `title: ${yq(d.title)}`,
    `origin_type: ${d.originType || "source"}`, `origin_detail: ${yq(d.originDetail || "")}`,
    `source_notes: ${yarr((d.sourceNotes || []).map(s => `[[${s}]]`))}`, "domain: []", "topics: []", "aliases: []",
    "boxes_done: 0", "confidence: ", "human_review: pending", 'decision: ""', 'decided_at: ""', "promotion_status: not-reviewed",
    "next_actions: []", 'actions_sent_at: ""', 'merged_into: ""', 'ai_run_at: ""', "ai_blocks: []", "ai_quality: ", 'ai_ready: ""', 'ai_decision: ""',
    `created: ${yq(nowStamp())}`, `updated: ${yq(nowStamp())}`, 'last_used: ""',
  ];
  if (t.key === "summary") lines.push("summary_done: false");
  lines.push("---", "", `# ${d.title}`, "");
  return lines.join("\n");
}
function originText(d) {
  const lines = [];
  if (d.sourceNotes && d.sourceNotes.length) lines.push(`Bóc tách từ ${d.sourceNotes.map(s => `[[${s}]]`).join(", ")} trong bước tinh luyện ngày ${today()}.`);
  else {
    const o = ORIGINS.find(x => x.key === d.originDetail);
    lines.push(`Từ trải nghiệm của tôi (${o ? `${o.label} — ${o.vi}` : "không có Source chính thức"}), ghi ngày ${today()}.`);
  }
  if (d.why) lines.push("", `**Vì sao đáng tinh luyện:** ${d.why}`);
  if (d.story) lines.push("", `**Chuyện gì đã xảy ra:** ${d.story}`);
  if (d.oldBody) lines.push("", "### Nội dung stub cũ", d.oldBody.trim());
  return lines.join("\n") + "\n";
}
function buildNote(d) {
  const frame = frameOf(d.noteType);
  const body = frame.sections.map(sec => {
    let text = sectionBlock(sec);
    if (sec.n === 0) text += originText(d);
    return text;
  }).join("\n");
  return buildFrontmatter(d) + body;
}

// ---------- prompt cho Claude ----------
function rulesText(noteType) {
  const f = frameOf(noteType);
  return [
    "Vai trò: Challenger (người phản biện) trong tầng 30 Distillation của Brain OS. AI hỏi vặn, đối chiếu, gợi ý; AI KHÔNG viết thay người dùng, KHÔNG quyết định, KHÔNG nâng tầng.",
    `CHỈ được ghi vào các mục: ${f.aiSecs.map(n => `${n}`).join(", ")} (đánh số "## N."). TUYỆT ĐỐI không sửa mục ${f.protectedSecs.join(", ")} và không sửa frontmatter (plugin sẽ khôi phục nếu sửa).`,
    "Mỗi khối ghi dưới một tiêu đề cấp 3 đúng mã, ví dụ: ### 10X_INS_ASK · Chỗ phát biểu còn mơ hồ *(AI, 2026-10-15 18:00)*. Nếu đã có khối cùng mã thì thay thế khối cũ.",
    "Viết tiếng Việt, ngắn, cụ thể, dựa vào chữ của anh trong note và nội dung Source gốc trong vault. Không khen. Không bịa bằng chứng.",
  ].join("\n");
}
function blockInstruction(code, ts) {
  const h = (title) => `### 10X_INS_${code} · ${title} *(AI, ${ts})*`;
  switch (code) {
    case "CAND": return `${h("Tóm ứng viên")} — ghi vào mục 0: (a) 3–5 câu tóm ứng viên insight mà nguồn gợi ra cho người dùng (không phải tóm tắt nguồn), (b) 1–3 note trong vault có thể liên quan dạng [[tên note]] kèm một dòng vì sao.`;
    case "ASK": return `${h("Chỗ phát biểu còn mơ hồ")} — ghi vào mục 12: 3–5 câu hỏi vặn vào ô 1, 2, 4: chữ nào mơ hồ, chữ nào còn là chữ của nguồn, mắt xích nào chưa kiểm tra được. Chỉ hỏi, không viết lại.`;
    case "COUNTER": return `${h("Phản ví dụ AI tìm được")} — ghi vào mục 12: 2–3 trường hợp cụ thể (trong vault hoặc ngoài đời, ghi rõ nguồn gốc) làm phát biểu ở ô 1 sai hoặc yếu.`;
    case "SCOPE": return `${h("Điều kiện biên còn thiếu")} — ghi vào mục 12: phát biểu này đúng trong phạm vi nào (ai, ở đâu, khi nào) mà ô 6 chưa nêu; 2–4 gạch đầu dòng.`;
    case "DUP": return `${h("Insight cũ có thể trùng")} — ghi vào mục 13: tìm trong thư mục "${DISTILL_ROOT}" và "3 CORE (Chuyển Hoá)" các note cùng ý; liệt kê [[tên note]] + mức trùng (cao/vừa/thấp) + một dòng khác nhau ở đâu. Chỉ báo cáo, không gộp, không xoá. Không có thì ghi "Không thấy note trùng".`;
    case "DIEM": return `${h("Điểm chất lượng")} — ghi vào mục 13: chấm 5 tiêu chí 1–5: Relevance (liên quan vấn đề cốt lõi), Novelty (mới so với vault), Explanatory Power (giải thích được vì sao), Evidence Potential (kiểm chứng được), Actionability (dẫn tới hành động). Mỗi tiêu chí một dòng "Tên: n/5 — lý do". Dòng cuối BẮT BUỘC đúng dạng: "Tổng điểm: NN/25".`;
    case "READY": return `${h("Đủ điều kiện lên tầng 40 chưa")} — ghi vào mục 13: soi 4 tiêu chí cổng "Đủ mạnh chưa?": khái quát (đúng nhiều hoàn cảnh), lặp lại (≥ 2–3 lần), có bằng chứng (ô 7 có ≥ 2 chỗ độc lập), dùng lại (thành quy tắc hành động). Mỗi tiêu chí một dòng đạt/chưa. Dòng cuối BẮT BUỘC: "Kết luận: đủ" hoặc "Kết luận: gần đủ" hoặc "Kết luận: chưa đủ". Đây chỉ là nhận định, người dùng quyết.`;
    case "HUONG": return `${h("Gợi ý quyết định")} — ghi vào mục 14: dựa trên mức tin cậy anh đã ghi ở mục 15 và các khối trên, nêu 2–3 dòng lý do, rồi dòng cuối BẮT BUỘC đúng dạng: "AI đề xuất: keep-30" hoặc "AI đề xuất: need-evidence" hoặc "AI đề xuất: propose-40" hoặc "AI đề xuất: reject". Nhắc rõ anh vẫn là người chốt.`;
    case "NHANH": return `${h("Gợi ý hướng đi tiếp")} — ghi vào mục 14: trong bảy nhánh (research, evidence, framework, self, organization, project, content) nên mở nhánh nào và vì sao (mỗi nhánh một dòng). Dòng cuối BẮT BUỘC: "AI đề xuất nhánh: evidence, research" (liệt kê mã nhánh, cách nhau dấu phẩy).`;
    default: return "";
  }
}
function boxInstruction(n, kind, ts) {
  const b = BOXES.find(x => x.n === n);
  const a = BOX_AI[kind];
  const h = `### 10X_BOX_${n}_${a.code} · Ô ${n} · ${a.label} *(AI, ${ts})*`;
  const ctx = `Ô ${n} "${b.title}": hướng dẫn "${b.hint}". Phép thử: "${b.test}". Ví dụ đạt: "${b.good}". Ví dụ chưa đạt: "${b.bad}".`;
  if (kind === "soi") return `${h} — ghi vào mục 11: đọc đúng ô ${n} anh đã viết. ${ctx} Nêu 3–5 gạch đầu dòng: chỗ nào mơ hồ, chỗ nào còn là chữ của nguồn, chỗ nào chưa qua phép thử, chỗ nào giống ví dụ chưa đạt. KHÔNG viết lại ô thay anh.`;
  if (kind === "hoi") return `${h} — ghi vào mục 11: ${ctx} Đặt đúng 3 câu hỏi ngắn, cụ thể, buộc anh phải viết sâu hơn vào ô ${n}. Không gợi ý đáp án.`;
  return `${h} — ghi vào mục 11: ${ctx} Đưa 3 cách trả lời khác nhau cho ô ${n} (mỗi cách ≤ 2 câu, đánh số), dựa trên nguồn và các ô khác anh đã viết; ghi rõ "Đây là gợi ý để anh chọn rồi viết lại bằng lời mình". KHÔNG tự ghi vào ô ${n}.`;
}
function jobPrompt(file, fm, job, work, settings) {
  const ts = nowStamp();
  const t = typeOf(fm.note_type) || typeOf("insight");
  const links = linksOf(fm);
  const head = [`Note Distillation: [[${file.basename}]] (đường dẫn: ${file.path}) · loại: ${t.label} (${t.vi}) · câu hỏi của loại này: "${t.q}".`,
    links.length ? `Source gốc: ${links.map(l => `[[${l}]]`).join(", ")} — tìm trong vault (thường ở "${SOURCES_FOLDER}") và đọc; nếu Source có file gốc (asset_link) hoặc link thì đọc thêm khi cần.` : "Không có Source chính thức; đây là insight từ trải nghiệm của người dùng.",
    "", rulesText(fm.note_type), ""];
  const tasks = [];
  if (job.kind === "cand") {
    tasks.push(blockInstruction("CAND", ts));
    if (settings.aiSketch && fm.note_type === "insight") tasks.push(`Thêm, cũng trong mục 0, dưới tiêu đề "### Hình vẽ (AI)": một khối \`\`\`svg … \`\`\` vẽ nét đơn minh hoạ ý ứng viên (viewBox="0 0 320 160", tối đa 14 phần tử, chỉ dùng path/circle/rect/line/polyline/text, fill="none" stroke="currentColor" stroke-width="2", chữ ≤ 3 từ, KHÔNG script, KHÔNG href, KHÔNG style). Nếu đã có thì thay thế.`);
  } else if (job.kind === "box") {
    tasks.push(boxInstruction(job.box, job.ai, ts));
  } else if (job.kind === "block") {
    tasks.push(blockInstruction(job.code, ts));
  } else if (job.kind === "all") {
    for (const b of BLOCKS) { if (!b.pre) tasks.push(blockInstruction(b.code, ts)); }
  } else if (job.kind === "summary") {
    tasks.push(`Ghi vào mục 1 (Tóm tắt nguồn): 5–10 gạch đầu dòng nguồn NÓI GÌ, trung lập, bám nguồn, có số liệu/ví dụ nếu nguồn có; không diễn giải thay anh. Kết thúc bằng dòng "*(AI, ${ts})*".`);
  } else if (job.kind === "generic") {
    tasks.push(`Ghi vào mục 2 (AI đối chiếu) dưới tiêu đề "### 10X_INS_DUP · Đối chiếu *(AI, ${ts})*": note trong vault liên quan hoặc mâu thuẫn với mục 1 (dạng [[tên note]] + một dòng), và 2–3 câu hỏi giúp anh viết sâu hơn theo câu hỏi "${t.q}".`);
  }
  const tail = `\n\nBẠN ĐANG CHẠY NGẦM TRONG PLUGIN. Bản làm việc của note "${file.path}" nằm ở: ${work || file.path}. Hãy đọc và CHỈ sửa file làm việc đó (bản sao; plugin sẽ gộp phần hợp lệ về note thật và khôi phục vùng cấm). Được đọc vault để tham khảo, KHÔNG sửa file nào khác, không tạo/xoá/đổi tên. Không hỏi lại; làm xong thì dừng và báo một dòng đã ghi khối nào.`;
  return head.join("\n") + "Việc cần làm:\n" + tasks.map((x, i) => `${i + 1}. ${x}`).join("\n") + tail;
}

async function ensureFolder(app, path) {
  const parts = normalizePath(path).split("/");
  let cur = "";
  for (const p of parts) { cur = cur ? cur + "/" + p : p; if (!(await app.vault.adapter.exists(cur))) await app.vault.createFolder(cur); }
}
async function uniquePath(app, folder, base) {
  let path = normalizePath(`${folder}/${base}.md`);
  let i = 2;
  while (await app.vault.adapter.exists(path)) { path = normalizePath(`${folder}/${base} ${i}.md`); i++; }
  return path;
}

// ---------- form tạo ----------
class CreateDistillModal extends Modal {
  constructor(app, plugin, preset) { super(app); this.plugin = plugin; this.noteType = (preset && preset.noteType) || "insight"; this.mode = (preset && preset.mode) || "source"; this.sourceName = (preset && preset.sourceName) || ""; this.values = {}; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl);
    this.modalEl.addClass("ddo-modal");
    this.renderBody();
  }
  renderBody() {
    const r = this.contentEl; r.empty(); r.addClass("ddo");
    r.createEl("h1", { text: "Tạo note Distillation" });
    r.createDiv({ cls: "ddo-lead", text: "Không phải mọi nguồn đều đáng có note riêng. Chỉ tạo khi thật sự hiểu ra điều gì, hoặc cần giữ một bản tóm tắt dùng lại được." });
    r.createDiv({ cls: "ddo-group-title", text: "1 · LOẠI NOTE (9 loại — mỗi loại trả lời một câu hỏi khác)" });
    const types = r.createDiv({ cls: "ddo-types" });
    for (const t of NOTE_TYPES) {
      const c = types.createDiv({ cls: `ddo-chip ${this.noteType === t.key ? "ddo-on" : ""}` });
      ico(c, t.ic); c.createDiv({ cls: "ddo-chip-t", text: t.label }); c.createDiv({ cls: "ddo-chip-v", text: t.q });
      c.onclick = () => { this.noteType = t.key; this.renderBody(); };
    }
    const t = typeOf(this.noteType);
    r.createDiv({ cls: "ddo-help", text: t.deep ? `${t.label} (${t.vi}) có Studio đầy đủ trong v0.1.` : `${t.label} (${t.vi}): v0.1 chỉ có khung tối giản (nội dung + AI đối chiếu).` });

    r.createDiv({ cls: "ddo-group-title", text: "2 · TỪ ĐÂU MÀ CÓ" });
    const tabs = r.createDiv({ cls: "ddo-tabs" });
    for (const [k, lbl] of [["source", "Từ Source (20 SOURCES)"], ["experience", "Từ trải nghiệm (không cần Source)"]]) {
      const b = tabs.createEl("button", { cls: `btn sm ${this.mode === k ? "primary" : ""}`, text: lbl });
      b.onclick = () => { this.mode = k; this.renderBody(); };
    }
    if (this.mode === "source") {
      const f = r.createDiv({ cls: "ddo-field" });
      f.createEl("label", { text: "Chọn Source" });
      const inp = f.createEl("input", { attr: { type: "text", placeholder: "Gõ tên Source…" } });
      inp.value = this.sourceName;
      const list = f.createDiv({ cls: "ddo-list" });
      const sources = this.plugin.sourceFiles();
      const draw = () => {
        list.empty();
        const q = inp.value.trim().toLowerCase();
        const hits = sources.filter(x => !q || x.basename.toLowerCase().includes(q)).slice(0, 8);
        if (!hits.length) list.createDiv({ cls: "ddo-help", text: sources.length ? "Không thấy Source nào khớp." : "Chưa có note nào type: source trong 01 Sources." });
        for (const s of hits) {
          const row = list.createDiv({ cls: `ddo-row ${this.sourceName === s.basename ? "ddo-on" : ""}` });
          ico(row, "book-open"); row.createSpan({ text: s.basename });
          row.onclick = () => { this.sourceName = s.basename; inp.value = s.basename; draw(); };
        }
      };
      inp.oninput = () => { this.sourceName = ""; draw(); };
      draw();
    } else {
      const g = r.createDiv({ cls: "ddo-row2" });
      const f1 = g.createDiv({ cls: "ddo-field" });
      f1.createEl("label", { text: "Xuất xứ" });
      const sel = f1.createEl("select");
      for (const o of ORIGINS) sel.createEl("option", { value: o.key, text: `${o.label} (${o.vi})` });
      sel.value = this.values.originDetail || "observation";
      sel.onchange = () => { this.values.originDetail = sel.value; };
      this.values.originDetail = sel.value;
      const f2 = r.createDiv({ cls: "ddo-field ddo-why" });
      f2.createEl("label", { text: "Chuyện gì đã xảy ra? (ngắn, có thời gian)" });
      const ta = f2.createEl("textarea", { attr: { placeholder: "Ví dụ: Tuần 41, học viên K12 hỏi vì sao…" } });
      ta.value = this.values.story || "";
      ta.oninput = () => { this.values.story = ta.value; };
    }

    r.createDiv({ cls: "ddo-group-title", text: "3 · TÊN TẠM VÀ VÌ SAO" });
    const ft = r.createDiv({ cls: "ddo-field" });
    ft.createEl("label", { text: this.noteType === "insight" ? "Câu phát biểu tạm (sẽ viết kỹ ở ô 1)" : "Tên note" });
    const title = ft.createEl("input", { attr: { type: "text", placeholder: this.noteType === "insight" ? "Khách không mua sản phẩm, họ mua kết quả" : "Tóm tắt 10X Offer" } });
    title.value = this.values.title || "";
    title.oninput = () => { this.values.title = title.value; };
    const fw = r.createDiv({ cls: "ddo-field ddo-why" });
    fw.createEl("label", { text: "Vì sao đáng tinh luyện? (bắt buộc — nó thay đổi cách tôi nhìn / quyết định / hành động ở đâu?)" });
    const why = fw.createEl("textarea", { attr: { placeholder: "Nếu không trả lời được câu này thì chưa cần tạo note." } });
    why.value = this.values.why || "";
    why.oninput = () => { this.values.why = why.value; };
    const err = r.createDiv({ cls: "ddo-err" });

    const foot = r.createDiv({ cls: "ddo-foot" });
    const dest = foot.createDiv({ cls: "ddo-dest" });
    dest.appendText("Sẽ tạo trong: "); dest.createEl("b", { text: `${DISTILL_ROOT}/${t.folder}` });
    const btns = foot.createDiv({ cls: "ddo-btns" });
    const no = btns.createEl("button", { text: "Hủy", cls: "btn" }); no.onclick = () => this.close();
    const yes = btns.createEl("button", { cls: "btn primary" }); ico(yes, "plus"); yes.appendText("Tạo note");
    yes.onclick = () => this.save(err, yes);
    setTimeout(() => title.focus(), 30);
  }
  async save(err, btn) {
    const missing = [];
    if (!(this.values.title || "").trim()) missing.push("tên tạm");
    if (!(this.values.why || "").trim()) missing.push("vì sao đáng tinh luyện");
    if (this.mode === "source" && !this.sourceName) missing.push("Source");
    if (this.mode === "experience" && !(this.values.story || "").trim()) missing.push("chuyện gì đã xảy ra");
    if (missing.length) { err.setText("Còn thiếu: " + missing.join(", ") + "."); err.addClass("ddo-show"); return; }
    btn.disabled = true;
    try {
      const file = await this.plugin.createNote({
        noteType: this.noteType, title: this.values.title.trim(), why: this.values.why.trim(),
        originType: this.mode === "source" ? "source" : "experience", originDetail: this.mode === "experience" ? this.values.originDetail : "",
        sourceNotes: this.mode === "source" ? [this.sourceName] : [], story: this.mode === "experience" ? this.values.story.trim() : "",
      });
      this.close();
      await this.plugin.openStudio(file);
    } catch (e) { console.error(e); err.setText("Lỗi: " + e.message); err.addClass("ddo-show"); btn.disabled = false; }
  }
  onClose() { this.contentEl.empty(); }
}

class ClaudeConfirmModal extends Modal {
  constructor(app, plugin, onYes) { super(app); this.plugin = plugin; this.onYes = onYes; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl); this.modalEl.addClass("ddo-modal");
    const r = this.contentEl.createDiv({ cls: "ddo" });
    r.createEl("h1", { text: "Chạy Claude trên note này?" });
    r.createDiv({ cls: "ddo-lead", text: "Nội dung note và Source gốc (trong vault) sẽ được gửi tới Anthropic qua Claude CLI trên máy anh. Claude chỉ được đọc vault và sửa đúng bản làm việc của note này. Nếu Claude chạm vào ô anh viết (1–10), kết luận (15), hành động (16) hay frontmatter, plugin tự khôi phục." });
    r.createDiv({ cls: "ddo-help", text: "Không dùng cho note chứa thông tin sức khỏe, tài chính, nhật ký, hay về người thân. Tắt hỏi lần sau trong Cài đặt." });
    const foot = r.createDiv({ cls: "ddo-foot" }); foot.createDiv();
    const btns = foot.createDiv({ cls: "ddo-btns" });
    const no = btns.createEl("button", { text: "Hủy", cls: "btn" }); no.onclick = () => this.close();
    const yes = btns.createEl("button", { text: "Đồng ý, chạy Claude", cls: "btn primary" }); yes.onclick = () => { this.close(); this.onYes(); };
  }
  onClose() { this.contentEl.empty(); }
}

// ---------- Distill Board ----------
class DistillBoardView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.typeFilter = "all"; this.bucket = "all"; this.query = ""; this.refresh = debounce(() => this.render(), 400, true); }
  getViewType() { return BOARD_VIEW; }
  getDisplayText() { return "Distill Board"; }
  getIcon() { return "flask-conical"; }
  async onOpen() {
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.render();
  }
  render() {
    const root = this.contentEl; root.empty(); root.addClass("ddh-root"); this.plugin.applyTheme(root);
    const items = this.plugin.collect();
    const head = root.createDiv({ cls: "ddh-head" });
    const logoWrap = head.createDiv({ cls: "logo3d" });
    logoWrap.createDiv({ cls: "logo" }).createEl("img", { attr: { src: this.plugin.logoUrl(), alt: "MindMirror" } });
    logoWrap.createDiv({ cls: "refl" }).style.backgroundImage = `url("${this.plugin.logoUrl()}")`;
    const title = head.createDiv({ cls: "ddh-title" });
    title.createDiv({ cls: "eyebrow", text: "30 Distillation · Tầng tinh luyện" });
    title.createEl("h2", { text: "Distill Board" });
    title.createDiv({ cls: "ddh-sub", text: "Điều đó có nghĩa gì với tôi? Đo bằng hiểu biết thay đổi hành động, không đo số note." });
    const hb = title.createDiv({ cls: "hbtns" });
    const setup = hb.createEl("button", { cls: "btn sm" }); ico(setup, "folder"); setup.appendText("Tạo 10 thư mục"); setup.onclick = () => this.plugin.setupFolders();
    const fromSrc = hb.createEl("button", { cls: "btn sm primary" }); ico(fromSrc, "book-open"); fromSrc.appendText("Tạo từ Source"); fromSrc.onclick = () => new CreateDistillModal(this.app, this.plugin, { mode: "source" }).open();
    const fromExp = hb.createEl("button", { cls: "btn sm" }); ico(fromExp, "footprints"); fromExp.appendText("Tạo từ trải nghiệm"); fromExp.onclick = () => new CreateDistillModal(this.app, this.plugin, { mode: "experience" }).open();
    mountSvg(head.createDiv({ cls: "stage" }), isoSvg());

    const b = this.plugin.buckets(items);
    const stats = root.createDiv({ cls: "ddh-stats" });
    const total = items.length || 1;
    const S = (key, label, hint, icon, cls) => this.stat(stats, b[key].length, label, hint, icon, cls, (b[key].length / total) * 100, () => { this.bucket = this.bucket === key ? "all" : key; this.render(); }, this.bucket === key);
    S("candidate", "Ứng viên", "chưa viết đủ 10 ô", "inbox", "");
    S("waitAi", "Chờ AI", "đủ 10 ô + tin cậy, chưa Chạy tất cả", "sparkles", b.waitAi.length ? "attn" : "");
    S("waitVerdict", "Chờ chốt", "AI đã chạy, anh chưa chốt", "gavel", b.waitVerdict.length ? "attn" : "");
    S("decidedWeek", "Chốt tuần này", "7 ngày qua", "check-circle", "ok");
    S("needEvidence", "Cần Evidence", "quyết định need-evidence", "bar-chart-3", "insight");
    S("promotion", "Promotion Queue", "đề xuất lên 40 / 50", "arrow-up-circle", "insight");
    S("stale", "Stale 60+", "không đụng tới > 60 ngày", "clock", b.stale.length ? "attn" : "ok");
    S("summaries", "Source Summaries", "tóm tắt nguồn", "book-open", "");
    if (b.stub.length) {
      const c = this.stat(stats, b.stub.length, "Stub chưa chuẩn hoá", "từ Source Hub / Capture Hub", "hammer", "attn", 100, () => { this.bucket = this.bucket === "stub" ? "all" : "stub"; this.render(); }, this.bucket === "stub");
      const bt = c.createEl("button", { cls: "btn sm", text: "Chuẩn hoá tất cả" }); bt.style.marginTop = "8px";
      bt.onclick = async e => { e.stopPropagation(); for (const it of b.stub) await this.plugin.normalize(it.file, true); this.render(); };
    }

    const bar = root.createDiv({ cls: "ddh-bar" });
    const f1 = bar.createDiv({ cls: "field grow" }); ico(f1, "search");
    const search = f1.createEl("input", { attr: { type: "text", placeholder: "Tìm theo tên, tên gọi ngắn, nguồn…" } });
    search.value = this.query; search.oninput = () => { this.query = search.value; this.renderList(listEl, items, b); };
    const f2 = bar.createDiv({ cls: "field" });
    const sel = f2.createEl("select");
    sel.createEl("option", { value: "all", text: "Tất cả 9 loại" });
    for (const t of NOTE_TYPES) sel.createEl("option", { value: t.key, text: `${t.label} (${t.vi})` });
    sel.value = this.typeFilter; sel.onchange = () => { this.typeFilter = sel.value; this.renderList(listEl, items, b); };
    if (this.bucket !== "all") { const clear = bar.createEl("button", { text: "Bỏ lọc ✕", cls: "btn sm" }); clear.style.height = "36px"; clear.onclick = () => { this.bucket = "all"; this.render(); }; }
    const listEl = root.createDiv();
    this.renderList(listEl, items, b);
  }
  stat(parent, value, label, hint, icon, cls, pct, onclick, active) {
    const card = parent.createDiv({ cls: `ddh-stat ${cls || ""} ${active ? "ddh-active" : ""}` });
    const top = card.createDiv({ cls: "ddh-stat-top" }); top.createSpan({ text: label }); ico(top, icon);
    card.createDiv({ cls: "ddh-stat-value mono", text: String(value) });
    card.createDiv({ cls: "ddh-stat-hint", text: hint });
    if (pct != null) card.createDiv({ cls: "bar" }).style.width = `${Math.max(2, Math.min(100, pct))}%`;
    if (onclick) { card.addClass("ddh-click"); card.onclick = onclick; }
    return card;
  }
  renderList(el, items, b) {
    el.empty();
    const q = this.query.trim().toLowerCase();
    let list = this.bucket === "all" ? items : b[this.bucket];
    list = list.filter(({ file, fm }) => {
      if (this.typeFilter !== "all" && fm.note_type !== this.typeFilter) return false;
      if (!q) return true;
      const hay = [file.basename, fm.title, ...asList(fm.aliases), ...linksOf(fm), ...asList(fm.topics)].join(" ").toLowerCase();
      return hay.includes(q);
    });
    list.sort((a, b2) => String(b2.fm.updated || b2.fm.created || "").localeCompare(String(a.fm.updated || a.fm.created || "")));
    const h = el.createDiv({ cls: "sec-h" }); h.createEl("b", { text: "Note Distillation" }); h.createSpan({ text: `${list.length} note` });
    if (!list.length) { el.createDiv({ cls: "ddh-empty", text: items.length ? "Không có note nào khớp bộ lọc." : "Chưa có note nào. Bấm “Tạo từ Source” hoặc “Tạo từ trải nghiệm”. Stub từ Source Hub sẽ hiện ở thẻ “Stub chưa chuẩn hoá”." }); return; }
    const grid = el.createDiv({ cls: "ddh-grid" });
    for (const it of list) this.card(grid, it.file, it.fm);
  }
  card(grid, file, fm) {
    const t = typeOf(fm.note_type);
    const st = statusOf(fm.status) || STATUSES[0];
    const c = grid.createDiv({ cls: "ddh-card" });
    const top = c.createDiv({ cls: "ddh-card-top" });
    ico(top.createDiv({ cls: "tico" }), t ? t.ic : "hammer");
    const tt = top.createDiv({ cls: "ddh-card-title" });
    tt.appendText(fm.title || file.basename);
    tt.createEl("small", { text: t ? `${t.label} · ${t.vi}` : "Stub chưa chuẩn hoá (từ Source Hub / Capture Hub)" });
    tt.onclick = () => this.plugin.openStudio(file);
    const meta = c.createDiv({ cls: "ddh-meta" });
    const chip = meta.createSpan({ cls: `chip st-${st.key}` }); chip.createEl("i"); chip.appendText(st.label);
    if (t && t.key === "insight") meta.createSpan({ cls: "mono", text: `${Number(fm.boxes_done || 0)}/10 ô` });
    if (fm.ai_quality) meta.createSpan({ cls: "score", text: `${fm.ai_quality}/25` });
    if (fm.decision) meta.createSpan({ cls: "chip", text: (decisionOf(fm.decision) || {}).label || fm.decision });
    const age = daysSince(fm.updated || fm.created, file.stat.mtime);
    meta.createSpan({ cls: "age mono", text: `${age} ngày` });
    const srcs = linksOf(fm);
    if (srcs.length) c.createDiv({ cls: "ddh-src", text: "Từ: " + srcs.join(", ") });
    const acts = c.createDiv({ cls: "ddh-card-actions" });
    const s = acts.createEl("button", { cls: "btn sm primary" }); ico(s, "flask-conical"); s.appendText(t ? "Studio" : "Chuẩn hoá"); s.onclick = () => t ? this.plugin.openStudio(file) : this.plugin.normalize(file).then(f => f && this.plugin.openStudio(f));
    const o = acts.createEl("button", { cls: "btn sm" }); ico(o, "file-text"); o.appendText("Mở note"); o.onclick = () => this.app.workspace.getLeaf("tab").openFile(file);
  }
}

// ---------- Distill Studio ----------
class DistillStudioView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.file = null; this.box = 1; this.content = ""; this.expanded = {}; this.suppressUntil = 0; this.dirty = false; this.refresh = debounce(() => this.safeRender(), 300, true); }
  getViewType() { return STUDIO_VIEW; }
  getDisplayText() { return this.file ? `Distill · ${this.file.basename}` : "Distill Studio"; }
  getIcon() { return "flask-conical"; }
  async onOpen() {
    this.registerEvent(this.app.metadataCache.on("changed", f => { if (this.file && f.path === this.file.path) this.refresh(); }));
    this.registerEvent(this.app.vault.on("modify", f => { if (this.file && f.path === this.file.path) this.refresh(); }));
    this.registerEvent(this.app.vault.on("rename", (f, old) => { if (this.file && old === this.file.path) { this.file = f; this.refresh(); } }));
    this.render();
  }
  async setFile(file) { this.file = file; this.box = 1; if (this.leaf.updateHeader) this.leaf.updateHeader(); await this.render(); }
  safeRender() {
    if (Date.now() < this.suppressUntil) return;
    const a = document.activeElement;
    if (a && this.contentEl.contains(a) && a.tagName === "TEXTAREA") { this.dirty = true; return; }
    this.render();
  }
  fm() { const cache = this.file && this.app.metadataCache.getFileCache(this.file); return (cache && cache.frontmatter) || {}; }
  async patch(obj) { this.suppressUntil = Date.now() + 800; await this.app.fileManager.processFrontMatter(this.file, fm => { Object.assign(fm, obj); fm.updated = nowStamp(); }); }
  async writeSection(n, text) {
    const content = await this.app.vault.read(this.file);
    const frame = frameOf(this.fm().note_type);
    const next = setSectionText(content, n, text, frame.sections);
    if (next !== content) { this.suppressUntil = Date.now() + 800; await this.app.vault.modify(this.file, next); this.content = next; }
  }
  async render() {
    const root = this.contentEl; root.empty(); root.addClass("dds-root"); this.plugin.applyTheme(root);
    root.toggleClass("dd-wide", !!this.plugin.settings.wide);
    if (!this.file) { root.createDiv({ cls: "ddh-empty", text: "Mở một note Distillation rồi chạy lệnh “Mở Distill Studio cho note đang mở”, hoặc bấm “Studio” trong Distill Board." }); return; }
    const fm = this.fm();
    this.content = await this.app.vault.cachedRead(this.file);
    const app = root.createDiv({ cls: "dds-app" });
    if (fm.type !== "distillation") { app.createDiv({ cls: "dds-warn", text: "Note này chưa có type: distillation." }); return; }
    if (!fm.note_type) {
      app.createDiv({ cls: "dds-warn", text: "Đây là stub từ Source Hub / Capture Hub, chưa có khung. Bấm Chuẩn hoá: plugin thêm khung 18 mục, giữ nội dung cũ trong mục 0 và chuyển vào 03 Insights." });
      const bt = app.createEl("button", { cls: "btn primary" }); ico(bt, "hammer"); bt.appendText("Chuẩn hoá thành Insight");
      bt.onclick = async () => { const f = await this.plugin.normalize(this.file); if (f) this.setFile(f); };
      return;
    }
    const t = typeOf(fm.note_type) || typeOf("insight");
    const running = this.plugin.running.get(this.file.path);
    const blocks = parseBlocks(this.content);
    this.renderTop(app, fm, t, running, blocks);
    if (running) { const w = app.createDiv({ cls: "dds-warn" }); ico(w, "loader"); w.appendText(` Claude đang chạy (${running.job}, từ ${running.startedAt}). Ô viết tạm khoá tới khi xong.`); }
    const lr = this.plugin.lastRun.get(this.file.path);
    if (lr && (lr.failed || !lr.wrote)) {
      const c = this.card(app, "!", "Claude đã trả lời gì?", `Lần chạy lúc ${lr.at} · ${lr.failed ? "lỗi" : "không ghi vào note"}`);
      c.createDiv({ cls: "dds-preview" }).createDiv({ cls: "dds-pv-b", text: lr.reply ? lr.reply.slice(0, 1500) : "(Claude không trả lời gì. Kiểm tra đường dẫn claude trong Cài đặt.)" });
    }
    const cols = app.createDiv({ cls: "dds-cols" });
    this.renderLeft(cols.createDiv({ cls: "dds-left" }), fm, t, blocks);
    const right = cols.createDiv({ cls: "dds-right" });
    if (t.key === "insight") this.renderInsight(right, fm, running, blocks);
    else if (t.key === "summary") this.renderSummary(right, fm, running);
    else this.renderGeneric(right, fm, t, running, blocks);
  }
  renderTop(app, fm, t, running, blocks) {
    const top = app.createDiv({ cls: "dds-top" });
    const row = top.createDiv({ cls: "dds-top-row" });
    row.createSpan({ cls: "chip tier", text: `30 DISTILLATION · ${t.folder.split(" (")[0]}` });
    const h = row.createEl("h2", { text: fm.title || this.file.basename }); h.onclick = () => this.app.workspace.getLeaf(false).openFile(this.file);
    top.createDiv({ cls: "dds-sub", text: t.q });
    if (t.key === "insight") {
      const done = BLOCKS.filter(b => blocks.ins[b.code]).length;
      const dots = top.createDiv({ cls: "dots" });
      for (const b of BLOCKS) { const d = dots.createSpan({ cls: `dot ${blocks.ins[b.code] ? "on" : ""}` }); d.setAttribute("title", `${b.code} · ${b.title}${blocks.ins[b.code] ? " · " + blocks.ins[b.code].at : " · chưa chạy"}`); }
      dots.createSpan({ cls: "dots-l mono", text: `Đã chạy ${done} / ${BLOCKS.length} khối AI` });
    }
    const btns = top.createDiv({ cls: "hbtns" });
    if (running) { const stop = btns.createEl("button", { cls: "btn sm" }); ico(stop, "square"); stop.appendText("Dừng Claude"); stop.onclick = () => this.plugin.cancelClaude(this.file); }
    else if (t.key === "insight") {
      const gate = this.plugin.runGate(fm, this.content);
      const run = btns.createEl("button", { cls: `btn sm ${gate.ok ? "primary" : ""}` }); ico(run, gate.ok ? "sparkles" : "lock"); run.appendText("Chạy tất cả");
      run.disabled = !gate.ok; run.setAttribute("title", gate.ok ? "Claude chạy 8 khối: hỏi khó, đối chiếu, gợi ý" : "Khoá: " + gate.missing.join("; "));
      run.onclick = () => this.plugin.runClaude(this.file, { kind: "all" });
    } else if (t.key === "summary") {
      const run = btns.createEl("button", { cls: "btn sm primary" }); ico(run, "sparkles"); run.appendText("Tóm tắt bằng Claude"); run.onclick = () => this.plugin.runClaude(this.file, { kind: "summary" });
    } else {
      const run = btns.createEl("button", { cls: "btn sm primary" }); ico(run, "sparkles"); run.appendText("Đối chiếu bằng Claude"); run.onclick = () => this.plugin.runClaude(this.file, { kind: "generic" });
    }
    const open = btns.createEl("button", { cls: "btn sm" }); ico(open, "file-text"); open.appendText("Mở note"); open.onclick = () => this.app.workspace.getLeaf("tab").openFile(this.file);
    const wide = btns.createEl("button", { cls: "btn sm" }); ico(wide, this.plugin.settings.wide ? "minimize-2" : "maximize-2"); wide.appendText(this.plugin.settings.wide ? "Thu gọn" : "Một cột rộng");
    wide.onclick = async () => { this.plugin.settings.wide = !this.plugin.settings.wide; await this.plugin.saveSettings(); this.render(); };
    if (t.key === "insight") {
      const ev = btns.createEl("button", { cls: "btn sm" }); ico(ev, "bar-chart-3"); ev.appendText("Đi tìm bằng chứng ở 45 Evidence"); ev.onclick = () => this.plugin.makeDirectionStub(this.file, "evidence").then(() => this.render());
      const sent = fm.human_review === "approved" && asList(fm.next_actions).length > 0;
      const go = btns.createEl("button", { cls: `btn sm ${sent ? "primary" : ""}` }); ico(go, sent ? "send" : "lock"); go.appendText(`Gửi ${asList(fm.next_actions).length || ""} đề xuất đi tiếp`);
      go.disabled = !sent; go.setAttribute("title", sent ? "Tạo stub và ghi link ngược" : "Khoá: cần chốt quyết định và tick ≥ 1 hướng");
      go.onclick = () => this.plugin.sendActions(this.file).then(() => this.render());
    }
  }
  renderLeft(left, fm, t, blocks) {
    const c = left.createDiv({ cls: "dds-card dds-sticky" });
    c.createEl("img", { cls: "dds-logo", attr: { src: this.plugin.logoUrl(), alt: "MindMirror" } });
    c.createDiv({ cls: "dds-ltitle", text: fm.title || this.file.basename });
    c.createDiv({ cls: "dds-lsub", text: `${t.label} (${t.vi}) · ${t.q}` });
    const st = statusOf(fm.status) || STATUSES[0];
    const kv = c.createDiv({ cls: "prov" });
    this.select(kv, "Trạng thái", st.key, STATUSES.map(s => [s.key, `${s.label} — ${s.vi}`]), v => this.patch({ status: v }));
    this.text(kv, "Domain (yếu tố bánh xe)", asList(fm.domain).join(", "), v => this.patch({ domain: v.split(/[,;]/).map(x => x.trim()).filter(Boolean) }));
    const meta = c.createDiv({ cls: "dds-lmeta mono" });
    meta.createDiv({ text: `${(this.content.length / 1024).toFixed(1)} KB · tạo ${String(fm.created || "").slice(0, 10)} · sửa ${String(fm.updated || "").slice(0, 10)}` });
    const srcs = linksOf(fm);
    meta.createDiv({ text: fm.origin_type === "experience" ? `Từ trải nghiệm: ${(ORIGINS.find(o => o.key === fm.origin_detail) || {}).label || "—"}` : `Từ ${srcs.length} Source` });
    c.createDiv({ cls: "dds-ai-note", text: "AI CHỈ ĐỌC — KHÔNG BAO GIỜ GHI vào ô 1–10, kết luận và hành động" });
    if (t.key === "insight") {
      const sk = c.createDiv({ cls: "dd-sketch" });
      let mounted = false;
      if (this.plugin.settings.aiSketch) { const raw = svgOf(this.content); if (raw) { const node = sanitizeSvg(raw); if (node) { sk.appendChild(document.importNode(node, true)); mounted = true; } } }
      if (!mounted) mountSvg(sk, defaultSketch("Tôi biết", "Hệ thống", "Kết quả"));
      sk.createDiv({ cls: "dd-sketch-l", text: mounted ? "Hình do AI vẽ (mục 0)" : "Hình mặc định — bấm Tóm ứng viên để AI vẽ" });
    }
    const alias = asList(fm.aliases)[0];
    if (alias) { const a = c.createDiv({ cls: "dds-alias" }); ico(a, "tag"); a.appendText(alias); }
    const acts = c.createDiv({ cls: "dds-lacts" });
    const o1 = acts.createEl("button", { cls: "btn sm" }); ico(o1, "file-text"); o1.appendText("Đọc toàn văn"); o1.onclick = () => this.app.workspace.getLeaf("tab").openFile(this.file);
    const o2 = acts.createEl("button", { cls: "btn sm" }); ico(o2, "layout-dashboard"); o2.appendText("Board"); o2.onclick = () => this.plugin.openBoard();
  }
  renderInsight(right, fm, running, blocks) {
    // 0 · Nguồn hình thành
    const o = this.section(right, "Nguồn hình thành", "Bóc tách từ đâu · AI tóm ứng viên");
    const srcs = linksOf(fm);
    const srow = o.createDiv({ cls: "dds-srcs" });
    if (!srcs.length) srow.createDiv({ cls: "dds-help", text: fm.origin_type === "experience" ? "Insight từ trải nghiệm, không có Source chính thức. Vẫn áp dụng 10 ô." : "Chưa rõ nguồn. Thêm vào source_notes trong frontmatter." });
    for (const s of srcs) {
      const sc = srow.createDiv({ cls: "ai-card src" }); sc.createDiv({ cls: "ai-code mono", text: "NGUỒN" }); sc.createDiv({ cls: "ai-title", text: s });
      const f = this.app.metadataCache.getFirstLinkpathDest(s, this.file.path);
      const b = sc.createEl("button", { cls: "btn sm" }); ico(b, "external-link"); b.appendText("Mở Source"); b.disabled = !f; b.onclick = () => f && this.app.workspace.getLeaf("tab").openFile(f);
    }
    const origin = getSection(this.content, 0).replace(/```svg[\s\S]*?```/g, "").replace(/###\s+Hình vẽ \(AI\)\s*/g, "").trim();
    if (origin) o.createDiv({ cls: "dds-pv-b", text: origin.slice(0, 1600) });
    const cb = o.createDiv({ cls: "dds-rowbtn" });
    const cand = cb.createEl("button", { cls: `btn sm ${blocks.ins.CAND ? "" : "primary"}` }); ico(cand, "sparkles"); cand.appendText(blocks.ins.CAND ? "Tóm lại ứng viên (AI)" : "Tóm ứng viên (AI)"); cand.disabled = !!running;
    cand.onclick = () => this.plugin.runClaude(this.file, { kind: "cand" });

    // 1–10 · Phần bạn viết
    const w = this.section(right, "Phần bạn viết", "AI KHÔNG CHẠM · Bấm số để nhảy ô — hàng số cũng là thanh tiến độ · Note tự lưu khi anh rời ô");
    const nums = w.createDiv({ cls: "nums" });
    for (const b of BOXES) {
      const done = !!boxText(this.content, b.n);
      const nb = nums.createEl("button", { cls: `num-btn mono ${done ? "done" : ""} ${this.box === b.n ? "on" : ""}` });
      nb.appendText(String(b.n)); if (done) ico(nb, "check");
      nb.setAttribute("title", b.title); nb.onclick = () => { this.box = b.n; this.render(); };
    }
    const b = BOXES.find(x => x.n === this.box);
    const cur = boxText(this.content, b.n);
    const bx = w.createDiv({ cls: "boxp" });
    const bh = bx.createDiv({ cls: "box-h" });
    bh.createSpan({ cls: "mono box-k", text: `Ô ${b.n} / 10 · ${cur ? "ĐÃ VIẾT" : "CHƯA VIẾT"}` });
    bh.createEl("b", { text: b.title });
    bh.createDiv({ cls: "box-hint", text: b.hint });
    const exK = `ex${b.n}`;
    const ex = bx.createDiv({ cls: "ex" });
    const exh = ex.createDiv({ cls: "ex-h" }); ico(exh, this.expanded[exK] === false ? "chevron-right" : "chevron-down"); exh.appendText("Ví dụ trả lời — bấm để gấp lại");
    exh.onclick = () => { this.expanded[exK] = this.expanded[exK] === false; this.render(); };
    if (this.expanded[exK] !== false) {
      const g = ex.createDiv({ cls: "ex-row good" }); g.createEl("b", { text: "Viết thế này" }); g.createDiv({ text: b.good });
      const bd = ex.createDiv({ cls: "ex-row bad" }); bd.createEl("b", { text: "✕ Chưa đạt" }); bd.createDiv({ text: b.bad });
      const ts = ex.createDiv({ cls: "ex-row test" }); ts.createEl("b", { text: "Phép thử" }); ts.createDiv({ text: b.test });
    }
    const ta = bx.createEl("textarea", { cls: "box-ta", attr: { placeholder: b.n === 7 ? "1. …\n2. …" : "Viết bằng chữ của anh…" } });
    ta.value = cur; ta.disabled = !!running;
    const save = debounce(async () => { await this.writeSection(b.n, ta.value); await this.afterBoxSave(); }, 900, true);
    ta.oninput = () => save();
    ta.onblur = async () => { await this.writeSection(b.n, ta.value); await this.afterBoxSave(); if (this.dirty) { this.dirty = false; this.render(); } };
    const ab = bx.createDiv({ cls: "box-acts" });
    for (const k of b.ai) {
      const a = BOX_AI[k];
      const btn = ab.createEl("button", { cls: "btn sm" }); ico(btn, a.ic); btn.appendText(a.label); btn.setAttribute("title", a.vi); btn.disabled = !!running;
      btn.onclick = async () => { await this.writeSection(b.n, ta.value); this.plugin.runClaude(this.file, { kind: "box", box: b.n, ai: k }); };
    }
    if (b.noai) ab.createSpan({ cls: "box-noai", text: b.noai });
    else if (!b.ai.includes("goiy")) ab.createSpan({ cls: "box-noai soft", text: "Ô này AI không gợi ý cách viết — giá trị duy nhất của ô là nó bằng chữ của anh." });
    const nav = bx.createDiv({ cls: "box-nav" });
    const prev = nav.createEl("button", { cls: "btn sm", text: "‹ ô trước" }); prev.disabled = b.n === 1; prev.onclick = () => { this.box = b.n - 1; this.render(); };
    const next = nav.createEl("button", { cls: "btn sm primary", text: b.n === 10 ? "Xong 10 ô ›" : "ô sau ›" }); next.onclick = () => { this.box = Math.min(10, b.n + 1); this.render(); };
    if (b.n === 7 && !cur) { const warn = bx.createDiv({ cls: "dds-warn" }); ico(warn, "alert-triangle"); warn.appendText(" Ô 7 còn trống: chặn quyết định “Giữ ở 30” và “Đề xuất lên 40”. Chỉ còn “Cần Evidence” hoặc “Từ chối”."); }
    const fb = blocks.box[String(b.n)];
    if (fb) for (const k of ["SOI", "HOI", "GOIY"]) if (fb[k]) {
      const a = Object.values(BOX_AI).find(x => x.code === k);
      const fc = bx.createDiv({ cls: "ai-reply" }); const fh = fc.createDiv({ cls: "ai-reply-h" }); ico(fh, a.ic); fh.appendText(`${a.label} · AI · ${fb[k].at}`);
      fc.createDiv({ cls: "dds-pv-b", text: fb[k].body });
    }

    // AI groups
    for (const gk of ["ask", "check", "suggest"]) {
      const g = this.section(right, GROUPS[gk], gk === "suggest" ? "BẠN VẪN LÀ NGƯỜI CHỐT" : "AI hỏi vặn và đối chiếu — không viết thay");
      const grid = g.createDiv({ cls: "ai-grid" });
      for (const blk of BLOCKS.filter(x => x.group === gk)) this.aiCard(grid, blk, blocks.ins[blk.code], running);
    }

    // 15 · Kết luận của tôi
    const v = this.section(right, "Kết luận của tôi", "AI KHÔNG CHẠM · AI vặn xong sáu khối bên trên, nhưng nó không được chốt. Chốt ở đây.");
    const conf = v.createDiv({ cls: "scorerow" });
    const lab = conf.createDiv({ cls: "lab" }); lab.createEl("b", { text: "Mức độ tin cậy" }); lab.createEl("small", { text: "ghi TRƯỚC khi Chạy tất cả" });
    const dots = conf.createDiv({ cls: "dots2" });
    const val = Number(fm.confidence) || 0;
    for (let n = 1; n <= 5; n++) { const d = dots.createEl("button", { cls: `dotbtn mono ${val === n ? "on" : ""}`, text: String(n) }); d.onclick = () => this.patch({ confidence: n }); }
    conf.createSpan({ cls: "rng", text: "1 = cảm giác · 5 = đã kiểm chứng nhiều lần" });
    const verdict = getSection(this.content, 15);
    const whyTa = v.createEl("textarea", { cls: "box-ta short", attr: { placeholder: "Vì sao ở mức này? (một–hai dòng)" } });
    whyTa.value = (verdict.match(/\*\*Vì sao:\*\*\s*([\s\S]*?)(?:\n\*\*|$)/) || [])[1] || this.draftWhy || "";
    whyTa.oninput = () => { this.draftWhy = whyTa.value; };
    const decided = fm.human_review === "approved" && fm.decision;
    const dl = v.createDiv({ cls: "dec-list" });
    const evidenceOk = !!boxText(this.content, 7);
    let chosen = this.draftDecision || fm.decision || "";
    for (const d of DECISIONS) {
      const blocked = d.needsEvidence && !evidenceOk;
      const row = dl.createDiv({ cls: `dec ${chosen === d.key ? "on" : ""} ${blocked ? "blocked" : ""}` });
      const cb = row.createEl("input", { attr: { type: "checkbox" } }); cb.checked = chosen === d.key; cb.disabled = blocked;
      const txt = row.createDiv(); txt.createEl("b", { text: d.label }); txt.createEl("small", { text: blocked ? "khoá: ô 7 Bằng chứng còn trống" : d.vi });
      if (fm.ai_decision === d.key) row.createSpan({ cls: "chip ai", text: "AI đề xuất" });
      row.onclick = () => { if (blocked) return; this.draftDecision = d.key; this.render(); };
    }
    const reason = v.createEl("textarea", { cls: "box-ta short", attr: { placeholder: "Lý do quyết định (bắt buộc, ≥ 20 ký tự) — vì sao note này đi tiếp thế này?" } });
    reason.value = this.draftReason || (verdict.match(/\*\*Lý do:\*\*\s*([\s\S]*?)(?:\n\*\*|$)/) || [])[1] || "";
    reason.oninput = () => { this.draftReason = reason.value; };
    const vr = v.createDiv({ cls: "dds-rowbtn" });
    const lock = vr.createEl("button", { cls: "btn primary" }); ico(lock, "gavel"); lock.appendText(decided ? "Chốt lại" : "Chốt quyết định");
    lock.onclick = async () => {
      const dkey = this.draftDecision || fm.decision; const d = decisionOf(dkey);
      if (!d) return new Notice("Chọn một quyết định trước.");
      if (!val) return new Notice("Ghi mức độ tin cậy (1–5) trước.");
      if ((reason.value || "").trim().length < 20) return new Notice("Lý do quyết định cần ≥ 20 ký tự.");
      if (d.needsEvidence && !evidenceOk) return new Notice("Ô 7 còn trống nên không thể chọn quyết định này.");
      await this.plugin.lockDecision(this.file, d, val, whyTa.value.trim(), reason.value.trim(), !!fm.ai_run_at);
      this.draftDecision = null; this.draftReason = null; this.draftWhy = null; this.render();
    };
    if (decided) { const stamp = vr.createDiv({ cls: "stamp" }); stamp.createDiv({ text: "ĐÃ CHỐT" }); stamp.createDiv({ cls: "stamp-b", text: (decisionOf(fm.decision) || {}).label || fm.decision }); stamp.createDiv({ cls: "mono", text: String(fm.decided_at || "") }); }
    if (fm.ai_decision && decided && fm.ai_decision !== fm.decision) v.createDiv({ cls: "dds-help", text: `Anh chốt khác AI đề xuất (${(decisionOf(fm.ai_decision) || {}).label}). Đây là quyền của anh; được ghi để đo override rate.` });

    // 16 · Hành động sinh ra
    const a = this.section(right, "Hành động sinh ra", "Bảy hướng một Insight có thể đi tiếp · Tick bao nhiêu cũng được · Self và Organization chỉ là ĐỀ XUẤT, plugin không sửa bản gốc");
    const sel = new Set(asList(fm.next_actions));
    const dgrid = a.createDiv({ cls: "dir-list" });
    for (const d of DIRECTIONS) {
      const row = dgrid.createDiv({ cls: `dec ${sel.has(d.key) ? "on" : ""} ${decided ? "" : "blocked"}` });
      const cb = row.createEl("input", { attr: { type: "checkbox" } }); cb.checked = sel.has(d.key); cb.disabled = !decided;
      const txt = row.createDiv(); const bb = txt.createEl("b"); ico(bb, d.ic); bb.appendText(d.label); txt.createEl("small", { text: d.vi });
      if (asList(fm.ai_directions).includes(d.key)) row.createSpan({ cls: "chip ai", text: "AI đề xuất" });
      row.onclick = async () => { if (!decided) return new Notice("Chốt quyết định trước khi chọn hướng."); if (sel.has(d.key)) sel.delete(d.key); else sel.add(d.key); await this.patch({ next_actions: [...sel] }); };
    }
    const ar = a.createDiv({ cls: "dds-rowbtn" });
    const go = ar.createEl("button", { cls: `btn ${decided && sel.size ? "primary" : ""}` }); ico(go, decided && sel.size ? "send" : "lock"); go.appendText(`Gửi ${sel.size || ""} đề xuất đi tiếp`); go.disabled = !(decided && sel.size);
    go.onclick = () => this.plugin.sendActions(this.file).then(() => this.render());
    if (fm.actions_sent_at) { const stamp = ar.createDiv({ cls: "stamp" }); stamp.createDiv({ text: "ĐÃ CHỌN" }); stamp.createDiv({ cls: "stamp-b", text: `${sel.size} HƯỚNG` }); stamp.createDiv({ cls: "mono", text: String(fm.actions_sent_at) }); }
    const log = getSection(this.content, 16);
    if (log) a.createDiv({ cls: "dds-pv-b log", text: log });
    const rel = getSection(this.content, 17);
    if (rel) { const r = this.section(right, "Liên kết", "Mục 17"); r.createDiv({ cls: "dds-pv-b", text: rel }); }
  }
  renderSummary(right, fm, running) {
    const o = this.section(right, "Nguồn hình thành", "Tóm tắt từ nguồn nào");
    for (const s of linksOf(fm)) { const sc = o.createDiv({ cls: "ai-card src" }); sc.createDiv({ cls: "ai-code mono", text: "NGUỒN" }); sc.createDiv({ cls: "ai-title", text: s }); const f = this.app.metadataCache.getFirstLinkpathDest(s, this.file.path); const b = sc.createEl("button", { cls: "btn sm" }); ico(b, "external-link"); b.appendText("Mở Source"); b.disabled = !f; b.onclick = () => f && this.app.workspace.getLeaf("tab").openFile(f); }
    const org = getSection(this.content, 0); if (org) o.createDiv({ cls: "dds-pv-b", text: org });
    const s1 = this.section(right, "Tóm tắt nguồn", "AI viết · Nguồn NÓI GÌ — chưa phải điều anh hiểu ra");
    const sum = getSection(this.content, 1);
    s1.createDiv({ cls: "dds-pv-b", text: sum || "Chưa có. Bấm “Tóm tắt bằng Claude” ở trên." });
    for (const [n, title, hint] of [[2, "Ý chính theo tôi", "3 ý anh giữ lại, bằng lời anh"], [3, "Dùng lại khi nào", "Tình huống nào anh sẽ mở lại bản này"]]) {
      const s = this.section(right, title, `AI KHÔNG CHẠM · ${hint}`);
      const ta = s.createEl("textarea", { cls: "box-ta" }); ta.value = getSection(this.content, n); ta.disabled = !!running;
      const save = debounce(() => this.writeSection(n, ta.value).then(() => this.afterSummarySave()), 900, true);
      ta.oninput = () => save(); ta.onblur = () => this.writeSection(n, ta.value).then(() => this.afterSummarySave());
    }
  }
  renderGeneric(right, fm, t, running, blocks) {
    const o = this.section(right, "Nguồn hình thành", "");
    const org = getSection(this.content, 0); if (org) o.createDiv({ cls: "dds-pv-b", text: org });
    const s = this.section(right, "Nội dung", `AI KHÔNG CHẠM · ${t.q}`);
    const ta = s.createEl("textarea", { cls: "box-ta" }); ta.value = getSection(this.content, 1); ta.disabled = !!running;
    const save = debounce(() => this.writeSection(1, ta.value), 900, true);
    ta.oninput = () => save(); ta.onblur = () => this.writeSection(1, ta.value);
    const g = this.section(right, "AI đối chiếu", "Note liên quan, mâu thuẫn, câu hỏi");
    const body = getSection(this.content, 2); g.createDiv({ cls: "dds-pv-b", text: body || "Chưa chạy. Bấm “Đối chiếu bằng Claude”." });
  }
  aiCard(grid, blk, rec, running) {
    const c = grid.createDiv({ cls: `ai-card ${rec ? "done" : ""}` });
    const h = c.createDiv({ cls: "ai-card-h" }); h.createSpan({ cls: "ai-code mono", text: `10X_INS_${blk.code}` }); h.createSpan({ cls: `led ${rec ? "on" : ""}` });
    c.createDiv({ cls: "ai-title", text: blk.title }); c.createDiv({ cls: "ai-sub", text: blk.sub });
    const st = c.createDiv({ cls: "ai-st" });
    if (rec) { const ok = st.createSpan({ cls: "chip st-reviewed" }); ico(ok, "check"); ok.appendText("ĐÃ CHẠY"); st.createDiv({ cls: "mono ai-when", text: `Claude · ${rec.at}` }); }
    else st.createSpan({ cls: "chip", text: "chưa chạy" });
    const acts = c.createDiv({ cls: "ai-acts" });
    const k = `blk${blk.code}`;
    if (rec) { const v = acts.createEl("button", { cls: "btn sm" }); ico(v, this.expanded[k] ? "eye-off" : "eye"); v.appendText(this.expanded[k] ? "Thu gọn" : "Xem nội dung"); v.onclick = () => { this.expanded[k] = !this.expanded[k]; this.render(); }; }
    const r = acts.createEl("button", { cls: "btn sm" }); ico(r, "refresh-cw"); r.appendText(rec ? "Chạy lại khối" : "Chạy khối này"); r.disabled = !!running;
    r.onclick = () => this.plugin.runClaude(this.file, { kind: "block", code: blk.code });
    if (rec && this.expanded[k]) c.createDiv({ cls: "dds-pv-b", text: rec.body });
  }
  section(parent, title, sub) {
    const s = parent.createDiv({ cls: "dds-sec" });
    const h = s.createDiv({ cls: "dds-sec-h" }); h.createSpan({ cls: "led on" }); h.createEl("b", { text: title }); if (sub) h.createSpan({ cls: "sub", text: sub }); h.createDiv({ cls: "rule" });
    return s;
  }
  card(parent, num, title, sub) { const c = parent.createDiv({ cls: "dds-card" }); const h = c.createDiv({ cls: "dds-card-h" }); h.createSpan({ cls: "num mono", text: num }); h.createEl("b", { text: title }); if (sub) h.createSpan({ cls: "sub", text: sub }); return c; }
  text(parent, label, value, onchange) { const w = parent.createDiv({ cls: "kv" }); w.createEl("label", { text: label }); const i = w.createEl("input", { attr: { type: "text" } }); i.value = value == null ? "" : String(value); i.onchange = () => onchange(i.value.trim()); }
  select(parent, label, value, options, onchange) { const w = parent.createDiv({ cls: "kv" }); w.createEl("label", { text: label }); const s = w.createEl("select"); for (const [v, t] of options) s.createEl("option", { value: v, text: t }); s.value = value || ""; s.onchange = () => onchange(s.value); }
  async afterBoxSave() {
    const n = boxesDone(this.content);
    const fm = this.fm();
    const patch = {};
    if (Number(fm.boxes_done) !== n) patch.boxes_done = n;
    const alias = boxText(this.content, 10).split("\n")[0].trim();
    if (alias && asList(fm.aliases)[0] !== alias) patch.aliases = [alias];
    if (n === 10 && fm.status === "candidate") patch.status = "distilled";
    if (Object.keys(patch).length) await this.patch(patch);
  }
  async afterSummarySave() { const fm = this.fm(); if (fm.status === "candidate" && getSection(this.content, 2)) await this.patch({ status: "distilled" }); }
}

// ---------- settings ----------
class DistillSettingTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this; containerEl.empty();
    containerEl.createEl("h2", { text: "Distill Hub" });
    new Setting(containerEl).setName("Giao diện").setDesc("Bộ màu MindMirror (Water & Metal).").addDropdown(d => { for (const k of Object.keys(THEME_LABELS)) d.addOption(k, THEME_LABELS[k]); d.setValue(this.plugin.settings.theme).onChange(async v => { this.plugin.settings.theme = v; await this.plugin.saveSettings(); }); });
    new Setting(containerEl).setName("Hiệu ứng 3D").setDesc("Khối isometric, bóng nổi, nút có khối.").addToggle(t => t.setValue(this.plugin.settings.fx).onChange(async v => { this.plugin.settings.fx = v; await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName("Hình nét đơn do AI vẽ").setDesc("Cho phép Claude ghi một khối svg vào mục 0 và Studio vẽ lại (đã lọc script/href). Tắt thì luôn dùng hình mặc định.").addToggle(t => t.setValue(this.plugin.settings.aiSketch).onChange(async v => { this.plugin.settings.aiSketch = v; await this.plugin.saveSettings(); }));
    containerEl.createEl("h3", { text: "Claude CLI (Challenger chạy ngầm)" });
    new Setting(containerEl).setName("Đường dẫn claude").setDesc("Chạy `which claude` trong terminal để lấy đường dẫn đầy đủ.").addText(t => t.setValue(this.plugin.settings.claudePath).onChange(async v => { this.plugin.settings.claudePath = v.trim(); await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName("Thời gian tối đa (giây)").addText(t => t.setValue(String(this.plugin.settings.claudeTimeout)).onChange(async v => { const n = Number(v); if (n >= 30) { this.plugin.settings.claudeTimeout = n; await this.plugin.saveSettings(); } }));
    new Setting(containerEl).setName("Hỏi xác nhận trước khi chạy").addToggle(t => t.setValue(!this.plugin.settings.claudeConfirmed).onChange(async v => { this.plugin.settings.claudeConfirmed = !v; await this.plugin.saveSettings(); }));
  }
}

// ---------- plugin ----------
/* ---------- Reading view skin (Cmd + E) ----------
   Không di chuyển node của Obsidian. Chỉ gắn class lên từng block rồi để CSS dựng thẻ.
   Hero chèn vào .markdown-preview-sizer (ngoài vùng Obsidian quản lý block). */

function rvSections(noteType) {
  const t = typeOf(noteType);
  if (t && t.key === "insight") return INSIGHT_SECTIONS;
  if (t && t.key === "summary") return SUMMARY_SECTIONS;
  return GENERIC_SECTIONS;
}

function layerKind(layer) {
  const s = String(layer || "");
  if (s.includes("không chạm")) return "mine";
  if (s === "AI") return "ai";
  if (s.indexOf("Plugin") === 0) return "plugin";
  return "yours";
}

const LAYER_LABEL = { mine: "Của anh · AI không chạm", ai: "AI", plugin: "Plugin", yours: "Của anh" };

class ReadingSkin {
  constructor(plugin) {
    this.plugin = plugin;
    this.timers = new Map();
  }

  handle(el, ctx) {
    const cache = this.plugin.app.metadataCache.getCache(ctx.sourcePath) || {};
    const fm = ctx.frontmatter || cache.frontmatter;
    if (!fm || fm.type !== "distillation") return;
    // Lúc này el thường CHƯA gắn vào DOM nên closest() trả null — phải đợi.
    // Obsidian lại dựng preview theo từng khối khi cuộn, nên gộp lệnh rồi vẽ,
    // và vẽ thêm một lượt muộn để bắt các khối vừa dựng xong.
    const seed = ctx.containerEl || el;
    const run = () => {
      try {
        const section = seed.classList && seed.classList.contains("markdown-preview-section")
          ? seed
          : (seed.closest && seed.closest(".markdown-preview-section"));
        if (!section) return; // embed, export PDF, hover popup
        this.paint(section, fm);
      } catch (e) { console.error("[distill-hub] reading skin:", e); }
    };
    const prev = this.timers.get(seed);
    if (prev) window.clearTimeout(prev);
    this.timers.set(seed, window.setTimeout(() => {
      this.timers.delete(seed);
      run();
      window.setTimeout(run, 260);
    }, 50));
  }

  /* Obsidian dựng preview dần khi cuộn và không gọi lại post-processor sau đó,
     nên bám vào scroll của khung đọc để tô tiếp phần vừa hiện ra. */
  watch(section, fm) {
    const sc = section.closest(".markdown-preview-view");
    if (!sc || sc.dataset.ddpWatch === "1") return;
    sc.dataset.ddpWatch = "1";
    let t = null;
    const again = () => {
      if (t) window.clearTimeout(t);
      t = window.setTimeout(() => {
        t = null;
        if (!section.isConnected) return;
        const cache = this.plugin.app.metadataCache.getCache(this.plugin.app.workspace.getActiveFile()?.path || "") || {};
        try { this.paint(section, cache.frontmatter || fm); } catch (e) { console.error("[distill-hub]", e); }
      }, 120);
    };
    sc.addEventListener("scroll", again, { passive: true });
    this.plugin.registerDomEvent(sc, "mouseenter", again);
    this.plugin.register(() => sc.removeEventListener("scroll", again));
  }

  // vẽ lại cho leaf đang xem, dùng khi đổi tab / đổi layout
  repaintActive() {
    const f = this.plugin.app.workspace.getActiveFile();
    if (!f) return;
    const fm = (this.plugin.app.metadataCache.getCache(f.path) || {}).frontmatter;
    if (!fm || fm.type !== "distillation") return;
    for (const s of Array.from(document.querySelectorAll(".markdown-preview-section"))) {
      if (s.getBoundingClientRect().height > 0) { try { this.paint(s, fm); } catch (e) { console.error("[distill-hub]", e); } }
    }
  }

  paint(section, fm) {
    if (!section.isConnected) return;
    this.watch(section, fm);
    section.classList.add("dd-scope", "ddp");
    section.setAttribute("data-ddh-theme", this.plugin.settings.theme || "mid");
    // Obsidian 1.14: sizer và section thường là CÙNG một phần tử.
    const sizer = section.classList.contains("markdown-preview-sizer")
      ? section
      : (section.parentElement && section.parentElement.classList.contains("markdown-preview-sizer") ? section.parentElement : null);
    if (sizer) { sizer.classList.add("ddp-sizer"); this.hero(sizer, section, fm); }

    this.renderCaptureAnalysis(section);
    const secs = rvSections(fm.note_type);
    const byNum = new Map(secs.map(s => [s.n, s]));
    const kindOf = new Map();
    let cur = null;

    for (const node of Array.from(section.children)) {
      if (node.classList.contains("ddp-hero")) continue;
      if (node.classList.contains("frontmatter") || node.classList.contains("mod-frontmatter")) continue;

      const h2 = node.tagName === "H2" ? node : node.querySelector(":scope > h2");
      if (h2) {
        // Lần vẽ đầu đọc số từ chữ; các lần sau chữ đã bị thay nên đọc từ data-sec.
        // CHỈ tin data-sec khi node đã là header — data-sec trên thân thẻ là số của mục CHA.
        const prev = node.classList.contains("ddp-h") ? node.getAttribute("data-sec") : null;
        const m = /^\s*(\d+)\.\s*(.+?)\s*$/.exec(h2.textContent || "");
        const n = prev ? Number(prev) : (m ? Number(m[1]) : NaN);
        if (Number.isFinite(n)) {
          const spec = byNum.get(n);
          const kind = spec ? layerKind(spec.layer) : "yours";
          node.classList.remove("ddp-b", "ddp-last");
          const stale = node.querySelector(":scope > .ddp-hint");
          if (stale && !h2.querySelector(".ddp-num")) stale.remove();
          node.classList.add("ddp-h");
          node.setAttribute("data-sec", String(n));
          node.setAttribute("data-layer", kind);
          this.stampHeader(h2, n, spec, kind);
          kindOf.set(n, kind);
          cur = n;
          continue;
        }
      }

      node.classList.remove("ddp-last");
      if (cur !== null) {
        node.classList.add("ddp-b");
        node.setAttribute("data-sec", String(cur));
        node.setAttribute("data-layer", kindOf.get(cur) || "yours");
        // chú thích HTML render ra khối rỗng — không tính là "đã viết"
        node.classList.toggle("ddp-void", !(node.textContent || "").trim());
      }
    }

    // bo góc dưới cho block cuối của mỗi mục; đánh dấu mục rỗng
    for (const h of Array.from(section.querySelectorAll(".ddp-h"))) {
      const n = h.getAttribute("data-sec");
      const bodies = section.querySelectorAll(`.ddp-b[data-sec="${n}"]:not(.ddp-void)`);
      if (bodies.length) bodies[bodies.length - 1].classList.add("ddp-last");
      h.classList.toggle("ddp-empty", bodies.length === 0);
    }

    this.zones(section, fm);
  }

  /* Khối ```capture-analysis``` do Capture Hub ghi: thay JSON thô bằng bảng đọc được.
     Không xoá gì — JSON gốc gập lại trong <details>. */
  renderCaptureAnalysis(section) {
    const codes = section.querySelectorAll("pre > code.language-capture-analysis, pre > code[class*='capture-analysis']");
    for (const code of Array.from(codes)) {
      const pre = code.parentElement;
      if (!pre || pre.dataset.ddpCa === "1") continue;
      let d = null;
      try { d = JSON.parse(code.textContent); } catch (e) { continue; } // JSON hỏng thì để nguyên
      pre.dataset.ddpCa = "1";

      const wrap = createDiv({ cls: "dd-scope ddp-ca" });
      wrap.setAttribute("data-ddh-theme", this.plugin.settings.theme || "mid");

      const head = wrap.createDiv({ cls: "ddp-ca-head" });
      head.createSpan({ cls: "chip tier", text: "Claude phân tích lúc Capture" });
      if (typeof d.confidence === "number") {
        const c = head.createSpan({ cls: "chip mono", text: `tin cậy ${d.confidence}` });
        if (d.confidence >= 0.9) c.addClass("st-reviewed");
      }
      if (d.duplicate_risk) head.createSpan({ cls: "chip", text: `trùng lặp: ${d.duplicate_risk}` });
      if (d.human_review_required) head.createSpan({ cls: "chip st-developing", text: "cần anh duyệt" });

      const block = (title, build) => {
        const b = wrap.createDiv({ cls: "ddp-ca-b" });
        b.createDiv({ cls: "ddp-ca-t", text: title });
        build(b.createDiv({ cls: "ddp-ca-c" }));
      };

      if (d.summary) block("Tóm tắt", c => c.createDiv({ cls: "ddp-ca-p", text: d.summary }));

      if (Array.isArray(d.key_points) && d.key_points.length) block("Ý chính", c => {
        const ol = c.createEl("ol", { cls: "ddp-ca-ol" });
        d.key_points.forEach(x => ol.createEl("li", { text: String(x) }));
      });

      if (Array.isArray(d.quotes) && d.quotes.length) block("Câu đáng trích", c => {
        d.quotes.forEach(q => c.createDiv({ cls: "ddp-ca-q", text: `“${String(q).replace(/\\"/g, '"')}”` }));
      });

      if (Array.isArray(d.terms) && d.terms.length) block("Thuật ngữ", c => {
        d.terms.forEach(t => {
          const r = c.createDiv({ cls: "ddp-ca-row" });
          r.createSpan({ cls: "ddp-ca-k", text: t.term || "" });
          r.createSpan({ cls: "ddp-ca-v", text: t.meaning || "" });
        });
      });

      if (Array.isArray(d.quality) && d.quality.length) block("Chất lượng từng phát biểu", c => {
        d.quality.forEach(q => {
          const r = c.createDiv({ cls: "ddp-ca-claim" });
          const top = r.createDiv({ cls: "ddp-ca-claim-t" });
          top.createSpan({ cls: `ddp-tag t-${String(q.type || "").toLowerCase()}`, text: q.type || "?" });
          top.createSpan({ text: q.claim || "" });
          if (q.basis) r.createDiv({ cls: "ddp-ca-basis", text: `Căn cứ: ${q.basis}` });
        });
      });

      if (Array.isArray(d.extraction) && d.extraction.length) block("Bóc tách", c => {
        d.extraction.forEach(e => {
          const r = c.createDiv({ cls: "ddp-ca-ex" });
          r.createDiv({ cls: "ddp-ca-seg", text: e.segment || "" });
          r.createDiv({ cls: "ddp-ca-arrow", text: `→ ${e.becomes || ""}${e.destination ? " · " + e.destination : ""}` });
        });
      });

      if (d.limits) block("Giới hạn của phân tích này", c => c.createDiv({ cls: "ddp-ca-p ddp-ca-warn", text: d.limits }));

      if (d.proposed_destination || d.proposed_action) block("Đề xuất của Claude", c => {
        if (d.proposed_destination) c.createDiv({ cls: "ddp-ca-dest", text: `→ ${d.proposed_destination}` });
        if (d.proposed_action) c.createDiv({ cls: "ddp-ca-p", text: d.proposed_action });
      });

      if (Array.isArray(d.related_notes) && d.related_notes.length) block("Note liên quan", c => {
        d.related_notes.forEach(n => c.createSpan({ cls: "chip", text: String(n).replace(/^\[\[|\]\]$/g, "") }));
      });

      const det = wrap.createEl("details", { cls: "ddp-ca-raw" });
      det.createEl("summary", { text: "Xem JSON gốc" });
      det.appendChild(pre.cloneNode(true));

      pre.style.display = "none";
      pre.insertAdjacentElement("afterend", wrap);
    }
  }

  /* Gom các mục thành VÙNG có tiêu đề, theo bố cục của anh Lương.
     Không di chuyển node Obsidian — chỉ chèn tiêu đề vùng và gắn data-zone. */
  zonesFor(noteType) {
    const t = typeOf(noteType);
    if (t && t.key === "insight") return [
      { key: "origin", from: 0, to: 0, label: "NGUỒN HÌNH THÀNH", sub: "Bóc tách từ đâu · AI tóm ứng viên" },
      { key: "mine", from: 1, to: 10, label: "PHẦN BẠN VIẾT", sub: "AI KHÔNG CHẠM", tiles: true },
      { key: "ai", from: 11, to: 14, label: "AI SOI VÀ PHẢN BIỆN", sub: "AI hỏi vặn và đối chiếu — không viết thay" },
      { key: "verdict", from: 15, to: 17, label: "KẾT LUẬN VÀ HÀNH ĐỘNG", sub: "Của anh · plugin chỉ ghi theo lựa chọn của anh" },
    ];
    if (t && t.key === "summary") return [
      { key: "origin", from: 0, to: 1, label: "NGUỒN NÓI GÌ", sub: "Trung lập, chưa phải điều anh hiểu ra" },
      { key: "mine", from: 2, to: 4, label: "PHẦN BẠN VIẾT", sub: "AI KHÔNG CHẠM" },
    ];
    return [
      { key: "origin", from: 0, to: 0, label: "NGUỒN HÌNH THÀNH", sub: "Từ đâu mà có note này" },
      { key: "mine", from: 1, to: 1, label: "PHẦN BẠN VIẾT", sub: "AI KHÔNG CHẠM" },
      { key: "ai", from: 2, to: 3, label: "AI ĐỐI CHIẾU VÀ LIÊN KẾT", sub: "" },
    ];
  }

  zones(section, fm) {
    const zs = this.zonesFor(fm.note_type);
    const zoneOf = n => { for (const z of zs) if (n >= z.from && n <= z.to) return z.key; return null; };

    for (const el of Array.from(section.querySelectorAll(".ddp-h, .ddp-b"))) {
      const n = Number(el.getAttribute("data-sec"));
      const z = zoneOf(n);
      if (z) el.setAttribute("data-zone", z); else el.removeAttribute("data-zone");
    }

    for (const z of zs) {
      const first = section.querySelector(`.ddp-h[data-sec="${z.from}"]`);
      if (!first) continue;
      let bar = first.previousElementSibling;
      if (!bar || !bar.classList.contains("ddp-zone") || bar.getAttribute("data-zone") !== z.key) {
        // dọn SẠCH mọi thanh vùng cùng khoá (Obsidian dựng lại khối nên dễ sinh bản trùng)
        section.querySelectorAll(`.ddp-zone[data-zone="${z.key}"]`).forEach(n => n.remove());
        bar = createDiv({ cls: "dd-scope ddp-zone" });
        bar.setAttribute("data-zone", z.key);
        bar.setAttribute("data-ddh-theme", this.plugin.settings.theme || "mid");
        bar.createSpan({ cls: "ddp-zone-dot" });
        bar.createSpan({ cls: "ddp-zone-l", text: z.label });
        if (z.sub) bar.createSpan({ cls: "ddp-zone-s", text: z.sub });
        first.insertAdjacentElement("beforebegin", bar);
      }
    }
  }

  /* Dãy ô vuông đánh số để nhảy nhanh giữa 10 ô — như hàng ô của anh Lương. */
  tiles(section, host, z) {
    const row = host.createDiv({ cls: "ddp-tiles" });
    for (let n = z.from; n <= z.to; n++) {
      const head = section.querySelector(`.ddp-h[data-sec="${n}"]`);
      const written = !!section.querySelector(`.ddp-b[data-sec="${n}"]:not(.ddp-void)`);
      const spec = (BOXES || []).find(b => b.n === n);
      const t = row.createSpan({ cls: `ddp-tile${written ? " on" : ""}${head ? "" : " off"}`, text: String(n) });
      t.setAttribute("title", spec ? `${n}. ${spec.title}${written ? "" : " — chưa viết"}` : String(n));
      if (head) t.onclick = () => head.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    const done = Array.from({ length: z.to - z.from + 1 }, (_, i) => z.from + i)
      .filter(n => section.querySelector(`.ddp-b[data-sec="${n}"]:not(.ddp-void)`)).length;
    row.createSpan({ cls: "ddp-tiles-l mono", text: `${done} / ${z.to - z.from + 1} ô đã viết` });
  }

  stampHeader(h2, n, spec, kind) {
    if (h2.querySelector(".ddp-num")) return;
    const txt = (h2.textContent || "").replace(/^\s*\d+\.\s*/, "");
    h2.textContent = "";
    const num = h2.createSpan({ cls: "ddp-num", text: String(n) });
    num.setAttribute("aria-hidden", "true");
    h2.createSpan({ cls: "ddp-t", text: txt });
    h2.createSpan({ cls: `ddp-layer l-${kind}`, text: LAYER_LABEL[kind] });
    if (spec && spec.hint) {
      const hint = h2.parentElement.createDiv({ cls: "ddp-hint", text: spec.hint });
      hint.setAttribute("data-sec", String(n));
    }
  }

  hero(sizer, section, fm) {
    const old = sizer.querySelector(":scope > .ddp-hero");
    if (old) old.remove();
    const hero = createDiv({ cls: "dd-scope ddp-hero" });
    hero.setAttribute("data-ddh-theme", this.plugin.settings.theme || "mid");
    // đặt sau khối header mặc định của Obsidian (pusher / mod-header), trước block nội dung đầu tiên
    const after = sizer.querySelector(":scope > .mod-header") || sizer.querySelector(":scope > .markdown-preview-pusher");
    if (sizer === section && after) after.insertAdjacentElement("afterend", hero);
    else if (sizer === section) sizer.prepend(hero);
    else sizer.insertBefore(hero, section);

    const t = typeOf(fm.note_type) || typeOf("insight");
    const folder = t ? t.folder.split(" (")[0] : "";
    const st = (STATUSES || []).find(s => s.key === fm.status);

    const top = hero.createDiv({ cls: "ddp-hero-top" });
    top.createSpan({ cls: "chip tier", text: `30 DISTILLATION${folder ? " · " + folder : ""}` });
    if (st) top.createSpan({ cls: `chip st-${st.key}`, text: `${st.label} — ${st.vi}` });
    if (t && t.key === "insight") {
      top.createSpan({ cls: "chip mono", text: `${Number(fm.boxes_done || 0)}/10 ô` });
    }
    if (Number(fm.confidence)) top.createSpan({ cls: "chip mono", text: `tin cậy ${fm.confidence}/5` });

    hero.createEl("h1", { cls: "ddp-hero-h", text: String(fm.title || "").trim() || "(chưa có câu phát biểu)" });
    hero.createDiv({ cls: "ddp-hero-q", text: t ? t.q : "" });
    hero.createDiv({
      cls: "ddp-hero-tag",
      text: "Đọc nhiều không làm nên trí tuệ. Chỉ khi anh diễn đạt lại bằng ngôn ngữ riêng, tri thức mới thật sự thuộc về anh.",
    });

    if (t && t.key === "insight") {
      // dãy ô số thay cho hàng đèn: vừa báo tiến độ vừa bấm nhảy được.
      // đặt trong hero vì hero không bị Obsidian huỷ khi cuộn
      const zMine = this.zonesFor(fm.note_type).find(z => z.tiles);
      if (zMine) this.tiles(section, hero, zMine);
    }

    const btns = hero.createDiv({ cls: "hbtns" });
    const file = this.plugin.app.workspace.getActiveFile();
    const studio = btns.createEl("button", { cls: "btn sm primary", text: "Mở Distill Studio" });
    studio.onclick = () => { const f = this.plugin.app.workspace.getActiveFile(); if (f) this.plugin.openStudio(f); };
    const board = btns.createEl("button", { cls: "btn sm", text: "Board" });
    board.onclick = () => this.plugin.openBoard();
    const edit = btns.createEl("button", { cls: "btn sm", text: "Sửa Markdown (Cmd E)" });
    edit.onclick = () => this.plugin.app.commands.executeCommandById("markdown:toggle-preview");
    void file;
  }
}

module.exports = class DoconDistillHub extends Plugin {
  async onload() {
    this.settings = Object.assign({}, SETTINGS_DEFAULT, await this.loadData());
    this.running = new Map(); this.lastRun = new Map();
    this.registerView(BOARD_VIEW, leaf => new DistillBoardView(leaf, this));
    this.registerView(STUDIO_VIEW, leaf => new DistillStudioView(leaf, this));
    this.addSettingTab(new DistillSettingTab(this.app, this));
    this.skin = new ReadingSkin(this);
    this.registerMarkdownPostProcessor((el, ctx) => this.skin.handle(el, ctx));
    const repaint = () => window.setTimeout(() => this.skin.repaintActive(), 120);
    this.registerEvent(this.app.workspace.on("layout-change", repaint));
    this.registerEvent(this.app.workspace.on("active-leaf-change", repaint));
    this.registerEvent(this.app.metadataCache.on("changed", repaint));
    this.registerEvent(this.app.workspace.on("css-change", () => this.refreshThemes()));
    this.addRibbonIcon("flask-conical", "Distill Board", () => this.openBoard());
    this.addCommand({ id: "open-distill-board", name: "Mở Distill Board", callback: () => this.openBoard() });
    this.addCommand({ id: "create-from-source", name: "Tạo note Distillation từ Source", callback: () => new CreateDistillModal(this.app, this, { mode: "source" }).open() });
    this.addCommand({ id: "create-from-experience", name: "Tạo Insight từ trải nghiệm", callback: () => new CreateDistillModal(this.app, this, { mode: "experience" }).open() });
    this.addCommand({ id: "setup-folders", name: "Tạo 10 thư mục Distillation", callback: () => this.setupFolders() });
    const withFile = (id, name, fn) => this.addCommand({ id, name, checkCallback: check => { const f = this.app.workspace.getActiveFile(); if (!f || f.extension !== "md") return false; if (!check) fn(f); return true; } });
    withFile("open-distill-studio", "Mở Distill Studio cho note đang mở", f => this.openStudio(f));
    withFile("normalize-stub", "Chuẩn hoá stub Distillation đang mở thành Insight", f => this.normalize(f).then(nf => nf && this.openStudio(nf)));
    withFile("run-all", "Chạy tất cả khối AI cho Insight đang mở", f => this.runClaude(f, { kind: "all" }));
    withFile("distill-from-source", "Tạo Insight từ Source đang mở", f => new CreateDistillModal(this.app, this, { mode: "source", sourceName: f.basename }).open());
    withFile("copy-prompt", "Sao chép prompt Chạy tất cả cho Claude", async f => { const fm = this.fmOf(f); await navigator.clipboard.writeText(jobPrompt(f, fm, { kind: "all" }, null, this.settings)); new Notice("Đã sao chép prompt."); });
  }
  onunload() { this.app.workspace.detachLeavesOfType(BOARD_VIEW); this.app.workspace.detachLeavesOfType(STUDIO_VIEW); }
  async saveSettings() { await this.saveData(this.settings); this.refreshThemes(); }
  themeName() { if (this.settings.theme === "auto") return document.body.classList.contains("theme-dark") ? "dark" : "light"; return ["mid", "dark", "light"].includes(this.settings.theme) ? this.settings.theme : "mid"; }
  applyTheme(el) { el.addClass("dd-scope"); el.setAttribute("data-ddh-theme", this.themeName()); el.setAttribute("data-ddh-fx", this.settings.fx ? "on" : "off"); }
  refreshThemes() { for (const type of [BOARD_VIEW, STUDIO_VIEW]) for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view && leaf.view.contentEl) this.applyTheme(leaf.view.contentEl); }
  logoUrl() { return this.app.vault.adapter.getResourcePath(normalizePath(`${this.app.vault.configDir}/plugins/${this.manifest.id}/emblem.png`)); }
  fmOf(file) { const c = this.app.metadataCache.getFileCache(file); return (c && c.frontmatter) || {}; }
  isDistill(file) { return this.fmOf(file).type === "distillation"; }
  sourceFiles() {
    const prefix = normalizePath(SOURCES_FOLDER) + "/";
    return this.app.vault.getMarkdownFiles().filter(f => f.path.startsWith(prefix) && this.fmOf(f).type === "source").sort((a, b) => b.stat.mtime - a.stat.mtime);
  }
  collect() {
    const prefix = normalizePath(DISTILL_ROOT) + "/";
    const out = [];
    for (const file of this.app.vault.getMarkdownFiles()) { if (!file.path.startsWith(prefix)) continue; const fm = this.fmOf(file); if (fm.type !== "distillation") continue; out.push({ file, fm }); }
    return out;
  }
  buckets(items) {
    const b = { candidate: [], waitAi: [], waitVerdict: [], decidedWeek: [], needEvidence: [], promotion: [], stale: [], summaries: [], stub: [] };
    for (const it of items) {
      const fm = it.fm;
      if (!fm.note_type) { b.stub.push(it); continue; }
      if (fm.note_type === "summary") b.summaries.push(it);
      const ins = fm.note_type === "insight";
      const decided = fm.human_review === "approved";
      if (ins && !decided && Number(fm.boxes_done || 0) < 10) b.candidate.push(it);
      if (ins && !decided && Number(fm.boxes_done || 0) >= 10 && Number(fm.confidence) && !fm.ai_run_at) b.waitAi.push(it);
      if (ins && !decided && fm.ai_run_at) b.waitVerdict.push(it);
      if (decided && daysSince(fm.decided_at) <= 7) b.decidedWeek.push(it);
      if (fm.decision === "need-evidence" && fm.status !== "archived") b.needEvidence.push(it);
      if (String(fm.promotion_status || "").startsWith("promote")) b.promotion.push(it);
      if (!["promoted", "archived"].includes(fm.status) && daysSince(fm.updated || fm.created, it.file.stat.mtime) > 60) b.stale.push(it);
    }
    return b;
  }
  runGate(fm, content) {
    const missing = [];
    const n = boxesDone(content);
    if (n < 10) missing.push(`còn ${10 - n}/10 ô chưa viết`);
    if (!Number(fm.confidence)) missing.push("chưa ghi mức độ tin cậy");
    return { ok: missing.length === 0, missing };
  }
  async openBoard() { const existing = this.app.workspace.getLeavesOfType(BOARD_VIEW)[0]; const leaf = existing || this.app.workspace.getLeaf("tab"); if (!existing) await leaf.setViewState({ type: BOARD_VIEW, active: true }); this.app.workspace.revealLeaf(leaf); }
  async openStudio(file) {
    let leaf = this.app.workspace.getLeavesOfType(STUDIO_VIEW)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf("tab"); await leaf.setViewState({ type: STUDIO_VIEW, active: true }); }
    if (leaf.view && leaf.view.setFile) await leaf.view.setFile(file);
    this.app.workspace.revealLeaf(leaf);
  }
  refreshStudio() { for (const leaf of this.app.workspace.getLeavesOfType(STUDIO_VIEW)) if (leaf.view && leaf.view.render) leaf.view.render(); }
  async setupFolders() {
    try { for (const t of NOTE_TYPES) await ensureFolder(this.app, `${DISTILL_ROOT}/${t.folder}`); await ensureFolder(this.app, `${DISTILL_ROOT}/${REVIEWS_FOLDER}`); new Notice("Đã tạo 10 thư mục Distillation."); }
    catch (e) { console.error(e); new Notice("Lỗi tạo thư mục: " + e.message); }
  }
  async createNote(d) {
    const t = typeOf(d.noteType) || typeOf("insight");
    const folder = `${DISTILL_ROOT}/${t.folder}`;
    await ensureFolder(this.app, folder);
    const base = safeName(d.title) || t.label;
    const path = await uniquePath(this.app, folder, base);
    const file = await this.app.vault.create(path, buildNote(d));
    for (const s of d.sourceNotes || []) await this.backlinkSource(s, file, t.label);
    new Notice(`Đã tạo ${t.label}: ${file.basename}`);
    return file;
  }
  async backlinkSource(name, file, label) {
    try {
      const src = this.app.metadataCache.getFirstLinkpathDest(name, file.path);
      if (!src) return;
      let c = await this.app.vault.read(src);
      const line = `- [[${file.basename}]] (${label}, ${today()})`;
      if (c.includes(`[[${file.basename}]]`)) return;
      if (findSection(c, 13)) c = appendToSection(c, 13, line, [{ n: 13, title: "Distilled Notes Created (Ghi chú đã tạo từ nguồn)", layer: "Liên kết", hint: "" }]);
      else c = c.replace(/\s*$/, "\n\n") + "## Distilled Notes Created\n" + line + "\n";
      await this.app.vault.modify(src, c);
    } catch (e) { console.warn("backlink", e); }
  }
  async normalize(file, quiet) {
    try {
      const fm0 = this.fmOf(file);
      if (fm0.type !== "distillation") { if (!quiet) new Notice("Note này không phải type: distillation."); return null; }
      if (fm0.note_type) { if (!quiet) new Notice("Note đã có khung."); return file; }
      const old = await this.app.vault.read(file);
      // hạ cấp tiêu đề cũ (## INSIGHT …) thành chữ đậm để không phá khung "## N."
      const body = old.replace(/^---[\s\S]*?\n---\s*/, "").trim().replace(/^#{1,6}\s+(.*)$/gm, "**$1**");
      const links = linksOf(fm0);
      if (!links.length) for (const m of body.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) { const f = this.app.metadataCache.getFirstLinkpathDest(m[1], file.path); if (f && this.fmOf(f).type === "source") links.push(m[1]); }
      const title = file.basename.replace(/^Insight\s*[—-]\s*/, "");
      const d = { noteType: "insight", title, originType: links.length ? "source" : "capture", originDetail: "", sourceNotes: [...new Set(links)], why: "", oldBody: body };
      const fresh = buildNote(d);
      await this.app.vault.modify(file, fresh);
      await this.app.fileManager.processFrontMatter(file, fm => { if (fm0.created) fm.created = fm0.created; fm.source = fm0.source || ""; });
      const folder = `${DISTILL_ROOT}/${typeOf("insight").folder}`;
      await ensureFolder(this.app, folder);
      const target = await uniquePath(this.app, folder, safeName(file.basename));
      if (normalizePath(file.path) !== target) await this.app.fileManager.renameFile(file, target);
      if (!quiet) new Notice(`Đã chuẩn hoá ${file.basename}: thêm khung 18 mục, nội dung cũ giữ ở mục 0.`);
      return file;
    } catch (e) { console.error(e); new Notice("Lỗi chuẩn hoá: " + e.message); return null; }
  }
  async lockDecision(file, d, confidence, why, reason, aiRan) {
    const content = await this.app.vault.read(file);
    const lines = [`**Mức độ tin cậy:** ${confidence}/5`, `**Vì sao:** ${why || "(chưa ghi)"}`, `**Quyết định:** ${d.key} — ${d.label} (${d.vi})`, `**Lý do:** ${reason}`, `**Đã chốt:** ${nowStamp()}${aiRan ? "" : " · chốt không qua AI"}`];
    const next = setSectionText(content, 15, lines.join("\n"), INSIGHT_SECTIONS);
    await this.app.vault.modify(file, next);
    await this.app.fileManager.processFrontMatter(file, fm => {
      fm.confidence = confidence; fm.decision = d.key; fm.decided_at = nowStamp(); fm.human_review = "approved"; fm.status = d.status;
      fm.promotion_status = d.promotion || (d.key === "need-evidence" ? "keep-developing" : d.key === "reject" ? "archive" : "not-reviewed");
      fm.updated = nowStamp();
    });
    new Notice(`ĐÃ CHỐT: ${d.label}.`);
  }
  async makeDirectionStub(file, key) {
    const fm = this.fmOf(file);
    const d = DIRECTIONS.find(x => x.key === key);
    const content = await this.app.vault.read(file);
    const st = boxText(content, 1) || fm.title || file.basename;
    const own = boxText(content, 2);
    const link = `[[${file.basename}]]`;
    const srcs = linksOf(fm).map(s => `[[${s}]]`).join(", ") || "(không có Source chính thức)";
    const name = safeName(fm.title || file.basename);
    let folder, prefix, body;
    if (key === "evidence") { folder = EVIDENCE_FOLDER; prefix = "Evidence"; body = `---\ntype: evidence\nstatus: draft\ninsight: ${yq(link)}\nsource: ${yq(srcs)}\ncreated: ${yq(nowStamp())}\n---\n\n## Claim cần kiểm chứng\n${st}\n\n## Dữ liệu / trích dẫn (trang, link, timestamp, con số)\n\n\n## Nguồn\n- ${srcs}\n\n## Dùng để kiểm chứng\n- ${link}\n`; }
    else if (key === "framework") { folder = FRAMEWORKS_FOLDER; prefix = "Framework"; body = `---\ntype: framework\nstatus: proposed\nversion: 0.1\nproblem: ""\nevidence: []\ninsight: ${yq(link)}\ncreated: ${yq(nowStamp())}\n---\n\n## Vấn đề nó giải\n\n\n## Insight gốc\n- ${link}\n${st}\n\n## Thành phần\n- \n\n## Quy trình\n1. \n\n## Bằng chứng đã có\n- \n`; }
    else if (key === "project") { folder = PROJECTS_FOLDER; prefix = "Project"; body = `---\ntype: project\nstatus: idea\ndomain: []\ninsight: ${yq(link)}\ncreated: ${yq(nowStamp())}\n---\n\n## Kết quả mong muốn\n\n\n## Việc phải làm\n- [ ] \n\n## Insight gốc\n- ${link}\n${st}\n`; }
    else if (key === "content") { folder = CONTENT_FOLDER; prefix = "Content"; body = `---\ntype: content\nstatus: draft\nchannel: ""\ninsight: ${yq(link)}\ncreated: ${yq(nowStamp())}\n---\n\n## Ý chính (từ Insight)\n${st}\n\n${own}\n\n## Dàn ý\n1. \n\n## Insight gốc\n- ${link}\n`; }
    else { await this.appendAction(file, `- [ ] ${today()} · ${d.label} — ${d.vi}: ______`); return null; }
    await ensureFolder(this.app, folder);
    const path = await uniquePath(this.app, folder, `${prefix} — ${name}`);
    const stub = await this.app.vault.create(path, body);
    await this.appendAction(file, `- [x] ${today()} · ${d.label} → [[${stub.basename}]]`);
    new Notice(`Đã tạo ${stub.basename}`);
    return stub;
  }
  async appendAction(file, line) { let c = await this.app.vault.read(file); c = appendToSection(c, 16, line, INSIGHT_SECTIONS); await this.app.vault.modify(file, c); }
  async sendActions(file) {
    try {
      const fm = this.fmOf(file);
      if (fm.human_review !== "approved") return new Notice("Chốt quyết định trước.");
      const keys = asList(fm.next_actions);
      if (!keys.length) return new Notice("Tick ít nhất một hướng.");
      const content = await this.app.vault.read(file);
      const done = getSection(content, 16);
      let n = 0;
      for (const k of keys) {
        const d = DIRECTIONS.find(x => x.key === k); if (!d) continue;
        if (done.includes(`· ${d.label} `) || done.includes(`· ${d.label}:`)) continue;
        await this.makeDirectionStub(file, k); n++;
      }
      await this.app.fileManager.processFrontMatter(file, f => { f.actions_sent_at = nowStamp(); f.updated = nowStamp(); if (f.status === "reviewed" && keys.some(k => DIRECTIONS.find(x => x.key === k && x.stub))) f.status = "developing"; });
      for (const s of linksOf(fm)) await this.backlinkSource(s, file, "Insight");
      new Notice(n ? `Đã gửi ${n} đề xuất đi tiếp.` : "Các hướng đã được gửi trước đó.");
    } catch (e) { console.error(e); new Notice("Lỗi: " + e.message); }
  }
  cancelClaude(file) { const r = this.running.get(file.path); if (r && r.proc) { r.cancelled = true; try { r.proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } } }
  runClaude(file, job) {
    if (this.running.has(file.path)) return new Notice("Claude đang chạy trên note này.");
    const go = () => this.doRunClaude(file, job);
    if (!this.settings.claudeConfirmed) new ClaudeConfirmModal(this.app, this, async () => { this.settings.claudeConfirmed = true; await this.saveData(this.settings); go(); }).open();
    else go();
  }
  async doRunClaude(file, job) {
    let cp; try { cp = require("child_process"); } catch (e) { return new Notice("Chỉ chạy được trên Obsidian máy tính."); }
    const base = this.app.vault.adapter.getBasePath && this.app.vault.adapter.getBasePath();
    if (!base) return new Notice("Không xác định được thư mục vault.");
    const bin = this.settings.claudePath; if (!bin) return new Notice("Chưa đặt đường dẫn claude trong Cài đặt.");
    const fs = require("fs"), os = require("os"), path = require("path");
    const fmBefore = JSON.parse(JSON.stringify(this.fmOf(file)));
    const frame = frameOf(fmBefore.note_type);
    const before = await this.app.vault.read(file);
    try { const dir = normalizePath(`${this.app.vault.configDir}/plugins/${this.manifest.id}/backups`); if (!(await this.app.vault.adapter.exists(dir))) await this.app.vault.adapter.mkdir(dir); await this.app.vault.adapter.write(`${dir}/${safeName(file.basename)} ${Date.now()}.md`, before); } catch (e) { console.warn("backup", e); }
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "docon-distill-"));
    const work = path.join(workDir, "note.md");
    const startedAt = nowStamp();
    const rec = { startedAt, proc: null, cancelled: false, job: job.kind === "box" ? `${BOX_AI[job.ai].label} ô ${job.box}` : job.kind === "block" ? `khối ${job.code}` : job.kind === "all" ? "8 khối" : job.kind };
    this.running.set(file.path, rec); this.refreshStudio();
    new Notice(`Claude bắt đầu (${rec.job}). Có thể mất 1–3 phút.`);
    fs.writeFileSync(work, before, "utf8");
    const args = ["-p", "--permission-mode", "dontAsk", "--no-session-persistence", "--add-dir", base, "--allowedTools", "Read", `Edit(/${work})`];
    const env = Object.assign({}, process.env, { PATH: `${process.env.PATH || ""}:/usr/local/bin:/opt/homebrew/bin:${(process.env.HOME || "")}/.local/bin` });
    let stderr = "", stdout = "", timedOut = false;
    const finish = async (code, err) => {
      clearTimeout(timer); this.running.delete(file.path);
      try {
        let after = before; try { after = fs.readFileSync(work, "utf8"); } catch (e) { /* không đọc được */ }
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
        const nowReal = await this.app.vault.read(file);
        if (nowReal !== before && after !== before) {
          new Notice("Anh đã sửa note trong lúc Claude chạy nên em KHÔNG ghi đè. Kết quả giữ ở “Claude đã trả lời gì?”.");
          this.lastRun.set(file.path, { at: nowStamp(), wrote: false, failed: true, reply: "(Note đã đổi trong lúc chạy. Bản Claude sửa:)\n" + after.slice(0, 1500) });
          this.refreshStudio(); return;
        }
        // khôi phục frontmatter nguyên bản + vùng cấm
        const fmBlock = (before.match(/^---[\s\S]*?\n---\s*\n?/) || [""])[0];
        let merged = after.replace(/^---[\s\S]*?\n---\s*\n?/, "");
        merged = fmBlock + merged;
        const res = restoreProtected(before, merged, frame.protectedSecs, frame.sections);
        const wrote = aiWrote(before, res.content, frame.aiSecs);
        if (res.content !== nowReal) await this.app.vault.modify(file, res.content);
        const failed = !!(err || code !== 0 || rec.cancelled || timedOut);
        this.lastRun.set(file.path, { at: nowStamp(), wrote, failed, reply: (stdout || stderr || "").trim() });
        if (wrote) {
          const blocks = parseBlocks(res.content);
          const fields = parseAiFields(blocks);
          await this.app.fileManager.processFrontMatter(file, fm => {
            for (const k of Object.keys(fm)) if (!(k in fmBefore)) delete fm[k];
            for (const k of Object.keys(fmBefore)) fm[k] = fmBefore[k];
            fm.updated = nowStamp();
            if (fmBefore.note_type === "insight") {
              fm.ai_blocks = BLOCKS.filter(b => blocks.ins[b.code]).map(b => b.code);
              if (job.kind === "all" || job.kind === "block") fm.ai_run_at = nowStamp();
              Object.assign(fm, fields);
            } else if (fmBefore.note_type === "summary") fm.summary_done = !!getSection(res.content, 1);
          });
        }
        const warn = res.restored.length ? ` Đã khôi phục mục ${res.restored.join(", ")} vì Claude chạm vào vùng cấm.` : "";
        if (rec.cancelled) new Notice("Đã dừng Claude." + warn);
        else if (timedOut) new Notice("Claude quá thời gian, đã dừng." + warn);
        else if (err) new Notice("Không chạy được Claude: " + err.message + ". Kiểm tra đường dẫn trong Cài đặt." + warn);
        else if (code !== 0) new Notice(`Claude lỗi (mã ${code}): ${(stderr || stdout).slice(0, 200)}` + warn);
        else if (!wrote) new Notice("Claude chạy xong nhưng KHÔNG ghi gì. Xem “Claude đã trả lời gì?” trong Studio." + warn);
        else new Notice(`Claude xong (${rec.job}) và đã ghi vào note.` + warn);
      } catch (e) { console.error(e); new Notice("Lỗi sau khi chạy Claude: " + e.message); }
      this.refreshStudio();
    };
    let proc; try { proc = cp.spawn(bin, args, { cwd: base, env }); } catch (e) { return finish(-1, e); }
    rec.proc = proc;
    const timer = setTimeout(() => { timedOut = true; try { proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } }, Math.max(30, Number(this.settings.claudeTimeout) || 300) * 1000);
    proc.stdout.on("data", d => { stdout += d; }); proc.stderr.on("data", d => { stderr += d; });
    proc.on("error", e => finish(-1, e)); proc.on("close", code => finish(code, null));
    proc.stdin.on("error", () => { /* bỏ qua EPIPE */ });
    proc.stdin.end(jobPrompt(file, fmBefore, job, work, this.settings));
  }
};

module.exports._test = { ReadingSkin, rvSections, layerKind, buildNote, buildFrontmatter, findSection, getSection, rawSection, setRawSection, setSectionText, appendToSection, restoreProtected, aiWrote, boxesDone, boxText, parseBlocks, parseAiFields, svgOf, sanitizeSvg, defaultSketch, jobPrompt, blockInstruction, boxInstruction, linksOf, frameOf, safeName, NOTE_TYPES, STATUSES, BOXES, BLOCKS, DECISIONS, DIRECTIONS, INSIGHT_SECTIONS, SUMMARY_SECTIONS, GENERIC_SECTIONS, FRAMES, DistillBoardView, DistillStudioView, CreateDistillModal, DistillSettingTab, DISTILL_ROOT };

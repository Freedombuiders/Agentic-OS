"use strict";
const { Plugin, PluginSettingTab, Setting, ItemView, Modal, Notice, TFile, normalizePath, debounce, setIcon } = require("obsidian");

const LIBRARY_VIEW = "docon-source-library";
const STUDIO_VIEW = "docon-source-studio";
const SOURCES_FOLDER = "2 REFINE (Tinh Lọc)/01 Sources (Nguồn)";
const DISTILL_FOLDER = "2 REFINE (Tinh Lọc)/02 Distillation (Tinh Luyện)";
const EVIDENCE_FOLDER = "2 REFINE (Tinh Lọc)/03 Evidence (Bằng Chứng)";
const ASSETS_ROOT = "5 EQUIP (Hộp Công Cụ)/Attachments (Tệp Đính Kèm)/_ASSETS";
const ASSET_KINDS = ["PDFs", "Images", "Videos", "Audio", "Others"];

const SOURCE_TYPES = [
  { key: "book", folder: "01 Books (Sách)", label: "Books", vi: "Sách", ic: "book-open", help: "1 cuốn = 1 Source Master Note; thêm chapter note nếu thật sự cần." },
  { key: "course", folder: "02 Courses (Khóa học)", label: "Courses", vi: "Khóa học", ic: "graduation-cap", help: "Master Source Note cho cả khóa, module note cho phần lớn. Đừng tạo 1 note cho mỗi video 5 phút." },
  { key: "youtube", folder: "03 YouTube (Video)", label: "YouTube", vi: "Video", ic: "youtube", help: "Chỉ tạo khi video thật sự đáng tham chiếu lâu dài. Chỉ để xem sau → để ở Capture." },
  { key: "podcast", folder: "04 Podcasts (Podcast)", label: "Podcasts", vi: "Podcast", ic: "mic", help: "Ghi chủ đề, khách mời, thời lượng, link, ngày phát hành; đánh dấu timestamp quan trọng." },
  { key: "article", folder: "05 Articles (Bài viết)", label: "Articles", vi: "Bài viết", ic: "newspaper", help: "Ghi rõ tác giả, nền tảng, ngày đăng. Chỉ đọc sau → để ở Capture." },
  { key: "research-paper", folder: "06 Research Papers (Nghiên cứu)", label: "Research Papers", vi: "Nghiên cứu học thuật", ic: "flask-conical", help: "Cần metadata kỹ: tác giả, năm, publisher, methodology, sample, limitation, DOI/link." },
  { key: "social-media", folder: "07 Social Media (Mạng xã hội)", label: "Social Media", vi: "Mạng xã hội", ic: "message-circle", help: "Chỉ khi là nội dung anh thực sự nghiên cứu. Ghi tác giả, nền tảng, ngày đăng, bối cảnh." },
  { key: "expert", folder: "08 Experts (Chuyên gia)", label: "Experts", vi: "Chuyên gia", ic: "user", help: "Ghi bối cảnh, chủ đề, vai trò của chuyên gia; thường là nguồn có góc nhìn thực tiễn." },
  { key: "event", folder: "09 Events and Workshops (Sự kiện)", label: "Events and Workshops", vi: "Sự kiện và hội thảo", ic: "calendar", help: "Ghi tên sự kiện, thời gian, diễn giả, chủ đề; đính kèm slide, tài liệu." },
  { key: "meeting", folder: "10 Meetings (Cuộc họp)", label: "Meetings", vi: "Cuộc họp", ic: "users", help: "Chỉ vào Sources nếu họp chứa tri thức hoặc quyết định cần tham chiếu lâu dài. Họp thường ngày ở Daily/Business." },
  { key: "ai-conversation", folder: "11 AI Conversations (Hội thoại AI)", label: "AI Conversations", vi: "Hội thoại AI", ic: "bot", help: "Chỉ lưu cuộc hội thoại có giá trị nghiên cứu/chiến lược/tạo IP. Ghi mục tiêu, chủ đề, bối cảnh." },
  { key: "internal-document", folder: "12 Internal Documents (Tài liệu nội bộ)", label: "Internal Documents", vi: "Tài liệu nội bộ", ic: "file-text", help: "Báo cáo chiến lược, SOP, sales script, proposal… Ghi loại tài liệu, phiên bản, ngày, bối cảnh sử dụng." },
  { key: "customer-interview", folder: "13 Customer Interviews (Phỏng vấn khách hàng)", label: "Customer Interviews", vi: "Phỏng vấn khách hàng", ic: "messages-square", help: "Bảo toàn transcript và lời nói nguyên văn. Đừng để AI làm sạch đến mức mất Voice of Customer." },
  { key: "market-report", folder: "14 Market Reports (Báo cáo thị trường)", label: "Market Reports", vi: "Báo cáo thị trường", ic: "bar-chart-3", help: "Ghi đơn vị phát hành, năm, phạm vi, phương pháp, các chỉ số chính. Thường dùng làm evidence." },
  { key: "other", folder: "15 Other Sources (Nguồn khác)", label: "Other Sources", vi: "Nguồn khác", ic: "paperclip", help: "Nguồn không thuộc các nhóm trên nhưng có giá trị. Luôn ghi rõ bối cảnh và lý do lưu." },
];

const STATUSES = [
  { key: "new", label: "New", vi: "Mới thu thập", ic: "inbox", cls: "dsh-st-new" },
  { key: "processing", label: "Processing", vi: "Chờ Claude xử lý", ic: "loader", cls: "dsh-st-processing" },
  { key: "processed", label: "Processed", vi: "Đã xử lý", ic: "file-text", cls: "dsh-st-processed" },
  { key: "distilled", label: "Distilled", vi: "Đã tách tri thức", ic: "lightbulb", cls: "dsh-st-distilled" },
  { key: "reference", label: "Reference", vi: "Tài liệu tham chiếu", ic: "bookmark", cls: "dsh-st-reference" },
  { key: "archived", label: "Archived", vi: "Lưu trữ", ic: "archive", cls: "dsh-st-archived" },
];

const REVIEW_QUESTIONS = [
  { q: "AI hiểu nguồn đúng chưa?", h: "Chủ đề, mục tiêu và nội dung chính của nguồn có được nắm đúng không?" },
  { q: "Luận điểm chính có đúng không?", h: "Các luận điểm quan trọng có được tóm tắt chính xác không?" },
  { q: "Có bỏ mất context (bối cảnh) không?", h: "Thời điểm, đối tượng, mục đích của nguồn có được giữ không?" },
  { q: "Insight nào thực sự có giá trị?", h: "Insight nào đáng giữ, dùng được cho công việc, framework hoặc quyết định?" },
  { q: "Nguồn có bias gì?", h: "Thiên lệch, hạn chế, góc nhìn một chiều?" },
  { q: "Có đáng giữ lâu dài không?", h: "Nguồn này có giá trị tham chiếu trong tương lai không?" },
  { q: "Có cần thêm nguồn đối lập không?", h: "Nên tìm nguồn khác để cân bằng góc nhìn không?" },
];

const SCORES = [
  { key: "source_quality", label: "Quality", vi: "Chất lượng cấu trúc", lo: "1 = Rất kém", hi: "5 = Rất tốt" },
  { key: "reliability", label: "Reliability", vi: "Mức độ đáng tin", lo: "1 = Ít đáng tin", hi: "5 = Rất đáng tin" },
  { key: "relevance", label: "Relevance", vi: "Mức độ liên quan", lo: "1 = Ít liên quan", hi: "5 = Rất liên quan" },
];

const NEXT_ACTIONS = [
  { id: "none", ic: "skip-forward", label: "No Action", vi: "Chưa cần làm gì lúc này", gated: false },
  { id: "distill", ic: "lightbulb", label: "Distill", vi: "Tạo Insight trong 30 Distillation", gated: true, primary: true },
  { id: "evidence", ic: "bar-chart-3", label: "Create Evidence", vi: "Tạo ghi chú bằng chứng", gated: true },
  { id: "insight", ic: "sparkles", label: "Create Insight", vi: "Thêm một insight nữa", gated: true },
  { id: "compare", ic: "scale", label: "Compare", vi: "So sánh với nguồn khác", gated: false },
  { id: "synthesize", ic: "layers", label: "Synthesize", vi: "Tổng hợp với các nguồn khác", gated: true },
  { id: "reference", ic: "bookmark", label: "Reference", vi: "Giữ làm tài liệu tham chiếu", gated: false },
  { id: "archive", ic: "archive", label: "Archive", vi: "Lưu trữ để tham chiếu sau (không di chuyển file)", gated: false },
];

const SECTIONS = [
  { n: 1, title: "Source Identity (Nhận dạng nguồn)", layer: "Lớp 1 · Provenance", hint: "Nguồn này là gì? Ai tạo? Xuất bản ở đâu? Khi nào?" },
  { n: 2, title: "Why This Source Matters (Vì sao giữ nguồn này)", layer: "Lớp 1 · Provenance", hint: "Vì sao tôi quyết định giữ nguồn này?" },
  { n: 3, title: "Context (Bối cảnh)", layer: "Lớp 1 · Provenance", hint: "Nguồn được tạo trong bối cảnh nào?" },
  { n: 4, title: "Original Content / Raw Notes (Nội dung gốc / Ghi chú nguyên bản)", layer: "Lớp 2 · Source Content", hint: "Nội dung gốc hoặc ghi chú nguyên bản. KHÔNG sửa, KHÔNG diễn giải." },
  { n: 5, title: "Source Summary (Tóm tắt nguồn)", layer: "Lớp 2 · Source Content", hint: "Nguồn nói gì? Trung lập, gắn với nguồn này." },
  { n: 6, title: "Core Arguments (Luận điểm chính)", layer: "Lớp 2 · Source Content", hint: "Các luận điểm cốt lõi của tác giả." },
  { n: 7, title: "Key Highlights (Điểm quan trọng)", layer: "Lớp 2 · Source Content", hint: "Những đoạn, số liệu, ví dụ, case study quan trọng." },
  { n: 8, title: "What I Agree With (Điều tôi đồng ý)", layer: "Lớp 3 · Interpretation", hint: "Của anh. AI không viết phần này." },
  { n: 9, title: "What I Disagree With (Điều tôi phản biện)", layer: "Lớp 3 · Interpretation", hint: "Của anh. AI không viết phần này." },
  { n: 10, title: "Questions (Câu hỏi)", layer: "Lớp 3 · Interpretation", hint: "Các câu hỏi nguồn làm phát sinh. Của anh." },
  { n: 11, title: "Limitations / Bias (Hạn chế / Thiên lệch)", layer: "Lớp 3 · Interpretation", hint: "Hạn chế, thiên lệch hoặc điểm cần thận trọng." },
  { n: 12, title: "AI Analysis (Phân tích của AI)", layer: "AI", hint: "Phân tích, góc nhìn, gợi ý của AI. Ghi rõ *(AI)*." },
  { n: 13, title: "Distilled Notes Created (Ghi chú đã tạo từ nguồn)", layer: "Liên kết", hint: "Link tới Insight, Evidence, Synthesis đã tạo." },
  { n: 14, title: "Related Knowledge (Tri thức liên quan)", layer: "Liên kết", hint: "Principle, Concept liên quan." },
  { n: 15, title: "Related Frameworks (Framework liên quan)", layer: "Liên kết", hint: "Framework liên quan." },
  { n: 16, title: "Next Action (Hành động tiếp theo)", layer: "Hành động", hint: "Nhật ký các hành động đã chọn." },
];


const SETTINGS_DEFAULT = { theme: "mid", fx: true, claudePath: "claude", claudeConfirmed: false, claudeTimeout: 300 };
const PROTECTED_SECTIONS = [4, 8, 9, 10];
const PROTECTED_FM = ["source_quality", "reliability", "relevance", "review_checks", "human_review", "next_action"];
const THEME_LABELS = { mid: "Indigo × Silver (trung tính) — mặc định", dark: "Deep Indigo (nền tối)", light: "Soft Pearl (nền sáng)", auto: "Tự động theo Obsidian (tối → Deep Indigo, sáng → Soft Pearl)" };

function ico(parent, name, cls) { const el = parent.createSpan({ cls: "ds-ic" + (cls ? " " + cls : "") }); setIcon(el, name); return el; }
function isoSvg() {
  const cx = 96, W = 78, H = 31, T = 11;
  const slab = (cy, base) => {
    const top = `${cx - W},${cy} ${cx},${cy - H} ${cx + W},${cy} ${cx},${cy + H}`;
    const left = `${cx - W},${cy} ${cx},${cy + H} ${cx},${cy + H + T} ${cx - W},${cy + T}`;
    const right = `${cx + W},${cy} ${cx},${cy + H} ${cx},${cy + H + T} ${cx + W},${cy + T}`;
    return `<polygon points="${left}" style="fill:color-mix(in srgb,${base} 100%,#000 10%)"/>` +
      `<polygon points="${right}" style="fill:color-mix(in srgb,${base} 100%,#000 38%)"/>` +
      `<polygon points="${top}" style="fill:color-mix(in srgb,${base} 100%,#fff 22%);stroke:color-mix(in srgb,${base} 100%,#fff 55%);stroke-width:.8"/>`;
  };
  return `<svg class="iso" viewBox="0 0 400 138" xmlns="http://www.w3.org/2000/svg">` +
    `<ellipse cx="${cx}" cy="124" rx="92" ry="12" style="fill:var(--stage)"/>` +
    slab(96, "var(--l1)") + slab(66, "var(--l2)") + slab(36, "var(--l3)") +
    `<g transform="translate(${cx},6)"><polygon points="0,-9 8,0 0,9 -8,0" style="fill:var(--amber)"/><polygon points="0,-9 8,0 0,0" style="fill:#fff;opacity:.35"/><polygon points="0,9 8,0 0,0" style="fill:#000;opacity:.18"/></g>` +
    `<g class="leader"><path d="M${cx + W + 4},36 H196"/><path d="M${cx + W + 4},66 H196"/><path d="M${cx + W + 4},96 H196"/></g>` +
    `<g class="lbl"><text x="204" y="40"><tspan class="k">L3 </tspan><tspan class="v">INTERPRETATION</tspan></text>` +
    `<text x="204" y="70"><tspan class="k">L2 </tspan><tspan class="v">SOURCE CONTENT</tspan></text>` +
    `<text x="204" y="100"><tspan class="k">L1 </tspan><tspan class="v">PROVENANCE</tspan></text></g></svg>`;
}
function mountSvg(parent, str) {
  const doc = new DOMParser().parseFromString(str, "image/svg+xml");
  parent.appendChild(document.importNode(doc.documentElement, true));
}

// ---------- helpers ----------
function pad(n) { return String(n).padStart(2, "0"); }
function today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function nowStamp() { const d = new Date(); return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function safeName(text) {
  const clean = String(text || "").replace(/[\\/:*?"<>|#^[\]\n\r]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > 80 ? clean.slice(0, 80).trim() : clean;
}
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function yq(v) { return JSON.stringify(String(v == null ? "" : v)); }
function yarr(arr) { return "[" + (arr || []).map(yq).join(", ") + "]"; }
function splitList(s) { return String(s || "").split(/[,;\n]/).map(x => x.trim()).filter(Boolean); }
function typeOf(key) { return SOURCE_TYPES.find(t => t.key === key) || null; }
function statusOf(key) { return STATUSES.find(s => s.key === key) || null; }
function parseDate(value) {
  if (!value) return null;
  const m = String(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
function ageDays(file, fm) {
  const d = parseDate(fm && fm.created) || new Date(file.stat.ctime);
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
}
function assetKind(name) {
  const ext = String(name).split(".").pop().toLowerCase();
  if (ext === "pdf") return "PDFs";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "heic"].includes(ext)) return "Images";
  if (["mp4", "mov", "mkv", "webm", "avi"].includes(ext)) return "Videos";
  if (["mp3", "m4a", "wav", "ogg", "aac", "flac"].includes(ext)) return "Audio";
  return "Others";
}
function scoreVal(v) { const n = Number(v); return n >= 1 && n <= 5 ? n : 0; }
function checksOf(fm) { return Array.isArray(fm && fm.review_checks) ? fm.review_checks.map(Number).filter(n => n >= 1 && n <= 7) : []; }
function reviewGate(fm) {
  const missing = [];
  const checks = checksOf(fm);
  if (checks.length < 7) missing.push(`còn ${7 - checks.length}/7 câu hỏi duyệt`);
  const noScore = SCORES.filter(s => !scoreVal(fm && fm[s.key])).map(s => s.label);
  if (noScore.length) missing.push("thiếu điểm " + noScore.join(", "));
  return { ok: missing.length === 0, missing };
}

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
function getSection(content, n) {
  const s = findSection(content, n);
  return s ? content.slice(s.bodyStart, s.end).replace(/<!--[\s\S]*?-->/g, "").trim() : "";
}
function appendToSection(content, n, line) {
  const s = findSection(content, n);
  if (!s) return content.replace(/\s*$/, "\n\n") + sectionBlock(SECTIONS[n - 1]) + line + "\n";
  const body = content.slice(s.bodyStart, s.end).replace(/\s*$/, "");
  return content.slice(0, s.bodyStart) + body + (body ? "\n" : "") + line + "\n\n" + content.slice(s.end).replace(/^\s*/, "");
}
function sectionBlock(sec) {
  return `## ${sec.n}. ${sec.title}\n<!-- ${sec.layer} · ${sec.hint} -->\n`;
}

function buildNote(d) {
  const t = typeOf(d.sourceType) || typeOf("other");
  const fm = [
    "---",
    "type: source",
    `source_type: ${t.key}`,
    "status: new",
    `title: ${yq(d.title)}`,
    `author: ${yq(d.author)}`,
    `organization: ${yq(d.organization)}`,
    `published_date: ${yq(d.publishedDate)}`,
    `consumed_date: ${yq(d.consumedDate || today())}`,
    `source_url: ${yq(d.url)}`,
    `asset_link: ${yq(d.assetLink)}`,
    `topics: ${yarr(d.topics)}`,
    "related_entities: []",
    "related_projects: []",
    "related_frameworks: []",
    "ai_processing: not-processed",
    "human_review: pending",
    "review_checks: []",
    "source_quality: ",
    "reliability: ",
    "relevance: ",
    'next_action: ""',
    `origin: ${d.origin || "direct"}`,
    `created: ${yq(nowStamp())}`,
    "---",
    "",
    `# ${d.title}`,
    "",
  ].join("\n");
  const body = SECTIONS.map(sec => {
    let text = sectionBlock(sec);
    if (sec.n === 1) {
      const lines = [`- Loại: ${t.label} (${t.vi})`];
      if (d.author) lines.push(`- Tác giả: ${d.author}`);
      if (d.organization) lines.push(`- Tổ chức / nơi xuất bản: ${d.organization}`);
      if (d.publishedDate) lines.push(`- Ngày xuất bản: ${d.publishedDate}`);
      lines.push(`- Ngày tôi xem/đọc: ${d.consumedDate || today()}`);
      if (d.url) lines.push(`- Link: ${d.url}`);
      if (d.assetName) lines.push(`- File gốc: ![[${d.assetName}]]`);
      text += lines.join("\n") + "\n";
    } else if (sec.n === 2) {
      text += (d.why || "") + "\n";
    } else if (sec.n === 16) {
      text += `- [ ] ${today()} · Nguồn mới, chờ xử lý\n`;
    }
    return text;
  }).join("\n");
  return fm + body;
}

function aiPrompt(file) {
  return [
    `Xử lý Source: [[${file.basename}]] (đường dẫn: ${file.path}).`,
    "",
    "Vai trò: Research Assistant (trợ lý nghiên cứu), không phải người phán quyết.",
    "",
    "Việc cần làm:",
    "1. Đọc nguồn (tải nội dung link/transcript nếu có trong note). Chuẩn hóa metadata thiếu trong frontmatter (author, organization, published_date, topics, related_entities).",
    "2. Viết ngắn, trung lập, bám sát nguồn vào mục 5 (Source Summary) và mục 6 (Core Arguments).",
    "3. Tìm mâu thuẫn trong nguồn hoặc với note khác trong vault; ghi vào mục 12 (AI Analysis), kèm insight candidate, evidence tiềm năng, framework liên quan. Đánh dấu *(AI)*.",
    "4. Tìm note tương tự đã có; ghi vào mục 14 và 15 dạng [[link]].",
    "5. Đề xuất hạn chế/thiên lệch ở mục 11, đánh dấu *(AI)*.",
    "6. Xong thì đặt ai_processing: processed và status: processed.",
    "",
    "KHÔNG làm: tuyên bố nguồn đúng/sai; nâng claim thành Principle; đánh giá tác giả tuyệt đối; sửa hay diễn giải mục 4 (nội dung gốc); xóa transcript; tạo Framework chính thức; viết hoặc sửa mục 8, 9, 10 (của anh); đặt điểm source_quality/reliability/relevance; xóa hay di chuyển file.",
    "",
    "Kết thúc: báo ngắn gọn đã ghi vào những mục nào. AI gợi ý, anh suy nghĩ, anh quyết định.",
  ].join("\n");
}

function rawSection(content, n) {
  const s = findSection(content, n);
  return s ? content.slice(s.bodyStart, s.end) : null;
}
function setRawSection(content, n, raw) {
  const s = findSection(content, n);
  if (!s) return content.replace(/\s*$/, "\n\n") + sectionBlock(SECTIONS[n - 1]) + (raw || "") + "\n";
  return content.slice(0, s.bodyStart) + raw + content.slice(s.end);
}
function restoreProtected(before, after) {
  const restored = [];
  let out = after;
  for (const n of PROTECTED_SECTIONS) {
    const a = rawSection(before, n);
    if (a === null) continue;
    const b = rawSection(out, n);
    if (b === null || b.trim() !== a.trim()) { out = setRawSection(out, n, a); restored.push(n); }
  }
  return { content: out, restored };
}
const AI_SECTIONS = [5, 6, 11, 12, 14, 15];
function aiWrote(before, after) {
  return AI_SECTIONS.some(n => (rawSection(before, n) || "").replace(/<!--[\s\S]*?-->/g, "").trim() !== (rawSection(after, n) || "").replace(/<!--[\s\S]*?-->/g, "").trim());
}
function cliPrompt(file, fm, work) {
  const asset = fm && fm.asset_link ? `\n\nFile gốc của nguồn: ${fm.asset_link} (tìm file này trong vault, thường ở thư mục Attachments/_ASSETS, và đọc nó). Link nguồn: ${fm.source_url || "(không có)"}. Nếu note chưa có nội dung ở mục 4 thì dựa vào file gốc và link nguồn.` : "";
  return aiPrompt(file) + asset + "\n\nBẠN ĐANG CHẠY NGẦM TRONG PLUGIN. Bản làm việc của note \"" + file.path + "\" nằm ở: " + (work || file.path) + ". Hãy đọc và CHỈ sửa file làm việc đó (nó là bản sao; plugin sẽ tự gộp phần anh ghi hợp lệ về note thật). Được đọc vault để tham khảo, KHÔNG sửa file nào khác, không tạo/xóa/đổi tên. Không hỏi lại; làm xong thì dừng.";
}

async function ensureFolder(app, path) {
  const parts = normalizePath(path).split("/");
  let cur = "";
  for (const p of parts) {
    cur = cur ? cur + "/" + p : p;
    if (!(await app.vault.adapter.exists(cur))) await app.vault.createFolder(cur);
  }
}
async function uniquePath(app, folder, base) {
  let path = normalizePath(`${folder}/${base}.md`);
  let i = 2;
  while (await app.vault.adapter.exists(path)) { path = normalizePath(`${folder}/${base} ${i}.md`); i++; }
  return path;
}
async function uniqueBinaryPath(app, folder, name) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let path = normalizePath(`${folder}/${name}`);
  let i = 2;
  while (await app.vault.adapter.exists(path)) { path = normalizePath(`${folder}/${stem} ${i}${ext}`); i++; }
  return path;
}

// ---------- create modal ----------
class CreateSourceModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.sel = "book";
    this.fields = {};
    this.file = null;
  }
  onOpen() {
    this.plugin.applyTheme(this.modalEl);
    this.modalEl.addClass("dso-modal");
    const root = this.contentEl.createDiv({ cls: "dso" });
    root.createEl("h1", { text: "Tạo Source mới" });
    root.createDiv({ cls: "dso-lead", text: "Đường 2: nguồn đã rõ, có chủ đích nghiên cứu, chắc chắn sẽ tham chiếu lại. Chưa chắc giá trị → để ở Capture." });

    root.createDiv({ cls: "dso-group-title", text: "01 · LOẠI NGUỒN" });
    const grid = root.createDiv({ cls: "dso-types" });
    this.helpEl = root.createDiv({ cls: "dso-help" });
    this.chips = {};
    for (const t of SOURCE_TYPES) {
      const chip = grid.createDiv({ cls: "dso-chip" });
      ico(chip, t.ic);
      chip.createSpan({ cls: "dso-chip-t", text: t.label });
      chip.createSpan({ cls: "dso-chip-v", text: t.vi });
      chip.onclick = () => this.select(t.key);
      this.chips[t.key] = chip;
    }

    root.createDiv({ cls: "dso-group-title", text: "02 · NGUỒN GỐC (PROVENANCE)" });
    this.field(root, "title", "Tên nguồn *", "Ví dụ: Atomic Habits", true);
    const row1 = root.createDiv({ cls: "dso-row" });
    this.field(row1, "author", "Tác giả", "James Clear");
    this.field(row1, "organization", "Tổ chức / nơi xuất bản", "Penguin, YouTube…");
    const row2 = root.createDiv({ cls: "dso-row" });
    this.field(row2, "publishedDate", "Ngày xuất bản", "2018 hoặc 2018-10-16");
    this.field(row2, "consumedDate", "Ngày tôi xem/đọc", today(), false, today());
    this.field(root, "url", "Link nguồn", "https://… hoặc DOI");
    this.field(root, "topics", "Chủ đề (phân tách bằng dấu phẩy)", "thói quen, hệ thống");

    root.createDiv({ cls: "dso-group-title", text: "03 · VÌ SAO GIỮ NGUỒN NÀY? *" });
    const whyWrap = root.createDiv({ cls: "dso-field dso-why" });
    this.whyEl = whyWrap.createEl("textarea", { attr: { placeholder: "Vì sao tôi quyết định giữ nguồn này làm tài liệu tham chiếu?" } });

    root.createDiv({ cls: "dso-group-title", text: "04 · FILE GỐC (không bắt buộc)" });
    const fileRow = root.createDiv({ cls: "dso-field" });
    const input = fileRow.createEl("input", { attr: { type: "file" } });
    this.fileInfo = fileRow.createDiv({ cls: "dso-help", text: `File sẽ được chép vào ${ASSETS_ROOT}/… và link trong note.` });
    input.onchange = () => {
      this.file = input.files && input.files[0] ? input.files[0] : null;
      this.fileInfo.setText(this.file ? `${this.file.name} → ${ASSETS_ROOT}/${assetKind(this.file.name)}/` : "");
    };

    this.errEl = root.createDiv({ cls: "dso-err" });
    const foot = root.createDiv({ cls: "dso-foot" });
    this.destEl = foot.createDiv({ cls: "dso-dest" });
    const btns = foot.createDiv({ cls: "dso-btns" });
    const cancel = btns.createEl("button", { text: "Hủy", cls: "btn" });
    cancel.onclick = () => this.close();
    const save = btns.createEl("button", { text: "Tạo Source", cls: "btn primary" });
    save.onclick = () => this.save(save);
    this.select(this.sel);
  }
  field(parent, key, label, placeholder, focus, value) {
    const wrap = parent.createDiv({ cls: "dso-field" });
    wrap.createEl("label", { text: label });
    const input = wrap.createEl("input", { attr: { type: "text", placeholder: placeholder || "" } });
    if (value) input.value = value;
    input.oninput = () => { this.fields[key] = input.value; };
    this.fields[key] = value || "";
    if (focus) setTimeout(() => input.focus(), 50);
  }
  select(key) {
    this.sel = key;
    for (const k of Object.keys(this.chips)) this.chips[k].toggleClass("dso-on", k === key);
    const t = typeOf(key);
    this.helpEl.setText(t.help);
    this.destEl.empty();
    this.destEl.appendText("Sẽ lưu vào: ");
    this.destEl.createEl("b", { text: `01 Sources / ${t.folder}` });
  }
  err(msg) { this.errEl.setText(msg); this.errEl.addClass("dso-show"); }
  async save(btn) {
    const f = this.fields;
    const why = this.whyEl.value.trim();
    if (!(f.title || "").trim()) return this.err("Thiếu tên nguồn.");
    if (!(f.author || "").trim() && !(f.organization || "").trim() && !(f.url || "").trim()) return this.err("Cần ít nhất một xuất xứ: tác giả, tổ chức hoặc link.");
    if (!why) return this.err("Thiếu 'Vì sao giữ nguồn này' (luôn bắt buộc).");
    btn.disabled = true;
    try {
      const file = await this.plugin.createSource({
        sourceType: this.sel, title: f.title.trim(), author: (f.author || "").trim(), organization: (f.organization || "").trim(),
        publishedDate: (f.publishedDate || "").trim(), consumedDate: (f.consumedDate || "").trim(), url: (f.url || "").trim(),
        topics: splitList(f.topics), why, attachment: this.file,
      });
      this.close();
      await this.plugin.openStudio(file);
    } catch (e) {
      console.error(e);
      btn.disabled = false;
      this.err("Lỗi khi tạo Source: " + (e && e.message ? e.message : e));
    }
  }
  onClose() { this.contentEl.empty(); }
}

// ---------- library view ----------
class SourceLibraryView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.typeFilter = "all";
    this.statusFilter = "all";
    this.query = "";
    this.refresh = debounce(() => this.render(), 400, true);
  }
  getViewType() { return LIBRARY_VIEW; }
  getDisplayText() { return "Source Library"; }
  getIcon() { return "library"; }
  async onOpen() {
    this.registerEvent(this.app.metadataCache.on("changed", () => this.refresh()));
    this.registerEvent(this.app.vault.on("create", () => this.refresh()));
    this.registerEvent(this.app.vault.on("delete", () => this.refresh()));
    this.registerEvent(this.app.vault.on("rename", () => this.refresh()));
    this.render();
  }
  collect() {
    const prefix = normalizePath(SOURCES_FOLDER) + "/";
    const out = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (!file.path.startsWith(prefix)) continue;
      const cache = this.app.metadataCache.getFileCache(file);
      const fm = cache && cache.frontmatter;
      if (!fm || fm.type !== "source") continue;
      out.push({ file, fm });
    }
    return out;
  }
  render() {
    const root = this.contentEl;
    root.empty();
    root.addClass("dsh-root");
    this.plugin.applyTheme(root);
    const items = this.collect();

    // header
    const head = root.createDiv({ cls: "dsh-head" });
    const logoWrap = head.createDiv({ cls: "logo3d" });
    const logo = logoWrap.createDiv({ cls: "logo" });
    logo.createEl("img", { attr: { src: this.plugin.logoUrl(), alt: "MindMirror" } });
    const refl = logoWrap.createDiv({ cls: "refl" });
    refl.style.backgroundImage = `url("${this.plugin.logoUrl()}")`;
    const title = head.createDiv({ cls: "dsh-title" });
    title.createDiv({ cls: "eyebrow", text: "20 Sources · Official Source Library" });
    title.createEl("h2", { text: "Source Library" });
    title.createDiv({ cls: "dsh-sub", text: "Nguồn thực sự nói gì? Tôi quay lại kiểm tra ở đâu?" });
    const hb = title.createDiv({ cls: "hbtns" });
    const setup = hb.createEl("button", { cls: "btn sm" });
    ico(setup, "folder"); setup.appendText("Tạo thư mục 15 loại");
    setup.onclick = () => this.plugin.setupFolders();
    const add = hb.createEl("button", { cls: "btn sm primary" });
    ico(add, "plus"); add.appendText("Tạo Source");
    add.onclick = () => new CreateSourceModal(this.app, this.plugin).open();
    mountSvg(head.createDiv({ cls: "stage" }), isoSvg());

    // stats
    const counts = {};
    for (const s of STATUSES) counts[s.key] = 0;
    let noReview = 0, noScore = 0, stale = 0;
    for (const { file, fm } of items) {
      const st = statusOf(fm.status) ? fm.status : "new";
      counts[st]++;
      if (fm.human_review !== "reviewed") noReview++;
      if (!SCORES.every(s => scoreVal(fm[s.key]))) noScore++;
      if ((st === "new" || st === "processing") && ageDays(file, fm) > 14) stale++;
    }
    const total = items.length || 1;
    const stats = root.createDiv({ cls: "dsh-stats" });
    this.stat(stats, items.length, "Tổng Source", "trong 01 Sources", "layers", "", 100);
    for (const s of STATUSES) {
      this.stat(stats, counts[s.key], s.label, s.vi, s.ic, s.key === "distilled" ? "insight" : "", (counts[s.key] / total) * 100,
        () => { this.statusFilter = this.statusFilter === s.key ? "all" : s.key; this.render(); }, this.statusFilter === s.key);
    }
    this.stat(stats, noReview, "Chưa duyệt", "Human Review pending", "check", noReview ? "attn" : "ok");
    this.stat(stats, noScore, "Chưa chấm điểm", "thiếu Q / R / R", "bar-chart-3", noScore ? "attn" : "ok");
    this.stat(stats, stale, "Quá 14 ngày", "new / processing", "loader", stale ? "attn" : "ok");

    // filters
    const bar = root.createDiv({ cls: "dsh-bar" });
    const f1 = bar.createDiv({ cls: "field grow" });
    ico(f1, "search");
    const search = f1.createEl("input", { attr: { type: "text", placeholder: "Tìm theo tên, tác giả, chủ đề…" } });
    search.value = this.query;
    search.oninput = () => { this.query = search.value; this.renderList(listEl, items); };
    const f2 = bar.createDiv({ cls: "field" });
    const sel = f2.createEl("select");
    sel.createEl("option", { value: "all", text: "Tất cả loại nguồn" });
    for (const t of SOURCE_TYPES) sel.createEl("option", { value: t.key, text: `${t.label} (${t.vi})` });
    sel.createEl("option", { value: "none", text: "Chưa phân loại" });
    sel.value = this.typeFilter;
    sel.onchange = () => { this.typeFilter = sel.value; this.renderList(listEl, items); };
    if (this.statusFilter !== "all") {
      const clear = bar.createEl("button", { text: `Bỏ lọc: ${statusOf(this.statusFilter).label} ✕`, cls: "btn sm" });
      clear.style.height = "36px";
      clear.onclick = () => { this.statusFilter = "all"; this.render(); };
    }

    const listEl = root.createDiv({ cls: "dsh-section" });
    this.renderList(listEl, items);
  }
  stat(parent, value, label, hint, icon, cls, pct, onclick, active) {
    const card = parent.createDiv({ cls: `dsh-stat ${cls || ""} ${active ? "dsh-active" : ""}` });
    const top = card.createDiv({ cls: "dsh-stat-top" });
    top.createSpan({ text: label });
    ico(top, icon);
    card.createDiv({ cls: "dsh-stat-value mono", text: String(value) });
    card.createDiv({ cls: "dsh-stat-hint", text: hint });
    if (pct != null) card.createDiv({ cls: "bar" }).style.width = `${Math.max(2, Math.min(100, pct))}%`;
    if (onclick) { card.addClass("dsh-click"); card.onclick = onclick; }
  }
  renderList(el, items) {
    el.empty();
    const q = this.query.trim().toLowerCase();
    const list = items.filter(({ file, fm }) => {
      if (this.statusFilter !== "all" && (statusOf(fm.status) ? fm.status : "new") !== this.statusFilter) return false;
      if (this.typeFilter === "none" && typeOf(fm.source_type)) return false;
      if (this.typeFilter !== "all" && this.typeFilter !== "none" && fm.source_type !== this.typeFilter) return false;
      if (q) {
        const hay = [file.basename, fm.title, fm.author, fm.organization, Array.isArray(fm.topics) ? fm.topics.join(" ") : fm.topics].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.file.stat.mtime - a.file.stat.mtime);

    const head = el.createDiv({ cls: "sec-h" });
    head.createEl("b", { text: "Nguồn gần đây" });
    head.createSpan({ cls: "mono", text: `${list.length} / ${items.length}` });
    if (!list.length) {
      el.createDiv({ cls: "dsh-empty", text: items.length ? "Không có Source nào khớp bộ lọc." : "Chưa có Source nào. Bấm “Tạo Source” để bắt đầu." });
      return;
    }
    const grid = el.createDiv({ cls: "dsh-grid" });
    for (const { file, fm } of list) this.card(grid, file, fm);
  }
  card(grid, file, fm) {
    const t = typeOf(fm.source_type);
    const st = statusOf(fm.status) || statusOf("new");
    const card = grid.createDiv({ cls: "dsh-card" });
    const top = card.createDiv({ cls: "dsh-card-top" });
    ico(top.createDiv({ cls: "tico" }), t ? t.ic : "file-question");
    const name = top.createDiv({ cls: "dsh-card-title", text: fm.title || file.basename });
    const sub = [fm.author, t ? t.label : "Chưa phân loại"].filter(Boolean).join(" · ");
    name.createEl("small", { text: sub });
    name.onclick = () => this.app.workspace.getLeaf(false).openFile(file);
    const chip = top.createSpan({ cls: `chip ${st.key}` });
    chip.createEl("i");
    chip.appendText(st.label);

    const meta = card.createDiv({ cls: "dsh-meta" });
    if (fm.published_date) meta.createSpan({ cls: "mono", text: String(fm.published_date) });
    if (fm.organization) meta.createSpan({ text: String(fm.organization) });
    const scores = meta.createDiv({ cls: "dsh-scores" });
    for (const s of SCORES) {
      const v = scoreVal(fm[s.key]);
      scores.createSpan({ cls: `score mono ${v ? "" : "empty"}`, text: `${s.label[0]} ${v || "–"}` });
    }

    const meta2 = card.createDiv({ cls: "dsh-meta" });
    const checks = checksOf(fm).length;
    const reviewed = fm.human_review === "reviewed";
    const rev = meta2.createSpan({ cls: `rev ${reviewed ? "ok" : ""}` });
    ico(rev, reviewed ? "check" : "loader");
    let revText = reviewed ? "Đã duyệt" : checks ? `${checks}/7 câu đã duyệt` : "Chưa duyệt";
    if (!t) revText += " · cần Chuẩn hóa";
    rev.appendText(revText);
    const days = ageDays(file, fm);
    meta2.createSpan({ cls: "mono age", text: days === 0 ? "hôm nay" : `${days} ngày` });

    const actions = card.createDiv({ cls: "dsh-card-actions" });
    const open = actions.createEl("button", { text: "Mở note", cls: "btn sm" });
    open.onclick = () => this.app.workspace.getLeaf(false).openFile(file);
    const studio = actions.createEl("button", { text: "Source Studio", cls: "btn sm primary" });
    studio.onclick = () => this.plugin.openStudio(file);
  }
}

// ---------- studio view ----------
class SourceStudioView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.file = null;
    this.refresh = debounce(() => this.render(), 300, true);
  }
  getViewType() { return STUDIO_VIEW; }
  getDisplayText() { return this.file ? `Studio · ${this.file.basename}` : "Source Studio"; }
  getIcon() { return "microscope"; }
  async onOpen() {
    this.registerEvent(this.app.metadataCache.on("changed", f => { if (this.file && f.path === this.file.path) this.refresh(); }));
    this.registerEvent(this.app.vault.on("modify", f => { if (this.file && f.path === this.file.path) this.refresh(); }));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
      const f = this.app.workspace.getActiveFile();
      if (f && (!this.file || f.path !== this.file.path) && this.plugin.isSource(f)) this.setFile(f);
    }));
    this.render();
  }
  setFile(file) { this.file = file; if (this.leaf.updateHeader) this.leaf.updateHeader(); this.render(); }
  fm() {
    const cache = this.file && this.app.metadataCache.getFileCache(this.file);
    return (cache && cache.frontmatter) || {};
  }
  async patch(obj) {
    await this.app.fileManager.processFrontMatter(this.file, fm => { Object.assign(fm, obj); });
  }
  render() {
    const root = this.contentEl;
    root.empty();
    root.addClass("dss-root");
    this.plugin.applyTheme(root);
    if (!this.file) {
      root.createDiv({ cls: "dsh-empty", text: "Mở một Source Note rồi chạy lệnh “Mở Source Studio cho note đang mở”, hoặc bấm “Source Studio” trong Source Library." });
      return;
    }
    const fm = this.fm();
    const app = root.createDiv({ cls: "dss-app" });

    const head = app.createDiv({ cls: "dss-head" });
    const hl = head.createDiv({ cls: "grow" });
    hl.createDiv({ cls: "eyebrow", text: "Source Studio" });
    const h = hl.createEl("h2", { text: fm.title || this.file.basename });
    h.onclick = () => this.app.workspace.getLeaf(false).openFile(this.file);
    const running = this.plugin.running.has(this.file.path);
    if (running) {
      const stop = head.createEl("button", { cls: "btn sm" });
      ico(stop, "square"); stop.appendText("Dừng Claude");
      stop.onclick = () => this.plugin.cancelClaude(this.file);
    } else {
      const run = head.createEl("button", { cls: "btn sm primary" });
      ico(run, "sparkles"); run.appendText("Phân tích bằng Claude");
      run.onclick = () => this.plugin.runClaude(this.file);
    }
    const copy = head.createEl("button", { cls: "btn sm" });
    ico(copy, "copy"); copy.appendText("Prompt cho Claude");
    copy.onclick = () => this.copyPrompt();
    const norm = head.createEl("button", { cls: "btn sm" });
    ico(norm, "hammer"); norm.appendText("Chuẩn hóa");
    norm.onclick = async () => { await this.plugin.normalize(this.file); this.render(); };

    if (this.plugin.running.has(this.file.path)) {
      const info = this.plugin.running.get(this.file.path);
      const b = app.createDiv({ cls: "dss-warn" });
      ico(b, "loader");
      b.appendText(` Claude đang phân tích thật (từ ${info.startedAt}). Đừng sửa note này cho tới khi xong.`);
    }
    if (fm.type !== "source") {
      app.createDiv({ cls: "dss-warn", text: "Note này chưa có type: source. Bấm “Chuẩn hóa” để thêm khung Source (không xóa nội dung có sẵn)." });
      return;
    }

    // 01 provenance
    const p = this.card(app, "01", "Nguồn gốc", "Provenance · Ai nói? Ở đâu? Khi nào?");
    const g = p.createDiv({ cls: "prov" });
    this.select(g, "Loại nguồn", fm.source_type, [["", "Chưa phân loại"], ...SOURCE_TYPES.map(t => [t.key, `${t.label} (${t.vi})`])], v => this.patch({ source_type: v }));
    this.text(g, "Tác giả", fm.author, v => this.patch({ author: v }));
    this.text(g, "Tổ chức / nơi xuất bản", fm.organization, v => this.patch({ organization: v }));
    this.text(g, "Ngày xuất bản", fm.published_date, v => this.patch({ published_date: v }));
    this.text(g, "Ngày tôi xem/đọc", fm.consumed_date, v => this.patch({ consumed_date: v }));
    this.text(g, "Link nguồn", fm.source_url, v => this.patch({ source_url: v }));

    // 02 lifecycle
    const s = this.card(app, "02", "Vòng đời", "new → archived");
    const steps = s.createDiv({ cls: "steps" });
    const cur = statusOf(fm.status) ? fm.status : "new";
    const curIdx = STATUSES.findIndex(x => x.key === cur);
    STATUSES.forEach((st, i) => {
      const b = steps.createDiv({ cls: `step ${i < curIdx ? "done" : ""} ${i === curIdx ? "on" : ""}` });
      ico(b.createDiv({ cls: "pt" }), st.ic);
      b.createEl("b", { text: st.label });
      b.createEl("small", { text: st.vi });
      b.onclick = async () => { await this.patch({ status: st.key }); };
    });
    const ai = s.createDiv({ cls: "prov" });
    ai.style.marginTop = "12px";
    this.select(ai, "AI xử lý", fm.ai_processing || "not-processed", [["not-processed", "Chưa xử lý"], ["processing", "Chờ / đang chạy Claude"], ["processed", "Đã xử lý"]], v => this.patch({ ai_processing: v }));

    // AI preview
    this.previewCard(app);
    const lr = this.plugin.lastRun.get(this.file.path);
    if (lr && (!lr.wrote || lr.failed)) {
      const c = this.card(app, "!", "Claude đã trả lời gì?", `Lần chạy lúc ${lr.at} · ${lr.failed ? "lỗi" : "không ghi vào note"}`);
      c.createDiv({ cls: "dss-preview" }).createDiv({ cls: "dss-pv-b", text: lr.reply ? lr.reply.slice(0, 1500) : "(Claude không trả lời gì. Kiểm tra đường dẫn claude trong Cài đặt.)" });
    }

    // 03 review
    const r = this.card(app, "03", "Human Review", `${checksOf(fm).length} / 7 · duyệt đúng những thứ quan trọng`);
    const checks = checksOf(fm);
    REVIEW_QUESTIONS.forEach((item, i) => {
      const n = i + 1;
      const row = r.createDiv({ cls: `q ${checks.includes(n) ? "on" : ""}` });
      row.setAttribute("title", item.h);
      const box = row.createEl("input", { attr: { type: "checkbox" } });
      box.checked = checks.includes(n);
      row.createSpan({ text: `${n}. ${item.q}` });
      if (!checks.includes(n)) row.createEl("em", { text: "chưa duyệt" });
      row.onclick = e => { if (e.target !== box) { box.checked = !box.checked; box.dispatchEvent(new Event("change")); } };
      box.onchange = async () => {
        const set = new Set(checksOf(this.fm()));
        if (box.checked) set.add(n); else set.delete(n);
        const arr = [...set].sort((a, b) => a - b);
        await this.patch({ review_checks: arr, human_review: arr.length === 7 ? "reviewed" : "pending" });
      };
    });

    // 04 scores
    const sc = this.card(app, "04", "Quality Score", "1–5 · nhất quán, không cần hoàn hảo");
    for (const spec of SCORES) {
      const line = sc.createDiv({ cls: "scorerow" });
      const lab = line.createDiv({ cls: "lab" });
      lab.createEl("b", { text: spec.label });
      lab.createEl("small", { text: spec.vi });
      const dots = line.createDiv({ cls: "dots2" });
      const val = scoreVal(fm[spec.key]);
      for (let n = 1; n <= 5; n++) {
        const d = dots.createEl("button", { cls: `dotbtn mono ${val === n ? "on" : ""}`, text: String(n) });
        d.onclick = async () => { await this.patch({ [spec.key]: n }); };
      }
      line.createSpan({ cls: "rng", text: `${spec.lo} · ${spec.hi}` });
    }
    if (scoreVal(fm.reliability) && scoreVal(fm.reliability) <= 2) sc.createDiv({ cls: "gate", text: "Reliability thấp: cân nhắc tìm nguồn đối lập (câu hỏi 7)." });

    // 05 actions
    const gate = reviewGate(fm);
    const a = this.card(app, "05", "Bước tiếp theo");
    const gt = a.createDiv({ cls: `gate ${gate.ok ? "ok" : ""}` });
    ico(gt, gate.ok ? "check" : "lock");
    gt.appendText(gate.ok ? "Đã đủ điều kiện." : `Một số hành động bị khóa: ${gate.missing.join("; ")}.`);
    const grid = a.createDiv({ cls: "acts" });
    for (const act of NEXT_ACTIONS) {
      const locked = act.gated && !gate.ok;
      const b = grid.createEl("button", { cls: `act ${locked ? "lock" : "free"} ${act.primary && !locked ? "cta" : ""}` });
      const t = b.createEl("b");
      ico(t, locked ? "lock" : act.ic);
      t.appendText(act.label);
      b.createEl("small", { text: act.vi });
      b.disabled = locked;
      b.onclick = () => this.plugin.runAction(this.file, act.id).then(() => this.render());
    }
  }
  card(parent, num, title, sub) {
    const c = parent.createDiv({ cls: "dss-card" });
    const h = c.createDiv({ cls: "dss-card-h" });
    h.createSpan({ cls: "num mono", text: num });
    h.createEl("b", { text: title });
    if (sub) h.createSpan({ cls: "sub", text: sub });
    return c;
  }
  text(parent, label, value, onchange) {
    const wrap = parent.createDiv({ cls: "kv" });
    wrap.createEl("label", { text: label });
    const input = wrap.createEl("input", { attr: { type: "text" } });
    input.value = value == null ? "" : String(value);
    input.onchange = () => onchange(input.value.trim());
  }
  select(parent, label, value, options, onchange) {
    const wrap = parent.createDiv({ cls: "kv" });
    wrap.createEl("label", { text: label });
    const sel = wrap.createEl("select");
    for (const [v, t] of options) sel.createEl("option", { value: v, text: t });
    sel.value = value || "";
    sel.onchange = () => onchange(sel.value);
  }
  previewCard(app) {
    const c = this.card(app, "AI", "AI đã ghi gì?", "Chỉ đọc · mục 5, 6, 12 trong note");
    const box = c.createDiv({ cls: "dss-preview", text: "Đang đọc…" });
    this.app.vault.cachedRead(this.file).then(content => {
      box.empty();
      let any = false;
      for (const n of [5, 6, 12]) {
        const body = getSection(content, n);
        if (!body) continue;
        any = true;
        box.createDiv({ cls: "dss-pv-h", text: `${n}. ${SECTIONS[n - 1].title}` });
        box.createDiv({ cls: "dss-pv-b", text: body });
      }
      if (!any) box.setText("AI chưa ghi gì. Bấm “Prompt cho Claude”, dán vào Claude.");
    }).catch(() => box.setText("Không đọc được note."));
  }
  async copyPrompt() {
    try {
      await navigator.clipboard.writeText(aiPrompt(this.file));
      const fm = this.fm();
      const patch = { ai_processing: "processing" };
      if (!fm.status || fm.status === "new") patch.status = "processing";
      await this.patch(patch);
      new Notice("Đã sao chép prompt. Dán vào Claude. Trạng thái → processing.");
    } catch (e) {
      new Notice("Không sao chép được: " + e.message);
    }
  }
}

// ---------- confirm modal ----------
class ClaudeConfirmModal extends Modal {
  constructor(app, plugin, onYes) { super(app); this.plugin = plugin; this.onYes = onYes; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl);
    this.modalEl.addClass("dso-modal");
    const r = this.contentEl.createDiv({ cls: "dso" });
    r.createEl("h1", { text: "Chạy Claude trên note này?" });
    r.createDiv({ cls: "dso-lead", text: "Nội dung note (kèm link/transcript trong note) sẽ được gửi tới Anthropic qua Claude CLI trên máy anh để phân tích. Claude chỉ được đọc vault và sửa đúng note này. Nếu Claude đổi nguyên văn (mục 4) hoặc phần của anh (mục 8, 9, 10) hay điểm và duyệt, plugin sẽ tự khôi phục." });
    r.createDiv({ cls: "dso-help", text: "Không dùng cho note chứa thông tin sức khỏe, tài chính, nhật ký, hay về người thân. Anh có thể tắt hỏi lần sau trong Cài đặt." });
    const foot = r.createDiv({ cls: "dso-foot" });
    foot.createDiv();
    const btns = foot.createDiv({ cls: "dso-btns" });
    const no = btns.createEl("button", { text: "Hủy", cls: "btn" }); no.onclick = () => this.close();
    const yes = btns.createEl("button", { text: "Đồng ý, chạy Claude", cls: "btn primary" });
    yes.onclick = () => { this.close(); this.onYes(); };
  }
  onClose() { this.contentEl.empty(); }
}

// ---------- settings ----------
class SourceHubSettingTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Source Hub" });
    new Setting(containerEl).setName("Giao diện").setDesc("Bộ màu MindMirror (Water & Metal).")
      .addDropdown(d => {
        for (const k of Object.keys(THEME_LABELS)) d.addOption(k, THEME_LABELS[k]);
        d.setValue(this.plugin.settings.theme).onChange(async v => { this.plugin.settings.theme = v; await this.plugin.saveSettings(); });
      });
    new Setting(containerEl).setName("Hiệu ứng 3D").setDesc("Khối isometric, bóng nổi, nút có khối. Tắt nếu thư viện rất lớn hoặc máy chậm.")
      .addToggle(t => t.setValue(this.plugin.settings.fx).onChange(async v => { this.plugin.settings.fx = v; await this.plugin.saveSettings(); }));
    containerEl.createEl("h3", { text: "Claude CLI (phân tích ngầm)" });
    new Setting(containerEl).setName("Đường dẫn claude").setDesc("Obsidian không thấy PATH của terminal nên cần đường dẫn đầy đủ. Chạy `which claude` trong terminal để lấy.")
      .addText(t => t.setValue(this.plugin.settings.claudePath).onChange(async v => { this.plugin.settings.claudePath = v.trim(); await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName("Thời gian tối đa (giây)").setDesc("Quá thời gian này plugin dừng Claude.")
      .addText(t => t.setValue(String(this.plugin.settings.claudeTimeout)).onChange(async v => { const n = Number(v); if (n >= 30) { this.plugin.settings.claudeTimeout = n; await this.plugin.saveSettings(); } }));
    new Setting(containerEl).setName("Hỏi xác nhận trước khi chạy").setDesc("Bật = luôn hiện hộp xác nhận “nội dung gửi tới Anthropic”.")
      .addToggle(t => t.setValue(!this.plugin.settings.claudeConfirmed).onChange(async v => { this.plugin.settings.claudeConfirmed = !v; await this.plugin.saveSettings(); }));
  }
}

// ---------- plugin ----------
module.exports = class DoconSourceHub extends Plugin {
  async onload() {
    this.settings = Object.assign({}, SETTINGS_DEFAULT, await this.loadData());
    this.running = new Map();
    this.lastRun = new Map();
    this.registerView(LIBRARY_VIEW, leaf => new SourceLibraryView(leaf, this));
    this.registerView(STUDIO_VIEW, leaf => new SourceStudioView(leaf, this));
    this.addSettingTab(new SourceHubSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("css-change", () => this.refreshThemes()));
    this.addRibbonIcon("library", "Source Library", () => this.openLibrary());
    this.addRibbonIcon("file-plus", "Tạo Source", () => new CreateSourceModal(this.app, this).open());
    this.addCommand({ id: "open-source-library", name: "Mở Source Library", callback: () => this.openLibrary() });
    this.addCommand({ id: "create-source", name: "Tạo Source mới", callback: () => new CreateSourceModal(this.app, this).open() });
    this.addCommand({ id: "setup-folders", name: "Tạo thư mục 15 loại nguồn và _ASSETS", callback: () => this.setupFolders() });
    this.addCommand({
      id: "open-source-studio", name: "Mở Source Studio cho note đang mở",
      checkCallback: check => {
        const f = this.app.workspace.getActiveFile();
        if (!f || f.extension !== "md") return false;
        if (!check) this.openStudio(f);
        return true;
      },
    });
    this.addCommand({
      id: "normalize-source", name: "Chuẩn hóa note đang mở thành Source (chỉ thêm phần thiếu)",
      checkCallback: check => {
        const f = this.app.workspace.getActiveFile();
        if (!f || f.extension !== "md") return false;
        if (!check) this.normalize(f);
        return true;
      },
    });
    this.addCommand({
      id: "copy-ai-prompt", name: "Sao chép prompt xử lý Source cho Claude",
      checkCallback: check => {
        const f = this.app.workspace.getActiveFile();
        if (!f || f.extension !== "md") return false;
        if (!check) navigator.clipboard.writeText(aiPrompt(f)).then(() => new Notice("Đã sao chép prompt."));
        return true;
      },
    });
  }
  onunload() {
    this.app.workspace.detachLeavesOfType(LIBRARY_VIEW);
    this.app.workspace.detachLeavesOfType(STUDIO_VIEW);
  }
  async saveSettings() { await this.saveData(this.settings); this.refreshThemes(); }
  themeName() {
    if (this.settings.theme === "auto") return document.body.classList.contains("theme-dark") ? "dark" : "light";
    return ["mid", "dark", "light"].includes(this.settings.theme) ? this.settings.theme : "mid";
  }
  applyTheme(el) {
    el.addClass("ds-scope");
    el.setAttribute("data-dsh-theme", this.themeName());
    el.setAttribute("data-dsh-fx", this.settings.fx ? "on" : "off");
  }
  refreshThemes() {
    for (const type of [LIBRARY_VIEW, STUDIO_VIEW]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view && leaf.view.contentEl) this.applyTheme(leaf.view.contentEl);
    }
  }
  logoUrl() {
    return this.app.vault.adapter.getResourcePath(normalizePath(`${this.app.vault.configDir}/plugins/${this.manifest.id}/emblem.png`));
  }
  isSource(file) {
    const cache = this.app.metadataCache.getFileCache(file);
    return !!(cache && cache.frontmatter && cache.frontmatter.type === "source");
  }
  async openLibrary() {
    const existing = this.app.workspace.getLeavesOfType(LIBRARY_VIEW)[0];
    const leaf = existing || this.app.workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: LIBRARY_VIEW, active: true });
    this.app.workspace.revealLeaf(leaf);
  }
  async openStudio(file) {
    let leaf = this.app.workspace.getLeavesOfType(STUDIO_VIEW)[0];
    if (!leaf) {
      leaf = this.app.workspace.getLeaf("split", "vertical");
      await leaf.setViewState({ type: STUDIO_VIEW, active: true });
    }
    if (leaf.view && leaf.view.setFile) leaf.view.setFile(file);
    this.app.workspace.revealLeaf(leaf);
  }
  openCreate() { new CreateSourceModal(this.app, this).open(); }
  refreshStudio() {
    for (const leaf of this.app.workspace.getLeavesOfType(STUDIO_VIEW)) if (leaf.view && leaf.view.render) leaf.view.render();
  }
  cancelClaude(file) {
    const r = this.running.get(file.path);
    if (r && r.proc) { r.cancelled = true; try { r.proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } }
  }
  runClaude(file) {
    if (this.running.has(file.path)) return new Notice("Claude đang chạy trên note này.");
    const go = () => this.doRunClaude(file);
    if (!this.settings.claudeConfirmed) new ClaudeConfirmModal(this.app, this, async () => { this.settings.claudeConfirmed = true; await this.saveData(this.settings); go(); }).open();
    else go();
  }
  async doRunClaude(file) {
    let cp;
    try { cp = require("child_process"); } catch (e) { return new Notice("Chỉ chạy được trên Obsidian máy tính."); }
    const base = this.app.vault.adapter.getBasePath && this.app.vault.adapter.getBasePath();
    if (!base) return new Notice("Không xác định được thư mục vault.");
    const bin = this.settings.claudePath;
    if (!bin) return new Notice("Chưa đặt đường dẫn claude trong Cài đặt.");
    const fs = require("fs"), os = require("os"), path = require("path");
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "docon-source-"));
    const work = path.join(workDir, "note.md");
    const before = await this.app.vault.read(file);
    let fmBefore = {};
    await this.app.fileManager.processFrontMatter(file, fm => { fmBefore = JSON.parse(JSON.stringify(fm)); });
    // bản sao lưu trước khi chạy
    try {
      const dir = normalizePath(`${this.app.vault.configDir}/plugins/${this.manifest.id}/backups`);
      if (!(await this.app.vault.adapter.exists(dir))) await this.app.vault.adapter.mkdir(dir);
      await this.app.vault.adapter.write(`${dir}/${safeName(file.basename)} ${Date.now()}.md`, before);
    } catch (e) { console.warn("backup", e); }
    await this.app.fileManager.processFrontMatter(file, fm => { fm.ai_processing = "processing"; if (!fm.status || fm.status === "new") fm.status = "processing"; });
    const baseline = await this.app.vault.read(file);
    const startedAt = nowStamp();
    const rec = { startedAt, proc: null, cancelled: false };
    this.running.set(file.path, rec);
    this.refreshStudio();
    new Notice("Claude bắt đầu phân tích. Có thể mất 1–2 phút.");
    fs.writeFileSync(work, baseline, "utf8");
    const args = ["-p", "--permission-mode", "dontAsk", "--no-session-persistence", "--add-dir", base, "--allowedTools", "Read", `Edit(/${work})`];
    const env = Object.assign({}, process.env, { PATH: `${process.env.PATH || ""}:/usr/local/bin:/opt/homebrew/bin:${(process.env.HOME || "")}/.local/bin` });
    let stderr = "", stdout = "", timedOut = false;
    const finish = async (code, err) => {
      clearTimeout(timer);
      this.running.delete(file.path);
      try {
        let after = baseline;
        try { after = fs.readFileSync(work, "utf8"); } catch (e) { /* không đọc được bản làm việc */ }
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
        const nowReal = await this.app.vault.read(file);
        if (nowReal !== baseline && after !== baseline) {
          new Notice("Anh đã sửa note trong lúc Claude chạy nên em KHÔNG ghi đè. Kết quả của Claude được lưu ở mục “Claude đã trả lời gì?”.");
          this.lastRun.set(file.path, { at: nowStamp(), wrote: false, failed: true, reply: "(Note đã đổi trong lúc chạy. Bản Claude sửa:)\n" + after.slice(0, 1200) });
          this.refreshStudio();
          return;
        }
        const res = restoreProtected(before, after);
        if (res.content !== nowReal) await this.app.vault.modify(file, res.content);
        const wrote = aiWrote(before, res.content);
        const failed = !!(err || code !== 0 || rec.cancelled || timedOut);
        this.lastRun.set(file.path, { at: nowStamp(), wrote, failed, reply: (stdout || stderr || "").trim() });
        const fmRestored = [];
        await this.app.fileManager.processFrontMatter(file, fm => {
          for (const k of PROTECTED_FM) {
            if (JSON.stringify(fm[k]) !== JSON.stringify(fmBefore[k])) { if (fmBefore[k] === undefined) delete fm[k]; else fm[k] = fmBefore[k]; fmRestored.push(k); }
          }
          if (failed || !wrote) { fm.ai_processing = fmBefore.ai_processing || "not-processed"; if (fmBefore.status !== undefined) fm.status = fmBefore.status; }
          else { fm.ai_processing = "processed"; if (!fm.status || fm.status === "new" || fm.status === "processing") fm.status = "processed"; }
        });
        const warn = (res.restored.length ? ` Đã khôi phục mục ${res.restored.join(", ")} vì Claude đã sửa.` : "") + (fmRestored.length ? ` Đã khôi phục ${fmRestored.join(", ")}.` : "");
        if (rec.cancelled) new Notice("Đã dừng Claude." + warn);
        else if (timedOut) new Notice("Claude quá thời gian, đã dừng." + warn);
        else if (err) new Notice("Không chạy được Claude: " + err.message + ". Kiểm tra đường dẫn trong Cài đặt." + warn);
        else if (code !== 0) new Notice(`Claude lỗi (mã ${code}): ${(stderr || stdout).slice(0, 200)}` + warn);
        else if (!wrote) new Notice("Claude chạy xong nhưng KHÔNG ghi gì vào note, nên em giữ nguyên trạng thái. Xem “Claude đã trả lời gì” trong Studio." + warn);
        else new Notice("Claude phân tích xong và đã ghi vào note." + warn);
      } catch (e) { console.error(e); new Notice("Lỗi sau khi chạy Claude: " + e.message); }
      this.refreshStudio();
    };
    let proc;
    try { proc = cp.spawn(bin, args, { cwd: base, env }); } catch (e) { return finish(-1, e); }
    rec.proc = proc;
    const timer = setTimeout(() => { timedOut = true; try { proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } }, Math.max(30, Number(this.settings.claudeTimeout) || 300) * 1000);
    proc.stdout.on("data", d => { stdout += d; });
    proc.stderr.on("data", d => { stderr += d; });
    proc.on("error", e => finish(-1, e));
    proc.on("close", code => finish(code, null));
    proc.stdin.on("error", () => { /* bỏ qua EPIPE */ });
    proc.stdin.end(cliPrompt(file, fmBefore, work));
  }
  async setupFolders() {
    try {
      for (const t of SOURCE_TYPES) await ensureFolder(this.app, `${SOURCES_FOLDER}/${t.folder}`);
      for (const k of ASSET_KINDS) await ensureFolder(this.app, `${ASSETS_ROOT}/${k}`);
      new Notice("Đã tạo 15 thư mục loại nguồn và _ASSETS.");
    } catch (e) {
      console.error(e);
      new Notice("Lỗi tạo thư mục: " + e.message);
    }
  }
  async createSource(d) {
    const t = typeOf(d.sourceType) || typeOf("other");
    const folder = `${SOURCES_FOLDER}/${t.folder}`;
    await ensureFolder(this.app, folder);
    const data = Object.assign({ origin: "direct" }, d);
    if (d.attachment) {
      try {
        const kind = assetKind(d.attachment.name);
        const dir = `${ASSETS_ROOT}/${kind}`;
        await ensureFolder(this.app, dir);
        const path = await uniqueBinaryPath(this.app, dir, d.attachment.name);
        const buf = await d.attachment.arrayBuffer();
        await this.app.vault.createBinary(path, buf);
        data.assetName = path.split("/").pop();
        data.assetLink = `[[${data.assetName}]]`;
      } catch (e) {
        console.error(e);
        new Notice("Không chép được file gốc: " + e.message + ". Vẫn tạo note.");
      }
    }
    const base = safeName(d.title) || "Source";
    const path = await uniquePath(this.app, folder, base);
    const file = await this.app.vault.create(path, buildNote(data));
    new Notice(`Đã tạo Source: ${file.basename}`);
    return file;
  }
  async normalize(file) {
    try {
      let content = await this.app.vault.read(file);
      const cache = this.app.metadataCache.getFileCache(file);
      const fm0 = (cache && cache.frontmatter) || {};
      const defaults = {
        type: "source", status: "new", title: file.basename, author: "", organization: "", published_date: "", consumed_date: "",
        source_url: fm0.url || "", asset_link: "", topics: [], related_entities: [], related_projects: [], related_frameworks: [],
        ai_processing: "not-processed", human_review: "pending", review_checks: [], source_quality: null, reliability: null, relevance: null,
        next_action: "", origin: "capture",
      };
      await this.app.fileManager.processFrontMatter(file, fm => {
        for (const k of Object.keys(defaults)) if (fm[k] === undefined) fm[k] = defaults[k];
      });
      content = await this.app.vault.read(file);
      let added = 0;
      for (const sec of SECTIONS) {
        if (!findSection(content, sec.n)) {
          content = content.replace(/\s*$/, "\n\n") + sectionBlock(sec);
          added++;
        }
      }
      if (added) await this.app.vault.modify(file, content);
      new Notice(added ? `Đã chuẩn hóa: thêm ${added} mục còn thiếu, giữ nguyên nội dung cũ.` : "Note đã đủ 16 mục.");
    } catch (e) {
      console.error(e);
      new Notice("Lỗi chuẩn hóa: " + e.message);
    }
  }
  async appendLog(file, line, sectionN) {
    let content = await this.app.vault.read(file);
    content = appendToSection(content, sectionN, line);
    await this.app.vault.modify(file, content);
  }
  async makeStub(folder, prefix, file, body) {
    await ensureFolder(this.app, folder);
    const base = `${prefix} — ${safeName(file.basename)}`;
    const path = await uniquePath(this.app, folder, base);
    return this.app.vault.create(path, body);
  }
  async runAction(file, id) {
    try {
      const act = NEXT_ACTIONS.find(a => a.id === id);
      const cache = this.app.metadataCache.getFileCache(file);
      const fm = (cache && cache.frontmatter) || {};
      if (act.gated) {
        const gate = reviewGate(fm);
        if (!gate.ok) return new Notice("Bị khóa: " + gate.missing.join("; "));
      }
      const link = `[[${file.basename}]]`;
      const stamp = today();
      if (id === "distill" || id === "insight") {
        const stub = await this.makeStub(DISTILL_FOLDER, "Insight", file,
          `---\ntype: distillation\nstatus: raw\nsource: ${yq(link)}\ncreated: ${yq(nowStamp())}\n---\n\n## INSIGHT (Hiểu ra điều gì?)\n\n\n## NGUỒN HÌNH THÀNH INSIGHT\n- ${link}\n\n## Ý NGHĨA\n`);
        await this.appendLog(file, `- [[${stub.basename}]] (Insight, ${stamp})`, 13);
        await this.appendLog(file, `- [x] ${stamp} · ${act.label} → [[${stub.basename}]]`, 16);
        await this.app.fileManager.processFrontMatter(file, f => { f.next_action = id; if (id === "distill") f.status = "distilled"; });
        new Notice(`Đã tạo ${stub.basename}`);
        this.app.workspace.getLeaf("tab").openFile(stub);
      } else if (id === "evidence") {
        const stub = await this.makeStub(EVIDENCE_FOLDER, "Evidence", file,
          `---\ntype: evidence\nstatus: draft\nsource: ${yq(link)}\ncreated: ${yq(nowStamp())}\n---\n\n## Claim / dữ liệu\n\n\n## Trích dẫn (trang, link, timestamp)\n\n\n## Nguồn\n- ${link}\n\n## Dùng để kiểm chứng\n`);
        await this.appendLog(file, `- [[${stub.basename}]] (Evidence, ${stamp})`, 13);
        await this.appendLog(file, `- [x] ${stamp} · ${act.label} → [[${stub.basename}]]`, 16);
        await this.app.fileManager.processFrontMatter(file, f => { f.next_action = id; });
        new Notice(`Đã tạo ${stub.basename}`);
        this.app.workspace.getLeaf("tab").openFile(stub);
      } else if (id === "compare" || id === "synthesize") {
        await this.appendLog(file, `- [ ] ${stamp} · ${act.label}: nguồn nào? ______`, 16);
        await this.app.fileManager.processFrontMatter(file, f => { f.next_action = id; });
        new Notice(`Đã ghi việc ${act.label} vào mục 16.`);
      } else if (id === "reference") {
        await this.appendLog(file, `- [x] ${stamp} · Giữ làm tài liệu tham chiếu`, 16);
        await this.app.fileManager.processFrontMatter(file, f => { f.status = "reference"; f.next_action = id; });
        new Notice("Trạng thái → reference.");
      } else if (id === "archive") {
        await this.appendLog(file, `- [x] ${stamp} · Archive (không di chuyển file)`, 16);
        await this.app.fileManager.processFrontMatter(file, f => { f.status = "archived"; f.next_action = id; });
        new Notice("Trạng thái → archived.");
      } else {
        await this.appendLog(file, `- [x] ${stamp} · No Action`, 16);
        await this.app.fileManager.processFrontMatter(file, f => { f.next_action = id; });
        new Notice("Đã ghi No Action.");
      }
    } catch (e) {
      console.error(e);
      new Notice("Lỗi: " + e.message);
    }
  }
};

module.exports._test = { buildNote, findSection, getSection, appendToSection, reviewGate, assetKind, aiPrompt, SOURCE_TYPES, SECTIONS, STATUSES, REVIEW_QUESTIONS, safeName, checksOf, scoreVal, isoSvg, rawSection, setRawSection, restoreProtected, cliPrompt, aiWrote, SourceLibraryView, SourceStudioView, CreateSourceModal, SourceHubSettingTab };

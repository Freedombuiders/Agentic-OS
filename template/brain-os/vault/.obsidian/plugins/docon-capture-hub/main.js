"use strict";
const { Plugin, PluginSettingTab, Setting, ItemView, Modal, Notice, TFile, normalizePath, debounce, Platform, MarkdownRenderer } = require("obsidian");

const HUB_VIEW = "docon-capture-hub";
const STUDIO_VIEW = "docon-capture-studio";
const CAPTURE_FOLDER = "1 INBOX (Thu Thập)";
const SOURCES_FOLDER = "2 REFINE (Tinh Lọc)/01 Sources (Nguồn)";
const ARCHIVE_FOLDER = "4 LAUNCH (Kiến Tạo)/4 Archive (Lưu Trữ)";
const ATTACH_FOLDER = "5 EQUIP (Hộp Công Cụ)/Attachments (Tệp Đính Kèm)";
const VOICE_FOLDER = ATTACH_FOLDER + "/Voice";

const DRAWERS = [
  { folder: "00 Quick Capture", type: "quick", help: "Ghi thật nhanh, chưa cần phân loại." },
  { folder: "01 Ideas", type: "idea", help: "Một ý tưởng vừa nảy ra trong đầu bạn — chưa biết đúng sai, nhưng tiếc nếu quên." },
  { folder: "02 Voice Notes", type: "voice", help: "Một ghi âm. Bấm 🎙 Ghi âm bên dưới; Claude chuyển thành chữ sau." },
  { folder: "03 Screenshots", type: "screenshot", help: "Ảnh chụp màn hình, slide, biểu đồ, quote. Bấm 📎 Nạp tệp để đính kèm." },
  { folder: "04 Web Clips", type: "link", help: "Link, bài viết, video chưa đọc hoặc chưa xem." },
  { folder: "05 AI Conversations", type: "ai-chat", help: "Một đoạn chat với ChatGPT, Claude… có câu khiến bạn chú ý." },
  { folder: "06 Meeting Raw Notes", type: "meeting", help: "Ghi chú thô từ buổi họp, buổi coaching, lớp học — chưa xử lý." },
  { folder: "07 Unsorted", type: "unsorted", help: "Chưa biết để đâu thì để đây." },
];

const QUESTIONS = [
  "Tôi đồng ý điều gì?",
  "Tôi phản biện điều gì?",
  "Câu hỏi nảy sinh từ nguồn này?",
  "Tôi sẽ ứng dụng vào đâu?",
];

const DESTINATIONS = [
  { id: "source", icon: "📚", label: "Giữ làm Source", hint: "→ REFINE · Sources", key: "SOURCE", folder: "2 REFINE (Tinh Lọc)/01 Sources (Nguồn)", type: "source", status: "processed" },
  { id: "insight", icon: "💡", label: "Lên Insight", hint: "→ REFINE · Distillation", key: "DISTILLATION", folder: "2 REFINE (Tinh Lọc)/02 Distillation (Tinh Luyện)", type: "distillation", status: "raw", needsAnswers: true, primary: true },
  { id: "evidence", icon: "📊", label: "Bằng chứng", hint: "→ REFINE · Evidence", key: "EVIDENCE", folder: "2 REFINE (Tinh Lọc)/03 Evidence (Bằng Chứng)", type: "evidence", status: "processed" },
  { id: "framework", icon: "🧩", label: "Framework", hint: "→ CORE · Frameworks", key: "FRAMEWORK", folder: "3 CORE (Chuyển Hoá)/03 Frameworks (Khung Tư Duy)", type: "framework", status: "proposed" },
  { id: "project", icon: "🎯", label: "Vào dự án", hint: "→ LAUNCH · Projects", key: "PROJECT", folder: "4 LAUNCH (Kiến Tạo)/1 Projects (Dự Án)/Personal", type: "project-note", status: "processed" },
  { id: "waiting", icon: "⏳", label: "Waiting", hint: "Xem sau" },
  { id: "archive", icon: "🗄", label: "Archive", hint: "→ LAUNCH · Archive", key: "ARCHIVE", folder: "4 LAUNCH (Kiến Tạo)/4 Archive (Lưu Trữ)", status: "archived" },
  { id: "delete", icon: "🗑", label: "Xóa", hint: "Có hỏi xác nhận", danger: true },
];

// ---------- helpers ----------
function pad(n) { return String(n).padStart(2, "0"); }
function today() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function nowStamp() { const d = new Date(); return `${today()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fileStamp() { const d = new Date(); return `${today()} ${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`; }
function safeName(text) {
  const clean = String(text || "").replace(/[\\/:*?"<>|#^[\]\n\r]/g, " ").replace(/\s+/g, " ").trim();
  return clean.length > 70 ? clean.slice(0, 70).trim() : clean;
}
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function isUrl(s) { return /^https?:\/\/\S+$/i.test(String(s || "").trim()); }
function domainOf(url) { return String(url).replace(/^https?:\/\/(www\.)?/i, "").split("/")[0]; }
function parseDate(value) {
  if (!value) return null;
  const m = String(value).match(/(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
function ageDays(file, fm) {
  const d = parseDate(fm && fm.created) || new Date(file.stat.ctime);
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
}
function ageClass(days) { return days <= 7 ? "dch-age-ok" : days <= 14 ? "dch-age-warn" : "dch-age-bad"; }
function ageLabel(days) { return days === 0 ? "hôm nay" : `${days} ngày`; }

// section helpers: level-2 headings
function findSection(content, title) {
  const re = new RegExp(`^##\\s+${escapeRe(title)}[^\\n]*\\n?`, "m");
  const m = re.exec(content);
  if (!m) return null;
  const bodyStart = m.index + m[0].length;
  const next = /^##\s+/m.exec(content.slice(bodyStart));
  const end = next ? bodyStart + next.index : content.length;
  return { start: m.index, bodyStart, end };
}
function getSection(content, title) {
  const s = findSection(content, title);
  if (!s) return "";
  return content.slice(s.bodyStart, s.end).replace(/<!--[\s\S]*?-->/g, "").trim();
}
function setSection(content, title, body) {
  const s = findSection(content, title);
  const block = `## ${title}\n${String(body || "").trim()}\n\n`;
  if (!s) return content.replace(/\s*$/, "") + `\n\n${block}`;
  return content.slice(0, s.start) + block + content.slice(s.end);
}
function appendToSection(content, title, line) {
  const cur = getSection(content, title);
  return setSection(content, title, (cur ? cur + "\n" : "") + line);
}
// ---------- Claude CLI (ACR #3, 16/10/2026) ----------
const SETTINGS_DEFAULT = { claudePath: "claude", claudeConfirmed: false, claudeTimeout: 300 };
const PROCEDURE_PATH = "0 COMPASS (La Bàn)/05 Systems (Hệ Thống)/Learning Engine/Capture — Quy trình xử lý.md";
const HUMAN_SECTIONS = ["Vì sao tôi lưu?", "Ngữ cảnh", "Góc nhìn của tôi", "Human Review"];
const SOURCE_TYPES_OK = ["idea", "link", "screenshot", "voice", "ai-chat", "quote", "question", "coaching", "content-idea", "product-idea", "meeting", "quick", "unsorted"];
function rawSectionOf(content, title) { const s = findSection(content, title); return s ? content.slice(s.bodyStart, s.end) : null; }
function restoreCaptureProtected(before, after) {
  const restored = [];
  let out = after;
  const put = (title, raw) => {
    const s = findSection(out, title);
    if (!s) { out = out.replace(/\s*$/, "") + `\n\n## ${title}\n${raw.trim()}\n`; return; }
    out = out.slice(0, s.bodyStart) + raw + out.slice(s.end);
  };
  for (const t of HUMAN_SECTIONS) {
    const a = rawSectionOf(before, t); if (a === null) continue;
    const b = rawSectionOf(out, t);
    if (b === null || b.trim() !== a.trim()) { put(t, a); restored.push(t); }
  }
  // "Nội dung": cho phép thêm ### Transcript / ### Nội dung trang, nhưng phần gốc phải còn nguyên
  const n0 = rawSectionOf(before, "Nội dung");
  if (n0 !== null) {
    const n1 = rawSectionOf(out, "Nội dung");
    if (n1 === null || !n1.includes(n0.trim())) { put("Nội dung", n0); restored.push("Nội dung"); }
  }
  return { content: out, restored };
}
function captureAiWrote(before, after) {
  const b = getSection(before, "AI Processing"), a = getSection(after, "AI Processing");
  return a !== b && parseAnalysis(a).ok;
}
function captureCliPrompt(file, work) {
  return [
    `Xử lý capture: [[${file.basename}]] (đường dẫn trong vault: ${file.path}).`,
    "",
    `1. Đọc quy trình: ${PROCEDURE_PATH} và làm Bước 2 đến Bước 6 cho DUY NHẤT note này. Có thể đọc các note khác trong vault để tìm note liên quan và kiểm tra trùng.`,
    "2. Ghi kết quả CHỈ vào mục `## AI Processing`, dưới dạng MỘT khối ```capture-analysis``` (JSON đúng hợp đồng dữ liệu v0.2 trong quy trình), tiếng Việt, ngắn gọn.",
    "3. Nếu `## Vì sao tôi lưu?` trống: không đề xuất điểm đến, ghi 'Cần anh bổ sung lý do lưu'.",
    "4. Nếu `## Nội dung` có link web hoặc YouTube, được phép tải nội dung trang (WebFetch) và thêm vào cuối `## Nội dung` dưới `### Nội dung trang` hoặc `### Transcript`. Giữ nguyên dòng link. Không tải được thì ghi rõ giới hạn trong `limits`.",
    "5. KHÔNG làm: route/di chuyển/đổi tên/xóa note, tự đặt auto-route, sửa phần anh viết (`Nội dung` gốc, `Vì sao tôi lưu?`, `Ngữ cảnh`, `Góc nhìn của tôi`, `Human Review`), sửa frontmatter. Plugin sẽ đặt stage/status.",
    "",
    `BẠN ĐANG CHẠY NGẦM TRONG PLUGIN. Bản làm việc của note nằm ở: ${work}. Hãy đọc và CHỈ sửa file làm việc đó (nó là bản sao; plugin tự gộp phần hợp lệ về note thật). KHÔNG sửa file nào khác. Không hỏi lại; xong thì dừng và báo ngắn gọn đã ghi gì.`,
  ].join("\n");
}

function ticketField(text, key) {
  const m = String(text || "").match(new RegExp(`${escapeRe(key)}\\s*:\\s*(.+)`, "i"));
  return m ? m[1].replace(/`/g, "").trim() : "";
}
function parseAnswers(body) {
  const out = ["", "", "", ""];
  for (const part of String(body || "").split(/^###\s+/m)) {
    const m = part.match(/^(\d)\.[^\n]*\n?([\s\S]*)$/);
    if (m) { const i = Number(m[1]) - 1; if (i >= 0 && i < 4) out[i] = m[2].trim(); }
  }
  return out;
}
function buildAnswers(ans) {
  return QUESTIONS.map((q, i) => `### ${i + 1}. ${q}\n${(ans[i] || "").trim()}`).join("\n\n");
}
function parseAnalysis(aiBody) {
  const m = String(aiBody || "").match(/```capture-analysis\s*\n([\s\S]*?)\n```/);
  if (m) {
    try { return { ok: true, data: JSON.parse(m[1]) }; }
    catch (e) { return { ok: false, error: "Khối capture-analysis không đọc được: " + e.message }; }
  }
  const dest = ticketField(aiBody, "Proposed Destination");
  const summary = ticketField(aiBody, "Summary");
  if (!dest && !summary) return { ok: false, empty: true };
  const conf = parseFloat(ticketField(aiBody, "Confidence"));
  return {
    ok: true, legacy: true,
    data: {
      summary, key_points: [], quotes: [], terms: [], quality: [], extraction: [], related_notes: [],
      limits: "", proposed_destination: dest, proposed_action: ticketField(aiBody, "Proposed Action"),
      confidence: isNaN(conf) ? null : conf,
      human_review_required: /có|yes/i.test(ticketField(aiBody, "Human Review Required")),
    },
  };
}
function splitTurns(text) {
  const lines = String(text || "").split("\n");
  const turns = [];
  let cur = null;
  for (const line of lines) {
    const m = line.match(/^\s*\*{0,2}(Tôi|Bạn|User|Me|AI|ChatGPT|Claude|Gemini|Assistant)\*{0,2}\s*:\s*(.*)$/i);
    if (m) { cur = { who: m[1], text: m[2] }; turns.push(cur); }
    else if (cur) cur.text += "\n" + line;
  }
  return turns.length >= 2 ? turns : null;
}
function destByFolder(folderText) {
  const t = String(folderText || "").toUpperCase();
  // Khớp theo từ khoá đích (key) — đọc được cả tên CIRCLE mới lẫn tên cũ như "30 DISTILLATION".
  return DESTINATIONS.find(d => d.key && t.includes(d.key)) || null;
}
function stageOf(fm, analysis, answers) {
  if (fm.stage) return fm.stage;
  if (fm.status === "processed" || fm.captured_from) return "decided";
  if (answers.every(a => a)) return "reflected";
  if (analysis && analysis.ok) return "analyzed";
  return "captured";
}

// ---------- modals ----------
class ConfirmModal extends Modal {
  constructor(app, message, onYes, yesLabel = "Xóa") { super(app); this.message = message; this.onYes = onYes; this.yesLabel = yesLabel; }
  onOpen() {
    this.contentEl.createEl("p", { text: this.message });
    const btns = this.contentEl.createDiv({ cls: "dch-actions" });
    btns.createEl("button", { text: "Hủy" }).onclick = () => this.close();
    const yes = btns.createEl("button", { cls: "mod-warning", text: this.yesLabel });
    yes.onclick = async () => { await this.onYes(); this.close(); };
  }
  onClose() { this.contentEl.empty(); }
}

class QuickCaptureModal extends Modal {
  constructor(app, plugin) {
    super(app); this.plugin = plugin;
    this.mode = "capture"; this.attachments = []; this.recorder = null; this.timer = null; this.seconds = 0;
  }
  onOpen() {
    this.modalEl.addClass("dcq-modal");
    const root = this.contentEl; root.empty(); root.addClass("dcq");

    const head = root.createDiv({ cls: "dcq-head" });
    head.createEl("h1", { text: "📥 Bắt nhanh" });
    head.createEl("p", { cls: "dcq-lead", text: "Tôi vừa gặp gì? Ghi lại thật nhanh một ý tưởng, câu hỏi, quan sát hay link chưa đọc mà bạn chưa chắc có giá trị. Gõ thô cũng được — bắt lấy trước, phán xét sau." });

    // modes
    const modes = root.createDiv({ cls: "dcq-modes" });
    this.modeEls = {};
    this.modeEls.capture = this.modeCard(modes, "capture", "INBOX", "Một mẩu vừa gặp", "Chưa chắc có giá trị. Bắt lấy đã, xử lý sau.");
    this.modeEls.source = this.modeCard(modes, "source", "REFINE · Sources", "Một nguồn đã rõ", "Chắc chắn muốn giữ lâu dài. Có tác giả, có xuất xứ.");
    this.modeEls.source.addClass("dcq-src");

    // drawer
    this.drawerRow = root.createDiv({ cls: "dcq-field dcq-row" });
    const dl = this.drawerRow.createDiv();
    dl.createEl("label", { text: "Ngăn" });
    this.drawerHelp = dl.createDiv({ cls: "dcq-help", text: DRAWERS[0].help });
    this.drawer = this.drawerRow.createEl("select", { cls: "dropdown" });
    DRAWERS.forEach(d => this.drawer.createEl("option", { value: d.folder, text: d.folder }));
    this.drawer.onchange = () => { this.drawerHelp.setText(this.drawerInfo().help); this.updateDest(); };

    // title
    this.title = this.field(root, "Tên note", "Nên là một phát biểu mô tả ý chính, không phải tên chủ đề chung chung. Bỏ trống thì Claude đặt khi xử lý.",
      "Ví dụ: Chủ doanh nghiệp không mua phần mềm, họ mua sự yên tâm khi vắng mặt");

    // origin
    const origin = root.createDiv({ cls: "dcq-group" });
    this.originTitle = origin.createDiv({ cls: "dcq-group-title" });
    this.link = this.field(origin, "Link gốc", "Dán URL. Không có link thì ghi nơi lấy: sách, buổi học, ai nói…", "https://…  hoặc: hội thoại riêng với ChatGPT · buổi coaching 10X");
    this.author = this.field(origin, "Tác giả / ai nói", "", "Ví dụ: ChatGPT · tên tác giả · học viên lớp MindMirror");
    this.srcErr = origin.createDiv({ cls: "dcq-err", text: "Chế độ Source cần có Link gốc và Tác giả." });

    // why
    const why = root.createDiv({ cls: "dcq-group dcq-why" });
    why.createEl("label", { text: "Vì sao bạn lưu nó *" });
    why.createDiv({ cls: "dcq-help", text: "Dòng quý nhất của cả note. Sáu tháng sau nó cho bạn biết mình đang vướng chuyện gì." });
    this.why = why.createEl("textarea"); this.why.placeholder = "Ví dụ: học viên học xong Second Brain vẫn không duy trì được — có thể đây là lý do";
    this.whyErr = why.createDiv({ cls: "dcq-err", text: "“Vì sao bạn lưu nó” là bắt buộc." });

    // context
    this.ctx = this.field(root, "Ngữ cảnh", "Đang ở đâu, làm gì, vừa xảy ra chuyện gì. Bỏ trống cũng được — nhưng đây là thứ mất nhanh nhất.",
      "Ví dụ: đang tư vấn một chủ xưởng 30 người, anh ấy hỏi lại lần thứ ba về chi phí duy trì", true);

    // content
    const body = root.createDiv({ cls: "dcq-group" });
    body.createEl("label", { text: "Bạn muốn lưu lại điều gì?" });
    body.createDiv({ cls: "dcq-help", text: "Một ý tưởng, một câu hỏi, một điều vừa nghĩ ra hay vừa đọc được. Cứ gõ thô — không cần trau chuốt, không cần đủ câu." });
    const tools = body.createDiv({ cls: "dcq-tools" });
    this.recBtn = tools.createEl("button", { cls: "dcq-tool dcq-rec", text: "🎙 Ghi âm" });
    this.recBtn.onclick = () => this.toggleRecording();
    const fileBtn = tools.createEl("button", { cls: "dcq-tool", text: "📎 Nạp tệp" });
    const fileInput = tools.createEl("input", { type: "file" }); fileInput.multiple = true; fileInput.addClass("dcq-hidden");
    fileBtn.onclick = () => fileInput.click();
    fileInput.onchange = () => { for (const f of fileInput.files) this.addAttachment(f); fileInput.value = ""; };
    tools.createSpan({ cls: "dcq-help", text: "Ghi âm lưu kèm note ngay khi bấm Tạo. Chữ sẽ có sau khi Claude xử lý (Whisper chạy riêng, chưa nằm trong nút Claude)." });
    this.attachList = body.createDiv({ cls: "dcq-attach" });
    this.body = body.createEl("textarea", { cls: "dcq-body" });
    this.body.placeholder = "Ví dụ một ý tưởng:\n\nLàm một buổi riêng cho chủ doanh nghiệp: không dạy công cụ,\nmà cùng họ vẽ 'việc gì đang phụ thuộc vào mình'.\nVẽ xong là họ tự thấy cần hệ thống.";

    // footer
    const foot = root.createDiv({ cls: "dcq-foot" });
    const dest = foot.createDiv({ cls: "dcq-dest" }); dest.appendText("Sẽ lưu vào: "); this.destEl = dest.createEl("b");
    const btns = foot.createDiv({ cls: "dcq-btns" });
    btns.createEl("button", { text: "Huỷ" }).onclick = () => this.close();
    btns.createEl("button", { cls: "mod-cta", text: "Tạo" }).onclick = () => this.submit();

    this.setMode("capture");
    setTimeout(() => this.body.focus(), 50);
  }
  modeCard(parent, mode, k, t, d) {
    const el = parent.createDiv({ cls: "dcq-mode" });
    el.createDiv({ cls: "dcq-k", text: k }); el.createDiv({ cls: "dcq-t", text: t }); el.createDiv({ cls: "dcq-d", text: d });
    el.onclick = () => { if (mode === "source" && this.openSourceHub()) return; this.setMode(mode); };
    return el;
  }
  // ACR #2 (14/10/2026): nếu có Source Hub thì mở form Source đủ 3 lớp; không có thì giữ form cũ.
  openSourceHub() {
    const sh = this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["docon-source-hub"];
    if (!sh || typeof sh.openCreate !== "function") return false;
    this.close();
    sh.openCreate();
    return true;
  }
  field(parent, label, help, placeholder, big) {
    const wrap = parent.createDiv({ cls: "dcq-field" });
    wrap.createEl("label", { text: label });
    if (help) wrap.createDiv({ cls: "dcq-help", text: help });
    const el = big ? wrap.createEl("textarea") : wrap.createEl("input", { type: "text" });
    el.placeholder = placeholder;
    return el;
  }
  drawerInfo() { return DRAWERS.find(d => d.folder === this.drawer.value) || DRAWERS[0]; }
  setMode(mode) {
    this.mode = mode;
    Object.values(this.modeEls).forEach(e => e.removeClass("dcq-on"));
    this.modeEls[mode].addClass("dcq-on");
    const src = mode === "source";
    this.drawerRow.toggleClass("dcq-hidden", src);
    this.originTitle.setText(src ? "XUẤT XỨ · bắt buộc với Source" : "XUẤT XỨ · không bắt buộc ở Capture — bỏ trống nếu là ý của chính bạn");
    this.updateDest();
  }
  updateDest() { this.destEl.setText(this.mode === "source" ? SOURCES_FOLDER : `${CAPTURE_FOLDER} / ${this.drawer.value}`); }
  addAttachment(file, note) {
    const item = { file, name: file.name, note: note || `${Math.max(1, Math.round(file.size / 1024))} KB · lưu vào ${ATTACH_FOLDER}` };
    this.attachments.push(item);
    const row = this.attachList.createDiv({ cls: "dcq-att" });
    row.createSpan({ text: (file.type.startsWith("audio") ? "🎙 " : "📎 ") + item.name });
    row.createSpan({ cls: "dcq-att-info", text: item.note });
    const rm = row.createEl("button", { text: "✕", cls: "dcq-att-rm" });
    rm.onclick = () => { this.attachments = this.attachments.filter(a => a !== item); row.remove(); };
  }
  async toggleRecording() {
    if (this.recorder) { this.recorder.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { new Notice("Thiết bị này không hỗ trợ ghi âm trong Obsidian."); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { new Notice("Không mở được micro: " + e.message); return; }
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"].find(m => MediaRecorder.isTypeSupported(m)) || "";
    const chunks = [];
    this.recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    this.recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    this.recorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      clearInterval(this.timer); this.timer = null;
      const type = this.recorder.mimeType || mime || "audio/webm";
      const ext = /mp4|aac|m4a/.test(type) ? "m4a" : "webm";
      const blob = new Blob(chunks, { type });
      const f = new File([blob], `ghi-am ${fileStamp()}.${ext}`, { type });
      this.addAttachment(f, `${this.seconds} giây · đã ghi xong, bấm Tạo để lưu`);
      this.recorder = null;
      this.recBtn.removeClass("dcq-recording"); this.recBtn.setText("🎙 Ghi âm");
      if (this.mode === "capture") { this.drawer.value = "02 Voice Notes"; this.drawer.onchange(); }
    };
    this.seconds = 0;
    this.recBtn.addClass("dcq-recording"); this.recBtn.setText("● Đang ghi 00:00 · bấm để dừng");
    this.timer = setInterval(() => { this.seconds++; this.recBtn.setText(`● Đang ghi ${pad(Math.floor(this.seconds / 60))}:${pad(this.seconds % 60)} · bấm để dừng`); }, 1000);
    this.recorder.start();
  }
  async submit() {
    const why = this.why.value.trim(), content = this.body.value.trim();
    const link = this.link.value.trim(), author = this.author.value.trim();
    let ok = true;
    this.whyErr.toggleClass("dcq-show", !why); if (!why) ok = false;
    const srcMissing = this.mode === "source" && (!link || !author);
    this.srcErr.toggleClass("dcq-show", srcMissing); if (srcMissing) ok = false;
    if (!content && !this.attachments.length) { new Notice("Chưa có nội dung hoặc tệp đính kèm."); ok = false; }
    if (!ok) return;
    if (this.recorder) { new Notice("Đang ghi âm — bấm dừng trước khi tạo."); return; }
    try {
      const file = await this.plugin.createNote({
        mode: this.mode, drawer: this.drawerInfo(), title: this.title.value.trim(),
        link, author, why, ctx: this.ctx.value.trim(), content, attachments: this.attachments,
      });
      new Notice(`📥 Đã tạo: ${file.basename}`);
      this.close();
    } catch (e) { new Notice("Lỗi khi tạo note: " + e.message); console.error(e); }
  }
  onClose() {
    if (this.recorder) { try { this.recorder.stop(); } catch (_) {} }
    clearInterval(this.timer);
    this.contentEl.empty();
  }
}

// ---------- hub view ----------
class CaptureHubView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; }
  getViewType() { return HUB_VIEW; }
  getDisplayText() { return "Capture Hub"; }
  getIcon() { return "inbox"; }
  async onOpen() { await this.render(); }

  collect() {
    const data = { inbox: [], review: [], approved: [], waiting: [], routedToday: 0, insightToday: 0 };
    const t = today();
    for (const f of this.app.vault.getMarkdownFiles()) {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      if (f.path.startsWith(CAPTURE_FOLDER + "/") && fm.type === "capture" && data[fm.status]) data[fm.status].push({ file: f, fm });
      if (fm.captured_from && String(fm.routed_at || "").startsWith(t)) {
        data.routedToday++;
        if (f.path.startsWith(DESTINATIONS.find(d => d.id === "insight").folder + "/")) data.insightToday++;
      }
    }
    const byAge = (a, b) => ageDays(b.file, b.fm) - ageDays(a.file, a.fm);
    ["inbox", "review", "approved", "waiting"].forEach(k => data[k].sort(byAge));
    return data;
  }

  async render() {
    const root = this.containerEl.children[1];
    root.empty(); root.addClass("dch-root");
    const data = this.collect();

    const head = root.createDiv({ cls: "dch-head" });
    const title = head.createDiv({ cls: "dch-title" });
    title.createEl("h2", { text: "📥 Capture Hub" });
    title.createDiv({ cls: "dch-sub", text: "Ghi nhanh · AI xử lý · Anh quyết định" });
    head.createEl("button", { cls: "mod-cta dch-capture-btn", text: "+ Bắt nhanh" }).onclick = () => new QuickCaptureModal(this.app, this.plugin).open();

    const all = [...data.inbox, ...data.review, ...data.approved, ...data.waiting];
    const oldest = all.reduce((m, x) => Math.max(m, ageDays(x.file, x.fm)), 0);
    const stats = root.createDiv({ cls: "dch-stats" });
    this.stat(stats, "Inbox", data.inbox.length, "Chưa xử lý");
    this.stat(stats, "Chờ duyệt", data.review.length, "AI đã đề xuất", data.review.length ? "dch-accent" : "");
    this.stat(stats, "Waiting", data.waiting.length, "Link / video chưa xem");
    this.stat(stats, "Cũ nhất", all.length ? `${oldest} ngày` : "—", "Đích ≤ 7 ngày", all.length ? ageClass(oldest) : "");
    this.stat(stats, "Route hôm nay", data.routedToday, `${data.insightToday} thành insight`);

    this.list(root, "Chờ anh duyệt", data.review, "review");
    this.list(root, "Inbox", data.inbox, "inbox");
    this.list(root, "Waiting", data.waiting, "waiting");
    this.list(root, "Đã duyệt (cũ)", data.approved, "approved");
    if (!all.length) root.createDiv({ cls: "dch-empty", text: "Inbox trống. Hệ thống đang khỏe 🌿" });
  }
  stat(parent, label, value, hint, cls) {
    const box = parent.createDiv({ cls: "dch-stat " + (cls || "") });
    box.createDiv({ cls: "dch-stat-value", text: String(value) });
    box.createDiv({ cls: "dch-stat-label", text: label });
    box.createDiv({ cls: "dch-stat-hint", text: hint });
  }
  list(root, title, items, kind) {
    if (!items.length) return;
    const sec = root.createDiv({ cls: "dch-section" });
    sec.createEl("h3", { text: `${title} · ${items.length}` });
    const grid = sec.createDiv({ cls: "dch-grid" });
    items.forEach(it => this.card(grid, it, kind));
  }
  async card(grid, { file, fm }, kind) {
    const content = await this.app.vault.cachedRead(file);
    const days = ageDays(file, fm);
    const card = grid.createDiv({ cls: `dch-card dch-${kind}` });
    const top = card.createDiv({ cls: "dch-card-top" });
    const name = top.createEl("a", { cls: "dch-card-title", text: file.basename });
    name.onclick = () => this.plugin.openStudio(file);
    top.createSpan({ cls: `dch-age ${ageClass(days)}`, text: ageLabel(days) });

    const tags = card.createDiv({ cls: "dch-tags" });
    const drawer = file.parent && file.parent.path !== CAPTURE_FOLDER ? file.parent.name : null;
    [drawer, fm.source_type, fm.origin === "migration" ? "đồ cũ" : null].filter(Boolean).forEach(t => tags.createSpan({ cls: "dch-tag", text: t }));

    const body = getSection(content, "Nội dung"), why = getSection(content, "Vì sao tôi lưu?");
    if (body) card.createDiv({ cls: "dch-body", text: body.length > 160 ? body.slice(0, 160) + "…" : body });
    card.createDiv({ cls: "dch-why " + (why ? "" : "dch-missing"), text: why ? `Vì sao: ${why}` : "⚠️ Thiếu “Vì sao tôi lưu?”" });

    const analysis = parseAnalysis(getSection(content, "AI Processing"));
    if (kind === "review" || kind === "approved") {
      const box = card.createDiv({ cls: "dch-ticket" });
      if (analysis.ok) {
        const d = analysis.data;
        box.createDiv({ text: `🤖 Đề xuất: ${d.proposed_action || "—"}` });
        box.createDiv({ text: `→ ${d.proposed_destination || "—"}${d.confidence != null ? ` · tin cậy ${d.confidence}` : ""}` });
      } else box.createDiv({ text: "🤖 AI chưa đề xuất (xem note)" });
    }

    const actions = card.createDiv({ cls: "dch-card-actions" });
    const btn = (label, fn, cls) => { const b = actions.createEl("button", { text: label, cls }); b.onclick = fn; };
    btn("🎛 Studio", () => this.plugin.openStudio(file), "mod-cta");
    if (kind === "inbox") {
      if (this.plugin.running.has(file.path)) btn("⏳ Claude đang chạy…", () => this.plugin.cancelClaude(file));
      else btn("✨ Claude", () => this.plugin.runClaude(file));
    }
    btn("Mở note", () => this.app.workspace.getLeaf(false).openFile(file));
    if (kind === "review" || kind === "approved") {
      const dest = analysis.ok ? destByFolder(analysis.data.proposed_destination) : null;
      if (dest && !dest.needsAnswers) btn(`✓ Duyệt ${dest.hint}`, () => this.plugin.route(file, dest));
    }
    if (kind === "inbox" || kind === "review") btn("⏳ Waiting", () => this.plugin.setStatus(file, "waiting"));
    if (kind === "waiting") btn("↩ Về Inbox", () => this.plugin.setStatus(file, "inbox"));
    btn("🗄 Archive", () => this.plugin.route(file, DESTINATIONS.find(d => d.id === "archive")));
    btn("🗑", () => this.plugin.route(file, DESTINATIONS.find(d => d.id === "delete")), "dch-danger");
  }
}

// ---------- studio view ----------
class CaptureStudioView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf); this.plugin = plugin; this.filePath = null; this.muteUntil = 0;
    this.saveAnswers = debounce(() => this.persistAnswers(), 700, true);
    this.registerEvent(this.app.metadataCache.on("changed", f => {
      if (this.filePath && f.path === this.filePath && Date.now() > this.muteUntil) this.render();
    }));
    this.registerEvent(this.app.vault.on("rename", (f, old) => { if (old === this.filePath) { this.filePath = f.path; this.render(); } }));
  }
  getViewType() { return STUDIO_VIEW; }
  getDisplayText() { return "Capture Studio"; }
  getIcon() { return "layout-dashboard"; }
  async setState(state) { this.filePath = state && state.file ? state.file : this.filePath; await this.render(); }
  getState() { return { file: this.filePath }; }
  async onOpen() { await this.render(); }
  get file() { const f = this.filePath ? this.app.vault.getAbstractFileByPath(this.filePath) : null; return f instanceof TFile ? f : null; }

  async render() {
    const root = this.containerEl.children[1];
    root.empty(); root.addClass("dcs-root");
    const file = this.file;
    if (!file) { root.createDiv({ cls: "dcs-empty", text: "Mở một note trong 1 INBOX (Thu Thập) rồi bấm “Mở Studio”." }); return; }
    const content = await this.app.vault.read(file);
    const fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
    const body = getSection(content, "Nội dung"), why = getSection(content, "Vì sao tôi lưu?"), ctx = getSection(content, "Ngữ cảnh");
    const analysis = parseAnalysis(getSection(content, "AI Processing"));
    this.answers = parseAnswers(getSection(content, "Góc nhìn của tôi"));
    const stage = stageOf(fm, analysis, this.answers);
    const decided = stage === "decided" || !file.path.startsWith(CAPTURE_FOLDER + "/");
    const stages = ["captured", "analyzed", "reflected", "decided"];
    const stageIdx = stages.indexOf(stage);

    const app = root.createDiv({ cls: "dcs-app" });
    // nav
    const nav = app.createDiv({ cls: "dcs-nav" });
    nav.createDiv({ cls: "dcs-brand" }).innerHTML = 'Capture <span>Studio</span>';
    nav.createDiv({ cls: "dcs-brand-sub", text: "Brain OS · Learning Engine" });
    const steps = ["Thẻ đầu", "Nguyên văn", "AI phân tích", "Gợi ý bóc tách", "Góc nhìn của tôi", "Quyết định"];
    const stepState = i => (i <= 1 ? "done" : i <= 3 ? (analysis.ok ? "done" : "") : i === 4 ? (this.answers.every(a => a) ? "done" : "now") : decided ? "done" : "");
    const sectionEls = [];
    steps.forEach((s, i) => {
      const a = nav.createDiv({ cls: `dcs-step ${stepState(i)}` });
      a.createSpan({ cls: "dcs-dot", text: stepState(i) === "done" ? "✓" : String(i + 1) });
      a.createSpan({ text: s });
      a.onclick = () => sectionEls[i] && sectionEls[i].scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const main = app.createDiv({ cls: "dcs-main" });
    if (this.plugin.running.has(file.path)) main.createDiv({ cls: "dcs-card dcs-claude-run", text: `⏳ Claude đang phân tích thật (từ ${this.plugin.running.get(file.path).startedAt}). Đừng sửa note này cho tới khi xong.` });
    const lr = this.plugin.lastRun.get(file.path);
    if (lr && (!lr.wrote || lr.failed)) {
      const c = main.createDiv({ cls: "dcs-card dcs-claude-run" });
      c.createEl("b", { text: `Claude đã trả lời gì? (lần chạy ${lr.at} · ${lr.failed ? "lỗi" : "không ghi vào note"})` });
      c.createDiv({ cls: "dch-body", text: lr.reply ? lr.reply.slice(0, 1500) : "(Claude không trả lời gì. Kiểm tra đường dẫn claude trong Cài đặt.)" });
    }

    // ① hero
    const hero = main.createDiv({ cls: "dcs-card dcs-hero" }); sectionEls[0] = hero;
    const chips = hero.createDiv({ cls: "dcs-chips" });
    const drawer = file.parent ? file.parent.name : "";
    const typeLabel = fm.type === "source" ? "📚 Source" : `📥 ${drawer}`;
    chips.createSpan({ cls: "dcs-chip", text: typeLabel });
    if (fm.source_type) chips.createSpan({ cls: "dcs-chip", text: fm.source_type });
    chips.createSpan({ cls: `dcs-chip ${ageClass(ageDays(file, fm))}`, text: ageLabel(ageDays(file, fm)) });
    chips.createSpan({ cls: "dcs-chip dcs-amber", text: decided ? "Đã quyết định" : `Đang ở bước: ${["Capture", "AI phân tích", "Anh đào sâu", "Quyết định"][Math.max(0, stageIdx)]}` });
    hero.createEl("h1", { text: file.basename });
    const kv = hero.createDiv({ cls: "dcs-kv" });
    const kvRow = (k, v) => { kv.createEl("b", { text: k }); kv.createSpan({ text: v || "—" }); };
    kvRow("Vì sao tôi lưu?", why); kvRow("Ngữ cảnh", ctx);
    if (fm.link) kvRow("Link gốc", String(fm.link)); if (fm.author) kvRow("Tác giả", String(fm.author));
    kvRow("Tạo lúc", `${fm.created || "—"} · ${file.parent ? file.parent.path : ""}`);
    if (!decided && fm.type === "capture") {
      const mv = hero.createDiv({ cls: "dcs-move" });
      mv.createSpan({ text: "Đổi ngăn: " });
      const sel = mv.createEl("select", { cls: "dropdown" });
      DRAWERS.forEach(d => sel.createEl("option", { value: d.folder, text: d.folder }));
      sel.value = drawer; sel.onchange = () => this.plugin.moveToDrawer(file, DRAWERS.find(d => d.folder === sel.value));
    }
    const prog = hero.createDiv({ cls: "dcs-progress" });
    stages.forEach((s, i) => prog.createDiv({ cls: i < stageIdx ? "on" : i === stageIdx ? "cur" : "" }));
    const pl = hero.createDiv({ cls: "dcs-plabels" });
    ["Capture", "AI phân tích", "Anh đào sâu", "Quyết định"].forEach(t => pl.createSpan({ text: t }));

    // ② raw
    const raw = this.card(main, "②", "Nguyên văn", "Giữ đúng lời nguồn. Không sửa ở đây — sửa trong note."); sectionEls[1] = raw;
    await this.renderRaw(raw, body, file);

    // ③ AI
    const ai = this.card(main, "③", "AI phân tích", "Claude viết khi anh bấm “✨ Phân tích bằng Claude” (hoặc nhắn “xử lý capture”). Anh chỉ đọc và kiểm tra."); sectionEls[2] = ai;
    const ex = this.card(main, "④", "Gợi ý bóc tách", "Một nguồn có thể đẻ ra nhiều tài sản. Anh chọn ở bước ⑥."); sectionEls[3] = ex;
    if (!analysis.ok) {
      ai.createDiv({ cls: "dcs-pending", text: analysis.error || "⏳ Chưa phân tích. Bấm “✨ Phân tích bằng Claude” ở thanh dưới." });
      ex.createDiv({ cls: "dcs-pending", text: "⏳ Chưa có gợi ý." });
    } else {
      this.renderAnalysis(ai, analysis.data, analysis.legacy);
      this.renderExtraction(ex, analysis.data);
    }

    // ⑤ answers
    const q = this.card(main, "⑤", "Góc nhìn của tôi", "Phần này mang tên anh. Trả lời đủ 4 câu thì mới mở khóa “Lên Insight”."); sectionEls[4] = q;
    q.addClass("dcs-q");
    this.answerEls = QUESTIONS.map((label, i) => {
      const w = q.createDiv({ cls: "dcs-qf" });
      w.createEl("label", { text: `${i + 1}. ${label}` + (i === 1 ? "  (viết “không có” nếu không có)" : "") });
      const t = w.createEl("textarea"); t.value = this.answers[i] || "";
      t.placeholder = ["Điều nào trong nguồn khớp với kinh nghiệm của tôi…", "Điều nào tôi chưa tin, hoặc không đúng với bối cảnh của tôi…", "Nguồn này khiến tôi muốn hỏi tiếp điều gì…", "Áp dụng cụ thể vào dự án, hệ thống, thói quen nào…"][i];
      t.oninput = () => { this.answers[i] = t.value; this.updateCounter(); this.saveAnswers(); };
      return t;
    });
    this.counter = q.createDiv({ cls: "dcs-counter" });

    // ⑥ decide
    const dec = this.card(main, "⑥", "Quyết định", decided ? "Capture này đã được chuyển." : "AI đề xuất, anh quyết định. Bấm là note được chuyển ngay."); sectionEls[5] = dec;
    if (analysis.ok) {
      const d = analysis.data;
      dec.createDiv({ cls: "dcs-ticket" }).innerHTML = `🤖 <b>Đề xuất:</b> ${escapeHtml(d.proposed_action || "—")} · <b>Đích</b> ${escapeHtml(d.proposed_destination || "—")}${d.confidence != null ? ` · <b>Tin cậy</b> ${d.confidence}` : ""}${d.human_review_required === false ? " · AI có thể auto-route" : " · cần anh duyệt"}`;
    }
    if (decided) {
      dec.createDiv({ cls: "dcs-pending", text: `📍 Đang ở: ${file.parent ? file.parent.path : ""}` });
    } else {
      const btns = dec.createDiv({ cls: "dcs-btns" });
      this.insightBtn = null;
      DESTINATIONS.forEach(dst => {
        const b = btns.createEl("button", { cls: "dcs-btn" + (dst.primary ? " primary" : "") + (dst.danger ? " danger" : "") });
        b.createSpan({ text: `${dst.icon} ${dst.label}` });
        const small = b.createEl("small", { text: dst.hint });
        if (dst.needsAnswers) { this.insightBtn = b; this.insightHint = small; }
        b.onclick = () => this.plugin.route(file, dst, { answers: this.answers });
      });
    }
    this.updateCounter();

    // toolbar
    const tb = main.createDiv({ cls: "dcs-toolbar" });
    const tbtn = (t, fn) => { tb.createEl("button", { text: t }).onclick = fn; };
    if (this.plugin.running.has(file.path)) tbtn("■ Dừng Claude", () => this.plugin.cancelClaude(file));
    else tbtn("✨ Phân tích bằng Claude", () => this.plugin.runClaude(file));
    tbtn("📄 Mở note gốc", () => this.app.workspace.getLeaf(false).openFile(file));
    tbtn("⧉ Chép nội dung", async () => { await navigator.clipboard.writeText(body); new Notice("Đã chép nội dung"); });
    tbtn("↻ Làm mới", () => this.render());
  }
  card(parent, num, title, hint) {
    const c = parent.createDiv({ cls: "dcs-card" });
    const h = c.createEl("h2"); h.createSpan({ cls: "dcs-num", text: num }); h.appendText(" " + title);
    if (hint) c.createEl("p", { cls: "dcs-hint", text: hint });
    return c;
  }
  async renderRaw(el, body, file) {
    if (!body) { el.createDiv({ cls: "dcs-pending", text: "Chưa có nội dung." }); return; }
    const firstLine = body.split("\n")[0].trim();
    if (isUrl(firstLine)) {
      const media = el.createDiv({ cls: "dcs-media" });
      media.createDiv({ cls: "dcs-thumb", text: /youtu/.test(firstLine) ? "▶" : "🔗" });
      const info = media.createDiv();
      info.createEl("b", { text: domainOf(firstLine) });
      info.createEl("br");
      info.createEl("a", { text: firstLine, href: firstLine });
      if (/youtube\.com|youtu\.be/.test(firstLine)) {
        const embed = el.createDiv({ cls: "dcs-embed" });
        await this.md(`![](${firstLine})`, embed, file);
      }
      const rest = body.split("\n").slice(1).join("\n").trim();
      if (rest) await this.md(rest, el.createDiv({ cls: "dcs-md" }), file);
      return;
    }
    const turns = splitTurns(body);
    if (turns) {
      const show = turns.slice(0, 4), more = turns.slice(4);
      const renderTurn = (parent, t) => { const d = parent.createDiv({ cls: "dcs-turn" }); d.createDiv({ cls: "dcs-who", text: t.who.toUpperCase() }); d.createDiv({ text: t.text.trim() }); };
      show.forEach(t => renderTurn(el, t));
      if (more.length) { const det = el.createEl("details"); det.createEl("summary", { text: `Xem thêm ${more.length} lượt` }); more.forEach(t => renderTurn(det, t)); }
      return;
    }
    await this.md(body, el.createDiv({ cls: "dcs-md" }), file);
  }
  async md(text, el, file) {
    try { await MarkdownRenderer.render(this.app, text, el, file.path, this); }
    catch (_) { el.setText(text); }
  }
  renderAnalysis(el, d, legacy) {
    if (legacy) el.createDiv({ cls: "dcs-pending", text: "Phân tích ở định dạng cũ — chỉ có tóm tắt và đề xuất. Nhắn “xử lý capture” để có bản đầy đủ." });
    const g = el.createDiv({ cls: "dcs-grid2" });
    const b1 = g.createDiv({ cls: "dcs-box" }); b1.createEl("h3", { text: "Tóm tắt" }); b1.createEl("p", { text: d.summary || "—" });
    const b2 = g.createDiv({ cls: "dcs-box" }); b2.createEl("h3", { text: "Ý chính" });
    if (d.key_points && d.key_points.length) { const ol = b2.createEl("ol"); d.key_points.forEach(k => ol.createEl("li", { text: k })); } else b2.createEl("p", { text: "—" });
    if (d.quotes && d.quotes.length) {
      el.createEl("h3", { cls: "dcs-sub", text: "Câu đáng trích" });
      d.quotes.forEach(qt => {
        const row = el.createDiv({ cls: "dcs-quote" }); row.createSpan({ text: `“${qt}”` });
        const c = row.createEl("button", { cls: "dcs-copy", text: "Chép" });
        c.onclick = async () => { await navigator.clipboard.writeText(qt); c.setText("Đã chép"); setTimeout(() => c.setText("Chép"), 1200); };
      });
    }
    if (d.terms && d.terms.length) {
      el.createEl("h3", { cls: "dcs-sub", text: "Thuật ngữ" });
      const ul = el.createEl("ul"); d.terms.forEach(t => ul.createEl("li", { text: `${t.term}: ${t.meaning}` }));
    }
    if (d.quality && d.quality.length) {
      el.createEl("h3", { cls: "dcs-sub", text: "Chất lượng nguồn" });
      const tb = el.createEl("table"); const hr = tb.createEl("tr"); ["Khẳng định", "Loại", "Căn cứ"].forEach(h => hr.createEl("th", { text: h }));
      const map = { fact: ["Dữ kiện", "t-fact"], inference: ["Suy luận", "t-inf"], assumption: ["Giả định", "t-asm"] };
      d.quality.forEach(r => { const tr = tb.createEl("tr"); tr.createEl("td", { text: r.claim }); const [lab, cls] = map[r.type] || [r.type, ""]; tr.createEl("td").createSpan({ cls: `dcs-tag ${cls}`, text: lab }); tr.createEl("td", { text: r.basis || "" }); });
    }
    if (d.related_notes && d.related_notes.length) {
      el.createEl("h3", { cls: "dcs-sub", text: "Note liên quan" });
      const ul = el.createEl("ul"); d.related_notes.forEach(n => { const li = ul.createEl("li"); const a = li.createEl("a", { text: n, cls: "internal-link" }); a.onclick = () => this.app.workspace.openLinkText(n, this.filePath); });
    }
    if (d.limits) el.createEl("p", { cls: "dcs-hint", text: "Giới hạn: " + d.limits });
  }
  renderExtraction(el, d) {
    if (!d.extraction || !d.extraction.length) { el.createDiv({ cls: "dcs-pending", text: "AI không thấy gì đáng bóc tách riêng." }); return; }
    const tb = el.createEl("table"); const hr = tb.createEl("tr"); ["Đoạn nào", "Đáng thành gì", "Tầng đích"].forEach(h => hr.createEl("th", { text: h }));
    d.extraction.forEach(r => { const tr = tb.createEl("tr"); tr.createEl("td", { text: r.segment }); tr.createEl("td", { text: r.becomes }); tr.createEl("td", { cls: "dcs-dest", text: r.destination }); });
  }
  updateCounter() {
    const n = this.answers.filter(a => a && a.trim()).length;
    if (this.counter) { this.counter.empty(); this.counter.appendText("Đã trả lời "); this.counter.createEl("b", { text: String(n) }); this.counter.appendText("/4"); }
    if (this.insightBtn) { this.insightBtn.disabled = n < 4; this.insightHint.setText(n < 4 ? "🔒 Cần trả lời đủ 4 câu" : "→ REFINE · Distillation"); }
  }
  async persistAnswers() {
    const file = this.file; if (!file) return;
    this.muteUntil = Date.now() + 1500;
    await this.app.vault.process(file, data => setSection(data, "Góc nhìn của tôi", buildAnswers(this.answers)));
    if (this.answers.every(a => a && a.trim())) {
      const fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
      if (fm.stage !== "reflected" && fm.stage !== "decided") await this.app.fileManager.processFrontMatter(file, f => { f.stage = "reflected"; });
    }
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

// ---------- plugin ----------
class ClaudeConfirmModal extends Modal {
  constructor(app, onYes) { super(app); this.onYes = onYes; }
  onOpen() {
    this.contentEl.createEl("h2", { text: "Chạy Claude trên capture này?" });
    this.contentEl.createEl("p", { text: "Nội dung capture (kèm link/transcript trong note) sẽ được gửi tới Anthropic qua Claude CLI trên máy anh để phân tích. Claude chỉ được đọc vault, và chỉ sửa một bản sao; plugin tự khôi phục nếu Claude đụng vào phần anh viết. Claude có thể tải nội dung của link trong capture (quy tắc 4c)." });
    this.contentEl.createEl("p", { text: "Không dùng cho capture chứa thông tin sức khỏe, tài chính, nhật ký, hay về người thân. Anh đổi lại trong Cài đặt.", cls: "dch-why" });
    const row = this.contentEl.createDiv({ cls: "dch-actions" });
    row.createEl("button", { text: "Hủy" }).onclick = () => this.close();
    const yes = row.createEl("button", { text: "Đồng ý, chạy Claude", cls: "mod-cta" });
    yes.onclick = () => { this.close(); this.onYes(); };
  }
  onClose() { this.contentEl.empty(); }
}
class CaptureHubSettingTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Capture Hub" });
    new Setting(containerEl).setName("Đường dẫn claude").setDesc("Chạy `which claude` trong terminal để lấy đường dẫn đầy đủ.")
      .addText(t => t.setValue(this.plugin.settings.claudePath).onChange(async v => { this.plugin.settings.claudePath = v.trim(); await this.plugin.saveData(this.plugin.settings); }));
    new Setting(containerEl).setName("Thời gian tối đa (giây)").setDesc("Quá thời gian này plugin dừng Claude.")
      .addText(t => t.setValue(String(this.plugin.settings.claudeTimeout)).onChange(async v => { const n = Number(v); if (n >= 30) { this.plugin.settings.claudeTimeout = n; await this.plugin.saveData(this.plugin.settings); } }));
    new Setting(containerEl).setName("Hỏi xác nhận trước khi chạy").setDesc("Bật = luôn hiện hộp xác nhận “nội dung gửi tới Anthropic”.")
      .addToggle(t => t.setValue(!this.plugin.settings.claudeConfirmed).onChange(async v => { this.plugin.settings.claudeConfirmed = !v; await this.plugin.saveData(this.plugin.settings); }));
  }
}

module.exports = class DoconCaptureHub extends Plugin {
  async onload() {
    this.settings = Object.assign({}, SETTINGS_DEFAULT, await this.loadData());
    this.running = new Map();
    this.lastRun = new Map();
    this.addSettingTab(new CaptureHubSettingTab(this.app, this));
    this.headerActions = new WeakMap();
    this.registerView(HUB_VIEW, leaf => new CaptureHubView(leaf, this));
    this.registerView(STUDIO_VIEW, leaf => new CaptureStudioView(leaf, this));
    this.addRibbonIcon("inbox", "Capture Hub", () => this.openHub());
    this.addRibbonIcon("plus-circle", "Bắt nhanh", () => new QuickCaptureModal(this.app, this).open());
    this.addCommand({ id: "open-capture-hub", name: "Mở Capture Hub", callback: () => this.openHub() });
    this.addCommand({ id: "quick-capture", name: "Bắt nhanh (Capture nhanh)", callback: () => new QuickCaptureModal(this.app, this).open() });
    this.addCommand({ id: "open-studio", name: "Mở Capture Studio cho note đang mở", checkCallback: check => {
      const f = this.app.workspace.getActiveFile();
      if (!f || !this.isStudioFile(f)) return false;
      if (!check) this.openStudio(f);
      return true;
    } });

    const refresh = debounce(() => this.refreshHub(), 400, true);
    ["changed"].forEach(ev => this.registerEvent(this.app.metadataCache.on(ev, refresh)));
    ["delete", "rename", "create"].forEach(ev => this.registerEvent(this.app.vault.on(ev, refresh)));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.syncHeaderActions()));
    this.registerEvent(this.app.workspace.on("file-open", () => this.syncHeaderActions()));
    this.app.workspace.onLayoutReady(() => this.syncHeaderActions());
  }

  isStudioFile(file) {
    if (!(file instanceof TFile) || file.extension !== "md") return false;
    const fm = (this.app.metadataCache.getFileCache(file) || {}).frontmatter || {};
    return fm.type === "capture" || fm.type === "source" || !!fm.captured_from;
  }
  syncHeaderActions() {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const view = leaf.view;
      if (!view || typeof view.addAction !== "function") continue;
      const has = this.headerActions.get(view);
      const should = view.file && this.isStudioFile(view.file);
      if (should && !has) {
        const el = view.addAction("layout-dashboard", "Mở Capture Studio", () => view.file && this.openStudio(view.file));
        el.addClass("dcs-header-btn");
        this.headerActions.set(view, el);
      } else if (!should && has) { has.remove(); this.headerActions.delete(view); }
    }
  }

  async openHub() {
    let leaf = this.app.workspace.getLeavesOfType(HUB_VIEW)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf(true); await leaf.setViewState({ type: HUB_VIEW, active: true }); }
    this.app.workspace.revealLeaf(leaf);
  }
  async openStudio(file) {
    let leaf = this.app.workspace.getLeavesOfType(STUDIO_VIEW)[0];
    if (!leaf) leaf = Platform.isMobile ? this.app.workspace.getLeaf(true) : this.app.workspace.getLeaf("split", "vertical");
    await leaf.setViewState({ type: STUDIO_VIEW, active: true, state: { file: file.path } });
    this.app.workspace.revealLeaf(leaf);
  }
  refreshHub() {
    for (const leaf of this.app.workspace.getLeavesOfType(HUB_VIEW)) if (leaf.view instanceof CaptureHubView) leaf.view.render();
  }

  async ensureFolder(path) {
    const parts = normalizePath(path).split("/");
    let cur = "";
    for (const p of parts) {
      cur = cur ? `${cur}/${p}` : p;
      if (!this.app.vault.getAbstractFileByPath(cur)) await this.app.vault.createFolder(cur);
    }
  }
  async uniquePath(folder, base, ext = "md") {
    let path = normalizePath(`${folder}/${base}.${ext}`);
    let i = 2;
    while (this.app.vault.getAbstractFileByPath(path)) path = normalizePath(`${folder}/${base} (${i++}).${ext}`);
    return path;
  }
  async saveAttachment(file, isAudio) {
    const folder = isAudio ? VOICE_FOLDER : ATTACH_FOLDER;
    await this.ensureFolder(folder);
    const dot = file.name.lastIndexOf(".");
    const base = safeName(dot > 0 ? file.name.slice(0, dot) : file.name) || "tep";
    const ext = dot > 0 ? file.name.slice(dot + 1) : "bin";
    const path = await this.uniquePath(folder, base, ext);
    await this.app.vault.createBinary(path, await file.arrayBuffer());
    return path.split("/").pop();
  }

  async createNote(o) {
    const isSource = o.mode === "source";
    const embeds = [];
    for (const a of o.attachments) embeds.push(`![[${await this.saveAttachment(a.file, a.file.type.startsWith("audio"))}]]`);
    const firstLine = (o.content.split("\n")[0] || "").trim();
    let label = safeName(o.title);
    if (!label) label = isUrl(firstLine) ? `Link — ${domainOf(firstLine)}` : safeName(firstLine) || (o.attachments.some(a => a.file.type.startsWith("audio")) ? "Ghi âm" : "Capture");
    const folder = isSource ? SOURCES_FOLDER : `${CAPTURE_FOLDER}/${o.drawer.folder}`;
    await this.ensureFolder(folder);
    const path = await this.uniquePath(folder, `${today()} ${label}`);
    const fm = [
      "---",
      `type: ${isSource ? "source" : "capture"}`,
      `status: ${isSource ? "new" : "inbox"}`,
      "stage: captured",
      `source_type: ${isSource ? (isUrl(o.link) ? "link" : "external") : o.drawer.type}`,
      "origin: new",
      `link: "${o.link.replace(/"/g, "'")}"`,
      `author: "${o.author.replace(/"/g, "'")}"`,
      `created: "${nowStamp()}"`,
      "---", "",
    ];
    const text = fm.concat([
      "## Nội dung", o.content, ...(embeds.length ? ["", ...embeds] : []), "",
      "## Vì sao tôi lưu?", o.why, "",
      "## Ngữ cảnh", o.ctx, "",
      "## AI Processing", "",
      "## Góc nhìn của tôi", buildAnswers(["", "", "", ""]), "",
      "## Human Review", "",
    ]).join("\n");
    return this.app.vault.create(path, text);
  }

  refreshViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(STUDIO_VIEW)) if (leaf.view && leaf.view.render) leaf.view.render();
    for (const leaf of this.app.workspace.getLeavesOfType(HUB_VIEW)) if (leaf.view && leaf.view.render) leaf.view.render();
  }
  cancelClaude(file) {
    const r = this.running.get(file.path);
    if (r && r.proc) { r.cancelled = true; try { r.proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } }
  }
  runClaude(file) {
    if (this.running.has(file.path)) return new Notice("Claude đang chạy trên note này.");
    const go = () => this.doRunClaude(file);
    if (!this.settings.claudeConfirmed) new ClaudeConfirmModal(this.app, async () => { this.settings.claudeConfirmed = true; await this.saveData(this.settings); go(); }).open();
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
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "docon-capture-"));
    const work = path.join(workDir, "note.md");
    const before = await this.app.vault.read(file);
    let fmBefore = {};
    await this.app.fileManager.processFrontMatter(file, fm => { fmBefore = JSON.parse(JSON.stringify(fm)); });
    try {
      const dir = normalizePath(`${this.app.vault.configDir}/plugins/${this.manifest.id}/backups`);
      if (!(await this.app.vault.adapter.exists(dir))) await this.app.vault.adapter.mkdir(dir);
      await this.app.vault.adapter.write(`${dir}/${safeName(file.basename)} ${Date.now()}.md`, before);
    } catch (e) { console.warn("backup", e); }
    fs.writeFileSync(work, before, "utf8");
    const rec = { startedAt: nowStamp(), proc: null, cancelled: false };
    this.running.set(file.path, rec);
    this.refreshViews();
    new Notice("Claude bắt đầu phân tích capture. Có thể mất 1–2 phút.");
    const args = ["-p", "--permission-mode", "dontAsk", "--no-session-persistence", "--add-dir", base, "--allowedTools", "Read", "WebFetch", `Edit(/${work})`];
    const env = Object.assign({}, process.env, { PATH: `${process.env.PATH || ""}:/usr/local/bin:/opt/homebrew/bin:${process.env.HOME || ""}/.local/bin` });
    let stderr = "", stdout = "", timedOut = false, timer = null;
    const finish = async (code, err) => {
      clearTimeout(timer);
      this.running.delete(file.path);
      try {
        let after = before;
        try { after = fs.readFileSync(work, "utf8"); } catch (e) { /* không đọc được */ }
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ }
        const nowReal = await this.app.vault.read(file);
        const failed = !!(err || code !== 0 || rec.cancelled || timedOut);
        if (nowReal !== before && after !== before) {
          this.lastRun.set(file.path, { at: nowStamp(), wrote: false, failed: true, reply: "(Note đã đổi trong lúc Claude chạy nên em không ghi đè. Bản Claude sửa:)\n" + after.slice(0, 1200) });
          new Notice("Anh đã sửa note trong lúc Claude chạy nên em KHÔNG ghi đè. Xem “Claude đã trả lời gì?”.");
          return this.refreshViews();
        }
        const res = restoreCaptureProtected(before, after);
        const wrote = !failed && captureAiWrote(before, res.content);
        this.lastRun.set(file.path, { at: nowStamp(), wrote, failed, reply: (stdout || stderr || "").trim() });
        const warn = res.restored.length ? ` Đã khôi phục: ${res.restored.join(", ")}.` : "";
        if (wrote) {
          const fmRe = /^---\n[\s\S]*?\n---\n/;
          const m0 = fmRe.exec(before), m1 = fmRe.exec(res.content);
          const merged = m0 && m1 ? m0[0] + res.content.slice(m1[0].length) : res.content;
          if (merged !== nowReal) await this.app.vault.modify(file, merged);
          const claudeType = ((/^source_type:\s*(\S+)/m.exec(m1 ? m1[0] : "") || [])[1] || "").replace(/["']/g, "");
          await this.app.fileManager.processFrontMatter(file, fm => {
            fm.stage = "analyzed";
            if (!fm.status || fm.status === "inbox") fm.status = "review";
            if ((!fm.source_type || fm.source_type === "unsorted") && SOURCE_TYPES_OK.includes(claudeType)) fm.source_type = claudeType;
          });
          new Notice("Claude phân tích xong, đã ghi vào AI Processing. Đang chờ anh duyệt." + warn);
        } else if (rec.cancelled) new Notice("Đã dừng Claude.");
        else if (timedOut) new Notice("Claude quá thời gian, đã dừng.");
        else if (err) new Notice("Không chạy được Claude: " + err.message + ". Kiểm tra đường dẫn trong Cài đặt.");
        else if (code !== 0) new Notice(`Claude lỗi (mã ${code}): ${(stderr || stdout).slice(0, 200)}`);
        else new Notice("Claude chạy xong nhưng KHÔNG ghi khối phân tích hợp lệ vào note, nên em giữ nguyên. Xem “Claude đã trả lời gì?”.");
      } catch (e) { console.error(e); new Notice("Lỗi sau khi chạy Claude: " + e.message); }
      this.refreshViews();
    };
    let proc;
    try { proc = cp.spawn(bin, args, { cwd: base, env }); } catch (e) { return finish(-1, e); }
    rec.proc = proc;
    timer = setTimeout(() => { timedOut = true; try { proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } }, Math.max(30, Number(this.settings.claudeTimeout) || 300) * 1000);
    proc.stdout.on("data", d => { stdout += d; });
    proc.stderr.on("data", d => { stderr += d; });
    proc.on("error", e => finish(-1, e));
    proc.on("close", code => finish(code, null));
    proc.stdin.on("error", () => { /* bỏ qua EPIPE */ });
    proc.stdin.end(captureCliPrompt(file, work));
  }
  async setStatus(file, status) {
    await this.app.fileManager.processFrontMatter(file, fm => { fm.status = status; });
    new Notice(`Đã chuyển sang ${status}`);
  }
  async moveToDrawer(file, drawer) {
    if (!drawer) return;
    const folder = `${CAPTURE_FOLDER}/${drawer.folder}`;
    await this.ensureFolder(folder);
    await this.app.fileManager.processFrontMatter(file, fm => { fm.source_type = drawer.type; });
    await this.app.fileManager.renameFile(file, await this.uniquePath(folder, file.basename));
    new Notice(`Đã chuyển sang ${drawer.folder}`);
  }
  async appendReview(file, line) {
    await this.app.vault.process(file, data => appendToSection(data, "Human Review", line));
  }

  async route(file, dest, opts = {}) {
    if (!dest) return;
    if (dest.id === "delete") {
      new ConfirmModal(this.app, `Xóa “${file.basename}”? File vào thùng rác hệ thống, có thể khôi phục.`, async () => {
        await this.app.vault.trash(file, true); new Notice("🗑 Đã chuyển vào thùng rác");
      }).open();
      return;
    }
    if (dest.id === "waiting") {
      await this.appendReview(file, `- ${today()} · Anh chọn Waiting (xem sau)`);
      await this.setStatus(file, "waiting");
      return;
    }
    if (dest.needsAnswers) {
      const answers = opts.answers || parseAnswers(getSection(await this.app.vault.read(file), "Góc nhìn của tôi"));
      if (!answers.every(a => a && a.trim())) { new Notice("🔒 Trả lời đủ 4 câu trong Studio trước khi lên Insight."); return; }
    }
    await this.appendReview(file, `- ${today()} · Anh quyết định: ${dest.label} ${dest.hint}`);
    if (dest.id === "insight") {
      await this.app.vault.process(file, data => /##\s+Cổng/.test(data) ? data : setSection(data, "Cổng \"Đủ mạnh chưa?\"",
        "- [ ] **Khái quát:** đúng ở nhiều hoàn cảnh, không chỉ một lần\n- [ ] **Lặp lại:** đã thấy xảy ra ít nhất 2–3 lần\n- [ ] **Có bằng chứng:** có số liệu hoặc ghi chép cụ thể\n- [ ] **Dùng lại:** biến được thành quy tắc hành động"));
    }
    await this.app.fileManager.processFrontMatter(file, fm => {
      if (dest.type) fm.type = dest.type;
      fm.status = dest.status || "processed";
      fm.stage = "decided";
      fm.captured_from = CAPTURE_FOLDER;
      fm.routed_at = today();
      fm.routed_by = "anh";
    });
    await this.ensureFolder(dest.folder);
    await this.app.fileManager.renameFile(file, await this.uniquePath(dest.folder, file.basename));
    new Notice(`${dest.icon} Đã chuyển vào ${dest.folder}`);
  }

  onunload() {}
};

module.exports._test = { restoreCaptureProtected, captureAiWrote, captureCliPrompt, parseAnalysis, getSection, findSection };

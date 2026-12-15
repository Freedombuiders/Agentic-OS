"use strict";
// Daily Hub v0.1.0 — Daily Note System (Nhật ký ngày) · SYS-002.1 · Brain OS
// Spec: 0 COMPASS (La Bàn)/05 Systems (Hệ Thống)/Life Engine/Daily Note System/02 Daily Note System — System Spec.md
const { Plugin, PluginSettingTab, Setting, ItemView, Modal, Notice, TFile, TFolder, normalizePath, debounce, setIcon } = require("obsidian");

const HUB_VIEW = "docon-daily-hub";
const WEEK_VIEW = "docon-daily-week";
const DATE = "YYYY-MM-DD";

const DEFAULTS = {
  dailyFolder: "2 REFINE (Tinh Lọc)/04 Daily (Nhật Ký Ngày)",
  dateFormat: "YYYY-MM-DD",
  weeklyFolder: "2 REFINE (Tinh Lọc)/05 Reviews (Ôn Tập)/Weekly",
  goalsFolder: "0 COMPASS (La Bàn)/03 Goals (Mục Tiêu)",
  habitsFolder: "4 LAUNCH (Kiến Tạo)/2 Areas (Lĩnh Vực)/02 Habits (Thói Quen)",
  captureFolder: "1 INBOX (Thu Thập)/00 Quick Capture",
  healthTargets: "4 LAUNCH (Kiến Tạo)/2 Areas (Lĩnh Vực)/03 Tracking (Theo Dõi)/Health/Mục tiêu sức khỏe 2026.md",
  letterTo: "",
  tagline: "Mỗi Daily Note hoàn thành là một ngày tôi chủ ý hành động, ghi lại bằng chứng và tiến gần hơn tới con người tôi muốn trở thành.",
  theme: "mid", fx: true, wide: false,
  claudePath: "claude", claudeConfirmed: false, claudeTimeout: 300,
  openSecs: { p1: true, p4: true },
};
const THEME_LABELS = { mid: "Mid — Water & Metal (mặc định)", dark: "Dark — Indigo đêm", light: "Light — Pearl", auto: "Theo Obsidian" };

// ---------- từ vựng ----------
const ACTION_ST = [["todo", "Chưa làm"], ["doing", "Đang làm"], ["done", "Đã xong"], ["moved", "Chuyển ngày"], ["cancelled", "Hủy"]];
const CAL_ST = [["planned", "Dự kiến"], ["done", "Đã diễn ra"], ["cancelled", "Hủy"]];
const APPR_ST = [["pending", "Chờ duyệt"], ["approved", "Đã duyệt"], ["skipped", "Bỏ qua"]];
const DOMINO = [["question", "Câu hỏi", "help-circle"], ["idea", "Ý tưởng", "lightbulb"], ["lesson", "Bài học", "graduation-cap"], ["decision", "Quyết định", "gavel"], ["observation", "Quan sát", "eye"], ["person", "Người cần liên hệ", "user"]];
const MIT_ST = { none: "Chưa chốt", confirmed: "Đã chốt", doing: "Đang làm", done: "Đã xong", moved: "Chuyển ngày", cancelled: "Hủy" };
const DAY_CLASS = { "dot-pha": ["Đột phá", "Tạo đòn bẩy, hệ thống, tài sản"], "tang-truong": ["Tăng trưởng", "Đẩy tiến độ việc lớn"], "van-hanh": ["Vận hành", "Xử lý sự vụ, việc phải làm"], trong: ["Trống", "Chưa có dữ liệu"] };
const METRICS = [["energy", "Năng lượng (1–10)"], ["sleep_hours", "Giờ ngủ"], ["hrv", "HRV"], ["mood", "Cảm xúc (1–10)"], ["weight", "Cân nặng (kg)"], ["rhr", "Nhịp tim nghỉ"], ["steps", "Số bước"], ["water_l", "Nước (lít)"]];
const QUICK_DEST = [["note", "Ghi nhớ"], ["capture", "→ Capture"], ["plan", "→ Kế hoạch"]];
const labelOf = (list, key) => { const f = list.find(x => x[0] === key); return f ? f[1] : key; };
const keyOf = (list, label) => { const l = String(label || "").trim(); const f = list.find(x => x[1] === l || x[0] === l); return f ? f[0] : (list[0] ? list[0][0] : ""); };

// ---------- cấu trúc note (Spec mục 19) ----------
const SECTIONS = [
  ["p1", "## 1. Ba ưu tiên quan trọng (Priorities)"],
  ["cand", "### 1.1 Ứng viên"],
  ["mit", "### 1.2 MIT tôi xác nhận hôm nay"],
  ["quick", "## 2. Ghi nhanh trong ngày (Quick Notes)"],
  ["cal", "## 3. Cuộc họp và lịch (Calendar & Meetings)"],
  ["p4", "## 4. Kế hoạch hành động (Action Plan)"],
  ["pending", "### 4.1 Việc từ hôm trước — chờ duyệt"],
  ["plan", "### 4.2 Kế hoạch chính thức"],
  ["domino", "## 5. Bảng đo Domino (Leverage Board)"],
  ["health", "## 6. Bảng đo sức khỏe (Health Board)"],
  ["p7", "## 7. Review cuối ngày (Evening Review)"],
  ["log", "### 7.0 Nhật ký hoàn thành (tự động)"],
  ["value", "### 7.1 Giá trị đã tạo"],
  ["aha", "### 7.2 Từ khóa AHA"],
  ["deep", "### 7.3 Capture cần xử lý sâu"],
  ["carry", "### 7.4 Việc chuyển sang ngày mai"],
  ["grateful", "### 7.5 Tôi biết ơn"],
  ["letter", "## 8. Hành trình chiến binh (Warrior Journey) 🔒"],
  ["links", "## 9. Liên kết (Links)"],
];
const HEAD_RE = {
  p1: /^## 1\.\s/, cand: /^### 1\.1\b/, mit: /^### 1\.2\b/, quick: /^## 2\.\s/, cal: /^## 3\.\s/, p4: /^## 4\.\s/, pending: /^### 4\.1\b/, plan: /^### 4\.2\b/,
  domino: /^## 5\.\s/, health: /^## 6\.\s/, p7: /^## 7\.\s/, log: /^### 7\.0\b/, value: /^### 7\.1\b/, aha: /^### 7\.2\b/, deep: /^### 7\.3\b/, carry: /^### 7\.4\b/, grateful: /^### 7\.5\b/,
  letter: /^## 8\.\s/, links: /^## 9\.\s/,
};
const COLS = {
  cand: ["#", "Ứng viên", "Lý do", "Nguồn"],
  quick: ["Giờ", "Ghi nhanh", "Đi đâu"],
  cal: ["Từ", "Đến", "Sự kiện", "Kết quả cần có", "Trạng thái", "Kết quả thực tế / Next Action"],
  pending: ["#", "Hành động", "Nguồn", "Phê duyệt"],
  plan: ["#", "Hành động", "Nguồn", "Trạng thái"],
  domino: ["Loại", "Nội dung", "Vì sao", "Nguồn"],
  health: ["Chỉ số", "Hôm nay", "Mục tiêu", "Đánh giá"],
  value: ["Giá trị", "Điều đã tạo giá trị"],
  aha: ["Từ khóa", "Điều học được"],
  deep: ["Capture", "Note liên quan"],
  carry: ["Việc", "Hạn", "Đã chuyển"],
  grateful: ["Biết ơn", "Vì"],
};
const TABLE_KEYS = Object.keys(COLS);

// ---------- tiện ích ----------
const mm = () => window.moment;
const esc = s => String(s == null ? "" : s).replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
const pad2 = n => String(n).padStart(2, "0");
const nowStamp = () => mm()().format("YYYY-MM-DD HH:mm");
const safeName = s => String(s).replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim();
const VI_DAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
function dayTitle(d) { const m = mm()(d, DATE); return `${VI_DAYS[m.day()]}, ${m.format("DD/MM/YYYY")}`; }
function weekOf(d) { return mm()(d, DATE).format("GGGG-[W]WW"); }
function weekDays(weekStr) { const s = mm()(weekStr, "GGGG-[W]WW").startOf("isoWeek"); return Array.from({ length: 7 }, (_, i) => s.clone().add(i, "day").format(DATE)); }
function shiftDay(d, n) { return mm()(d, DATE).add(n, "day").format(DATE); }
function shiftWeek(w, n) { return mm()(w, "GGGG-[W]WW").add(n, "week").format("GGGG-[W]WW"); }
function ddmm(d) { return mm()(d, DATE).format("DD/MM"); }
function wikiName(link) { const m = String(link || "").match(/\[\[([^\]|#]+)/); return m ? m[1].trim() : ""; }

function splitRow(line) {
  const cells = []; let cur = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && line[i + 1] === "|") { cur += "|"; i++; continue; }
    if (c === "|") { cells.push(cur); cur = ""; continue; }
    cur += c;
  }
  cells.push(cur);
  if (cells.length && cells[0].trim() === "") cells.shift();
  if (cells.length && cells[cells.length - 1].trim() === "") cells.pop();
  return cells.map(c => c.trim());
}
const isSep = cells => cells.length > 0 && cells.every(c => /^:?-{1,}:?$/.test(c));
function renderTable(header, rows) {
  const n = header.length;
  const line = cells => "| " + Array.from({ length: n }, (_, i) => esc(cells[i])).join(" | ") + " |";
  return [line(header), "|" + header.map(() => "---").join("|") + "|", ...rows.map(line)].join("\n");
}

// ---- khối theo heading ----
function blockOf(content, key) {
  const lines = content.split("\n");
  const re = HEAD_RE[key]; if (!re) return null;
  let start = -1;
  for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) { start = i; break; }
  if (start < 0) return null;
  const lvl = (lines[start].match(/^#+/) || ["#"])[0].length;
  let end = lines.length;
  for (let j = start + 1; j < lines.length; j++) { const m = lines[j].match(/^(#{1,3})\s/); if (m && m[1].length <= lvl) { end = j; break; } }
  return { lines, start, end };
}
function tableRange(lines, a, b) {
  let s = -1;
  for (let i = a; i < b; i++) { if (lines[i].trim().startsWith("|")) { s = i; break; } }
  if (s < 0) return null;
  let e = s; while (e < b && lines[e].trim().startsWith("|")) e++;
  return [s, e];
}
function getTable(content, key) {
  const blk = blockOf(content, key); if (!blk) return { ok: false, header: COLS[key] || [], rows: [] };
  const r = tableRange(blk.lines, blk.start + 1, blk.end);
  if (!r) return { ok: true, header: COLS[key] || [], rows: [] };
  const all = blk.lines.slice(r[0], r[1]).map(splitRow);
  const header = all[0] || [];
  const rows = all.slice(1).filter(c => !isSep(c)).filter(c => c.some(x => x !== ""));
  const want = (COLS[key] || []).length;
  const ok = !want || header.length === want;
  return { ok, header, rows: rows.map(c => { const o = c.slice(0, want || c.length); while (want && o.length < want) o.push(""); return o; }) };
}
function setTable(content, key, rows) {
  const header = COLS[key];
  const blk = blockOf(content, key); if (!blk) return content;
  const txt = renderTable(header, rows);
  const r = tableRange(blk.lines, blk.start + 1, blk.end);
  const lines = blk.lines.slice();
  if (r) lines.splice(r[0], r[1] - r[0], ...txt.split("\n"));
  else { let ins = blk.start + 1; lines.splice(ins, 0, txt, ""); }
  return lines.join("\n");
}
function getText(content, key) {
  const blk = blockOf(content, key); if (!blk) return "";
  return blk.lines.slice(blk.start + 1, blk.end).join("\n").replace(/^\n+|\n+$/g, "");
}
function setText(content, key, text) {
  const blk = blockOf(content, key); if (!blk) return content;
  const lines = blk.lines.slice();
  const body = String(text || "").replace(/\n+$/g, "");
  lines.splice(blk.start + 1, blk.end - blk.start - 1, ...(body ? ["", ...body.split("\n"), ""] : [""]));
  return lines.join("\n");
}
function getMit(content) { const t = getText(content, "mit"); const m = t.match(/^>\s*\[!mit\]\s*(.*)$/m); const v = m ? m[1].trim() : ""; return v === "(chưa chốt)" ? "" : v; }
function setMit(content, text) { return setText(content, "mit", `> [!mit] ${text ? esc(text) : "(chưa chốt)"}`); }

// ---- frontmatter phẳng ----
function parseFm(content) {
  const m = content.match(/^---\n([\s\S]*?)\n---/); const out = {};
  if (!m) return out;
  for (const line of m[1].split("\n")) {
    const k = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/); if (!k) continue;
    let v = k[2].trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    if (v === "true") v = true; else if (v === "false") v = false; else if (v !== "" && !isNaN(Number(v)) && !/^0\d/.test(v)) v = Number(v);
    out[k[1]] = v;
  }
  return out;
}
function fmVal(v) {
  if (v === true || v === false) return String(v);
  if (v == null || v === "") return '""';
  if (typeof v === "number") return String(v);
  const s = String(v);
  if (/^[\w.\-/]+$/.test(s) && !/^\d+$/.test(s) && !["true", "false", "null"].includes(s)) return s;
  if (/^\[.*\]$/.test(s)) return s;
  return JSON.stringify(s);
}
function setFm(content, obj) {
  const m = content.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return "---\n" + Object.entries(obj).map(([k, v]) => `${k}: ${fmVal(v)}`).join("\n") + "\n---\n\n" + content;
  const lines = m[1].split("\n");
  for (const [k, v] of Object.entries(obj)) {
    const idx = lines.findIndex(l => l.startsWith(k + ":"));
    const line = `${k}: ${fmVal(v)}`;
    if (idx >= 0) lines[idx] = line; else lines.push(line);
  }
  return content.replace(m[0], "---\n" + lines.join("\n") + "\n---");
}

// ---- template Daily ----
function buildDaily(dateStr, s) {
  const fm = [`type: daily`, `date: ${dateStr}`, `week: ${weekOf(dateStr)}`, `cssclasses: [docon-daily]`, `mit: ""`, `mit_status: none`, `score: 0`, `day_class: trong`, `review_done: false`,
    `energy:`, `sleep_hours:`, `hrv:`, `mood:`, `weight:`, `rhr:`, `steps:`, `water_l:`, `updated: "${nowStamp()}"`];
  const t = key => renderTable(COLS[key], []);
  return `---\n${fm.join("\n")}\n---\n\n# ${dayTitle(dateStr)}\n\n> [!tip] Mở **Daily Hub** (biểu tượng lịch ở thanh bên) để điền nhanh. Note này là bản chính thức, sửa tay được; giữ nguyên các tiêu đề đánh số.\n\n` +
    `## 1. Ba ưu tiên quan trọng (Priorities)\n### 1.1 Ứng viên\n${t("cand")}\n\n### 1.2 MIT tôi xác nhận hôm nay\n> [!mit] (chưa chốt)\n\n` +
    `## 2. Ghi nhanh trong ngày (Quick Notes)\n${t("quick")}\n\n` +
    `## 3. Cuộc họp và lịch (Calendar & Meetings)\n${t("cal")}\n\n` +
    `## 4. Kế hoạch hành động (Action Plan)\n### 4.1 Việc từ hôm trước — chờ duyệt\n${t("pending")}\n\n### 4.2 Kế hoạch chính thức\n${t("plan")}\n\n` +
    `## 5. Bảng đo Domino (Leverage Board)\n${t("domino")}\n\n` +
    `## 6. Bảng đo sức khỏe (Health Board)\n${t("health")}\n\n` +
    `## 7. Review cuối ngày (Evening Review)\n### 7.0 Nhật ký hoàn thành (tự động)\n\n### 7.1 Giá trị đã tạo\n${t("value")}\n\n### 7.2 Từ khóa AHA\n${t("aha")}\n\n### 7.3 Capture cần xử lý sâu\n${t("deep")}\n\n### 7.4 Việc chuyển sang ngày mai\n${t("carry")}\n\n### 7.5 Tôi biết ơn\n${t("grateful")}\n\n` +
    `## 8. Hành trình chiến binh (Warrior Journey) 🔒\n\n\n## 9. Liên kết (Links)\n\n`;
}

// ---- đọc toàn bộ ngày ----
function parseDay(content) {
  const t = {}; for (const k of TABLE_KEYS) t[k] = getTable(content, k);
  return { fm: parseFm(content), t, mit: getMit(content), log: getText(content, "log"), letter: getText(content, "letter"), links: getText(content, "links") };
}
function evalTarget(v, target) {
  if (v === "" || v == null || isNaN(Number(v))) return "";
  const n = Number(v); const t = String(target || "").replace(/,/g, ".").trim(); if (!t) return "";
  let m;
  if ((m = t.match(/^(≤|<=)\s*([\d.]+)/))) return n <= Number(m[2]) ? "ok" : "out";
  if ((m = t.match(/^(<)\s*([\d.]+)/))) return n < Number(m[2]) ? "ok" : "out";
  if ((m = t.match(/^(≥|>=)\s*([\d.]+)/))) return n >= Number(m[2]) ? "ok" : "out";
  if ((m = t.match(/^(>)\s*([\d.]+)/))) return n > Number(m[2]) ? "ok" : "out";
  if ((m = t.match(/^([\d.]+)\s*[–\-—]\s*([\d.]+)/))) return n >= Number(m[1]) && n <= Number(m[2]) ? "ok" : "out";
  if ((m = t.match(/^=?\s*([\d.]+)$/))) return n === Number(m[1]) ? "ok" : "out";
  return "";
}
function scoreOf(d) {
  const fm = d.fm; let s = 0;
  const mitOn = fm.mit && fm.mit_status && fm.mit_status !== "none";
  if (mitOn) s += 10;
  if (fm.mit_status === "done") s += 30;
  const plan = d.t.plan.rows; const done = plan.filter(r => keyOf(ACTION_ST, r[3]) === "done").length; const live = plan.filter(r => !["cancelled"].includes(keyOf(ACTION_ST, r[3]))).length;
  if (live) s += Math.round(20 * done / live);
  if (fm.review_done === true) s += 20;
  if (METRICS.some(([k]) => fm[k] !== "" && fm[k] != null)) s += 10;
  if (d.t.domino.rows.length) s += 10;
  return Math.min(100, s);
}
function classOf(d) {
  const fm = d.fm; const plan = d.t.plan.rows; const cal = d.t.cal.rows;
  const anyData = fm.mit || plan.length || cal.length || d.t.domino.rows.length || d.t.quick.rows.length || fm.review_done === true;
  if (!anyData) return "trong";
  const lever = d.t.domino.rows.some(r => ["lesson", "decision", "idea"].includes(keyOf(DOMINO, r[0])));
  if (fm.mit_status === "done" && lever && fm.review_done === true) return "dot-pha";
  if (fm.mit_status === "done") return "tang-truong";
  const anyDone = plan.some(r => keyOf(ACTION_ST, r[3]) === "done") || cal.some(r => keyOf(CAL_ST, r[4]) === "done") || fm.review_done === true;
  return anyDone ? "van-hanh" : "trong";
}
function buildLog(d) {
  const fm = d.fm; const out = [];
  out.push(`- **MIT:** ${fm.mit ? `${fm.mit} — ${MIT_ST[fm.mit_status] || fm.mit_status}` : "chưa chốt"}`);
  const plan = d.t.plan.rows; const done = plan.filter(r => keyOf(ACTION_ST, r[3]) === "done");
  out.push(`- **Hành động:** ${done.length}/${plan.length} đã xong${done.length ? " — " + done.map(r => r[1]).join("; ") : ""}`);
  const cal = d.t.cal.rows; const calDone = cal.filter(r => keyOf(CAL_ST, r[4]) === "done");
  out.push(`- **Lịch & họp:** ${calDone.length}/${cal.length} đã diễn ra${calDone.length ? " — " + calDone.map(r => r[2]).join("; ") : ""}`);
  const dm = d.t.domino.rows; if (dm.length) out.push(`- **Domino:** ${dm.length} mục (${DOMINO.filter(x => dm.some(r => keyOf(DOMINO, r[0]) === x[0])).map(x => x[1]).join(", ")})`);
  const hc = METRICS.filter(([k]) => fm[k] !== "" && fm[k] != null).length; out.push(`- **Sức khỏe:** ${hc}/${METRICS.length} chỉ số đã ghi`);
  if (d.t.quick.rows.length) out.push(`- **Ghi nhanh:** ${d.t.quick.rows.length} mục`);
  return out.join("\n");
}

// ---------- UI tiện ích ----------
function ic(parent, name, cls) { const s = parent.createSpan({ cls: "ddy-ic" + (cls ? " " + cls : "") }); setIcon(s, name); return s; }
function btn(parent, text, opts = {}) { const b = parent.createEl("button", { cls: "btn" + (opts.cls ? " " + opts.cls : "") }); if (opts.icon) ic(b, opts.icon); b.createSpan({ text }); if (opts.title) b.title = opts.title; if (opts.onClick) b.onclick = e => { e.preventDefault(); opts.onClick(e); }; if (opts.disabled) b.disabled = true; return b; }
function chip(parent, text, cls) { const c = parent.createSpan({ cls: "chip" + (cls ? " " + cls : "") }); c.createEl("i"); c.createSpan({ text }); return c; }
function help(parent, when, how, rule) { const h = parent.createDiv({ cls: "ddy-help" }); const row = (k, v) => { if (!v) return; const d = h.createDiv(); d.createEl("b", { text: k + " " }); d.createSpan({ text: v }); }; row("Khi nào?", when); row("Cách điền:", how); row("Nguyên tắc:", rule); return h; }
function selectEl(parent, list, value, onChange, cls) { const s = parent.createEl("select", { cls: "ddy-sel " + (cls || "") }); for (const [k, l] of list) { const o = s.createEl("option", { value: k, text: l }); if (k === value) o.selected = true; } s.onchange = () => onChange(s.value); s.addClass("st-" + value); return s; }
function ring(parent, pct, label, cls) {
  const r = 26, c = 2 * Math.PI * r; const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const w = parent.createDiv({ cls: "ddy-ring " + (cls || "") });
  w.innerHTML = `<svg viewBox="0 0 64 64"><circle class="bg" cx="32" cy="32" r="${r}"/><circle class="fg" cx="32" cy="32" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg>`;
  w.createDiv({ cls: "ddy-ring-v", text: String(Math.round(p)) }); w.createDiv({ cls: "ddy-ring-l", text: label }); return w;
}

// ---------- Form modal dùng chung ----------
class FormModal extends Modal {
  constructor(app, plugin, cfg) { super(app); this.plugin = plugin; this.cfg = cfg; this.inputs = {}; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl); this.modalEl.addClass("ddy-modal");
    const r = this.contentEl.createDiv({ cls: "ddo" });
    r.createEl("h1", { text: this.cfg.title });
    if (this.cfg.lead) r.createDiv({ cls: "ddo-lead", text: this.cfg.lead });
    const grid = r.createDiv({ cls: "ddo-grid" });
    let first = null;
    for (const f of this.cfg.fields) {
      const w = grid.createDiv({ cls: "ddo-field" + (f.wide ? " wide" : "") + (f.why ? " ddo-why" : "") });
      w.createEl("label", { text: f.label + (f.required ? " *" : "") });
      let el;
      if (f.type === "textarea") { el = w.createEl("textarea"); el.rows = f.rows || 3; }
      else if (f.type === "select") { el = w.createEl("select"); for (const [k, l] of f.options) el.createEl("option", { value: k, text: l }); }
      else { el = w.createEl("input", { type: f.type || "text" }); if (f.step) el.step = f.step; }
      if (f.placeholder) el.placeholder = f.placeholder;
      if (f.value != null) el.value = f.value;
      if (f.help) w.createDiv({ cls: "ddo-help", text: f.help });
      el.addEventListener("keydown", e => { if (e.key === "Enter" && (f.type !== "textarea" || e.ctrlKey || e.metaKey)) { e.preventDefault(); this.submit(); } });
      this.inputs[f.key] = el; if (!first) first = el;
    }
    this.err = r.createDiv({ cls: "ddo-err" });
    const foot = r.createDiv({ cls: "ddo-foot" });
    foot.createDiv({ cls: "ddo-dest", text: this.cfg.hint || "Enter: lưu · Ctrl+Enter trong ô nhiều dòng · Esc: hủy" });
    const b = foot.createDiv({ cls: "ddo-btns" });
    btn(b, "Hủy", { onClick: () => this.close() });
    btn(b, this.cfg.submit || "Lưu", { cls: "primary", onClick: () => this.submit() });
    setTimeout(() => first && first.focus(), 30);
  }
  async submit() {
    const v = {}; for (const f of this.cfg.fields) v[f.key] = (this.inputs[f.key].value || "").trim();
    const miss = this.cfg.fields.filter(f => f.required && !v[f.key]);
    if (miss.length) { this.err.setText("Thiếu: " + miss.map(f => f.label).join(", ")); this.err.addClass("ddo-show"); return; }
    try { await this.cfg.onSubmit(v); this.close(); } catch (e) { console.error(e); this.err.setText("Lỗi: " + e.message); this.err.addClass("ddo-show"); }
  }
  onClose() { this.contentEl.empty(); }
}
class ClaudeConfirmModal extends Modal {
  constructor(app, plugin, onYes) { super(app); this.plugin = plugin; this.onYes = onYes; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl); this.modalEl.addClass("ddy-modal");
    const r = this.contentEl.createDiv({ cls: "ddo" });
    r.createEl("h1", { text: "Chạy Claude cho Daily Note?" });
    r.createDiv({ cls: "ddo-lead", text: "Plugin tạo một BẢN LÀM VIỆC trong thư mục tạm: Daily hôm nay đã bỏ mục 6 Sức khỏe và mục 8 Thư, trích MIT/kế hoạch/review của 7 ngày trước, và nội dung 3 mục tiêu. Claude CLI trên máy anh chỉ đọc thư mục tạm đó (không mở vault), rồi ghi vào đúng một vùng: bảng 1.1 Ứng viên, mục 9 Liên kết, hoặc mục Nháp AI của Tổng kết tuần. Anh vẫn là người chốt." });
    r.createDiv({ cls: "ddo-help", text: "Nội dung bản làm việc được gửi tới Anthropic. Tắt hỏi lần sau trong Cài đặt." });
    const foot = r.createDiv({ cls: "ddo-foot" }); foot.createDiv();
    const b = foot.createDiv({ cls: "ddo-btns" });
    btn(b, "Hủy", { onClick: () => this.close() });
    btn(b, "Đồng ý, chạy Claude", { cls: "primary", onClick: () => { this.close(); this.onYes(); } });
  }
  onClose() { this.contentEl.empty(); }
}
class LetterModal extends Modal {
  constructor(app, plugin, dateStr, text, onSave) { super(app); this.plugin = plugin; this.dateStr = dateStr; this.text = text; this.onSave = onSave; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl); this.modalEl.addClass("ddy-modal ddy-letter-modal");
    const r = this.contentEl.createDiv({ cls: "ddo" });
    const head = r.createDiv({ cls: "ddy-letter-head" });
    head.createEl("h1", { text: "Hành trình chiến binh" });
    const to = this.plugin.settings.letterTo;
    head.createDiv({ cls: "ddo-lead", text: `Hành trình ngày ${ddmm(this.dateStr)}/${this.dateStr.slice(0, 4)}${to ? " · Gửi " + to : ""}. Kể lại điều thật sự đã xảy ra hôm nay, cảm xúc, bài học, và điều muốn các con ghi nhớ. AI không đọc mục này.` });
    const ta = r.createEl("textarea", { cls: "ddy-letter-ta" }); ta.value = this.text || ""; ta.placeholder = "Hôm nay…";
    const foot = r.createDiv({ cls: "ddo-foot" }); foot.createDiv({ cls: "ddo-dest", text: "Ctrl+Enter: lưu · Esc: đóng không lưu" });
    const b = foot.createDiv({ cls: "ddo-btns" });
    btn(b, "Đóng", { onClick: () => this.close() });
    btn(b, "Lưu hành trình", { cls: "primary", onClick: async () => { await this.onSave(ta.value); this.close(); } });
    ta.addEventListener("keydown", async e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); await this.onSave(ta.value); this.close(); } });
    setTimeout(() => ta.focus(), 30);
  }
  onClose() { this.contentEl.empty(); }
}
class LinkPickModal extends Modal {
  constructor(app, plugin, onPick) { super(app); this.plugin = plugin; this.onPick = onPick; }
  onOpen() {
    this.plugin.applyTheme(this.modalEl); this.modalEl.addClass("ddy-modal");
    const r = this.contentEl.createDiv({ cls: "ddo" });
    r.createEl("h1", { text: "Thêm liên kết" });
    const f = r.createDiv({ cls: "ddo-field" }); f.createEl("label", { text: "Tìm note" });
    const inp = f.createEl("input", { type: "text", placeholder: "Gõ tên note…" });
    const list = r.createDiv({ cls: "ddo-list" });
    const files = this.app.vault.getMarkdownFiles();
    const draw = q => { list.empty(); const qq = q.toLowerCase(); const hits = files.filter(x => x.basename.toLowerCase().includes(qq)).slice(0, 12); for (const h of hits) { const row = list.createDiv({ cls: "ddo-row", text: h.path }); row.onclick = () => { this.onPick(h.basename); this.close(); }; } if (!hits.length) list.createDiv({ cls: "ddo-help", text: "Không có note nào khớp." }); };
    inp.oninput = () => draw(inp.value); draw("");
    setTimeout(() => inp.focus(), 30);
  }
  onClose() { this.contentEl.empty(); }
}

// ---------- Daily Hub view ----------
class DailyHubView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.date = mm()().format(DATE); this.refresh = debounce(() => this.render(), 250, true); }
  getViewType() { return HUB_VIEW; } getDisplayText() { return "Daily Hub"; } getIcon() { return "calendar-check"; }
  async setState(state, result) { if (state && state.date) this.date = state.date; await super.setState(state, result); this.render(); }
  getState() { return { date: this.date }; }
  async onOpen() { this.registerEvent(this.app.vault.on("modify", f => { if (this.file && f.path === this.file.path) this.refresh(); })); await this.render(); }
  async onClose() { this.contentEl.empty(); }
  go(date) { this.date = date; this.render(); }
  async op(fn) { try { await fn(); } catch (e) { console.error(e); new Notice("Lỗi: " + e.message); } await this.render(); }
  async render() {
    const root = this.contentEl; const scroll = root.scrollTop; root.empty();
    this.plugin.applyTheme(root); root.addClass("ddy-root"); root.toggleClass("ddy-wide", !!this.plugin.settings.wide);
    const P = this.plugin; const dateStr = this.date;
    const file = await P.ensureDaily(dateStr); this.file = file;
    const content = await this.app.vault.read(file); const d = parseDay(content); this.d = d;
    const fm = d.fm; const live = { score: scoreOf(d), cls: classOf(d) };
    const today = mm()().format(DATE);

    // ---- header ----
    const head = root.createDiv({ cls: "ddy-head" });
    const l3 = head.createDiv({ cls: "logo3d" }); const logo = l3.createDiv({ cls: "logo" }); logo.createEl("img", { attr: { src: P.logoUrl() } }); l3.createDiv({ cls: "refl" }).style.backgroundImage = `url("${P.logoUrl()}")`;
    const title = head.createDiv({ cls: "ddy-title" });
    title.createDiv({ cls: "eyebrow", text: "BRAIN OS · LIFE ENGINE · DAILY NOTE SYSTEM" });
    title.createEl("h2", { text: `HÀNH TRÌNH NGÀY ${mm()(dateStr, DATE).format("DD-MM-YYYY")}` });
    title.createDiv({ cls: "ddy-sub", text: `${dayTitle(dateStr)} · tuần ${fm.week || weekOf(dateStr)}${dateStr === today ? " · hôm nay" : dateStr < today ? " · ngày đã qua" : " · ngày tới"}` });
    title.createDiv({ cls: "ddy-tag", text: P.settings.tagline });
    const nav = title.createDiv({ cls: "hbtns" });
    btn(nav, "", { icon: "chevron-left", title: "Ngày trước", onClick: () => this.go(shiftDay(dateStr, -1)) });
    btn(nav, "Hôm nay", { icon: "calendar", onClick: () => this.go(today) });
    btn(nav, "", { icon: "chevron-right", title: "Ngày sau", onClick: () => this.go(shiftDay(dateStr, 1)) });
    btn(nav, "Mở note", { icon: "file-text", onClick: () => this.app.workspace.getLeaf("tab").openFile(file) });
    btn(nav, "Tổng kết tuần", { icon: "bar-chart-3", onClick: () => P.openWeek(weekOf(dateStr)) });
    btn(nav, P.settings.wide ? "Thu hẹp" : "Một cột rộng", { icon: P.settings.wide ? "minimize-2" : "maximize-2", onClick: async () => { P.settings.wide = !P.settings.wide; await P.saveSettings(); this.render(); } });
    const right = head.createDiv({ cls: "ddy-score" });
    ring(right, fm.review_done === true ? fm.score : live.score, "điểm ngày", "cls-" + live.cls);
    const cc = right.createDiv({ cls: "ddy-class cls-" + live.cls }); cc.createEl("b", { text: DAY_CLASS[live.cls][0] }); cc.createSpan({ text: DAY_CLASS[live.cls][1] });
    if (fm.review_done !== true) right.createDiv({ cls: "ddy-faint", text: "ước tính — chốt review để ghi" });

    if (dateStr !== today && this.openedAt && this.openedAt !== today) { /* không dùng */ }
    if (this.renderedFor && this.renderedFor === dateStr && this.renderedToday && this.renderedToday !== today) {
      const ban = root.createDiv({ cls: "ddy-banner warn" }); ban.createSpan({ text: "Đã sang ngày mới." }); btn(ban, "Mở hôm nay", { cls: "sm", onClick: () => this.go(today) });
    }
    this.renderedFor = dateStr; this.renderedToday = today;

    // ---- stats ----
    const plan = d.t.plan.rows; const planDone = plan.filter(r => keyOf(ACTION_ST, r[3]) === "done").length;
    const cal = d.t.cal.rows; const calDone = cal.filter(r => keyOf(CAL_ST, r[4]) === "done").length;
    const stats = root.createDiv({ cls: "ddy-stats" });
    const stat = (label, value, hint, cls, onClick) => { const s = stats.createDiv({ cls: "ddy-stat " + (cls || "") }); s.createDiv({ cls: "ddy-stat-top", text: label }); s.createDiv({ cls: "ddy-stat-value", text: value }); s.createDiv({ cls: "ddy-stat-hint", text: hint }); if (onClick) { s.addClass("click"); s.onclick = onClick; } return s; };
    stat("MIT", fm.mit ? MIT_ST[fm.mit_status] || "—" : "Chưa chốt", fm.mit ? fm.mit : "bấm để chốt", fm.mit_status === "done" ? "ok" : fm.mit ? "" : "attn", () => this.confirmMit());
    stat("Hành động", `${planDone}/${plan.length}`, "đã xong / kế hoạch", planDone && planDone === plan.length ? "ok" : "");
    stat("Lịch & họp", `${calDone}/${cal.length}`, "đã diễn ra", "");
    stat("Domino", String(d.t.domino.rows.length), "đòn bẩy ghi được", d.t.domino.rows.length ? "insight" : "");
    stat("Review", fm.review_done === true ? "Đã chốt" : "Chưa", fm.review_done === true ? `lúc ${fm.reviewed_at || ""}` : "chốt cuối ngày", fm.review_done === true ? "ok" : "");

    // ---- sections ----
    this.sec(root, "p1", "1", "Ba ưu tiên quan trọng", "Priorities", fm.mit ? "MIT đã chốt" : `${d.t.cand.rows.length} ứng viên`, b => this.secPriorities(b, d, file, dateStr));
    this.sec(root, "p2", "2", "Ghi nhanh trong ngày", "Quick Notes", `${d.t.quick.rows.length} mục`, b => this.secQuick(b, d, file, dateStr));
    this.sec(root, "p3", "3", "Cuộc họp và lịch", "Calendar & Meetings", `${calDone}/${cal.length}`, b => this.secCal(b, d, file, dateStr));
    this.sec(root, "p4", "4", "Kế hoạch hành động", "Action Plan", `${planDone}/${plan.length}${d.t.pending.rows.filter(r => keyOf(APPR_ST, r[3]) === "pending").length ? " · chờ duyệt" : ""}`, b => this.secPlan(b, d, file, dateStr));
    this.sec(root, "p5", "5", "Bảng đo Domino", "Leverage Board", `${d.t.domino.rows.length} mục`, b => this.secDomino(b, d, file, dateStr));
    this.sec(root, "p6", "6", "Bảng đo sức khỏe", "Health Board", `${METRICS.filter(([k]) => fm[k] !== "" && fm[k] != null).length}/${METRICS.length} chỉ số`, b => this.secHealth(b, d, file, dateStr));
    this.sec(root, "p7", "7", "Review cuối ngày", "Evening Review", fm.review_done === true ? "đã chốt" : "chưa chốt", b => this.secReview(b, d, file, dateStr));
    this.sec(root, "p8", "8", "Hành trình chiến binh", "Warrior Journey 🔒", d.letter ? `${d.letter.length} ký tự` : "chưa viết", b => this.secLetter(b, d, file, dateStr));
    this.sec(root, "p9", "9", "Liên kết", "Links", `${(d.links.match(/\[\[/g) || []).length} note`, b => this.secLinks(b, d, file, dateStr));
    this.sec(root, "p10", "✦", "Triết lý Daily Note", "Philosophy", "", b => this.secPhilosophy(b));
    root.scrollTop = scroll;
  }
  sec(root, key, num, title, en, count, build) {
    const open = !!this.plugin.settings.openSecs[key];
    const s = root.createDiv({ cls: "ddy-sec" + (open ? " open" : "") });
    const h = s.createDiv({ cls: "ddy-sec-h" });
    h.createSpan({ cls: "ddy-sec-n", text: num }); const t = h.createDiv({ cls: "ddy-sec-t" }); t.createEl("b", { text: title.toUpperCase() }); t.createSpan({ text: en });
    if (count) chip(h, count, "cnt"); ic(h, "chevron-down", "chev");
    h.onclick = async () => { this.plugin.settings.openSecs[key] = !open; await this.plugin.saveData(this.plugin.settings); this.render(); };
    if (open) { const b = s.createDiv({ cls: "ddy-sec-b" }); build(b); }
    return s;
  }
  table(parent, key, rows, cellFn, emptyText) {
    const cols = COLS[key]; const wrap = parent.createDiv({ cls: "ddy-tbl-w" });
    const tb = wrap.createEl("table", { cls: "ddy-tbl tbl-" + key }); const tr = tb.createEl("thead").createEl("tr"); for (const c of cols) tr.createEl("th", { text: c }); tr.createEl("th", { text: "" });
    const body = tb.createEl("tbody");
    rows.forEach((r, i) => { const row = body.createEl("tr"); cellFn(row, r, i); });
    if (!rows.length) { const row = body.createEl("tr", { cls: "empty" }); row.createEl("td", { attr: { colspan: cols.length + 1 }, text: emptyText || "Chưa có dòng nào." }); }
    return tb;
  }
  async confirmMit() {
    const d = this.d; new FormModal(this.app, this.plugin, {
      title: "Xác nhận MIT hôm nay", lead: "Chỉ viết một kết quả quan trọng nhất anh phải hoàn thành hôm nay. MIT (Most Important Task) là việc tạo ra giá trị hoặc bước tiến lớn nhất cho mục tiêu hiện tại.",
      fields: [{ key: "mit", label: "MIT", type: "textarea", rows: 3, required: true, value: d.fm.mit || "", placeholder: "Ví dụ: Test Source Hub với 10X Offer, ghi 3 lỗi và quyết định v0.2", wide: true }],
      submit: "Xác nhận MIT", onSubmit: v => this.op(() => this.plugin.confirmMit(this.file, v.mit)),
    }).open();
  }
  secPriorities(b, d, file, dateStr) {
    help(b, "Ngay sau khi mở ngày, trước khi bắt đầu làm việc.", "Plugin gợi ý ứng viên từ MIT dở hôm trước, việc chuyển sang ngày mai, bước kế tiếp của 3 mục tiêu. Chọn một làm MIT, hoặc tự viết.", "Ứng viên chỉ là gợi ý; hệ thống không bịa thêm việc. MIT do anh xác nhận, và chỉ một.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    btn(bar, "Quét lại ứng viên", { icon: "refresh-cw", cls: "sm", onClick: () => this.op(() => this.plugin.refreshCandidates(file, dateStr)) });
    if (this.plugin.canClaude()) btn(bar, this.plugin.running.has(file.path) ? "Claude đang chạy…" : "Gợi ý bằng Claude", { icon: "sparkles", cls: "sm ai", disabled: this.plugin.running.has(file.path), onClick: () => this.plugin.runClaude(file, { kind: "suggest", dateStr }) });
    if (this.plugin.running.has(file.path)) btn(bar, "Dừng", { icon: "square", cls: "sm", onClick: () => this.plugin.cancelClaude(file) });
    const lr = this.plugin.lastRun.get(file.path); if (lr) bar.createSpan({ cls: "ddy-faint", text: `Claude ${lr.failed ? "lỗi" : lr.wrote ? "đã ghi" : "không ghi"} lúc ${lr.at}` });
    const rows = d.t.cand.rows;
    if (!d.t.cand.ok) b.createDiv({ cls: "ddy-banner bad", text: "Không đọc được bảng 1.1 — mở note sửa tay cho đúng 4 cột." });
    const list = b.createDiv({ cls: "ddy-cands" });
    rows.forEach((r, i) => {
      const c = list.createDiv({ cls: "ddy-cand" }); const top = c.createDiv({ cls: "ddy-cand-top" }); top.createSpan({ cls: "ddy-cand-n", text: `${i + 1} · Ứng viên MIT` }); if (r[3]) chip(top, r[3].replace(/\[\[|\]\]/g, ""), "src");
      c.createDiv({ cls: "ddy-cand-t", text: r[1] }); if (r[2]) c.createDiv({ cls: "ddy-cand-r" }).innerHTML = `<b>Lý do:</b> ${r[2]}`;
      const a = c.createDiv({ cls: "ddy-cand-a" }); btn(a, "Chọn làm MIT", { icon: "target", cls: "sm primary", onClick: () => this.op(() => this.plugin.confirmMit(file, r[1])) }); btn(a, "→ Kế hoạch", { icon: "list-plus", cls: "sm", onClick: () => this.op(() => this.plugin.addPlan(file, r[1], r[3] || "Ứng viên")) });
    });
    const n = rows.length; const note = b.createDiv({ cls: "ddy-banner " + (n >= 3 ? "ok" : "warn") }); ic(note, n >= 3 ? "check-circle" : "alert-triangle"); note.createSpan({ text: n ? `Tìm thấy ${n}/3 ứng viên đủ điều kiện; hệ thống không bịa thêm việc.` : "Chưa có ứng viên — bấm Quét lại, hoặc tự viết MIT." });
    const mitBox = b.createDiv({ cls: "ddy-mit" + (d.fm.mit ? " on" : "") });
    const mh = mitBox.createDiv({ cls: "ddy-mit-h" }); ic(mh, "target"); mh.createEl("b", { text: "MIT TÔI XÁC NHẬN HÔM NAY" });
    mitBox.createDiv({ cls: "ddy-help one", text: "MIT là kết quả quan trọng nhất cần đạt trong ngày. Mỗi ngày chỉ chọn một MIT và ưu tiên hoàn thành trước khi chuyển sang việc khác." });
    const mb = mitBox.createDiv({ cls: "ddy-mit-body" });
    if (d.fm.mit) { mb.createDiv({ cls: "ddy-mit-t", text: d.fm.mit }); const r = mb.createDiv({ cls: "ddy-mit-r" }); r.createSpan({ cls: "ddy-faint", text: "Trạng thái: " }); selectEl(r, ACTION_ST.map(([k, l]) => [k === "todo" ? "confirmed" : k, k === "todo" ? "Đã chốt" : l]), d.fm.mit_status === "none" ? "confirmed" : d.fm.mit_status, v => this.op(() => this.plugin.setMitStatus(file, v))); btn(r, "Sửa MIT", { icon: "pencil", cls: "sm", onClick: () => this.confirmMit() }); }
    else { mb.createDiv({ cls: "ddy-faint", text: "Chưa chốt." }); btn(mb, "Xác nhận MIT", { icon: "check", cls: "primary", onClick: () => this.confirmMit() }); }
  }
  secQuick(b, d, file, dateStr) {
    help(b, "Bất cứ lúc nào trong ngày, 10 giây.", "Một dòng một ý. Chọn Đi đâu: Ghi nhớ (giữ tại đây), Capture (tạo note trong 1 INBOX), Kế hoạch (thành hành động).", "Ghi trước, phán xét sau. Thứ gì cần xử lý sâu thì gửi sang Capture ngay.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    btn(bar, "Ghi nhanh", { icon: "plus", cls: "sm primary", onClick: () => new FormModal(this.app, this.plugin, { title: "Ghi nhanh", fields: [{ key: "text", label: "Nội dung", type: "textarea", rows: 3, required: true, wide: true }, { key: "dest", label: "Đi đâu", type: "select", options: QUICK_DEST }], onSubmit: v => this.op(() => this.plugin.addQuick(file, dateStr, v.text, v.dest)) }).open() });
    this.table(b, "quick", d.t.quick.rows, (row, r, i) => { row.createEl("td", { cls: "mono", text: r[0] }); row.createEl("td", { text: r[1] }); const td = row.createEl("td"); chip(td, r[2] || "Ghi nhớ", r[2].startsWith("→") ? "ok" : ""); const a = row.createEl("td", { cls: "acts" }); if (!/\[\[/.test(r[2])) { btn(a, "→ Capture", { cls: "sm", onClick: () => this.op(() => this.plugin.quickTo(file, dateStr, i, "capture")) }); btn(a, "→ Kế hoạch", { cls: "sm", onClick: () => this.op(() => this.plugin.quickTo(file, dateStr, i, "plan")) }); } });
  }
  secCal(b, d, file, dateStr) {
    help(b, "Khi có cuộc họp, cuộc hẹn hoặc sự kiện có khung giờ trong ngày.", "Ghi Từ, Đến, Sự kiện và Kết quả cần có; sau khi kết thúc, chọn trạng thái rồi bổ sung Kết quả thực tế / Next Action.", "Mỗi cuộc gặp phải có kết quả cần có trước khi diễn ra. Google Calendar chưa đồng bộ ở v0.1.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    btn(bar, "Thêm cuộc họp hoặc lịch", { icon: "plus", cls: "sm primary", onClick: () => new FormModal(this.app, this.plugin, { title: "Thêm cuộc họp hoặc lịch", fields: [{ key: "from", label: "Từ giờ", type: "time", value: mm()().format("HH:00"), required: true, help: "Định dạng 24 giờ" }, { key: "to", label: "Đến giờ", type: "time", value: mm()().add(1, "hour").format("HH:00") }, { key: "event", label: "Sự kiện", required: true, wide: true, placeholder: "Gọi Hoàng về lịch coaching" }, { key: "want", label: "Kết quả cần có", wide: true, placeholder: "Chốt được ngày và nội dung buổi 1" }], submit: "Thêm vào Daily Note", onSubmit: v => this.op(() => this.plugin.addCal(file, v)) }).open() });
    this.table(b, "cal", d.t.cal.rows, (row, r, i) => { row.createEl("td", { cls: "mono", text: r[0] }); row.createEl("td", { cls: "mono", text: r[1] }); row.createEl("td", { text: r[2] }); row.createEl("td", { cls: "muted", text: r[3] }); const td = row.createEl("td"); selectEl(td, CAL_ST, keyOf(CAL_ST, r[4]), v => this.op(() => this.plugin.setCalStatus(file, i, v))); row.createEl("td", { cls: "muted", text: r[5] }); const a = row.createEl("td", { cls: "acts" }); btn(a, "Xác nhận", { cls: "sm", onClick: () => new FormModal(this.app, this.plugin, { title: "Xác nhận cuộc họp / sự kiện", lead: `${r[0]}–${r[1]} · ${r[2]}`, fields: [{ key: "status", label: "Trạng thái", type: "select", options: CAL_ST, value: "done" }, { key: "result", label: "Kết quả thực tế", type: "textarea", rows: 2, wide: true, value: r[5] }, { key: "next", label: "Next Action (tùy chọn)", wide: true, placeholder: "Việc kế tiếp sinh ra từ cuộc gặp" }, { key: "toplan", label: "Đưa Next Action vào kế hoạch?", type: "select", options: [["yes", "Có"], ["no", "Không"]] }], onSubmit: v => this.op(() => this.plugin.confirmCal(file, i, v)) }).open() }); });
  }
  secPlan(b, d, file, dateStr) {
    help(b, "Sau khi chốt MIT; cập nhật trạng thái trong ngày.", "Việc hôm trước: duyệt từng dòng. Thêm việc mới bằng nút +. Đổi trạng thái ở cột cuối.", "LUẬT MIT: hành động số 1 phải trực tiếp triển khai MIT đã xác nhận hôm nay. Chỉ anh phê duyệt mới thành kế hoạch chính thức (Human Gate).");
    const pend = d.t.pending.rows; const waiting = pend.filter(r => keyOf(APPR_ST, r[3]) === "pending").length;
    const ph = b.createDiv({ cls: "ddy-sub-h" }); ic(ph, "inbox"); ph.createEl("b", { text: "VIỆC TỪ HÔM TRƯỚC — CHỜ DUYỆT" }); if (waiting) chip(ph, `${waiting} chờ`, "warn"); btn(ph, "Quét lại việc hôm trước", { icon: "refresh-cw", cls: "sm", onClick: () => this.op(() => this.plugin.scanCarry(file, dateStr, true)) });
    b.createDiv({ cls: "ddy-help one", text: "Cơ chế: tự lấy các việc trong “7.4 Việc chuyển sang ngày mai” của Daily Note gần nhất, nhưng chưa đưa vào kế hoạch. Human Gate: chỉ việc anh phê duyệt mới thành kế hoạch chính thức." });
    this.table(b, "pending", pend, (row, r, i) => { row.createEl("td", { cls: "mono", text: r[0] }); row.createEl("td", { text: r[1] }); row.createEl("td", { cls: "muted", text: r[2].replace(/\[\[|\]\]/g, "") }); const st = keyOf(APPR_ST, r[3]); const td = row.createEl("td"); chip(td, labelOf(APPR_ST, st), st === "approved" ? "ok" : st === "skipped" ? "faint" : "warn"); const a = row.createEl("td", { cls: "acts" }); if (st === "pending") { btn(a, "Phê duyệt vào kế hoạch", { cls: "sm primary", onClick: () => this.op(() => this.plugin.approvePending(file, dateStr, i, true)) }); btn(a, "Bỏ qua hôm nay", { cls: "sm", onClick: () => this.op(() => this.plugin.approvePending(file, dateStr, i, false)) }); } }, "Không có việc chờ duyệt.");
    const kh = b.createDiv({ cls: "ddy-sub-h" }); ic(kh, "list-checks"); kh.createEl("b", { text: "KẾ HOẠCH CHÍNH THỨC" });
    btn(kh, "Thêm hành động", { icon: "plus", cls: "sm primary", onClick: () => new FormModal(this.app, this.plugin, { title: "Thêm hành động tiếp theo", fields: [{ key: "text", label: "Hành động", type: "textarea", rows: 2, required: true, wide: true, placeholder: "Động từ + việc cụ thể + kết quả" }, { key: "source", label: "Nguồn", placeholder: "Tự thêm", value: "Tự thêm" }], onSubmit: v => this.op(() => this.plugin.addPlan(file, v.text, v.source || "Tự thêm")) }).open() });
    if (!d.fm.mit) { const w = b.createDiv({ cls: "ddy-banner warn" }); ic(w, "alert-triangle"); w.createSpan({ text: "Chưa chốt MIT — hành động số 1 sẽ tự chèn khi anh xác nhận MIT." }); }
    this.table(b, "plan", d.t.plan.rows, (row, r, i) => { const isMit = i === 0 && d.fm.mit && r[1] === d.fm.mit; row.toggleClass("mit-row", !!isMit); row.createEl("td", { cls: "mono", text: r[0] }); const t = row.createEl("td"); if (isMit) chip(t, "MIT", "mit"); t.createSpan({ text: " " + r[1] }); row.createEl("td", { cls: "muted", text: r[2].replace(/\[\[|\]\]/g, "") }); const td = row.createEl("td"); selectEl(td, ACTION_ST, keyOf(ACTION_ST, r[3]), v => this.op(() => this.plugin.setPlanStatus(file, i, v))); row.createEl("td", { cls: "acts" }); }, "Chưa có hành động. Chốt MIT hoặc bấm Thêm hành động.");
  }
  secDomino(b, d, file, dateStr) {
    help(b, "Ngay khi gặp: câu hỏi, ý tưởng, bài học, quyết định, quan sát, người cần liên hệ.", "Một dòng Nội dung + một dòng Vì sao + Nguồn. 30 giây là đủ.", "Cả ngày không tạo ra gì, không học được gì thì cũng ghi; sáng mai nhìn lại mới biết cái nào là đòn bẩy. Thứ cần xử lý sâu: Gửi sang Capture.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    for (const [k, l, i] of DOMINO) btn(bar, l, { icon: i, cls: "sm", onClick: () => new FormModal(this.app, this.plugin, { title: `Thêm: ${l}`, fields: [{ key: "type", label: "Loại", type: "select", options: DOMINO.map(x => [x[0], x[1]]), value: k }, { key: "text", label: "Nội dung", type: "textarea", rows: 3, required: true, wide: true }, { key: "why", label: "Vì sao đáng ghi?", type: "textarea", rows: 2, wide: true, why: true, placeholder: "Nó có thể thay đổi gì, tạo ra tác động gì?" }, { key: "source", label: "Nguồn", placeholder: "Sách, người, bối cảnh, note…" }], onSubmit: v => this.op(() => this.plugin.addDomino(file, v)) }).open() });
    this.table(b, "domino", d.t.domino.rows, (row, r, i) => { const k = keyOf(DOMINO, r[0]); const td = row.createEl("td"); chip(td, labelOf(DOMINO, k), "dm-" + k); row.createEl("td", { text: r[1] }); row.createEl("td", { cls: "muted", text: r[2] }); const s = row.createEl("td", { cls: "muted" }); s.innerHTML = r[3].replace(/\[\[([^\]]+)\]\]/g, "<b>$1</b>"); const a = row.createEl("td", { cls: "acts" }); if (!/\[\[/.test(r[3])) btn(a, "→ Capture", { cls: "sm", onClick: () => this.op(() => this.plugin.dominoToCapture(file, dateStr, i)) }); });
  }
  secHealth(b, d, file, dateStr) {
    help(b, "Sáng (ngủ, HRV, năng lượng) và tối (cân nặng, nước, bước).", "Bấm Nhập chỉ số; ô trống thì bỏ qua. Mục tiêu đọc từ note “Mục tiêu sức khỏe 2026” (một chỗ duy nhất, không chép vào Daily).", "Chỉ đo và đối chiếu ngưỡng, không tư vấn y khoa. Skill health-analysis của Claude có thể ghi vào các trường này.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    btn(bar, "Nhập chỉ số", { icon: "activity", cls: "sm primary", onClick: () => new FormModal(this.app, this.plugin, { title: "Chỉ số sức khỏe hôm nay", fields: METRICS.map(([k, l]) => ({ key: k, label: l, type: "number", step: "any", value: d.fm[k] === "" || d.fm[k] == null ? "" : d.fm[k] })), onSubmit: v => this.op(() => this.plugin.setHealth(file, v)) }).open() });
    btn(bar, "Mở Mục tiêu sức khỏe 2026", { icon: "flag", cls: "sm", onClick: () => this.plugin.openOrCreateTargets() });
    const targets = this.plugin.targetsSync();
    const wrap = b.createDiv({ cls: "ddy-tbl-w" }); const tb = wrap.createEl("table", { cls: "ddy-tbl" }); const tr = tb.createEl("thead").createEl("tr"); for (const c of COLS.health) tr.createEl("th", { text: c });
    const body = tb.createEl("tbody");
    for (const [k, l] of METRICS) { const v = d.fm[k]; const t = targets[k] || ""; const ev = evalTarget(v, t); const row = body.createEl("tr"); row.createEl("td", { text: l }); row.createEl("td", { cls: "mono", text: v === "" || v == null ? "—" : String(v) }); row.createEl("td", { cls: "mono muted", text: t || "—" }); const td = row.createEl("td"); if (ev) chip(td, ev === "ok" ? "ổn" : "ngoài ngưỡng", ev === "ok" ? "ok" : "bad"); else td.createSpan({ cls: "ddy-faint", text: v === "" || v == null ? "chưa nhập" : "chưa có mục tiêu" }); }
  }
  secReview(b, d, file, dateStr) {
    help(b, "Một lần vào cuối ngày, sau khi xác nhận lịch và trạng thái việc.", "Nhật ký hoàn thành tự điền. Mỗi bảng ghi một ý rõ ràng; bấm + để thêm. Xong thì Chốt review.", "Ghi sự thật đã xảy ra, bài học áp dụng được và hành động cụ thể cho ngày tiếp theo. Việc chưa xong nhưng còn quan trọng → Việc chuyển sang ngày mai.");
    const lh = b.createDiv({ cls: "ddy-sub-h auto" }); ic(lh, "bot"); lh.createEl("b", { text: "NHẬT KÝ HOÀN THÀNH TỰ ĐỘNG" }); chip(lh, d.fm.review_done === true ? "đã ghi lúc chốt" : "xem trước", d.fm.review_done === true ? "ok" : "");
    const pre = b.createDiv({ cls: "ddy-log" }); pre.innerHTML = (d.fm.review_done === true && d.log ? d.log : buildLog(d)).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split("\n").map(x => `<div>${x.replace(/^- /, "")}</div>`).join("");
    const sub = (key, n, title, when, ex, fields) => {
      const h = b.createDiv({ cls: "ddy-sub-h" }); h.createSpan({ cls: "ddy-sec-n sm", text: n }); h.createEl("b", { text: title }); btn(h, "+", { cls: "sm", title: "Thêm dòng", onClick: () => new FormModal(this.app, this.plugin, { title, lead: when, fields, onSubmit: v => this.op(() => this.plugin.addRow(file, key, fields.map(f => v[f.key]))) }).open() });
      b.createDiv({ cls: "ddy-help one" }).innerHTML = `<b>Viết gì?</b> ${when} <b>Ví dụ:</b> <i>${ex}</i>`;
      this.table(b, key, d.t[key].rows, (row, r) => { r.forEach((c, j) => row.createEl("td", { cls: j ? "muted" : "", text: c })); row.createEl("td"); });
    };
    sub("value", "1", "Giá trị đã tạo", "Giá trị, lợi ích hoặc người nhận giá trị; và kết quả cụ thể anh đã tạo ra hôm nay.", "“Đội ngũ vận hành rõ ràng” — hoàn thiện quy trình Daily Note để cả nhà dùng được.", [{ key: "a", label: "Giá trị", required: true, wide: true }, { key: "b", label: "Điều đã tạo giá trị", type: "textarea", rows: 2, wide: true }]);
    sub("aha", "2", "Từ khóa AHA", "Một cụm từ thật ngắn để nhớ lại bài học, và bài học rút ra từ tình huống thật.", "“Agenda trước họp” — họp thiếu agenda kéo dài gấp đôi; mai gửi agenda trước.", [{ key: "a", label: "Từ khóa", required: true, wide: true }, { key: "b", label: "Điều học được", type: "textarea", rows: 2, wide: true }]);
    sub("deep", "3", "Capture cần xử lý sâu", "Ý tưởng, thông tin hoặc vấn đề cần đưa vào Capture để xử lý sâu và phân loại sau.", "Ý tưởng tạo Agent viết offer cho công ty.", [{ key: "a", label: "Capture", required: true, wide: true }, { key: "b", label: "Note liên quan", placeholder: "[[tên note]]" }]);
    sub("carry", "4", "Việc chuyển sang ngày mai", "Việc chưa xong nhưng vẫn còn quan trọng; viết thành hành động cụ thể kèm hạn.", "Gửi bản offer đã sửa cho đội Sale trước 10:00 sáng mai.", [{ key: "a", label: "Việc", required: true, wide: true }, { key: "b", label: "Hạn", placeholder: "10:00 mai" }, { key: "c", label: "Đã chuyển", value: "", placeholder: "(plugin ghi)" }]);
    sub("grateful", "5", "Tôi biết ơn", "Hôm nay anh biết ơn ai, điều gì hoặc cơ hội nào, và lý do cụ thể.", "Biết ơn Tố Yến đã chủ động thử quy trình video AI mới.", [{ key: "a", label: "Biết ơn", required: true, wide: true }, { key: "b", label: "Vì", type: "textarea", rows: 2, wide: true }]);
    const foot = b.createDiv({ cls: "ddy-bar end" });
    btn(foot, d.fm.review_done === true ? "Chốt lại review" : "Chốt review cuối ngày", { icon: "check-check", cls: "primary", onClick: () => {
      const needAsk = d.fm.mit && !["done", "moved", "cancelled"].includes(d.fm.mit_status);
      if (needAsk) new FormModal(this.app, this.plugin, { title: "MIT chưa xong", lead: `“${d.fm.mit}” đang ở trạng thái ${MIT_ST[d.fm.mit_status]}. Chuyển sang ngày mai?`, fields: [{ key: "carry", label: "Quyết định", type: "select", options: [["yes", "Chuyển MIT sang ngày mai"], ["no", "Không, giữ nguyên trạng thái"]] }], submit: "Chốt review", onSubmit: v => this.op(() => this.plugin.closeReview(file, { carryMit: v.carry === "yes" })) }).open();
      else this.op(() => this.plugin.closeReview(file, {}));
    } });
  }
  secLetter(b, d, file, dateStr) {
    const to = this.plugin.settings.letterTo;
    help(b, "Cuối ngày, sau khi chốt review, khi còn 5 phút yên tĩnh.", `Viết thư cho ${to || "người anh chọn (đặt trong Cài đặt)"}: điều thật sự đã xảy ra, cảm xúc, bài học, điều muốn họ ghi nhớ.`, "Vùng riêng tư 🔒: AI không đọc, không gửi ra ngoài. Không cần hay, cần thật.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    btn(bar, d.letter ? "Viết tiếp (toàn màn hình)" : "Viết hành trình (toàn màn hình)", { icon: "pen-line", cls: "sm primary", onClick: () => new LetterModal(this.app, this.plugin, dateStr, d.letter, t => this.op(() => this.plugin.saveLetter(file, t))).open() });
    const ta = b.createEl("textarea", { cls: "ddy-letter-ta inline" }); ta.value = d.letter || ""; ta.placeholder = "Hôm nay…"; ta.addEventListener("blur", async () => { if (ta.value !== (d.letter || "")) await this.op(() => this.plugin.saveLetter(file, ta.value)); });
  }
  secLinks(b, d, file, dateStr) {
    help(b, "Khi ngày này liên quan một note anh sẽ cần tra lại.", "Bấm Thêm liên kết và chọn note; hoặc Gợi ý bằng Claude rồi tick.", "AI chỉ lập danh sách, không tự đưa vào; anh chọn.");
    const bar = b.createDiv({ cls: "ddy-bar" });
    btn(bar, "Thêm liên kết", { icon: "link", cls: "sm primary", onClick: () => new LinkPickModal(this.app, this.plugin, name => this.op(() => this.plugin.addLink(file, name))).open() });
    if (this.plugin.canClaude()) btn(bar, "Gợi ý bằng Claude", { icon: "sparkles", cls: "sm ai", disabled: this.plugin.running.has(file.path), onClick: () => this.plugin.runClaude(file, { kind: "links", dateStr }) });
    const list = b.createDiv({ cls: "ddy-links" });
    const lines = (d.links || "").split("\n").filter(x => x.trim());
    for (const ln of lines) { const row = list.createDiv({ cls: "ddy-link-row" }); const name = wikiName(ln); if (name) { const a = row.createEl("a", { text: name, cls: "internal-link" }); a.onclick = e => { e.preventDefault(); this.app.workspace.openLinkText(name, file.path, true); }; if (/gợi ý/i.test(ln)) chip(row, "AI gợi ý", "ai"); } else row.createSpan({ cls: "muted", text: ln }); }
    if (!lines.length) list.createDiv({ cls: "ddy-faint", text: "Chưa có liên kết." });
  }
  secPhilosophy(b) {
    const items = [["Một MIT, không ba", "Ngày nào cũng có việc gấp. Ngày tốt là ngày việc quan trọng nhất xong trước khi việc gấp tới."], ["Human Gate", "Máy đề xuất, anh quyết. Việc hôm qua không tự chui vào hôm nay."], ["Bằng chứng, không cảm giác", "Trạng thái, giờ, kết quả thực tế. Cuối tuần nhìn số, không nhìn ký ức."], ["Ghi trước, phán xét sau", "Domino và Ghi nhanh là chỗ đổ xuống. Capture và Distillation mới là chỗ lọc."], ["Vòng khép", "Sáng chốt → ngày làm → tối review → sáng mai nhận lại. Vòng không đứt thì tuần nào cũng tốt hơn tuần trước."]];
    const g = b.createDiv({ cls: "ddy-phil" }); for (const [t, s] of items) { const c = g.createDiv({ cls: "ddy-phil-c" }); c.createEl("b", { text: t }); c.createDiv({ text: s }); }
    b.createDiv({ cls: "ddy-faint", text: "Daily Note System (Nhật ký ngày) · SYS-002.1 · Life Engine (Sống đều) · Brain OS. Lấy ý từ 10X Daily Note™ của Lương Trainer, viết lại cho Brain OS." });
  }
}

// ---------- Week view ----------
class WeekView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.week = mm()().format("GGGG-[W]WW"); }
  getViewType() { return WEEK_VIEW; } getDisplayText() { return "Tổng kết tuần"; } getIcon() { return "bar-chart-3"; }
  async setState(state, result) { if (state && state.week) this.week = state.week; await super.setState(state, result); this.render(); }
  getState() { return { week: this.week }; }
  async onOpen() { await this.render(); }
  async onClose() { this.contentEl.empty(); }
  async render() {
    const root = this.contentEl; root.empty(); this.plugin.applyTheme(root); root.addClass("ddy-root"); root.addClass("ddw-root");
    const P = this.plugin; const w = this.week; const data = await P.weekData(w); const days = weekDays(w);
    const head = root.createDiv({ cls: "ddy-head" });
    const l3 = head.createDiv({ cls: "logo3d" }); l3.createDiv({ cls: "logo" }).createEl("img", { attr: { src: P.logoUrl() } }); l3.createDiv({ cls: "refl" }).style.backgroundImage = `url("${P.logoUrl()}")`;
    const title = head.createDiv({ cls: "ddy-title" });
    title.createDiv({ cls: "eyebrow", text: "BRAIN OS · LIFE ENGINE · TỔNG KẾT TUẦN" });
    title.createEl("h2", { text: `TỔNG KẾT TUẦN ${w.replace(/^\d{4}-W/, "")} · ${w.slice(0, 4)}` });
    title.createDiv({ cls: "ddy-sub", text: `${ddmm(days[0])} → ${ddmm(days[6])} · số liệu tính lại từ 7 Daily Note mỗi lần mở` });
    const nav = title.createDiv({ cls: "hbtns" });
    btn(nav, "", { icon: "chevron-left", onClick: () => { this.week = shiftWeek(w, -1); this.render(); } });
    btn(nav, "Tuần này", { icon: "calendar", onClick: () => { this.week = mm()().format("GGGG-[W]WW"); this.render(); } });
    btn(nav, "", { icon: "chevron-right", onClick: () => { this.week = shiftWeek(w, 1); this.render(); } });
    btn(nav, "Tạo / cập nhật note Tổng kết tuần", { icon: "file-plus", cls: "primary", onClick: async () => { const f = await P.writeWeekly(w); new Notice(`Đã ghi ${f.basename}`); this.render(); } });
    btn(nav, "Mở note tuần", { icon: "file-text", onClick: async () => { const f = await P.weeklyFile(w); if (f) this.app.workspace.getLeaf("tab").openFile(f); else new Notice("Chưa có note Tổng kết tuần — bấm Tạo trước."); } });
    if (P.canClaude()) btn(nav, "Nháp Tổng kết bằng Claude", { icon: "sparkles", cls: "ai", onClick: async () => { const f = await P.writeWeekly(w); P.runClaude(f, { kind: "weekly", week: w }); } });
    const right = head.createDiv({ cls: "ddy-score row" });
    ring(right, data.avgScore, "điểm TB", ""); ring(right, data.mitConfirmed ? Math.round(100 * data.mitDone / data.mitConfirmed) : 0, "% MIT xong", "cls-tang-truong"); ring(right, Math.round(100 * data.daysWithData / 7), `${data.daysWithData}/7 ngày`, "cls-dot-pha");
    const grp = (label, items) => { const g = root.createDiv({ cls: "ddw-grp" }); const h = g.createDiv({ cls: "ddy-sub-h" }); h.createEl("b", { text: label }); const grid = g.createDiv({ cls: "ddy-stats" }); for (const [l, v, hint, cls] of items) { const s = grid.createDiv({ cls: "ddy-stat " + (cls || "") }); s.createDiv({ cls: "ddy-stat-top", text: l }); s.createDiv({ cls: "ddy-stat-value", text: v }); s.createDiv({ cls: "ddy-stat-hint", text: hint || "" }); } };
    grp("HÀNH ĐỘNG", [["MIT hoàn thành", `${data.mitDone}/${data.mitConfirmed}`, "trên số MIT đã chốt", data.mitDone ? "ok" : ""], ["Kế hoạch hành động", `${data.actionsDone}/${data.actionsTotal}`, "đã xong / tổng"], ["Lịch & họp", `${data.calDone}/${data.calTotal}`, "đã diễn ra"], ["Chuyển sang ngày mai", String(data.carried), "dòng 7.4 trong tuần"], ["Việc bị dời lại", String(data.moved), "hành động trạng thái Chuyển ngày", data.moved > 3 ? "attn" : ""]]);
    grp("GHI NHẬN CUỐI NGÀY", [["Review đã chốt", `${data.reviewsDone}/7`, "", data.reviewsDone >= 5 ? "ok" : ""], ["Giá trị đã tạo", String(data.values)], ["Từ khóa AHA", String(data.ahas)], ["Capture cần xử lý sâu", String(data.deeps)], ["Tôi biết ơn", String(data.gratefuls)], ["Hành trình chiến binh", `${data.letters}/7`, "ngày có thư"]]);
    grp("ĐÒN BẨY TRIỆU ĐÔ", DOMINO.map(([k, l]) => [l, String(data.domino[k] || 0), "", data.domino[k] ? "insight" : ""]));
    const jh = root.createDiv({ cls: "ddy-sub-h" }); ic(jh, "route"); jh.createEl("b", { text: "HÀNH TRÌNH CHIẾN BINH TUẦN" }); jh.createSpan({ cls: "ddy-faint", text: `Tuần này: ${data.classes["dot-pha"] || 0} đột phá · ${data.classes["tang-truong"] || 0} tăng trưởng · ${data.classes["van-hanh"] || 0} vận hành · ${data.classes.trong || 0} trống. Bấm thẻ để mở ngày.` });
    const grid = root.createDiv({ cls: "ddw-days" });
    for (const dd of data.days) {
      const c = grid.createDiv({ cls: "ddw-day cls-" + dd.cls }); c.onclick = () => P.openHub(dd.date);
      c.createDiv({ cls: "ddw-day-h", text: `${VI_DAYS[mm()(dd.date, DATE).day()]} ${ddmm(dd.date)}` });
      const box = c.createDiv({ cls: "ddw-day-box" }); box.createEl("b", { text: DAY_CLASS[dd.cls][0] }); box.createDiv({ cls: "ddw-day-mit", text: dd.exists ? (dd.mit || "chưa chốt MIT") : "chưa ghi việc nào" });
      const f = c.createDiv({ cls: "ddw-day-f" }); f.createSpan({ cls: "mono", text: dd.exists ? `${dd.score} đ` : "—" }); if (dd.exists) chip(f, MIT_ST[dd.mitStatus] || "—", dd.mitStatus === "done" ? "ok" : "");
    }
    const leg = root.createDiv({ cls: "ddw-legend" }); for (const k of Object.keys(DAY_CLASS)) { const s = leg.createSpan({ cls: "cls-" + k }); s.createEl("i"); s.createSpan({ text: `${DAY_CLASS[k][0]} — ${DAY_CLASS[k][1]}` }); }
    const wf = await P.weeklyFile(w); const lr = wf && P.lastRun.get(wf.path);
    const rh = root.createDiv({ cls: "ddy-sub-h" }); ic(rh, "file-text"); rh.createEl("b", { text: "NOTE TỔNG KẾT TUẦN" }); chip(rh, wf ? "đã có" : "chưa tạo", wf ? "ok" : "warn"); if (lr) rh.createSpan({ cls: "ddy-faint", text: `Claude ${lr.failed ? "lỗi" : lr.wrote ? "đã ghi nháp" : "không ghi"} lúc ${lr.at}` });
    root.createDiv({ cls: "ddy-help one", text: "Note tuần là bản phái sinh: số liệu, bảng 7 ngày, gom Domino/Giá trị/AHA/Biết ơn, mục Nháp AI (chỉ ghi khi anh bấm), và mục Nhận xét của tôi (plugin không chạm). Weekly Review của Upgrade Engine sẽ nhúng note này." });
  }
}

// ---------- Settings ----------
class DailySettingTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this; containerEl.empty(); const P = this.plugin;
    containerEl.createEl("h2", { text: "Daily Hub" });
    const txt = (name, desc, key) => new Setting(containerEl).setName(name).setDesc(desc).addText(t => t.setValue(String(P.settings[key] || "")).onChange(async v => { P.settings[key] = v.trim(); await P.saveSettings(); }));
    txt("Thư mục Daily", "Mặc định lấy từ core plugin Daily notes.", "dailyFolder");
    txt("Định dạng tên file ngày", "moment format, ví dụ YYYY-MM-DD", "dateFormat");
    txt("Thư mục Tổng kết tuần", "", "weeklyFolder");
    txt("Thư mục Goals", "Note type: goal, status: active → gợi ý ứng viên.", "goalsFolder");
    txt("Thư mục Habits", "", "habitsFolder");
    txt("Thư mục Capture nhận ghi nhanh", "", "captureFolder");
    txt("Note Mục tiêu sức khỏe", "Frontmatter: weight: 67–69 · rhr: ≤ 52 · sleep_hours: ≥ 7 …", "healthTargets");
    txt("Thư gửi ai (Hành trình chiến binh)", "Ví dụ: 3 con yêu của bố", "letterTo");
    new Setting(containerEl).setName("Câu triết lý ở đầu ngày").addTextArea(t => t.setValue(P.settings.tagline).onChange(async v => { P.settings.tagline = v; await P.saveSettings(); }));
    containerEl.createEl("h3", { text: "Giao diện" });
    new Setting(containerEl).setName("Bộ màu").setDesc("MindMirror Water & Metal.").addDropdown(d => { for (const k of Object.keys(THEME_LABELS)) d.addOption(k, THEME_LABELS[k]); d.setValue(P.settings.theme).onChange(async v => { P.settings.theme = v; await P.saveSettings(); }); });
    new Setting(containerEl).setName("Hiệu ứng 3D").addToggle(t => t.setValue(P.settings.fx).onChange(async v => { P.settings.fx = v; await P.saveSettings(); }));
    containerEl.createEl("h3", { text: "Claude CLI (tùy chọn)" });
    new Setting(containerEl).setName("Đường dẫn claude").setDesc("Chạy `which claude` trong terminal. Để trống để tắt mọi nút AI.").addText(t => t.setValue(P.settings.claudePath).onChange(async v => { P.settings.claudePath = v.trim(); await P.saveSettings(); }));
    new Setting(containerEl).setName("Thời gian tối đa (giây)").addText(t => t.setValue(String(P.settings.claudeTimeout)).onChange(async v => { const n = Number(v); if (n >= 30) { P.settings.claudeTimeout = n; await P.saveSettings(); } }));
    new Setting(containerEl).setName("Hỏi xác nhận trước khi chạy").addToggle(t => t.setValue(!P.settings.claudeConfirmed).onChange(async v => { P.settings.claudeConfirmed = !v; await P.saveSettings(); }));
  }
}

// ---------- Plugin ----------
module.exports = class DoconDailyHub extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData() || {}); this.settings.openSecs = Object.assign({}, DEFAULTS.openSecs, this.settings.openSecs || {});
    this.running = new Map(); this.lastRun = new Map(); this.queues = new Map(); this._targets = {};
    try { const core = this.app.internalPlugins && this.app.internalPlugins.getPluginById && this.app.internalPlugins.getPluginById("daily-notes"); const opt = core && core.instance && core.instance.options; if (opt && opt.folder && !(await this.loadData() || {}).dailyFolder) { this.settings.dailyFolder = opt.folder; if (opt.format) this.settings.dateFormat = opt.format; } } catch (e) { /* bỏ qua */ }
    this.registerView(HUB_VIEW, leaf => new DailyHubView(leaf, this));
    this.registerView(WEEK_VIEW, leaf => new WeekView(leaf, this));
    this.addSettingTab(new DailySettingTab(this.app, this));
    this.addRibbonIcon("calendar-check", "Daily Hub — hôm nay", () => this.openHub());
    this.addCommand({ id: "open-hub", name: "Mở Daily Hub hôm nay", callback: () => this.openHub() });
    this.addCommand({ id: "open-today-note", name: "Mở note Daily hôm nay", callback: async () => { const f = await this.ensureDaily(mm()().format(DATE)); this.app.workspace.getLeaf("tab").openFile(f); } });
    this.addCommand({ id: "confirm-mit", name: "Xác nhận MIT hôm nay", callback: async () => { const v = await this.openHub(); if (v) v.confirmMit(); } });
    this.addCommand({ id: "quick-note", name: "Ghi nhanh vào Daily hôm nay", callback: () => { const d = mm()().format(DATE); new FormModal(this.app, this, { title: "Ghi nhanh", fields: [{ key: "text", label: "Nội dung", type: "textarea", rows: 3, required: true, wide: true }, { key: "dest", label: "Đi đâu", type: "select", options: QUICK_DEST }], onSubmit: async v => { const f = await this.ensureDaily(d); await this.addQuick(f, d, v.text, v.dest); new Notice("Đã ghi."); this.refreshViews(); } }).open(); } });
    this.addCommand({ id: "add-domino", name: "Thêm Domino (đòn bẩy) hôm nay", callback: () => { const d = mm()().format(DATE); new FormModal(this.app, this, { title: "Thêm Domino", fields: [{ key: "type", label: "Loại", type: "select", options: DOMINO.map(x => [x[0], x[1]]) }, { key: "text", label: "Nội dung", type: "textarea", rows: 3, required: true, wide: true }, { key: "why", label: "Vì sao", type: "textarea", rows: 2, wide: true, why: true }, { key: "source", label: "Nguồn" }], onSubmit: async v => { const f = await this.ensureDaily(d); await this.addDomino(f, v); this.refreshViews(); } }).open(); } });
    this.addCommand({ id: "open-week", name: "Mở Tổng kết tuần này", callback: () => this.openWeek(mm()().format("GGGG-[W]WW")) });
    this.addCommand({ id: "setup", name: "Tạo khung: thư mục, note Mục tiêu sức khỏe 2026", callback: () => this.setup() });
    this.app.workspace.onLayoutReady(() => this.loadTargets());
    this.registerEvent(this.app.vault.on("modify", f => { if (f.path === normalizePath(this.settings.healthTargets)) this.loadTargets(); }));
  }
  onunload() { this.app.workspace.detachLeavesOfType(HUB_VIEW); this.app.workspace.detachLeavesOfType(WEEK_VIEW); }
  async saveSettings() { await this.saveData(this.settings); this.refreshThemes(); }
  themeName() { if (this.settings.theme === "auto") return document.body.classList.contains("theme-dark") ? "dark" : "light"; return ["mid", "dark", "light"].includes(this.settings.theme) ? this.settings.theme : "mid"; }
  applyTheme(el) { el.addClass("ddy-scope"); el.setAttribute("data-ddy-theme", this.themeName()); el.setAttribute("data-ddy-fx", this.settings.fx ? "on" : "off"); }
  refreshThemes() { for (const type of [HUB_VIEW, WEEK_VIEW]) for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view && leaf.view.contentEl) { this.applyTheme(leaf.view.contentEl); } }
  refreshViews() { for (const type of [HUB_VIEW, WEEK_VIEW]) for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view && leaf.view.render) leaf.view.render(); }
  logoUrl() { return this.app.vault.adapter.getResourcePath(normalizePath(`${this.app.vault.configDir}/plugins/${this.manifest.id}/emblem.png`)); }
  canClaude() { return !!this.settings.claudePath && !!(this.app.vault.adapter.getBasePath) && !!(() => { try { return require("child_process"); } catch (e) { return null; } })(); }
  async openHub(date) {
    let leaf = this.app.workspace.getLeavesOfType(HUB_VIEW)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf("tab"); await leaf.setViewState({ type: HUB_VIEW, active: true, state: { date: date || mm()().format(DATE) } }); }
    else if (date) await leaf.setViewState({ type: HUB_VIEW, active: true, state: { date } });
    this.app.workspace.revealLeaf(leaf); return leaf.view;
  }
  async openWeek(week) {
    let leaf = this.app.workspace.getLeavesOfType(WEEK_VIEW)[0];
    if (!leaf) leaf = this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: WEEK_VIEW, active: true, state: { week } }); this.app.workspace.revealLeaf(leaf);
  }

  // ---- file ----
  dailyPath(dateStr) { return normalizePath(`${this.settings.dailyFolder}/${mm()(dateStr, DATE).format(this.settings.dateFormat || DATE)}.md`); }
  async ensureFolder(path) { const p = normalizePath(path); if (!(await this.app.vault.adapter.exists(p))) await this.app.vault.createFolder(p).catch(() => {}); }
  async ensureDaily(dateStr) {
    const path = this.dailyPath(dateStr); let f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) return f;
    await this.ensureFolder(this.settings.dailyFolder);
    f = await this.app.vault.create(path, buildDaily(dateStr, this.settings));
    try { await this.scanCarry(f, dateStr, false); await this.refreshCandidates(f, dateStr); } catch (e) { console.warn("daily init", e); }
    return f;
  }
  dailyFiles() {
    const prefix = normalizePath(this.settings.dailyFolder) + "/"; const fmt = this.settings.dateFormat || DATE; const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) { if (!f.path.startsWith(prefix)) continue; const m = mm()(f.basename, fmt, true); if (!m.isValid()) continue; out.push({ file: f, date: m.format(DATE) }); }
    return out.sort((a, b) => a.date < b.date ? -1 : 1);
  }
  prevDaily(dateStr) { const min = shiftDay(dateStr, -7); const list = this.dailyFiles().filter(x => x.date < dateStr && x.date >= min); return list.length ? list[list.length - 1] : null; }
  modify(file, fn) {
    const prev = this.queues.get(file.path) || Promise.resolve();
    const run = prev.then(async () => { const before = await this.app.vault.read(file); let after = await fn(before); if (typeof after !== "string") return; if (after !== before) { after = setFm(after, { updated: nowStamp() }); await this.app.vault.modify(file, after); } }).catch(e => { console.error(e); throw e; });
    this.queues.set(file.path, run.catch(() => {})); return run;
  }

  // ---- M2 ưu tiên & MIT ----
  async candidates(dateStr, exclude) {
    const out = []; const seen = new Set((exclude || []).map(x => x.trim().toLowerCase()));
    const push = (text, reason, source) => { const k = text.trim().toLowerCase(); if (!k || seen.has(k)) return; seen.add(k); out.push([String(out.length + 1), text.trim(), reason, source]); };
    const prev = this.prevDaily(dateStr);
    if (prev) {
      const c = await this.app.vault.read(prev.file); const d = parseDay(c);
      if (d.fm.mit && !["done", "cancelled"].includes(d.fm.mit_status)) push(d.fm.mit, `MIT ${d.fm.mit_status === "moved" ? "đã chuyển" : "chưa xong"} từ ${ddmm(prev.date)} · ưu tiên khép việc dở`, `[[${prev.file.basename}]] · MIT`);
      for (const r of d.t.carry.rows) if (r[0] && !r[2]) push(r[0], `Việc chuyển sang ngày mai${r[1] ? " · hạn " + r[1] : ""}`, `[[${prev.file.basename}]] · 7.4`);
    }
    const gprefix = normalizePath(this.settings.goalsFolder) + "/"; let hasGoal = false;
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!f.path.startsWith(gprefix)) continue; const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {}; if (fm.type !== "goal" || fm.status !== "active") continue; hasGoal = true;
      const c = await this.app.vault.read(f); const m = c.match(/^\s*- \[ \] (.+)$/m); const title = (c.match(/^# (.+)$/m) || [null, f.basename])[1];
      if (m) push(m[1].replace(/\[\[|\]\]/g, "").trim(), `Bước kế tiếp chưa tick của mục tiêu “${title}”`, `[[${f.basename}]]`);
      else push(`Đẩy tiến độ: ${title}`, "Mục tiêu đang chạy nhưng note chưa ghi bước kế tiếp", `[[${f.basename}]]`);
    }
    return { rows: out.slice(0, 3), total: out.length, hasGoal, prev: prev ? prev.date : null };
  }
  async refreshCandidates(file, dateStr) {
    const content = await this.app.vault.read(file); const d = parseDay(content);
    const res = await this.candidates(dateStr, d.t.plan.rows.map(r => r[1]).concat(d.fm.mit ? [d.fm.mit] : []));
    await this.modify(file, c => setTable(c, "cand", res.rows));
    new Notice(res.rows.length ? `Tìm thấy ${res.rows.length}/3 ứng viên${res.hasGoal ? "" : " (không có Goal active)"}${res.prev ? "" : " · không có Daily trong 7 ngày trước"}.` : "Không tìm thấy ứng viên nào — hệ thống không bịa.");
  }
  async confirmMit(file, text) {
    text = String(text || "").trim(); if (!text) return;
    await this.modify(file, c => {
      const fm = parseFm(c); const old = fm.mit; let out = setMit(c, text);
      const plan = getTable(out, "plan").rows;
      const idx = plan.findIndex(r => r[1] === old && old);
      if (idx >= 0) { plan[idx][1] = text; plan[idx][2] = "MIT"; if (idx !== 0) { const [row] = plan.splice(idx, 1); plan.unshift(row); } }
      else plan.unshift(["1", text, "MIT", labelOf(ACTION_ST, "todo")]);
      plan.forEach((r, i) => r[0] = String(i + 1));
      out = setTable(out, "plan", plan);
      return setFm(out, { mit: text, mit_status: "confirmed" });
    });
    new Notice("Đã xác nhận MIT. Hành động số 1 là MIT.");
  }
  async setMitStatus(file, status) {
    await this.modify(file, c => { const fm = parseFm(c); const plan = getTable(c, "plan").rows; const i = plan.findIndex(r => r[1] === fm.mit); if (i >= 0) plan[i][3] = labelOf(ACTION_ST, status === "confirmed" ? "todo" : status); return setFm(setTable(c, "plan", plan), { mit_status: status }); });
  }

  // ---- M3 kế hoạch ----
  async addPlan(file, text, source) {
    await this.modify(file, c => { const plan = getTable(c, "plan").rows; if (plan.some(r => r[1].trim().toLowerCase() === text.trim().toLowerCase())) return c; plan.push([String(plan.length + 1), text.trim(), source || "Tự thêm", labelOf(ACTION_ST, "todo")]); return setTable(c, "plan", plan); });
  }
  async setPlanStatus(file, i, status) {
    await this.modify(file, c => { const fm = parseFm(c); const plan = getTable(c, "plan").rows; if (!plan[i]) return c; plan[i][3] = labelOf(ACTION_ST, status); let out = setTable(c, "plan", plan); if (fm.mit && plan[i][1] === fm.mit) out = setFm(out, { mit_status: status === "todo" ? "confirmed" : status }); return out; });
  }
  async scanCarry(file, dateStr, notice) {
    const prev = this.prevDaily(dateStr); if (!prev) { if (notice) new Notice("Không tìm thấy Daily nào trong 7 ngày trước."); return; }
    const pc = await this.app.vault.read(prev.file); const carry = getTable(pc, "carry").rows.filter(r => r[0] && !r[2]);
    let added = 0;
    await this.modify(file, c => {
      const pend = getTable(c, "pending").rows; const plan = getTable(c, "plan").rows; const have = new Set(pend.map(r => r[1].toLowerCase()).concat(plan.map(r => r[1].toLowerCase())));
      for (const r of carry) { const k = r[0].toLowerCase(); if (have.has(k)) continue; pend.push([String(pend.length + 1), r[0] + (r[1] ? ` (hạn ${r[1]})` : ""), `[[${prev.file.basename}]]`, labelOf(APPR_ST, "pending")]); have.add(k); added++; }
      return added ? setTable(c, "pending", pend) : c;
    });
    if (notice) new Notice(added ? `Đã thêm ${added} việc từ ${ddmm(prev.date)} vào chờ duyệt.` : "Không có việc mới từ hôm trước.");
  }
  async approvePending(file, dateStr, i, approve) {
    let text = "", src = "";
    await this.modify(file, c => {
      const pend = getTable(c, "pending").rows; if (!pend[i]) return c; text = pend[i][1]; src = pend[i][2]; pend[i][3] = labelOf(APPR_ST, approve ? "approved" : "skipped");
      let out = setTable(c, "pending", pend);
      if (approve) { const plan = getTable(out, "plan").rows; if (!plan.some(r => r[1] === text)) { plan.push([String(plan.length + 1), text, src || "Hôm trước", labelOf(ACTION_ST, "todo")]); out = setTable(out, "plan", plan); } }
      return out;
    });
    const name = wikiName(src); const pf = name ? this.app.metadataCache.getFirstLinkpathDest(name, file.path) : null;
    if (pf) await this.modify(pf, c => { const carry = getTable(c, "carry").rows; const base = text.replace(/\s*\(hạn [^)]*\)$/, ""); const r = carry.find(x => x[0] === base && !x[2]); if (!r) return c; r[2] = approve ? `→ [[${file.basename}]]` : `bỏ qua ${ddmm(dateStr)}`; return setTable(c, "carry", carry); });
  }

  // ---- M4 lịch ----
  async addCal(file, v) { await this.modify(file, c => { const rows = getTable(c, "cal").rows; rows.push([v.from, v.to, v.event, v.want, labelOf(CAL_ST, "planned"), ""]); rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0); return setTable(c, "cal", rows); }); }
  async setCalStatus(file, i, status) { await this.modify(file, c => { const rows = getTable(c, "cal").rows; if (!rows[i]) return c; rows[i][4] = labelOf(CAL_ST, status); return setTable(c, "cal", rows); }); }
  async confirmCal(file, i, v) {
    await this.modify(file, c => { const rows = getTable(c, "cal").rows; if (!rows[i]) return c; rows[i][4] = labelOf(CAL_ST, v.status); rows[i][5] = [v.result ? `Kết quả: ${v.result}` : "", v.next ? `Next: ${v.next}` : ""].filter(Boolean).join(" · "); return setTable(c, "cal", rows); });
    if (v.next && v.toplan === "yes") await this.addPlan(file, v.next, "Lịch & họp");
  }

  // ---- M2b ghi nhanh · M6 domino · capture ----
  async addQuick(file, dateStr, text, dest) {
    const time = mm()().format("HH:mm");
    if (dest === "capture") { const cf = await this.createCapture({ text, why: "Ghi nhanh trong ngày — chưa đánh giá", dateStr }); await this.modify(file, c => { const rows = getTable(c, "quick").rows; rows.push([time, text, `→ Capture [[${cf.basename}]]`]); return setTable(c, "quick", rows); }); return; }
    if (dest === "plan") { await this.addPlan(file, text, "Ghi nhanh"); await this.modify(file, c => { const rows = getTable(c, "quick").rows; rows.push([time, text, "→ Kế hoạch"]); return setTable(c, "quick", rows); }); return; }
    await this.modify(file, c => { const rows = getTable(c, "quick").rows; rows.push([time, text, "Ghi nhớ"]); return setTable(c, "quick", rows); });
  }
  async quickTo(file, dateStr, i, dest) {
    const rows = getTable(await this.app.vault.read(file), "quick").rows; const r = rows[i]; if (!r) return;
    if (dest === "capture") { const cf = await this.createCapture({ text: r[1], why: "Ghi nhanh trong ngày — chưa đánh giá", dateStr }); await this.modify(file, c => { const rr = getTable(c, "quick").rows; if (rr[i]) rr[i][2] = `→ Capture [[${cf.basename}]]`; return setTable(c, "quick", rr); }); }
    else { await this.addPlan(file, r[1], "Ghi nhanh"); await this.modify(file, c => { const rr = getTable(c, "quick").rows; if (rr[i]) rr[i][2] = "→ Kế hoạch"; return setTable(c, "quick", rr); }); }
  }
  async addDomino(file, v) { await this.modify(file, c => { const rows = getTable(c, "domino").rows; rows.push([labelOf(DOMINO, v.type), v.text, v.why || "", v.source || ""]); return setTable(c, "domino", rows); }); }
  async dominoToCapture(file, dateStr, i) {
    const rows = getTable(await this.app.vault.read(file), "domino").rows; const r = rows[i]; if (!r) return;
    const cf = await this.createCapture({ text: `[${r[0]}] ${r[1]}`, why: r[2] || "Đòn bẩy ghi trong Daily", context: r[3], dateStr });
    await this.modify(file, c => { const rr = getTable(c, "domino").rows; if (rr[i]) rr[i][3] = `${rr[i][3] ? rr[i][3] + " · " : ""}[[${cf.basename}]]`; return setTable(c, "domino", rr); });
    new Notice(`Đã tạo capture: ${cf.basename}`);
  }
  async createCapture({ text, why, context, dateStr }) {
    await this.ensureFolder(this.settings.captureFolder);
    const name = `${mm()().format("YYYY-MM-DD HHmm")} ${safeName(text).slice(0, 60)}`; let path = normalizePath(`${this.settings.captureFolder}/${name}.md`); let n = 2;
    while (this.app.vault.getAbstractFileByPath(path)) path = normalizePath(`${this.settings.captureFolder}/${name} ${n++}.md`);
    const body = `---\ntype: capture\nstatus: inbox\nstage: captured\nsource_type: daily\norigin: new\ncreated: "${nowStamp()}"\nfrom: "[[${mm()(dateStr, DATE).format(this.settings.dateFormat || DATE)}]]"\n---\n\n## Nội dung\n${text}\n\n## Vì sao tôi lưu?\n${why || ""}\n\n## Ngữ cảnh\n${context || `Ghi từ Daily Note ${dateStr}`}\n\n## AI Processing\n<!-- Claude điền. Anh không cần viết gì ở đây. -->\n\n## Góc nhìn của tôi\n### 1. Tôi đồng ý điều gì?\n\n### 2. Tôi phản biện điều gì?\n\n### 3. Câu hỏi nảy sinh từ nguồn này?\n\n### 4. Tôi sẽ ứng dụng vào đâu?\n\n## Human Review\n<!-- Quyết định của anh (Studio hoặc Claude ghi). -->\n`;
    return this.app.vault.create(path, body);
  }

  // ---- M5 sức khỏe ----
  async loadTargets() { const f = this.app.vault.getAbstractFileByPath(normalizePath(this.settings.healthTargets)); if (!(f instanceof TFile)) { this._targets = {}; return; } try { this._targets = parseFm(await this.app.vault.read(f)); } catch (e) { this._targets = {}; } }
  targetsSync() { return this._targets || {}; }
  async setHealth(file, v) {
    const obj = {}; for (const [k] of METRICS) obj[k] = v[k] === "" || v[k] == null ? "" : Number(String(v[k]).replace(",", "."));
    const targets = this.targetsSync();
    await this.modify(file, c => { let out = setFm(c, obj); const rows = METRICS.map(([k, l]) => { const ev = evalTarget(obj[k], targets[k]); return [l, obj[k] === "" ? "" : String(obj[k]), targets[k] || "", ev === "ok" ? "ổn" : ev === "out" ? "ngoài ngưỡng" : ""]; }).filter(r => r[1] !== ""); return setTable(out, "health", rows); });
  }
  async openOrCreateTargets() {
    const p = normalizePath(this.settings.healthTargets); let f = this.app.vault.getAbstractFileByPath(p);
    if (!(f instanceof TFile)) { await this.ensureFolder(p.split("/").slice(0, -1).join("/")); f = await this.app.vault.create(p, `---\ntype: health-targets\nyear: 2026\nenergy: "≥ 7"\nsleep_hours: "≥ 7"\nhrv: "≥ 45"\nmood: "≥ 7"\nweight: "67–69"\nrhr: "≤ 52"\nsteps: "≥ 8000"\nwater_l: "≥ 2"\nupdated: "${nowStamp()}"\n---\n\n# Mục tiêu sức khỏe 2026\n\n> Một chỗ duy nhất cho mọi ngưỡng. Daily Hub đọc frontmatter ở trên để đánh giá chỉ số mỗi ngày. Cú pháp: \`≤ 52\`, \`≥ 7\`, \`67–69\`, \`< 120\`.\n\n## Vì sao các ngưỡng này\n- \n\n## Lần khám gần nhất\n- Ngày: \n- Nơi: \n- Chỉ số cần hỏi bác sĩ: \n`); await this.loadTargets(); }
    this.app.workspace.getLeaf("tab").openFile(f);
  }

  // ---- M7 review ----
  async addRow(file, key, cells) { await this.modify(file, c => { const rows = getTable(c, key).rows; rows.push(cells.map(x => x || "")); return setTable(c, key, rows); }); }
  async closeReview(file, opts) {
    await this.modify(file, c => {
      let out = c; let d = parseDay(out);
      if (opts.carryMit && d.fm.mit && !["done", "moved", "cancelled"].includes(d.fm.mit_status)) {
        const carry = d.t.carry.rows; if (!carry.some(r => r[0] === d.fm.mit)) carry.push([d.fm.mit, "", ""]); out = setTable(out, "carry", carry);
        const plan = getTable(out, "plan").rows; const i = plan.findIndex(r => r[1] === d.fm.mit); if (i >= 0) { plan[i][3] = labelOf(ACTION_ST, "moved"); out = setTable(out, "plan", plan); }
        out = setFm(out, { mit_status: "moved" }); d = parseDay(out);
      }
      const fmNow = parseFm(out); const first = fmNow.reviewed_at || nowStamp();
      d.fm.review_done = true; const score = scoreOf(d); const cls = classOf(d);
      out = setText(out, "log", buildLog(d));
      return setFm(out, { review_done: true, reviewed_at: first, score, day_class: cls });
    });
    new Notice("Đã chốt review cuối ngày.");
  }
  async saveLetter(file, text) { await this.modify(file, c => setText(c, "letter", text)); }
  async addLink(file, name) { await this.modify(file, c => { const cur = getText(c, "links"); if (cur.includes(`[[${name}]]`)) return c; return setText(c, "links", (cur ? cur + "\n" : "") + `- [[${name}]]`); }); }

  // ---- M9 tuần ----
  async weekData(week) {
    const days = weekDays(week); const byDate = new Map(this.dailyFiles().map(x => [x.date, x.file]));
    const out = { days: [], daysWithData: 0, mitDone: 0, mitConfirmed: 0, actionsDone: 0, actionsTotal: 0, calDone: 0, calTotal: 0, carried: 0, moved: 0, reviewsDone: 0, values: 0, ahas: 0, deeps: 0, gratefuls: 0, letters: 0, domino: {}, classes: {}, avgScore: 0, lists: { domino: [], value: [], aha: [], grateful: [], carry: [] } };
    let sum = 0, n = 0;
    for (const date of days) {
      const f = byDate.get(date); if (!f) { out.days.push({ date, exists: false, cls: "trong", score: 0 }); out.classes.trong = (out.classes.trong || 0) + 1; continue; }
      const c = await this.app.vault.read(f); const d = parseDay(c); const fm = d.fm; const score = fm.review_done === true ? Number(fm.score) || scoreOf(d) : scoreOf(d); const cls = fm.review_done === true && fm.day_class ? fm.day_class : classOf(d);
      const dd = { date, exists: true, file: f, mit: fm.mit, mitStatus: fm.mit_status, score, cls, reviewDone: fm.review_done === true };
      const hasData = !!(fm.mit || d.t.plan.rows.length || d.t.cal.rows.length || d.t.domino.rows.length || d.t.quick.rows.length || fm.review_done === true);
      out.days.push(dd); out.classes[cls] = (out.classes[cls] || 0) + 1; if (hasData) out.daysWithData++;
      if (fm.mit && fm.mit_status !== "none") out.mitConfirmed++; if (fm.mit_status === "done") out.mitDone++;
      const plan = d.t.plan.rows; out.actionsTotal += plan.length; out.actionsDone += plan.filter(r => keyOf(ACTION_ST, r[3]) === "done").length; out.moved += plan.filter(r => keyOf(ACTION_ST, r[3]) === "moved").length;
      out.calTotal += d.t.cal.rows.length; out.calDone += d.t.cal.rows.filter(r => keyOf(CAL_ST, r[4]) === "done").length;
      out.carried += d.t.carry.rows.length; if (fm.review_done === true) out.reviewsDone++;
      out.values += d.t.value.rows.length; out.ahas += d.t.aha.rows.length; out.deeps += d.t.deep.rows.length; out.gratefuls += d.t.grateful.rows.length; if (d.letter.trim()) out.letters++;
      for (const r of d.t.domino.rows) { const k = keyOf(DOMINO, r[0]); out.domino[k] = (out.domino[k] || 0) + 1; out.lists.domino.push([date, labelOf(DOMINO, k), r[1], r[2]]); }
      for (const r of d.t.value.rows) out.lists.value.push([date, r[0], r[1]]); for (const r of d.t.aha.rows) out.lists.aha.push([date, r[0], r[1]]); for (const r of d.t.grateful.rows) out.lists.grateful.push([date, r[0], r[1]]); for (const r of d.t.carry.rows) if (!r[2]) out.lists.carry.push([date, r[0], r[1]]);
      sum += score; n++;
    }
    out.avgScore = n ? Math.round(sum / n) : 0; return out;
  }
  weeklyPath(week) { return normalizePath(`${this.settings.weeklyFolder}/Tổng kết tuần ${week}.md`); }
  async weeklyFile(week) { const f = this.app.vault.getAbstractFileByPath(this.weeklyPath(week)); return f instanceof TFile ? f : null; }
  async writeWeekly(week) {
    const data = await this.weekData(week); const days = weekDays(week);
    let old = ""; const existing = await this.weeklyFile(week); if (existing) old = await this.app.vault.read(existing);
    const keep = (title) => { const m = old.match(new RegExp(`^## ${title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m")); return m ? m[1].replace(/^\n+|\n+$/g, "") : ""; };
    const draft = keep("Nháp AI"); const mine = keep("Nhận xét của tôi");
    const rowsT = (h, rows) => renderTable(h, rows);
    const body = `---\ntype: weekly-summary\nweek: ${week}\nfrom: ${days[0]}\nto: ${days[6]}\ndays_with_data: ${data.daysWithData}\nmit_confirmed: ${data.mitConfirmed}\nmit_done: ${data.mitDone}\nactions_done: ${data.actionsDone}\nactions_total: ${data.actionsTotal}\nreviews_done: ${data.reviewsDone}\ndomino_count: ${Object.values(data.domino).reduce((a, b) => a + b, 0)}\navg_score: ${data.avgScore}\ngenerated: "${nowStamp()}"\n---\n\n# Tổng kết tuần ${week} (${ddmm(days[0])} → ${ddmm(days[6])})\n\n> Bản phái sinh do Daily Hub tính từ 7 Daily Note. Bấm “Tạo / cập nhật” trong Tổng kết tuần để tính lại. Hai mục **Nháp AI** và **Nhận xét của tôi** được giữ nguyên khi cập nhật.\n\n## Số liệu\n${rowsT(["Chỉ số", "Giá trị"], [["Ngày có dữ liệu", `${data.daysWithData}/7`], ["MIT hoàn thành", `${data.mitDone}/${data.mitConfirmed}`], ["Kế hoạch hành động", `${data.actionsDone}/${data.actionsTotal}`], ["Lịch & họp đã diễn ra", `${data.calDone}/${data.calTotal}`], ["Việc chuyển sang ngày mai", String(data.carried)], ["Việc bị dời lại", String(data.moved)], ["Review đã chốt", `${data.reviewsDone}/7`], ["Điểm trung bình", String(data.avgScore)], ["Đột phá / Tăng trưởng / Vận hành / Trống", `${data.classes["dot-pha"] || 0} / ${data.classes["tang-truong"] || 0} / ${data.classes["van-hanh"] || 0} / ${data.classes.trong || 0}`]])}\n\n## 7 ngày\n${rowsT(["Ngày", "Loại", "Điểm", "MIT", "Trạng thái MIT", "Review"], data.days.map(d => [d.exists ? `[[${d.file.basename}]]` : ddmm(d.date), DAY_CLASS[d.cls][0], d.exists ? String(d.score) : "—", d.exists ? d.mit || "" : "", d.exists ? MIT_ST[d.mitStatus] || "" : "", d.exists ? (d.reviewDone ? "✓" : "") : ""]))}\n\n## Việc còn treo (7.4 chưa chuyển)\n${data.lists.carry.length ? rowsT(["Ngày", "Việc", "Hạn"], data.lists.carry.map(r => [ddmm(r[0]), r[1], r[2]])) : "_Không có._"}\n\n## Đòn bẩy triệu đô trong tuần\n${data.lists.domino.length ? rowsT(["Ngày", "Loại", "Nội dung", "Vì sao"], data.lists.domino.map(r => [ddmm(r[0]), r[1], r[2], r[3]])) : "_Chưa ghi Domino nào._"}\n\n## Giá trị đã tạo\n${data.lists.value.length ? rowsT(["Ngày", "Giá trị", "Điều đã tạo giá trị"], data.lists.value.map(r => [ddmm(r[0]), r[1], r[2]])) : "_Trống._"}\n\n## Từ khóa AHA\n${data.lists.aha.length ? rowsT(["Ngày", "Từ khóa", "Điều học được"], data.lists.aha.map(r => [ddmm(r[0]), r[1], r[2]])) : "_Trống._"}\n\n## Tôi biết ơn\n${data.lists.grateful.length ? rowsT(["Ngày", "Biết ơn", "Vì"], data.lists.grateful.map(r => [ddmm(r[0]), r[1], r[2]])) : "_Trống._"}\n\n## Nháp AI\n${draft || "<!-- Claude ghi khi anh bấm “Nháp Tổng kết bằng Claude”. Chỉ là nháp; anh duyệt ở Weekly Review. -->"}\n\n## Nhận xét của tôi\n${mine || "- "}\n`;
    await this.ensureFolder(this.settings.weeklyFolder);
    if (existing) { await this.app.vault.modify(existing, body); return existing; }
    return this.app.vault.create(this.weeklyPath(week), body);
  }

  // ---- Claude CLI (ACR #1 Source System, siết: không mở vault) ----
  cancelClaude(file) { const r = this.running.get(file.path); if (r && r.proc) { r.cancelled = true; try { r.proc.kill("SIGTERM"); } catch (e) { /* đã thoát */ } } }
  runClaude(file, job) {
    if (!this.canClaude()) return new Notice("Claude CLI chỉ chạy trên máy tính và cần đường dẫn trong Cài đặt.");
    if (this.running.has(file.path)) return new Notice("Claude đang chạy trên note này.");
    const go = () => this.doRunClaude(file, job).catch(e => { console.error(e); new Notice("Lỗi Claude: " + e.message); this.running.delete(file.path); this.refreshViews(); });
    if (!this.settings.claudeConfirmed) new ClaudeConfirmModal(this.app, this, async () => { this.settings.claudeConfirmed = true; await this.saveData(this.settings); go(); }).open(); else go();
  }
  sanitizeDaily(content) { let c = content; c = setText(c, "letter", "(vùng riêng tư — đã bỏ)"); c = setText(c, "health", "(đã bỏ)"); c = setTable(c, "health", []); return c.replace(/^---\n[\s\S]*?\n---\n/, ""); }
  async buildContext(job) {
    const parts = [];
    if (job.kind === "suggest" || job.kind === "weekly") {
      const gprefix = normalizePath(this.settings.goalsFolder) + "/";
      for (const f of this.app.vault.getMarkdownFiles()) { if (!f.path.startsWith(gprefix)) continue; const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {}; if (fm.type !== "goal" || fm.status !== "active") continue; parts.push(`# GOAL: ${f.basename}\n${(await this.app.vault.read(f)).replace(/^---\n[\s\S]*?\n---\n/, "")}`); }
      const from = job.kind === "weekly" ? weekDays(job.week)[0] : shiftDay(job.dateStr, -7); const to = job.kind === "weekly" ? weekDays(job.week)[6] : shiftDay(job.dateStr, -1);
      for (const x of this.dailyFiles().filter(x => x.date >= from && x.date <= to)) { const c = await this.app.vault.read(x.file); const d = parseDay(c); parts.push(`# DAILY ${x.date}\nMIT: ${d.fm.mit || "(chưa chốt)"} — ${MIT_ST[d.fm.mit_status] || ""} · điểm ${d.fm.score || 0} · loại ${d.fm.day_class || ""}\n## Kế hoạch\n${renderTable(COLS.plan, d.t.plan.rows)}\n## Lịch\n${renderTable(COLS.cal, d.t.cal.rows)}\n## Domino\n${renderTable(COLS.domino, d.t.domino.rows)}\n## Giá trị\n${renderTable(COLS.value, d.t.value.rows)}\n## AHA\n${renderTable(COLS.aha, d.t.aha.rows)}\n## Chuyển ngày mai\n${renderTable(COLS.carry, d.t.carry.rows)}\n## Biết ơn\n${renderTable(COLS.grateful, d.t.grateful.rows)}`); }
    }
    if (job.kind === "links") {
      const skip = ["0 COMPASS (La Bàn)/02 Identity", "4 LAUNCH (Kiến Tạo)/2 Areas (Lĩnh Vực)/04 People", "4 LAUNCH (Kiến Tạo)/2 Areas (Lĩnh Vực)/03 Tracking", "2 REFINE (Tinh Lọc)/05 Reviews", normalizePath(this.settings.dailyFolder)];
      parts.push("# DANH SÁCH NOTE TRONG VAULT (tên, đường dẫn)\n" + this.app.vault.getMarkdownFiles().filter(f => !skip.some(s => f.path.startsWith(s)) && !f.path.startsWith(".")).map(f => `- ${f.basename} — ${f.path}`).join("\n"));
    }
    return parts.join("\n\n");
  }
  jobPrompt(job, work) {
    const base = `Bạn là trợ lý của Brain OS. Chỉ được sửa file ${work} (Edit). Có file context.md cùng thư mục để đọc. KHÔNG sửa frontmatter, KHÔNG sửa bất kỳ mục nào khác, KHÔNG bịa việc không có trong dữ liệu. Trả lời ngắn bằng tiếng Việt sau khi sửa.`;
    if (job.kind === "suggest") return `${base}\nNhiệm vụ: đọc context.md (3 mục tiêu đang chạy và trích Daily 7 ngày trước) và note.md (hôm nay). Chọn tối đa 3 ứng viên MIT cho hôm nay, ưu tiên: (1) MIT chưa xong hoặc việc chuyển sang ngày mai, (2) bước kế tiếp của mục tiêu có hạn gần, (3) việc tạo đòn bẩy. Ghi vào bảng dưới tiêu đề "### 1.1 Ứng viên" của note.md, thay toàn bộ các dòng dữ liệu, đúng 4 cột: | # | Ứng viên | Lý do | Nguồn |. Nguồn ghi tên note trong [[ ]]. Nếu không đủ 3 thì ghi ít hơn, không bịa.`;
    if (job.kind === "links") return `${base}\nNhiệm vụ: đọc note.md (Daily hôm nay) và context.md (danh sách note). Chọn tối đa 5 note trong danh sách có khả năng liên quan tới MIT, kế hoạch, lịch, Domino của hôm nay. Ghi vào mục "## 9. Liên kết (Links)" của note.md, mỗi dòng dạng "- [[Tên note]] — gợi ý AI: lý do ngắn". Giữ nguyên các dòng liên kết đã có.`;
    if (job.kind === "weekly") return `${base}\nNhiệm vụ: đọc note.md (Tổng kết tuần: số liệu, bảng 7 ngày, Domino, Giá trị, AHA) và context.md (mục tiêu + trích 7 Daily). Viết mục "## Nháp AI" của note.md (thay nội dung mục đó, giữ tiêu đề) gồm: 1) Tuần này đã diễn ra thế nào (5 câu, có số); 2) Mẫu hình nhận thấy (3 gạch đầu dòng, chỉ từ dữ liệu); 3) Việc còn treo nên xử lý đầu tuần; 4) Một câu "Tuần này thực tế dạy tôi điều gì?" đề xuất cho người dùng chọn. Không chạm mục "## Nhận xét của tôi".`;
    return base;
  }
  async doRunClaude(file, job) {
    const cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
    const bin = this.settings.claudePath; const before = await this.app.vault.read(file);
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "docon-daily-")); const work = path.join(workDir, "note.md");
    fs.writeFileSync(work, job.kind === "weekly" ? before : this.sanitizeDaily(before), "utf8");
    fs.writeFileSync(path.join(workDir, "context.md"), await this.buildContext(job), "utf8");
    const rec = { startedAt: nowStamp(), proc: null, cancelled: false, job: job.kind };
    this.running.set(file.path, rec); this.refreshViews();
    new Notice(`Claude bắt đầu (${job.kind}). Có thể mất 1–3 phút.`);
    const args = ["-p", "--permission-mode", "dontAsk", "--no-session-persistence", "--allowedTools", "Read", `Edit(${work})`];
    const env = Object.assign({}, process.env, { PATH: `${process.env.PATH || ""}:/usr/local/bin:/opt/homebrew/bin:${(process.env.HOME || "")}/.local/bin` });
    let stdout = "", stderr = "", timedOut = false;
    const finish = async (code, err) => {
      clearTimeout(timer); this.running.delete(file.path);
      try {
        let after = ""; try { after = fs.readFileSync(work, "utf8"); } catch (e) { /* */ }
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* */ }
        const nowReal = await this.app.vault.read(file); let wrote = false;
        if (nowReal !== before) { this.lastRun.set(file.path, { at: nowStamp(), wrote: false, failed: true, reply: "Note đã đổi trong lúc chạy; không ghi." }); new Notice("Anh đã sửa note trong lúc Claude chạy nên em KHÔNG ghi đè."); }
        else if (after && !err && code === 0 && !rec.cancelled && !timedOut) {
          let merged = before;
          if (job.kind === "suggest") { const t = getTable(after, "cand"); if (t.ok && t.rows.length) { merged = setTable(before, "cand", t.rows.slice(0, 3).map((r, i) => [String(i + 1), r[1], r[2], r[3]])); } }
          else if (job.kind === "links") { const t = getText(after, "links"); if (t && t !== getText(before, "links")) merged = setText(before, "links", t); }
          else if (job.kind === "weekly") { const m = after.match(/^## Nháp AI\n([\s\S]*?)(?=^## |(?![\s\S]))/m); if (m && m[1].trim() && !m[1].includes("Claude ghi khi anh bấm")) { merged = before.replace(/^## Nháp AI\n[\s\S]*?(?=^## |(?![\s\S]))/m, `## Nháp AI\n${m[1].replace(/\n+$/, "")}\n\n`); } }
          if (merged !== before) { await this.app.vault.modify(file, setFm(merged, { updated: nowStamp() })); wrote = true; }
          this.lastRun.set(file.path, { at: nowStamp(), wrote, failed: false, reply: (stdout || stderr).trim() });
          new Notice(wrote ? "Claude xong và đã ghi vào vùng gợi ý." : "Claude chạy xong nhưng không có gì để ghi.");
        } else { this.lastRun.set(file.path, { at: nowStamp(), wrote: false, failed: true, reply: (stderr || stdout).trim() }); new Notice(rec.cancelled ? "Đã dừng Claude." : timedOut ? "Claude quá thời gian." : err ? "Không chạy được Claude: " + err.message : `Claude lỗi (mã ${code}): ${(stderr || stdout).slice(0, 200)}`); }
      } catch (e) { console.error(e); new Notice("Lỗi sau khi chạy Claude: " + e.message); }
      this.refreshViews();
    };
    let proc; try { proc = cp.spawn(bin, args, { cwd: workDir, env }); } catch (e) { return finish(-1, e); }
    rec.proc = proc;
    const timer = setTimeout(() => { timedOut = true; try { proc.kill("SIGTERM"); } catch (e) { /* */ } }, Math.max(30, Number(this.settings.claudeTimeout) || 300) * 1000);
    proc.stdout.on("data", d => { stdout += d; }); proc.stderr.on("data", d => { stderr += d; });
    proc.on("error", e => finish(-1, e)); proc.on("close", code => finish(code, null));
    proc.stdin.on("error", () => { /* EPIPE */ }); proc.stdin.end(this.jobPrompt(job, work));
  }

  // ---- khung ----
  async setup() { await this.ensureFolder(this.settings.dailyFolder); await this.ensureFolder(this.settings.weeklyFolder); await this.ensureFolder(this.settings.captureFolder); await this.openOrCreateTargets(); new Notice("Đã tạo khung Daily Note System."); }
};

module.exports._test = { splitRow, renderTable, getTable, setTable, getText, setText, getMit, setMit, parseFm, setFm, buildDaily, parseDay, evalTarget, scoreOf, classOf, buildLog, weekDays, weekOf, COLS, ACTION_ST, CAL_ST, APPR_ST, DOMINO, METRICS, DAY_CLASS, labelOf, keyOf };

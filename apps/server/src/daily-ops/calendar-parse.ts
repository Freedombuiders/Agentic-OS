// Đọc một dòng lịch người dùng gõ trên Telegram, ví dụ:
//   "Zoom tư vấn DN An Phát 15/12 14h-15h với thầy Trọng, Doan https://zoom.us/j/123"
//   "Bootcamp tháng 2 26-28/2 cả công ty"   ·   "họp team thứ 5 tuần sau 9h30"   ·   "kiểm máy khách Minh mai 20h, Cường"
// Không dùng AI: quy tắc cố định để kết quả đoán trước được; bot luôn hiện thẻ xác nhận để người gõ sửa trước khi lưu.
import type { DopsEventKind } from '@aios/shared';
import { addDays, weekdayOf } from './time.js';

export interface ParsedEvent {
  title: string;
  /** null = không thấy ngày và không đoán được. */
  date: string | null;
  /** Ngày cuối khi gõ khoảng ngày (26-28/2): lịch cả ngày nhiều ngày. */
  endDate: string | null;
  startMin: number | null;
  endMin: number | null;
  kind: DopsEventKind;
  /** true = người gõ có nêu loại (từ khoá), false = đoán mặc định. */
  kindFromText: boolean;
  attendees: string[];
  guests: string[];
  location: string;
}

export interface ParseCtx {
  /** Ngày hôm nay theo giờ địa phương. */
  today: string;
  /** Phút hiện tại trong ngày (để đoán "14h" không kèm ngày là hôm nay hay mai). */
  nowMin: number;
  staff: { id: string; name: string }[];
}

/** Bỏ dấu tiếng Việt, chữ thường, GIỮ NGUYÊN độ dài để cắt được chuỗi gốc theo vị trí. */
export function flatten(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch.length > 1) {
      out += ch; // emoji (cặp surrogate): giữ nguyên độ dài
      continue;
    }
    let c = ch === 'đ' || ch === 'Đ' ? 'd' : ch.normalize('NFD').replace(/[̀-ͯ]/g, '');
    c = c.toLowerCase();
    out += c.length === 1 ? c : ch.toLowerCase().slice(0, 1) || ' ';
  }
  return out;
}

const KIND_RULES: [RegExp, DopsEventKind][] = [
  [/\b(tu van|chot khach|demo khach|gap khach)\b/, 'tu_van'],
  [/\b(bootcamp|khoa hoc|dao tao|lop hoc|offline hoc)\b/, 'dao_tao'],
  [/\b(workshop|webinar|pheu|livestream|live)\b/, 'pheu'],
  [/\b(kiem may|ho tro|support|cai dat|fix loi|sua loi)\b/, 'ho_tro'],
  [/\b(dong hanh|coaching|kem 1 ?1|buoi 1|zoom 5k)\b/, 'zoom_thay'],
  [/\b(rieng|ca nhan|nghi phep|viec rieng)\b/, 'rieng'],
  [/\b(hop|su kien|team building|toan cong ty|ca cong ty|giao ban|tong ket)\b/, 'cong_ty'],
];

/** Đoán loại lịch từ tiêu đề (lịch tạo thẳng trên Google Calendar). */
export function classifyKind(text: string): DopsEventKind {
  const f = flatten(text.normalize('NFC'));
  for (const [re, k] of KIND_RULES) if (re.test(f)) return k;
  return 'khac';
}

const HONORIFIC = /^(thay|co|chi|anh|em|ban|sep)\s+/;

/** Tên gọi của từng người (bỏ dấu): tên đầy đủ, tên bỏ "Thầy/Chị/Anh", 2 chữ cuối, chữ cuối. Bỏ tên gọi trùng giữa 2 người. */
export function staffAliases(staff: { id: string; name: string }[]): Map<string, string> {
  const owners = new Map<string, Set<string>>();
  const add = (alias: string, id: string) => {
    const a = alias.trim();
    if (a.length < 3) return;
    if (!owners.has(a)) owners.set(a, new Set());
    owners.get(a)!.add(id);
  };
  for (const s of staff) {
    const full = flatten(s.name).replace(/\s+/g, ' ').trim();
    const bare = full.replace(HONORIFIC, '');
    const words = bare.split(' ');
    add(full, s.id);
    add(bare, s.id);
    if (words.length >= 2) add(words.slice(-2).join(' '), s.id);
    add(words[words.length - 1] ?? '', s.id);
    add(s.id, s.id);
    // "thầy Trọng", "chị Nương": kính ngữ + chữ cuối
    const hon = full.match(HONORIFIC)?.[1];
    if (hon) add(`${hon} ${words[words.length - 1]}`, s.id);
  }
  const out = new Map<string, string>();
  for (const [a, ids] of owners) if (ids.size === 1) out.set(a, [...ids][0]!);
  return out;
}

const WD_WORD: Record<string, number> = { '2': 1, hai: 1, '3': 2, ba: 2, '4': 3, tu: 3, '5': 4, nam: 4, '6': 5, sau: 5, '7': 6, bay: 6 };

function nextWeekday(today: string, wd: number, nextWeek: boolean): string {
  if (nextWeek) {
    const tw = weekdayOf(today);
    const monNext = addDays(today, tw === 0 ? 1 : 8 - tw);
    return addDays(monNext, wd === 0 ? 6 : wd - 1);
  }
  let d = today;
  for (let i = 0; i < 7; i++, d = addDays(d, 1)) if (weekdayOf(d) === wd) return d;
  return today;
}

function mkDate(today: string, day: number, month: number, yearRaw?: string): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year = yearRaw ? Number(yearRaw.length === 2 ? `20${yearRaw}` : yearRaw) : Number(today.slice(0, 4));
  const fmt = (y: number) => `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  let s = fmt(year);
  // Không ghi năm mà ngày đã qua hơn 1 tháng: hiểu là năm sau (gõ 26/2 vào tháng 12).
  if (!yearRaw && Date.parse(s) < Date.parse(today) - 31 * 86_400_000) s = fmt(++year);
  const d = new Date(`${s}T00:00:00Z`);
  return d.getUTCDate() === day ? s : null;
}

const hourFix = (h: number, period: string | null): number => {
  if (period === 'chieu' || period === 'toi' || period === 'dem') return h < 12 ? h + 12 : h;
  if (period === 'trua') return h < 11 ? h + 12 : h;
  if (period === 'sang') return h === 12 ? 0 : h;
  return h >= 1 && h <= 6 ? h + 12 : h; // "2h" trong giờ làm việc = 14h
};

export function parseEventText(raw: string, ctx: ParseCtx): ParsedEvent {
  const text = raw.normalize('NFC');
  let flat = flatten(text);
  const cuts: [number, number][] = [];
  const mask = (i: number, len: number) => {
    cuts.push([i, i + len]);
    flat = flat.slice(0, i) + ' '.repeat(len) + flat.slice(i + len);
  };
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(flat);
    if (m) mask(m.index, m[0].length);
    return m;
  };

  take(/^\s*(\/lich|setup lich|tao lich|dat lich|len lich|them lich|lich moi|lich)\b[\s:,-]*/);

  let location = '';
  const url = /https?:\/\/\S+/.exec(text);
  if (url) {
    location = url[0];
    mask(url.index, url[0].length);
  }
  const guests: string[] = [];
  for (let m = /[\w.+-]+@[\w-]+\.[\w.-]+/.exec(flat); m; m = /[\w.+-]+@[\w-]+\.[\w.-]+/.exec(flat)) {
    guests.push(m[0].replace(/[.,;]+$/, ''));
    mask(m.index, m[0].length);
  }

  // ---- ngày ----
  let date: string | null = null;
  let endDate: string | null = null;
  const range = take(/\b(?:tu\s+|ngay\s+)?(\d{1,2})\s*(?:-|–|den)\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?\b/);
  if (range) {
    date = mkDate(ctx.today, Number(range[1]), Number(range[3]), range[4]);
    endDate = mkDate(ctx.today, Number(range[2]), Number(range[3]), range[4]);
    if (date && endDate && endDate < date) endDate = null;
  }
  if (!date) {
    const d = take(/\b(?:ngay\s+)?(\d{1,2})\s*[/.]\s*(\d{1,2})(?:\s*[/.]\s*(\d{2,4}))?\b/);
    if (d) date = mkDate(ctx.today, Number(d[1]), Number(d[2]), d[3]);
  }
  if (!date && take(/\bhom nay\b/)) date = ctx.today;
  // Buổi (sáng/chiều/tối) chỉ tính khi đứng sát giờ hoặc "mai/nay": "tới", "tôi", "sang" đứng một mình là chữ thường.
  const periodM = /\b(sang|trua|chieu|toi|dem)\s+(?=mai\b|nay\b|\d)|(?<=\d\s*(?:h|g|gio)\s*\d{0,2}\s*)\b(sang|trua|chieu|toi|dem)\b/.exec(flat);
  const period = periodM ? (periodM[1] ?? periodM[2] ?? null) : null;
  if (periodM) mask(periodM.index, periodM[0].length);
  if (!date && take(/\b(ngay mai|mai(?=\s*\d{1,2}\s*(?:h|g|gio|:))|(?<=\d\s*(?:h|g|gio)\s*\d{0,2}\s*)mai|(?<=^|\s)mai(?=\s*$))\b/)) date = addDays(ctx.today, 1);
  if (!date && period && take(/(?<=^|\s)mai\b/)) date = addDays(ctx.today, 1);
  if (!date && period && take(/(?<=^|\s)nay\b/)) date = ctx.today;
  if (!date && take(/\b(ngay kia|ngay mot)\b/)) date = addDays(ctx.today, 2);
  if (!date) {
    const w = take(/\b(?:thu\s*(2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)|t([2-7])(?![/\d])|(chu nhat|cn))\b(\s+tuan\s+(?:sau|toi))?/);
    if (w) {
      const wd = w[3] ? 0 : WD_WORD[(w[1] ?? w[2])!]!;
      date = nextWeekday(ctx.today, wd, !!w[4]);
    }
  }

  // ---- giờ ----
  let startMin: number | null = null;
  let endMin: number | null = null;
  const tr =
    take(/\b(\d{1,2})\s*(?:h|g|gio|:)\s*(\d{2})?\s*(?:-|–|den|toi)\s*(\d{1,2})\s*(?:h|g|gio|:)?\s*(\d{2})?(?![\d/])/) ??
    take(/\b(\d{1,2})()\s*(?:-|–|den)\s*(\d{1,2})\s*(?:h|g|gio)\s*(\d{2})?(?![\d/])/);
  if (tr) {
    const h1 = hourFix(Number(tr[1]), period);
    let h2 = hourFix(Number(tr[3]), period);
    if (h2 < h1) h2 += 12;
    startMin = h1 * 60 + Number(tr[2] || 0);
    endMin = h2 * 60 + Number(tr[4] || 0);
  } else {
    const t = take(/\b(\d{1,2})\s*(?:h|g|gio)\s*(\d{2})?(?![a-z\d])/) ?? take(/\b(\d{1,2}):(\d{2})\b/);
    if (t) startMin = hourFix(Number(t[1]), period) * 60 + Number(t[2] || 0);
  }
  if (startMin !== null && (startMin < 0 || startMin >= 24 * 60)) startMin = endMin = null;
  if (endMin !== null && (endMin <= (startMin ?? 0) || endMin > 24 * 60)) endMin = null;
  const dur = take(/\b(?:trong\s+)?(\d+(?:[.,]5)?)\s*(tieng|phut)\b/);
  if (dur && startMin !== null && endMin === null) {
    const n = Number(dur[1]!.replace(',', '.'));
    endMin = Math.min(24 * 60, startMin + Math.round(dur[2] === 'tieng' ? n * 60 : n));
  }
  if (!date && startMin !== null) date = startMin > ctx.nowMin ? ctx.today : addDays(ctx.today, 1);

  // ---- loại ----
  const fullFlat = flatten(text);
  let kind: DopsEventKind = 'khac';
  let kindFromText = false;
  for (const [re, k] of KIND_RULES) {
    if (re.test(fullFlat)) {
      kind = k;
      kindFromText = true;
      break;
    }
  }

  // ---- người ----
  const attendees = new Set<string>();
  const allM = take(/\b(ca cong ty|toan cong ty|ca doi|toan doi|tat ca moi nguoi)\b|@all\b/);
  if (allM) for (const s of ctx.staff) attendees.add(s.id);
  const aliases = [...staffAliases(ctx.staff).entries()].sort((a, b) => b[0].length - a[0].length);
  let scan = flat;
  for (const [alias, id] of aliases) {
    const re = new RegExp(`(^|[^a-z0-9])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^a-z0-9])`);
    const m = re.exec(scan);
    if (!m) continue;
    attendees.add(id);
    const i = m.index + m[1]!.length;
    scan = scan.slice(0, i) + ' '.repeat(alias.length) + scan.slice(i + alias.length);
  }
  if (kind === 'khac' && [...attendees].some((id) => /^thay\b/.test(flatten(ctx.staff.find((s) => s.id === id)?.name ?? '')))) kind = 'zoom_thay';

  // ---- tiêu đề: bỏ phần ngày giờ, link, email; bỏ đuôi "với/cùng … (người)" ----
  const keep = [...text].map(() => true);
  // cuts tính theo đơn vị UTF-16; với chuỗi không có emoji thì trùng vị trí ký tự.
  let title: string;
  if (text.length === [...text].length) {
    for (const [a, b] of cuts) for (let i = a; i < b; i++) keep[i] = false;
    title = [...text].filter((_, i) => keep[i]).join('');
  } else {
    let t = text;
    for (const [a, b] of [...cuts].sort((x, y) => y[0] - x[0])) t = t.slice(0, a) + ' '.repeat(b - a) + t.slice(b);
    title = t;
  }
  const tail = /\s(voi|cung|moi|nguoi tham gia|tham gia|nguoi)\s*[:]?\s/.exec(flatten(title));
  if (tail && attendees.size) title = title.slice(0, tail.index);
  title = title
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:·–-]+|[\s,;:·–-]+$/g, '')
    .replace(/\s+(lúc|vào|ngày|từ|đến|tại|cho|giờ|buổi)$/i, '')
    .trim();
  if (title.length < 2) title = raw.trim().slice(0, 120);

  return { title: title.slice(0, 200), date, endDate, startMin, endMin, kind, kindFromText, attendees: [...attendees], guests, location };
}

/** Một dòng việc chuẩn bị: "Thuê hội trường - Chị Nương" hoặc "Doan: gửi link Zoom". Trả người phụ trách nếu nhận ra. */
export function parsePrepLine(line: string, staff: { id: string; name: string }[]): { label: string; ownerId: string | null } {
  const t = line.replace(/^[-•*\d.)\s]+/, '').trim();
  const aliases = staffAliases(staff);
  const tryOwner = (s: string) => aliases.get(flatten(s).replace(/\s+/g, ' ').trim()) ?? null;
  let m = /^(.*\S)\s*[-–:]\s*([^-–:]{2,40})$/.exec(t);
  if (m) {
    const o = tryOwner(m[2]!);
    if (o) return { label: m[1]!.trim(), ownerId: o };
  }
  m = /^([^:]{2,40}):\s*(.+)$/.exec(t);
  if (m) {
    const o = tryOwner(m[1]!);
    if (o) return { label: m[2]!.trim(), ownerId: o };
  }
  return { label: t, ownerId: null };
}

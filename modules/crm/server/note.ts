// What the machine writes into a customer note (OPEN-AGENTICOS-PLAN.md §4.2, `loai: khach-hang`).
//
// Machine-owned: the frontmatter keys in MANAGED_KEYS and the managed blocks. Everything else in the file (other
// frontmatter keys, every line of the body outside the blocks) belongs to the person.
//
// Only fields the app really holds are written. care_customers has no nguon, gia_tri or zalo status: those keys are
// never written (a person may add them by hand; the machine leaves them alone). `da_mua` (total of the orders the owner
// recorded) and `hang` (A/B/C) come from crm's own tables and are absent while there is no order / no rank.
// `giai_doan` is the one key that also flows back from the note into the app (sync.ts).
import crypto from 'node:crypto';
import type { CareCustomerHistoryEntry, CareCustomerView, CareNeedField } from '../../care/server/customers-service.js';
import type { Order } from './orders.js';
import type { Rank } from './score.js';
import { slugify } from './slug.js';

export const NOTE_DIR = 'khach-hang';
export const BLOCK_NEED = 'khach-can-gi';
export const BLOCK_LOG = 'nhat-ky';
export const BLOCK_ORDERS = 'don-hang';
export const LOG_MAX = 20;

/** Written by the exporter on every export; a value the person typed there is overwritten. */
export const MANAGED_KEYS = ['loai', 'id', 'ten', 'sdt', 'giai_doan', 'the', 'viec_tiep', 'han', 'cap_nhat', 'da_mua', 'hang'] as const;
export type ManagedKey = (typeof MANAGED_KEYS)[number];

export const STAGE_SLUG = { new: 'moi', consulting: 'dang-tu-van', quoted: 'da-bao-gia', deposit: 'dat-coc', won: 'da-chot', lost: 'mat' } as const;
const STAGE_LABEL: Record<string, string> = { new: 'Mới', consulting: 'Đang tư vấn', quoted: 'Đã báo giá', deposit: 'Đặt cọc', won: 'Đã chốt', lost: 'Mất' };
export const NEED_LABEL: Record<CareNeedField, string> = { service: 'Dịch vụ', dates: 'Thời gian', people: 'Số người', budget: 'Ngân sách', details: 'Chi tiết' };
const FIELD_LABEL: Record<string, string> = { ten: 'tên', cong_ty: 'công ty', sdt: 'số điện thoại', email: 'email', the: 'thẻ', phu_trach: 'người phụ trách' };

/** Vietnam has no daylight saving: a fixed +07:00 keeps every export of the same data byte-identical. */
const VN_OFFSET_MS = 7 * 3600_000;
const pad = (n: number) => String(n).padStart(2, '0');
function vnParts(ms: number) {
  const d = new Date(ms + VN_OFFSET_MS);
  return { y: d.getUTCFullYear(), mo: pad(d.getUTCMonth() + 1), d: pad(d.getUTCDate()), h: pad(d.getUTCHours()), mi: pad(d.getUTCMinutes()), s: pad(d.getUTCSeconds()) };
}
export const vnDate = (ms: number) => {
  const p = vnParts(ms);
  return `${p.y}-${p.mo}-${p.d}`;
};
export const vnIso = (ms: number) => {
  const p = vnParts(ms);
  return `${p.y}-${p.mo}-${p.d}T${p.h}:${p.mi}:${p.s}+07:00`;
};
const vnShort = (ms: number) => {
  const p = vnParts(ms);
  return `${p.d}/${p.mo}/${p.y} ${p.h}:${p.mi}`;
};

/** one line, no markdown structure, bounded: free text from the database must not break the list */
const oneLine = (s: string, max = 120) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** What crm itself knows about a customer: the orders the owner recorded and the computed rank. */
export interface NoteExtras {
  orders: Order[];
  rank: Rank | null;
}
const NO_EXTRAS: NoteExtras = { orders: [], rank: null };

/** 14352000 -> "14.352.000đ" (fixed format, no locale data, so every export is byte-identical) */
export const vnd = (n: number) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
const vnDay = (ms: number) => {
  const p = vnParts(ms);
  return `${p.d}/${p.mo}/${p.y}`;
};

/** The managed keys; `undefined` = the key must not be in the file (patch removes it). */
export function managedFrontmatter(v: CareCustomerView, extras: NoteExtras = NO_EXTRAS): Record<ManagedKey, unknown> {
  const next = v.openTasks[0];
  const tags = [...new Set(v.tags.map((t) => slugify(t)))];
  return {
    loai: 'khach-hang',
    id: v.id,
    ten: v.displayName,
    sdt: v.phone ?? undefined,
    giai_doan: STAGE_SLUG[v.stage],
    the: tags.length ? tags : undefined,
    viec_tiep: next ? oneLine(next.title, 200) : undefined,
    han: next ? vnDate(next.dueAtMs) : undefined,
    cap_nhat: vnIso(v.lastChangeAtMs),
    da_mua: extras.orders.length ? extras.orders.reduce((sum, o) => sum + o.amount, 0) : undefined,
    hang: extras.rank ?? undefined,
  };
}

/** One line per order, newest first; amounts and dates only, plus the owner's short note. Does not depend on the clock. */
export function ordersBlock(orders: Order[]): string {
  const lines = ['## Đơn hàng', ''];
  if (!orders.length) lines.push('Chưa có đơn nào.');
  for (const o of orders) {
    const parts = [vnDay(o.orderedAtMs), vnd(o.amount)];
    if (o.paidAtMs !== null) parts.push(`đã trả ${vnDay(o.paidAtMs)}${o.dueAtMs !== null && o.paidAtMs > o.dueAtMs ? ' (trễ hạn)' : ''}`);
    else if (o.dueAtMs !== null) parts.push(`chưa trả, hạn ${vnDay(o.dueAtMs)}`);
    else parts.push('chưa trả');
    if (o.note) parts.push(oneLine(o.note, 120));
    lines.push(`- ${parts.join(' · ')}`);
  }
  if (orders.length) lines.push('', `Tổng: ${orders.length} đơn, ${vnd(orders.reduce((s, o) => s + o.amount, 0))}`);
  return lines.join('\n') + '\n';
}

export function needBlock(v: CareCustomerView): string {
  const lines = ['## Khách cần gì', ''];
  if (!v.need.length && !v.careNote) lines.push('Chưa có thông tin.');
  for (const n of v.need) lines.push(`- ${NEED_LABEL[n.field]}: ${oneLine(n.value, 300)}`);
  if (v.careNote) lines.push(`- Ghi chú chăm sóc: ${oneLine(v.careNote, 300)}`);
  return lines.join('\n') + '\n';
}

/** What happened in one change, in words (no date); never a message body. */
export function logWhat(e: CareCustomerHistoryEntry): string {
  const d = e.detail ?? {};
  const title = e.taskTitle ? `: ${oneLine(e.taskTitle, 80)}` : '';
  let what: string;
  if (e.entity === 'customer') {
    if (e.op === 'insert') what = 'Tạo khách';
    else if (e.op === 'delete') what = 'Xoá khách';
    else {
      const parts: string[] = [];
      if (d.stage_to) parts.push(`Đổi giai đoạn: ${STAGE_LABEL[String(d.stage_from)] ?? d.stage_from} → ${STAGE_LABEL[String(d.stage_to)] ?? d.stage_to}`);
      const fields = String(d.fields ?? '')
        .split(',')
        .filter(Boolean)
        .map((f) => FIELD_LABEL[f] ?? f);
      if (fields.length) parts.push(`Cập nhật ${fields.join(', ')}`);
      what = parts.join('; ') || 'Cập nhật thông tin';
    }
  } else if (e.entity === 'profile') {
    if (d.moved_to) what = 'Hồ sơ chuyển sang khách khác';
    else if (d.moved_from) what = 'Nhận hồ sơ từ khách khác';
    else what = e.op === 'delete' ? 'Xoá hồ sơ nhu cầu' : 'Cập nhật nhu cầu';
  } else if (e.op === 'insert') what = `Thêm việc${title}`;
  else if (e.op === 'delete') what = 'Bỏ một việc';
  else if (d.moved_to) what = `Việc chuyển sang khách khác${title}`;
  else if (d.done_to === 1 && d.done_from === 0) what = `Xong việc${title}`;
  else if (d.done_to === 0 && d.done_from === 1) what = `Mở lại việc${title}`;
  else if (d.due_to !== d.due_from && typeof d.due_to === 'number') what = `Đổi hạn việc${title} → ${vnDate(d.due_to)}`;
  else what = `Sửa việc${title}`;
  return what;
}

/** A short line per change; never a message body. */
export function logLine(e: CareCustomerHistoryEntry): string {
  return `- ${vnShort(e.atMs)} · ${logWhat(e)}`;
}

export function logBlock(history: CareCustomerHistoryEntry[]): string {
  const lines = ['## Nhật ký', ''];
  const entries = history.slice(0, LOG_MAX);
  if (!entries.length) lines.push('Chưa có thay đổi nào.');
  for (const e of entries) lines.push(logLine(e));
  return lines.join('\n') + '\n';
}

export interface RenderedNote {
  frontmatter: Record<ManagedKey, unknown>;
  need: string;
  log: string;
  orders: string;
  /** sha256 of the machine-owned content */
  contentHash: string;
}

export function renderNote(v: CareCustomerView, history: CareCustomerHistoryEntry[], extras: NoteExtras = NO_EXTRAS): RenderedNote {
  const frontmatter = managedFrontmatter(v, extras);
  const need = needBlock(v);
  const log = logBlock(history);
  const orders = ordersBlock(extras.orders);
  const contentHash = crypto
    .createHash('sha256')
    .update(JSON.stringify([MANAGED_KEYS.map((k) => frontmatter[k] ?? null), need, log, extras.orders.length ? orders : null]))
    .digest('hex');
  return { frontmatter, need, log, orders, contentHash };
}

/** Body of a brand-new note: a title; the two blocks are appended by setBlock, the rest is the person's. */
export const newNoteBody = (v: CareCustomerView) => `# ${oneLine(v.displayName, 200)}\n`;

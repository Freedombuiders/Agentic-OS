// Số liệu cho Jarvis: câu ngắn tiếng Việt đọc thành lời được, số làm tròn, không id trong `spoken`.
import type { JarvisBrief, JarvisBriefCard } from '@aios/shared';
import type { ServerContext } from '../context.js';

export interface Detail {
  spoken: string;
  items: Record<string, unknown>[];
}
const NO_DATA = 'chưa có dữ liệu';

const p2 = (n: number) => String(n).padStart(2, '0');
const day = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const stamp = (d: Date) => `${day(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;

export function maskPhone(v: string | null | undefined): string {
  const d = (v ?? '').replace(/\D/g, '');
  return d.length >= 6 ? `${d.slice(0, 3)}****${d.slice(-2)}` : '';
}

/** "khoảng 12 triệu", "khoảng 1,5 tỷ". */
export function moneyWords(vnd: number): string {
  if (!vnd) return '0 đồng';
  if (vnd >= 1e9) return `khoảng ${String(Math.round(vnd / 1e8) / 10).replace('.', ',')} tỷ`;
  if (vnd >= 1e6) return `khoảng ${Math.round(vnd / 1e6)} triệu`;
  if (vnd >= 1e3) return `khoảng ${Math.round(vnd / 1e3)} nghìn`;
  return `${vnd} đồng`;
}

const one = async <T>(ctx: ServerContext, sql: string, ...a: unknown[]) => (await ctx.db.prepare(sql).get(...a)) as T;
const all = async <T>(ctx: ServerContext, sql: string, ...a: unknown[]) => (await ctx.db.prepare(sql).all(...a)) as T[];
async function safe<T>(f: () => T | Promise<T>, fallback: T): Promise<T> {
  try {
    return await f();
  } catch {
    return fallback;
  }
}

// ---------- Chăm sóc ----------
interface CareRow { name: string; phone: string | null; needs_human: number; status: string }
async function careRows(ctx: ServerContext): Promise<CareRow[]> {
  return await all<CareRow>(ctx, `SELECT t.name, t.phone, c.needs_human, c.status FROM care_conversations c JOIN zalo_threads t ON t.id = c.thread_id
    WHERE c.status = 'reply' OR c.needs_human = 1 ORDER BY c.needs_human DESC, t.last_message_at DESC`);
}
export async function careDetail(ctx: ServerContext): Promise<Detail> {
  try {
    const rows = await careRows(ctx);
    if (!rows.length) return { spoken: 'Không có khách nào đang chờ trả lời.', items: [] };
    const human = rows.filter((r) => r.needs_human).length;
    return {
      spoken: `Có ${rows.length} hội thoại cần trả lời${human ? `, trong đó ${human} khách cần người thật` : ''}.`,
      items: rows.slice(0, 8).map((r) => ({ name: r.name || 'Khách chưa có tên', phone: maskPhone(r.phone) || undefined, needsHuman: !!r.needs_human })),
    };
  } catch {
    return { spoken: `Chăm sóc Pancake và Zalo: ${NO_DATA}.`, items: [] };
  }
}

// ---------- Bán hàng ----------
const STAGE_LABEL: Record<string, string> = { moi: 'mới', lien_he: 'đã liên hệ', bao_gia: 'báo giá', dam_phan: 'đàm phán' };
export async function salesDetail(ctx: ServerContext, now = new Date()): Promise<Detail> {
  try {
    const stages = await all<{ stage: string; n: number; v: number }>(ctx, `SELECT stage, COUNT(*) n, COALESCE(SUM(value_vnd),0) v FROM crm_deals WHERE closed_at IS NULL AND deleted_at IS NULL GROUP BY stage`);
    const tomorrow = new Date(now.getTime() + 864e5);
    const tasks = await all<{ title: string; due_at: string }>(ctx, `SELECT title, due_at FROM crm_tasks WHERE done_at IS NULL AND due_at != '' AND due_at < ? ORDER BY due_at LIMIT 8`, day(tomorrow));
    const week = day(new Date(now.getTime() + 7 * 864e5));
    const pays = await all<{ label: string; due_date: string; amount_vnd: number }>(ctx, `SELECT label, due_date, amount_vnd FROM crm_payments WHERE paid_at IS NULL AND due_date != '' AND due_date <= ? ORDER BY due_date LIMIT 8`, week);
    const deals = stages.reduce((a, s) => a + s.n, 0);
    const total = stages.reduce((a, s) => a + s.v, 0);
    const parts: string[] = [];
    parts.push(deals ? `${deals} deal đang mở, tổng ${moneyWords(total)}` : 'Chưa có deal nào đang mở');
    if (tasks.length) parts.push(`${tasks.length} việc CRM tới hạn hôm nay hoặc trễ`);
    if (pays.length) parts.push(`${pays.length} khoản thu trong 7 ngày tới, ${moneyWords(pays.reduce((a, p) => a + p.amount_vnd, 0))}`);
    return {
      spoken: parts.join('; ') + '.',
      items: [
        ...stages.map((s) => ({ kind: 'deal', stage: STAGE_LABEL[s.stage] ?? s.stage, count: s.n, value: moneyWords(s.v) })),
        ...tasks.map((t) => ({ kind: 'việc', title: t.title, due: t.due_at.slice(0, 10) })),
        ...pays.map((p) => ({ kind: 'thu tiền', label: p.label, due: p.due_date, amount: moneyWords(p.amount_vnd) })),
      ].slice(0, 12),
    };
  } catch {
    return { spoken: `CRM: ${NO_DATA}.`, items: [] };
  }
}

// ---------- Nội dung ----------
export async function contentDetail(ctx: ServerContext, now = new Date()): Promise<Detail> {
  try {
    const stages = await all<{ stage: string; n: number }>(ctx, `SELECT stage, COUNT(*) n FROM kane_jobs WHERE stage IN ('working','review','approved') GROUP BY stage`);
    const n = (s: string) => stages.find((x) => x.stage === s)?.n ?? 0;
    const review = await all<{ title: string }>(ctx, `SELECT title FROM kane_jobs WHERE stage = 'review' ORDER BY updated_at DESC LIMIT 8`);
    const d = day(now);
    const today = await safe(async () => await all<{ title: string; status: string }>(ctx, `SELECT title, status FROM mkt_content WHERE (status = 'scheduled' AND substr(scheduled_at,1,10) = ?) OR (status = 'published' AND substr(published_at,1,10) = ?) LIMIT 8`, d, d), []);
    const parts = [`${n('working')} bài đang làm`, `${n('review')} bài chờ anh duyệt`];
    if (n('approved')) parts.push(`${n('approved')} bài đã duyệt chờ đăng`);
    parts.push(`${today.length} bài lên lịch hoặc đăng hôm nay`);
    return {
      spoken: parts.join(', ') + '.',
      items: [...review.map((r) => ({ stage: 'chờ duyệt', title: r.title })), ...today.map((t) => ({ stage: t.status === 'published' ? 'đã đăng hôm nay' : 'lên lịch hôm nay', title: t.title }))].slice(0, 8),
    };
  } catch {
    return { spoken: `Nội dung: ${NO_DATA}.`, items: [] };
  }
}

// ---------- Việc đã giao + video ----------
export async function tasksDetail(ctx: ServerContext, now = new Date()): Promise<Detail> {
  try {
    const since = stamp(new Date(now.getTime() - 48 * 36e5));
    const tasks = await all<{ status: string; n: number }>(ctx, `SELECT status, COUNT(*) n FROM agent_tasks WHERE created_at >= ? GROUP BY status`, since);
    const t = (s: string) => tasks.find((x) => x.status === s)?.n ?? 0;
    const studio = await safe(async () => await all<{ status: string; n: number }>(ctx, `SELECT status, COUNT(*) n FROM studio_jobs WHERE status IN ('working','review','error') GROUP BY status`), []);
    const s = (k: string) => studio.find((x) => x.status === k)?.n ?? 0;
    const recent = await all<{ bot_name: string; kind: string; status: string; note: string }>(ctx, `SELECT bot_name, kind, status, note FROM agent_tasks WHERE created_at >= ? ORDER BY created_at DESC LIMIT 8`, since);
    const parts = [`Hai ngày qua giao ${tasks.reduce((a, x) => a + x.n, 0)} việc cho bot: ${t('sent')} đang chạy, ${t('needs_approval')} chờ anh duyệt, ${t('error')} lỗi`];
    parts.push(`Video: ${s('working')} đang dựng, ${s('review')} chờ xem, ${s('error')} lỗi`);
    return {
      spoken: parts.join('. ') + '.',
      items: recent.map((r) => ({ bot: r.bot_name, kind: r.kind, status: r.status, note: r.note.slice(0, 80) })),
    };
  } catch {
    return { spoken: `Việc đã giao: ${NO_DATA}.`, items: [] };
  }
}

// ---------- Tổng quan ----------
export async function buildBrief(ctx: ServerContext, now = new Date()): Promise<JarvisBrief> {
  const count = (sql: string, ...a: unknown[]) => safe(async () => (await one<{ n: number }>(ctx, sql, ...a)).n, null as number | null);
  const careN = await safe(async () => (await careRows(ctx)).length, null as number | null);
  const humanN = await count(`SELECT COUNT(*) n FROM care_conversations WHERE needs_human = 1`);
  const deals = await count(`SELECT COUNT(*) n FROM crm_deals WHERE closed_at IS NULL AND deleted_at IS NULL`);
  const dueTasks = await count(`SELECT COUNT(*) n FROM crm_tasks WHERE done_at IS NULL AND due_at != '' AND due_at < ?`, day(new Date(now.getTime() + 864e5)));
  const review = await count(`SELECT COUNT(*) n FROM kane_jobs WHERE stage = 'review'`);
  const working = await count(`SELECT COUNT(*) n FROM kane_jobs WHERE stage = 'working'`);
  const since = stamp(new Date(now.getTime() - 48 * 36e5));
  const pending = await count(`SELECT COUNT(*) n FROM agent_tasks WHERE created_at >= ? AND status IN ('sent','needs_approval')`, since);
  const taskErr = await count(`SELECT COUNT(*) n FROM agent_tasks WHERE created_at >= ? AND status = 'error'`, since);
  const vWork = await count(`SELECT COUNT(*) n FROM studio_jobs WHERE status IN ('working','review')`);
  const vErr = await count(`SELECT COUNT(*) n FROM studio_jobs WHERE status = 'error'`);

  const v = (n: number | null) => (n == null ? '-' : String(n));
  const cards: JarvisBriefCard[] = [
    { key: 'care', label: 'Chăm sóc Pancake và Zalo', value: v(careN), hint: careN == null ? NO_DATA : humanN ? `${humanN} khách cần người thật` : 'cuộc cần trả lời', tone: humanN ? 'alert' : careN ? 'warn' : 'ok' },
    { key: 'sales', label: 'Bán hàng', value: v(deals), hint: deals == null ? NO_DATA : `deal đang mở, ${dueTasks ?? 0} việc tới hạn`, tone: dueTasks ? 'warn' : 'ok' },
    { key: 'content', label: 'Nội dung', value: v(review), hint: review == null ? NO_DATA : `bài chờ duyệt, ${working ?? 0} đang làm`, tone: review ? 'warn' : 'ok' },
    { key: 'tasks', label: 'Việc giao bot', value: v(pending), hint: pending == null ? NO_DATA : taskErr ? `đang chạy hoặc chờ duyệt, ${taskErr} lỗi` : 'đang chạy hoặc chờ duyệt', tone: taskErr ? 'alert' : 'ok' },
    { key: 'studio', label: 'Video Studio', value: v(vWork), hint: vWork == null ? NO_DATA : vErr ? `video đang dựng hoặc chờ xem, ${vErr} lỗi` : 'video đang dựng hoặc chờ xem', tone: vErr ? 'alert' : 'ok' },
  ];

  const lines: string[] = [];
  if (humanN) lines.push(`Gấp nhất là ${humanN} khách cần người thật trả lời${careN && careN > humanN ? `, tổng cộng ${careN} hội thoại đang chờ` : ''}`);
  else if (careN) lines.push(`Có ${careN} hội thoại đang chờ trả lời`);
  if (dueTasks) lines.push(`Có ${dueTasks} việc CRM tới hạn hôm nay`);
  if (review) lines.push(`Có ${review} bài nội dung chờ anh duyệt`);
  if (taskErr) lines.push(`Có ${taskErr} việc giao bot bị lỗi`);
  if (vErr) lines.push(`Có ${vErr} video bị lỗi`);
  if (pending) lines.push(`Đội bot đang làm ${pending} việc`);
  if (deals) lines.push(`CRM đang có ${deals} deal mở`);
  const spoken = lines.length ? lines.slice(0, 3).join('. ') + '.' : 'Hiện chưa có gì gấp, các mục đều êm hoặc chưa có dữ liệu.';
  return { at: now.toISOString(), spoken, cards };
}

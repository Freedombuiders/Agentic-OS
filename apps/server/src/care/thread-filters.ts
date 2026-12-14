// Bộ lọc danh sách hội thoại, theo bảng lọc của Pancake: chưa đọc, chưa trả lời, có/không SĐT, thẻ (có một/có hết/không thẻ),
// nhân viên phụ trách, nguồn (quảng cáo/bài viết), khoảng thời gian tin cuối.
import type { ThreadExtras } from './tags.js';

/** Kênh của hội thoại: nick Zalo cá nhân và Zalo/Zalo OA qua Pancake gộp là 'zalo'; page Pancake khác theo nền tảng. */
export function channelOf(pkPlatform: string | null | undefined): string {
  if (!pkPlatform || pkPlatform === 'zalo' || pkPlatform === 'zalo_oa') return 'zalo';
  return pkPlatform;
}

export interface ThreadFilter {
  /** zalo | facebook | instagram | tiktok … (xem channelOf). Nhiều kênh: phân cách dấu phẩy. */
  channels?: string[];
  unreplied?: boolean;
  phone?: 'yes' | 'no';
  tags?: number[];
  tagMode?: 'any' | 'all';
  noTag?: boolean;
  /** user_id nhân viên Pancake, hoặc 'none' = chưa phân công. */
  assignee?: string;
  source?: 'ad' | 'post';
  from?: string;
  to?: string;
}

/** Đọc bộ lọc từ query string. Giá trị lạ thì bỏ qua. */
export function parseThreadFilter(q: (k: string) => string | undefined): ThreadFilter {
  const f: ThreadFilter = {};
  const ch = (q('channel') ?? '').split(',').map((x) => x.trim()).filter((x) => /^[a-z_]{2,20}$/.test(x));
  if (ch.length) f.channels = ch;
  if (q('unreplied') === '1') f.unreplied = true;
  const phone = q('phone');
  if (phone === 'yes' || phone === 'no') f.phone = phone;
  const tags = (q('tags') ?? q('tag') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (tags.length) f.tags = tags;
  f.tagMode = q('tagMode') === 'all' ? 'all' : 'any';
  if (q('notag') === '1') f.noTag = true;
  const a = q('assignee')?.trim();
  if (a) f.assignee = a.slice(0, 80);
  const s = q('source');
  if (s === 'ad' || s === 'post') f.source = s;
  for (const k of ['from', 'to'] as const) {
    const v = q(k);
    if (v && !Number.isNaN(Date.parse(v))) f[k] = new Date(v).toISOString();
  }
  return f;
}

export interface FilterRow { last_message_at: string | null; last_sender: string | null; phone: string | null; pk_platform?: string | null }

export function matchesThreadFilter(r: FilterRow, ex: ThreadExtras | undefined, f: ThreadFilter): boolean {
  if (f.channels && !f.channels.includes(channelOf(r.pk_platform))) return false;
  if (f.unreplied && r.last_sender !== 'customer') return false;
  const hasPhone = !!r.phone || !!ex?.pancake?.hasPhone;
  if (f.phone === 'yes' && !hasPhone) return false;
  if (f.phone === 'no' && hasPhone) return false;
  const tagIds = new Set((ex?.tags ?? []).map((t) => t.id));
  if (f.noTag && tagIds.size) return false;
  if (f.tags?.length) {
    const hit = f.tags.filter((id) => tagIds.has(id)).length;
    if (f.tagMode === 'all' ? hit < f.tags.length : hit === 0) return false;
  }
  if (f.assignee) {
    const ids = (ex?.pancake?.assignees ?? []).map((x) => x.id);
    if (f.assignee === 'none' ? ids.length > 0 : !ids.includes(f.assignee)) return false;
  }
  if (f.source === 'ad' && !ex?.pancake?.adIds.length) return false;
  if (f.source === 'post' && !ex?.pancake?.postId) return false;
  const at = r.last_message_at ? Date.parse(r.last_message_at) : NaN;
  if (f.from && !(at >= Date.parse(f.from))) return false;
  if (f.to && !(at <= Date.parse(f.to))) return false;
  return true;
}

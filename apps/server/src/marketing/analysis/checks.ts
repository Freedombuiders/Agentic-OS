// Kiểm duyệt bằng code (không gọi bot): mỗi kiểm trả { key, label, ok, note }.
import type { MktCheck } from '@aios/shared';

export const BLOCKING = new Set(['co-hook-ro', 'hook-ngan', 'khong-trung-hook', 'thuoc-tru', 'co-cta']);
export const HOOK_MAX = 125;
export const SIMILAR = 0.8;

export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function trigrams(s: string): Set<string> {
  const t = ` ${normalize(s)} `;
  const out = new Set<string>();
  for (let i = 0; i + 3 <= t.length; i++) out.add(t.slice(i, i + 3));
  return out;
}
/** Độ giống Jaccard trên trigram của chữ đã bỏ dấu. */
export function similarity(a: string, b: string): number {
  const x = trigrams(a);
  const y = trigrams(b);
  if (!x.size || !y.size) return 0;
  let inter = 0;
  for (const g of x) if (y.has(g)) inter++;
  return inter / (x.size + y.size - inter);
}

export interface CheckInput {
  text: string;
  title: string | null;
  postType: string | null;
  source: string | null;
  isTony: boolean;
  hook: string | null;
  hookType: string | null;
  cta: string | null;
  pillar: number | null;
  /** hook đã đăng cùng kênh trong 14 ngày gần đây (không gồm chính bài này) */
  recentHooks: string[];
}

const c = (key: string, label: string, ok: boolean, note: string | null): MktCheck => ({ key, label, ok, note: ok ? null : note });

export function runChecks(i: CheckInput): MktCheck[] {
  const out: MktCheck[] = [];
  const hook = (i.hook ?? '').trim();
  out.push(c('hook-ngan', `Hook ngắn (≤ ${HOOK_MAX} ký tự)`, hook.length > 0 && hook.length <= HOOK_MAX, hook ? `Hook dài ${hook.length} ký tự, bị cắt trước "Xem thêm".` : 'Chưa có hook.'));
  out.push(c('co-hook-ro', 'Có kiểu hook rõ', !!i.hookType && i.hookType !== 'khac', 'Mở đầu chưa thuộc kiểu hook nào trong bộ phân loại.'));
  out.push(c('co-cta', 'Có lời kêu gọi (CTA)', !!(i.cta && i.cta.trim()), 'Chưa thấy CTA (bình luận, nhắn tin, link…).'));
  if (i.isTony) out.push(c('thuoc-tru', 'Thuộc một trong 5 trụ content', i.pillar !== null, 'Bài chưa thuộc trụ nào.'));
  let dup: string | null = null;
  if (hook) for (const h of i.recentHooks) if (similarity(hook, h) >= SIMILAR) { dup = h; break; }
  out.push(c('khong-trung-hook', 'Không trùng hook 14 ngày qua', dup === null, dup ? `Giống hook đã đăng: "${dup.slice(0, 80)}".` : null));
  const tags = (i.text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length;
  out.push(c('hashtag', 'Tối đa 5 hashtag', tags <= 5, `Có ${tags} hashtag.`));
  const len = i.text.trim().length;
  out.push(c('do-dai', 'Độ dài 80–2200 ký tự', len >= 80 && len <= 2200, `Dài ${len} ký tự.`));
  if (i.source === 'scheduler' && (i.postType === 'video' || i.postType === 'reel')) {
    out.push(c('co-tieu-de-video', 'Video có tiêu đề', !!(i.title && i.title.trim()), 'Video/reel chưa có tiêu đề.'));
  }
  return out;
}

export function verdictOf(checks: MktCheck[]): 'dat' | 'can-sua' {
  return checks.some((k) => !k.ok && BLOCKING.has(k.key)) ? 'can-sua' : 'dat';
}

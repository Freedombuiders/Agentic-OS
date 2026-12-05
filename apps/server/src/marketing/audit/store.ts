// Lưu audit vào content_audits: cột cho trường tra cứu, data_json cho phần còn lại (kèm hệ số ridge nội bộ `_ridge`, không trả ra API).
import crypto from 'node:crypto';
import type { AuditCoverage, ContentAudit, ContentAuditSummary } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { brandOfChannels, isOwnChannel } from '../../channels/profiles.js';
import { TAG_V } from '../analysis/topics.js';
import type { RidgeFit } from './service.js';

type Data = Omit<ContentAudit, 'id' | 'scope' | 'createdAt' | 'status' | 'error' | 'previousId'> & { _ridge?: RidgeFit | null };
interface Row { id: string; scope: string; created_at: string; status: string; error: string | null; posts: number; data_json: string; previous_id: string | null }

export const newAuditId = (): string => `au_${crypto.randomBytes(6).toString('hex')}`;
const STALE_MS = 15 * 60_000;

export const emptyData = (limit = 50): Data => ({
  basis: { posts: 0, tagged: 0, from: null, to: null, limit }, buckets: { storyFormat: [], topic: [], hook: [], tactic: [], pillar: [] },
  videos: [], insights: [], recipe: null, recipeWhy: null, execution: [], botName: null,
});

export function insertAudit(ctx: ServerContext, a: { id: string; scope: string; createdAt: string; status: ContentAudit['status']; previousId: string | null; data: Data }): void {
  ctx.db.prepare('INSERT INTO content_audits (id, scope, created_at, status, error, posts, data_json, previous_id) VALUES (?,?,?,?,NULL,?,?,?)')
    .run(a.id, a.scope, a.createdAt, a.status, a.data.basis.posts, JSON.stringify(a.data), a.previousId);
}

export function updateAudit(ctx: ServerContext, id: string, p: { status: ContentAudit['status']; error?: string | null; data?: Data }): void {
  if (p.data) ctx.db.prepare('UPDATE content_audits SET status = ?, error = ?, posts = ?, data_json = ? WHERE id = ?').run(p.status, p.error ?? null, p.data.basis.posts, JSON.stringify(p.data), id);
  else ctx.db.prepare('UPDATE content_audits SET status = ?, error = ? WHERE id = ?').run(p.status, p.error ?? null, id);
}

function parse(r: Row): { audit: ContentAudit; ridge: RidgeFit | null } {
  let d: Data;
  try { d = { ...emptyData(), ...(JSON.parse(r.data_json) as Data) }; } catch { d = emptyData(); }
  const { _ridge, ...rest } = d;
  return { audit: { id: r.id, scope: r.scope, createdAt: r.created_at, status: r.status as ContentAudit['status'], error: r.error, previousId: r.previous_id, ...rest }, ridge: _ridge ?? null };
}

export function loadAuditFull(ctx: ServerContext, id: string): { audit: ContentAudit; ridge: RidgeFit | null } | null {
  const r = ctx.db.prepare('SELECT * FROM content_audits WHERE id = ?').get(id) as Row | undefined;
  return r ? parse(r) : null;
}
export const loadAudit = (ctx: ServerContext, id: string): ContentAudit | null => loadAuditFull(ctx, id)?.audit ?? null;

export function latestAudit(ctx: ServerContext, scope: string, onlyDone = false): ContentAudit | null {
  const r = ctx.db.prepare(`SELECT * FROM content_audits WHERE scope = ? ${onlyDone ? "AND status = 'done'" : ''} ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(scope) as Row | undefined;
  return r ? parse(r).audit : null;
}

export function listHistory(ctx: ServerContext, scope: string): ContentAuditSummary[] {
  return (ctx.db.prepare('SELECT id, created_at, status, posts FROM content_audits WHERE scope = ? ORDER BY created_at DESC, rowid DESC LIMIT 20').all(scope) as Row[])
    .map((r) => ({ id: r.id, createdAt: r.created_at, status: r.status as ContentAudit['status'], posts: r.posts }));
}

/** Đang có audit chạy cho phạm vi này (bỏ qua dòng kẹt quá 15 phút, vd server tắt giữa chừng). */
export function runningAudit(ctx: ServerContext, scope: string, now = new Date()): boolean {
  const r = ctx.db.prepare("SELECT created_at FROM content_audits WHERE scope = ? AND status IN ('computing','writing')").all(scope) as Array<{ created_at: string }>;
  return r.some((x) => now.getTime() - Date.parse(x.created_at) < STALE_MS);
}

/** Mặc định: kênh của mình (kênh thuộc một brand trong hồ sơ Brain; chưa gán brand nào thì rơi về quy ước cũ). */
export const DEFAULT_SCOPE = 'mine';

/** Kênh đang bật thuộc phạm vi: 'all' = mọi kênh, 'mine' = kênh của mình, 'brand:<id>' = kênh của một brand, còn lại là một channelId. */
export function scopeChannels(ctx: ServerContext, scope: string): Array<{ id: string; name: string; platform: string }> {
  const rows = ctx.db.prepare('SELECT id, name, platform FROM mkt_channels WHERE enabled = 1 ORDER BY id').all() as Array<{ id: string; name: string; platform: string }>;
  if (scope === 'all') return rows;
  if (scope === 'mine') {
    const brands = brandOfChannels(ctx);
    return rows.filter((c) => isOwnChannel(ctx, c, brands));
  }
  if (scope.startsWith('brand:')) {
    const id = scope.slice(6);
    const brands = brandOfChannels(ctx);
    return rows.filter((c) => brands.get(c.id)?.id === id);
  }
  return rows.filter((c) => c.id === scope);
}
export const isScope = (ctx: ServerContext, scope: string): boolean => scope === 'all' || scope === 'mine' || scopeChannels(ctx, scope).length > 0;

export function coverage(ctx: ServerContext, scope: string): AuditCoverage {
  const ids = scopeChannels(ctx, scope).map((c) => c.id);
  if (!ids.length) return { posts: 0, measured: 0, tagged: 0, pendingTagging: 0 };
  const where = `p.status NOT IN ('scheduled','draft') AND p.published_at IS NOT NULL AND c.enabled = 1 AND p.channel_id IN (${ids.map(() => '?').join(',')})`;
  const args = ids;
  const base = `FROM mkt_posts p JOIN mkt_channels c ON c.id = p.channel_id WHERE ${where}`;
  const count = (extra: string, extraArgs: unknown[] = []) => (ctx.db.prepare(`SELECT COUNT(*) n ${base} ${extra}`).get(...args, ...extraArgs) as { n: number }).n;
  const posts = count('');
  const measured = count('AND EXISTS (SELECT 1 FROM mkt_post_metrics m WHERE m.post_id = p.id)');
  const tagged = count("AND EXISTS (SELECT 1 FROM mkt_post_analysis a WHERE a.post_id = p.id AND a.status = 'done' AND a.tag_v >= ?)", [TAG_V]);
  return { posts, measured, tagged, pendingTagging: posts - tagged };
}

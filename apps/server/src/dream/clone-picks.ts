// Dream 100 › Đề xuất clone: rule của chủ lọc video đã quét → danh sách chờ clone; chủ duyệt rồi giao bot clone cả loạt.
// Rule chỉ ĐỀ XUẤT, không tự giao bot. Xem docs/DREAM-CLONE.md.
import {
  cloneRuleInputSchema, type AgentTask, type DreamClonePick, type DreamClonePickStatus, type DreamClonePicksResult,
  type DreamCloneRule, type DreamCloneRuleInput, type DreamPlatform, type DreamVideoFull,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { AgentTaskError, dispatchAgentTask, type AgentTaskDeps } from '../agent-tasks/service.js';
import { buildCloneMessage, getCloneBotId } from './clone.js';
import { hasViews } from './outliers.js';
import { DreamError, getDreamService } from './service.js';
import { seqMap } from '../lib/seq.js';

interface RuleRow {
  id: number; name: string; channel_ids: string; platforms: string; min_likes: number; min_comments: number; min_views: number;
  min_ratio: number; min_age_hours: number; max_age_days: number; video_only: number; keywords: string; exclude_keywords: string;
  active: number; created_at: string;
}

const HOUR = 3_600_000;
const DAY = 86_400_000;

const parseList = (s: string): string[] => {
  try {
    const v: unknown = JSON.parse(s);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const fold = (s: string): string =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
const words = (s: string): string[] => s.split(',').map((w) => fold(w.trim())).filter(Boolean);

const toInput = (r: RuleRow): DreamCloneRuleInput => ({
  name: r.name, channelIds: parseList(r.channel_ids), platforms: parseList(r.platforms) as DreamPlatform[],
  minLikes: r.min_likes, minComments: r.min_comments, minViews: r.min_views, minRatio: r.min_ratio,
  minAgeHours: r.min_age_hours, maxAgeDays: r.max_age_days, videoOnly: !!r.video_only,
  keywords: r.keywords, excludeKeywords: r.exclude_keywords, active: !!r.active,
});

async function pendingCounts(ctx: ServerContext): Promise<Map<number, number>> {
  const rows = (await ctx.db.prepare("SELECT rule_id, COUNT(*) n FROM dream_clone_picks WHERE status='suggested' AND rule_id IS NOT NULL GROUP BY rule_id").all()) as { rule_id: number; n: number }[];
  return new Map(rows.map((r) => [r.rule_id, r.n]));
}

export async function listCloneRules(ctx: ServerContext): Promise<DreamCloneRule[]> {
  const pending = await pendingCounts(ctx);
  return ((await ctx.db.prepare('SELECT * FROM dream_clone_rules ORDER BY id').all()) as RuleRow[])
    .map((r) => ({ ...toInput(r), id: r.id, pending: pending.get(r.id) ?? 0, createdAt: r.created_at }));
}

export async function getCloneRule(ctx: ServerContext, id: number): Promise<DreamCloneRule | null> {
  return (await listCloneRules(ctx)).find((r) => r.id === id) ?? null;
}

const ruleArgs = (i: DreamCloneRuleInput) => [
  i.name.trim(), JSON.stringify(i.channelIds), JSON.stringify(i.platforms), i.minLikes, i.minComments, i.minViews, i.minRatio,
  i.minAgeHours, i.maxAgeDays, i.videoOnly ? 1 : 0, i.keywords.trim(), i.excludeKeywords.trim(), i.active ? 1 : 0,
];

/** Tạo rule rồi chạy ngay để danh sách đề xuất có video luôn. */
export async function createCloneRule(ctx: ServerContext, raw: unknown, now: () => number = Date.now): Promise<{ rule: DreamCloneRule; added: number }> {
  const i = cloneRuleInputSchema.parse(raw);
  const id = Number((await ctx.db.prepare(`INSERT INTO dream_clone_rules (name, channel_ids, platforms, min_likes, min_comments, min_views, min_ratio,
    min_age_hours, max_age_days, video_only, keywords, exclude_keywords, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
          .run(...ruleArgs(i), new Date(now()).toISOString())).lastInsertRowid);
  const added = await runCloneRules(ctx, now);
  return { rule: (await getCloneRule(ctx, id))!, added };
}

/** Sửa rule: đề xuất cũ của rule (chưa duyệt) tính lại theo ngưỡng mới; video đã bỏ qua hay đã clone giữ nguyên. */
export async function updateCloneRule(ctx: ServerContext, id: number, raw: unknown, now: () => number = Date.now): Promise<{ rule: DreamCloneRule; added: number }> {
  const i = cloneRuleInputSchema.parse(raw);
  const n = (await ctx.db.prepare(`UPDATE dream_clone_rules SET name=?, channel_ids=?, platforms=?, min_likes=?, min_comments=?, min_views=?, min_ratio=?,
    min_age_hours=?, max_age_days=?, video_only=?, keywords=?, exclude_keywords=?, active=? WHERE id=?`).run(...ruleArgs(i), id)).changes;
  if (!n) throw new DreamError('Không tìm thấy rule này.', 404);
  await ctx.db.prepare("DELETE FROM dream_clone_picks WHERE rule_id=? AND status='suggested'").run(id);
  const added = await runCloneRules(ctx, now);
  return { rule: (await getCloneRule(ctx, id))!, added };
}

export async function deleteCloneRule(ctx: ServerContext, id: number): Promise<void> {
  await ctx.db.transaction(async () => {
        await ctx.db.prepare("DELETE FROM dream_clone_picks WHERE rule_id=? AND status='suggested'").run(id);
        await ctx.db.prepare('UPDATE dream_clone_picks SET rule_id=NULL WHERE rule_id=?').run(id);
        if (!(await ctx.db.prepare('DELETE FROM dream_clone_rules WHERE id=?').run(id)).changes) throw new DreamError('Không tìm thấy rule này.', 404);
      })();
}

interface CandRow { id: string; title: string; description: string | null; plat: string; views: number | null }

/** Mã các video khớp rule, video vượt trội nhất trước. */
export async function matchCloneRule(ctx: ServerContext, i: DreamCloneRuleInput, now: number): Promise<string[]> {
  const where = ['c.hidden=0', 'v.manual=0', 'v.posted_at IS NOT NULL', 'v.posted_at <= ?', 'v.posted_at >= ?'];
  const args: unknown[] = [now - i.minAgeHours * HOUR, now - i.maxAgeDays * DAY];
  if (i.channelIds.length) { where.push(`v.channel_id IN (${i.channelIds.map(() => '?').join(',')})`); args.push(...i.channelIds); }
  if (i.platforms.length) { where.push(`COALESCE(v.platform, c.platform) IN (${i.platforms.map(() => '?').join(',')})`); args.push(...i.platforms); }
  if (i.minLikes > 0) { where.push('v.likes >= ?'); args.push(i.minLikes); }
  if (i.minComments > 0) { where.push('v.comments >= ?'); args.push(i.minComments); }
  if (i.minRatio > 0) { where.push('v.ratio >= ?'); args.push(i.minRatio); }
  if (i.videoOnly) where.push('COALESCE(v.is_video, 1) = 1');
  const rows = (await ctx.db.prepare(`SELECT v.id, v.title, v.description, COALESCE(v.platform, c.platform) plat, v.views
    FROM dream_videos v JOIN dream_channels c ON c.id = v.channel_id
    WHERE ${where.join(' AND ')} ORDER BY COALESCE(v.ratio, 0) DESC, COALESCE(v.likes, 0) DESC, v.posted_at DESC`).all(...args)) as CandRow[];
  const inc = words(i.keywords);
  const exc = words(i.excludeKeywords);
  return rows.filter((r) => {
    // Lượt xem chỉ xét ở nền tảng công khai lượt xem; Instagram/LinkedIn/Douyin bỏ qua ngưỡng này.
    if (i.minViews > 0 && hasViews(r.plat) && (r.views ?? 0) < i.minViews) return false;
    if (!inc.length && !exc.length) return true;
    const hay = fold(`${r.title} ${r.description ?? ''}`);
    if (inc.length && !inc.some((w) => hay.includes(w))) return false;
    return !exc.some((w) => hay.includes(w));
  }).map((r) => r.id);
}

/** Xem trước một rule chưa lưu: bao nhiêu video khớp, mấy video đầu. */
export async function previewCloneRule(ctx: ServerContext, raw: unknown, limit = 12, now: () => number = Date.now): Promise<{ count: number; videos: DreamVideoFull[] }> {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const i = cloneRuleInputSchema.parse({ ...body, name: typeof body.name === 'string' && body.name.trim() ? body.name : 'xem trước' });
  const ids = await matchCloneRule(ctx, i, now());
  const svc = getDreamService(ctx);
  return { count: ids.length, videos: (await seqMap(ids.slice(0, limit), async (id) => await svc.getVideo(id))).filter((v): v is DreamVideoFull => !!v) };
}

/**
 * Chạy mọi rule đang bật: video khớp mà chưa có trong danh sách thì thêm vào "đề xuất".
 * Video đã giao bot clone từ trước (nút Clone ở thẻ video) vào thẳng mục "đã clone". Trả số video mới đề xuất.
 */
export async function runCloneRules(ctx: ServerContext, now: () => number = Date.now): Promise<number> {
  const t = now();
  const at = new Date(t).toISOString();
  const rules = (await ctx.db.prepare('SELECT * FROM dream_clone_rules WHERE active=1 ORDER BY id').all()) as RuleRow[];
  const known = ctx.db.prepare('SELECT 1 FROM dream_clone_picks WHERE video_id=?');
  const prior = ctx.db.prepare("SELECT id FROM agent_tasks WHERE kind='dream-clone' AND subject_id=? AND status<>'error' ORDER BY created_at DESC LIMIT 1");
  const insert = ctx.db.prepare('INSERT INTO dream_clone_picks (video_id, rule_id, status, created_at, decided_at, task_id) VALUES (?,?,?,?,?,?)');
  let added = 0;
  await ctx.db.transaction(async () => {
        for (const r of rules) {
          for (const id of await matchCloneRule(ctx, toInput(r), t)) {
            if (await known.get(id)) continue;
            const task = (await prior.get(id)) as { id: string } | undefined;
            if (task) await insert.run(id, r.id, 'cloned', at, at, task.id);
            else { await insert.run(id, r.id, 'suggested', at, null, null); added++; }
          }
        }
      })();
  return added;
}

interface PickRow { video_id: string; rule_id: number | null; rule_name: string | null; status: DreamClonePickStatus; created_at: string; decided_at: string | null; task_id: string | null }

export async function listClonePicks(ctx: ServerContext, q: { status: DreamClonePickStatus; channels?: string[]; ruleId?: number; limit: number }): Promise<{ picks: DreamClonePick[]; counts: Record<DreamClonePickStatus, number> }> {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.channels?.length) { where.push(`v.channel_id IN (${q.channels.map(() => '?').join(',')})`); args.push(...q.channels); }
  if (q.ruleId !== undefined) { where.push('p.rule_id = ?'); args.push(q.ruleId); }
  const from = 'FROM dream_clone_picks p JOIN dream_videos v ON v.id = p.video_id LEFT JOIN dream_clone_rules r ON r.id = p.rule_id';
  const cond = (extra: string) => `WHERE ${[extra, ...where].join(' AND ')}`;
  const counts: Record<DreamClonePickStatus, number> = { suggested: 0, cloned: 0, dismissed: 0 };
  for (const row of (await ctx.db.prepare(`SELECT p.status, COUNT(*) n ${from} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} GROUP BY p.status`).all(...args)) as { status: DreamClonePickStatus; n: number }[]) counts[row.status] = row.n;
  const order = q.status === 'suggested' ? 'COALESCE(v.ratio, 0) DESC, COALESCE(v.likes, 0) DESC' : 'COALESCE(p.decided_at, p.created_at) DESC';
  const rows = (await ctx.db.prepare(`SELECT p.*, r.name rule_name ${from} ${cond('p.status = ?')} ORDER BY ${order} LIMIT ?`).all(q.status, ...args, q.limit)) as PickRow[];
  const svc = getDreamService(ctx);
  const picks: DreamClonePick[] = [];
  for (const r of rows) {
    const video = await svc.getVideo(r.video_id);
    if (video) picks.push({ video, status: r.status, ruleId: r.rule_id, ruleName: r.rule_name, createdAt: r.created_at, decidedAt: r.decided_at, taskId: r.task_id });
  }
  return { picks, counts };
}

/** Giao bot clone một video (bot video hoặc bot viết bài tuỳ loại), ghi vào danh sách là "đã clone". */
export async function dispatchClone(ctx: ServerContext, video: DreamVideoFull, note: string, deps: AgentTaskDeps = {}): Promise<AgentTask> {
  const botId = getCloneBotId(ctx, video.kind);
  if (!botId) throw new DreamError(video.kind === 'post' ? 'Chưa chọn bot viết bài. Chọn bot ở hộp Clone bài viết.' : 'Chưa chọn bot làm video. Chọn bot ở hộp Clone video.');
  const task = await dispatchAgentTask(ctx, { kind: 'dream-clone', subjectId: video.id, botId, note, message: await buildCloneMessage(ctx, video, note) }, deps);
  if (task.status !== 'error') {
    const at = new Date().toISOString();
    await ctx.db.prepare(`INSERT INTO dream_clone_picks (video_id, rule_id, status, created_at, decided_at, task_id) VALUES (?, NULL, 'cloned', ?, ?, ?)
      ON CONFLICT(video_id) DO UPDATE SET status='cloned', decided_at=excluded.decided_at, task_id=excluded.task_id`).run(video.id, at, at, task.id);
  }
  return task;
}

/** Bỏ qua / khôi phục / tự thêm / giao bot clone nhiều video một lần. Video lỗi không chặn video khác. */
export async function actOnClonePicks(
  ctx: ServerContext,
  a: { ids: string[]; action: 'dismiss' | 'restore' | 'add' | 'clone'; note: string },
  deps: AgentTaskDeps = {},
): Promise<DreamClonePicksResult> {
  const ids = [...new Set(a.ids)];
  const at = new Date().toISOString();
  const out: DreamClonePicksResult = { changed: 0, failed: [] };
  const svc = getDreamService(ctx);
  if (a.action === 'dismiss' || a.action === 'restore') {
    const dismiss = ctx.db.prepare("UPDATE dream_clone_picks SET status='dismissed', decided_at=? WHERE video_id=?");
    const restore = ctx.db.prepare("UPDATE dream_clone_picks SET status='suggested', decided_at=NULL, task_id=NULL WHERE video_id=?");
    for (const id of ids) {
      const n = a.action === 'dismiss' ? (await dismiss.run(at, id)).changes : (await restore.run(id)).changes;
      if (n) out.changed++;
      else out.failed.push({ id, error: 'Video không có trong danh sách.' });
    }
    return out;
  }
  if (a.action === 'add') {
    const ins = ctx.db.prepare(`INSERT INTO dream_clone_picks (video_id, rule_id, status, created_at) VALUES (?, NULL, 'suggested', ?)
      ON CONFLICT(video_id) DO UPDATE SET status='suggested', decided_at=NULL WHERE status='dismissed'`);
    for (const id of ids) {
      if (!await svc.getVideo(id)) { out.failed.push({ id, error: 'Không thấy video này.' }); continue; }
      await ins.run(id, at);
      out.changed++;
    }
    return out;
  }
  for (const id of ids) {
    const video = await svc.getVideo(id);
    if (!video) { out.failed.push({ id, error: 'Không thấy video này.' }); continue; }
    try {
      const task = await dispatchClone(ctx, video, a.note, deps);
      if (task.status === 'error') out.failed.push({ id, error: task.error ?? 'Giao bot thất bại.' });
      else out.changed++;
    } catch (e) {
      if (e instanceof DreamError || e instanceof AgentTaskError) {
        // chỉ ném khi thiếu bot / bot tạm dừng / chưa có khoá: các video sau cũng hỏng y như vậy
        for (const rest of ids.slice(ids.indexOf(id))) out.failed.push({ id: rest, error: e.message });
        break;
      } else throw e;
    }
  }
  return out;
}

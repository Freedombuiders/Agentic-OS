// Chạy audit: tính số đồng bộ (trả 202 ngay), viết chữ bằng bot ở nền. Hằng tuần Thứ Hai 08:30 giờ Việt Nam.
import type { AuditRunInput, ContentAudit } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import type { RunBot } from '../../learn/lean.js';
import { contentBotAvailable } from '../analysis/run.js';
import { localParts } from '../channel/data.js';
import { fallbackExecution, runNarrative } from './narrative.js';
import { AuditError, computeAudit } from './service.js';
import { DEFAULT_SCOPE, emptyData, insertAudit, isScope, latestAudit, loadAudit, newAuditId, runningAudit, updateAudit } from './store.js';

export interface RunnerDeps { runBot?: RunBot; now?: () => Date }

/** Bắt đầu một audit. `audit` là bản đã tính số (status 'writing' hoặc 'error'); `finished` xong khi phần chữ đã lưu. */
export async function startAudit(ctx: ServerContext, input: AuditRunInput, deps: RunnerDeps = {}): Promise<{ audit: ContentAudit; finished: Promise<void> }> {
  const now = (deps.now ?? (() => new Date()))();
  if (await runningAudit(ctx, input.scope, now)) throw new AuditError('Đang có một audit chạy cho phạm vi này.', 409);
  if (!await isScope(ctx, input.scope)) throw new AuditError('Không tìm thấy kênh.', 404);
  const prev = await latestAudit(ctx, input.scope, true);
  const id = newAuditId();
  await insertAudit(ctx, { id, scope: input.scope, createdAt: now.toISOString(), status: 'computing', previousId: prev?.id ?? null, data: emptyData(input.limit) });

  let c: Awaited<ReturnType<typeof computeAudit>>;
  try {
    c = await computeAudit(ctx, input.scope, input.limit, now, prev ? { buckets: prev.buckets, to: prev.basis.to } : null);
    if (!c.basis.posts) throw new AuditError('Chưa có bài nào đủ số đo để chấm điểm.', 409);
  } catch (e) {
    const msg = e instanceof AuditError ? e.message : 'Không tính được audit, thử lại sau.';
    if (!(e instanceof AuditError)) ctx.log(`content-audit compute: ${(e as Error).message}`);
    await updateAudit(ctx, id, { status: 'error', error: msg });
    return { audit: (await loadAudit(ctx, id))!, finished: Promise.resolve() };
  }
  const base = { basis: c.basis, buckets: c.buckets, videos: c.videos, recipe: c.recipe, _ridge: c.ridge, insights: [] as ContentAudit['insights'], recipeWhy: null as string | null, botName: null as string | null };
  await updateAudit(ctx, id, { status: 'writing', data: { ...base, execution: fallbackExecution(c.drafts) } });
  const audit = (await loadAudit(ctx, id))!;

  const finished = (async () => {
    let data = { ...base, execution: fallbackExecution(c.drafts) };
    try {
      if (!deps.runBot && !contentBotAvailable(ctx)) throw new Error('chưa có bot dùng được');
      const n = await runNarrative(ctx, c, { runBot: deps.runBot });
      data = { ...base, insights: n.insights, recipeWhy: n.recipeWhy, execution: n.execution };
    } catch (e) {
      ctx.log(`content-audit narrative: ${(e as Error).message}`);
    }
    await updateAudit(ctx, id, { status: 'done', error: null, data });
  })().catch(async (e: Error) => { ctx.log(`content-audit: ${e.message}`); await updateAudit(ctx, id, { status: 'done', error: null }); });
  return { audit, finished };
}

/** Đến hạn: đã qua 08:30 sáng Thứ Hai (giờ VN) của tuần này mà chưa có audit nào sau mốc đó. */
export function auditDue(now: Date, lastCreatedAt: string | null): boolean {
  const l = localParts(now);
  const mondayMs = Date.parse(`${l.day}T08:30:00+07:00`) - l.weekday * 86_400_000;
  if (now.getTime() < mondayMs) return false;
  return !lastCreatedAt || Date.parse(lastCreatedAt) < mondayMs;
}

/** Chạy hằng tuần nếu đến hạn, có bot dùng được và đã có bài chấm được. Trả true khi đã bắt đầu. */
export async function weeklyAudit(ctx: ServerContext, deps: RunnerDeps = {}): Promise<boolean> {
  const now = (deps.now ?? (() => new Date()))();
  if (!deps.runBot && !contentBotAvailable(ctx)) return false;
  if (!auditDue(now, (await latestAudit(ctx, DEFAULT_SCOPE))?.createdAt ?? null) || await runningAudit(ctx, DEFAULT_SCOPE, now)) return false;
  const { audit, finished } = await startAudit(ctx, { scope: DEFAULT_SCOPE, limit: 50 }, deps);
  await finished;
  return audit.status !== 'error';
}

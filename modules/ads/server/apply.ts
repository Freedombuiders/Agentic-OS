/**
 * Applying one recommendation to Meta, on the owner's click.
 *
 * Reachable only from POST /api/m/ads/recommendations/:id/apply, which the core
 * owner gate (src/api/owner.ts, `/api/m/ads/*`) refuses to anyone but the owner:
 * no agent, bot or run token gets here. This file is never a ModuleAction or
 * an integration command (apply.test.ts checks that).
 *
 * Only two writes exist: pause a campaign / ad set (R1, R2) and raise an ad
 * set's daily budget (R4). Guards, in this order:
 *   1. `writeEnabled` is on (default off), otherwise 409 with what to do.
 *   2. The recommendation is still open and was confirmed by the rules in the
 *      last 48 hours (the same 48 h after which open ones expire).
 *   3. The numbers behind it are at most 2 hours old (else a new snapshot is
 *      requested and the click refused), and the object's live state is read
 *      back from Meta.
 *   4. Budget: at most +20% of the live budget, and no other increase for this
 *      ad set in the last 3 days (read from the apply log, and from 'up'
 *      recommendations the owner marked as done by hand).
 *   5. Meta is called, then read again to confirm the new value.
 *   6. ctx.audit.log with the value before and after; the recommendation is done.
 * Any Meta error leaves the recommendation open and writes a failed row to the
 * apply log and the audit log.
 */

import { ComposioConnectionExpiredError, type FbCallTarget } from '../../_lib/composio.js';
import { adsSettings, currentContext } from './context.js';
import { pauseEntity, readEntityState, setDailyBudget, type EntityState } from './graph-tools.js';
import { budgetFromMinorUnits, budgetToMinorUnits } from './metrics.js';
import { applyKindOf, THRESHOLDS, type ApplyKind } from './rules.js';
import {
  getFbAdAccount,
  getFbAdsRecommendation,
  insertFbAdsAction,
  listFbAdsActionsFor,
  listFbAdsRecommendations,
  updateFbAdsRecommendation,
  type FbAdsRecommendationRow,
} from './store.js';

export const APPLY_LIMITS = {
  /** Guard 2: an open recommendation the rules have not re-confirmed for this long cannot be applied. */
  maxRecAgeSec: THRESHOLDS.staleSec,
  /** Guard 3: the snapshot the recommendation rests on must be this fresh. */
  maxDataAgeSec: 2 * 3600,
  /** Guard 4: the largest budget step, relative to the live budget. */
  maxIncrease: THRESHOLDS.upStep,
  /** Guard 4: one increase per ad set in this window. */
  budgetCooldownSec: THRESHOLDS.upCooldownSec,
} as const;

export interface ApplyInput {
  /** Budget only: the new daily budget in the account currency; defaults to +20% of the live budget. */
  amount?: number;
}

export interface ApplyDeps {
  now?: () => number;
  /** Asks for a fresh snapshot when the numbers are too old (read-only; never awaited). */
  requestSnapshot?: (accountId: string) => void;
}

export interface ApplyResult {
  status: 200 | 400 | 404 | 409 | 422 | 502;
  body: Record<string, unknown> & { ok?: true; error?: string; code?: string };
}

const refuse = (status: ApplyResult['status'], code: string, error: string, extra: Record<string, unknown> = {}): ApplyResult =>
  ({ status, body: { error, code, ...extra } });

export const WRITE_DISABLED_MESSAGE =
  'App đang ở mức chỉ đọc nên không đổi gì trên Meta. Muốn bấm là áp dụng: vào Quảng cáo › Quản lý, chọn “Áp dụng khi tôi bấm”, '
  + 'rồi kết nối lại Meta Ads để cấp thêm quyền quản lý quảng cáo (ads_management). '
  + 'Hoặc mở Ads Manager tự làm, rồi bấm “Tôi đã tự xử lý”.';

/** One click at a time per recommendation and per Meta object. */
const inFlight = new Set<string>();

function safeJson<T>(raw: string, fallback: T): T {
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

function metaErrorMessage(err: unknown): string {
  const msg = String((err as Error)?.message ?? err);
  if (err instanceof ComposioConnectionExpiredError) return 'Kết nối Meta Ads đã hết hạn. Hãy kết nối lại rồi thử lại.';
  if (/ads_management|\(#200\)|\(#10\)|"code"\s*:\s*(200|10)\b|permission/i.test(msg)) {
    return 'Kết nối Meta chưa có quyền quản lý quảng cáo (ads_management). Kết nối lại Meta Ads và cấp quyền này, rồi thử lại.';
  }
  return 'Meta không nhận thay đổi. Đề xuất vẫn để đó, chưa có gì bị đổi. Xem nhật ký để biết thêm.';
}

export async function applyRecommendation(recId: number, input: ApplyInput = {}, deps: ApplyDeps = {}): Promise<ApplyResult> {
  const now = deps.now ?? (() => Math.floor(Date.now() / 1000));
  const rec = getFbAdsRecommendation(recId);
  if (!rec) return refuse(404, 'not_found', 'Không tìm thấy đề xuất.');

  // 1. Writes are off unless the owner turned them on.
  if (!adsSettings().writeEnabled) return refuse(409, 'write_disabled', WRITE_DISABLED_MESSAGE);

  // 2. Still pending, and confirmed by the rules in the last 48 hours.
  if (rec.state !== 'open') return refuse(409, 'not_pending', 'Đề xuất này đã được xử lý, bỏ qua hoặc hết hạn.');
  if (now() - rec.updated_at > APPLY_LIMITS.maxRecAgeSec) {
    return refuse(409, 'too_old', 'Đề xuất đã quá 48 giờ không được soát lại. Chờ lần soát sau.');
  }
  const kind = applyKindOf(rec);
  if (!kind) {
    return refuse(422, 'not_applicable', 'Đề xuất này không áp dụng bằng nút được (app chỉ tạm dừng chiến dịch, nhóm quảng cáo và tăng ngân sách nhóm). Hãy làm trong Ads Manager.');
  }
  const account = getFbAdAccount(rec.account_id);
  if (!account) return refuse(404, 'no_account', 'Không tìm thấy tài khoản quảng cáo của đề xuất.');
  if (account.status === 'EXPIRED') return refuse(409, 'connection_expired', 'Kết nối Meta Ads đã hết hạn. Hãy kết nối lại.');

  const lockKeys = [`rec:${rec.id}`, `obj:${rec.object_id}`];
  if (lockKeys.some((k) => inFlight.has(k))) return refuse(409, 'busy', 'Đang áp dụng một thay đổi cho đối tượng này, chờ một chút.');
  for (const k of lockKeys) inFlight.add(k);
  try {
    return await guardedApply(rec, kind, account.currency || 'VND', account.synced_at, { area: 'ads', connectionId: account.connection_id, entityId: account.entity_id }, input, now, deps);
  } finally {
    for (const k of lockKeys) inFlight.delete(k);
  }
}

async function guardedApply(
  rec: FbAdsRecommendationRow,
  kind: ApplyKind,
  currency: string,
  syncedAt: number | null,
  target: FbCallTarget,
  input: ApplyInput,
  now: () => number,
  deps: ApplyDeps,
): Promise<ApplyResult> {
  const audit = currentContext()?.audit;
  const subject = `${rec.level}:${rec.object_id}`;
  const fail = (err: unknown, before: unknown, attempted: unknown): ApplyResult => {
    const detail = String((err as Error)?.message ?? err).slice(0, 300);
    insertFbAdsAction({ accountId: rec.account_id, recId: rec.id, level: rec.level, objectId: rec.object_id, kind, before, after: attempted, ok: false, error: detail, atSec: now() });
    audit?.log('ads.apply.failed', subject, { account: rec.account_id, recommendation: rec.id, kind, before, attempted, error: detail }, 'owner');
    return refuse(502, 'meta_error', metaErrorMessage(err));
  };

  // 3. Fresh numbers, then the live state from Meta.
  if (syncedAt === null || now() - syncedAt > APPLY_LIMITS.maxDataAgeSec) {
    deps.requestSnapshot?.(rec.account_id);
    return refuse(409, 'stale_data', 'Số liệu làm căn cứ đã cũ hơn 2 giờ nên chưa áp dụng. App đang kéo số liệu mới; thử lại sau khi số liệu cập nhật.');
  }
  let live: EntityState;
  try {
    live = await readEntityState(rec.object_id, currency, target);
  } catch (err) {
    return fail(err, null, null);
  }

  if (kind === 'pause') {
    const before = { status: live.status, effectiveStatus: live.effectiveStatus };
    if (live.status === 'PAUSED') {
      insertFbAdsAction({ accountId: rec.account_id, recId: rec.id, level: rec.level, objectId: rec.object_id, kind, before, after: before, ok: true, error: 'already paused', atSec: now() });
      audit?.log('ads.apply', subject, { account: rec.account_id, recommendation: rec.id, kind, before, after: before, note: 'already paused on Meta' }, 'owner');
      updateFbAdsRecommendation(rec.id, { state: 'done', snoozedUntil: null });
      return { status: 200, body: { ok: true, kind, before, after: before, alreadyDone: true } };
    }
    // 5. Write, then read back.
    let after: EntityState;
    try {
      await pauseEntity(rec.object_id, target);
      after = await readEntityState(rec.object_id, currency, target);
    } catch (err) {
      return fail(err, before, { status: 'PAUSED' });
    }
    if (after.status !== 'PAUSED') return fail(new Error(`read back status ${after.status || '(empty)'}`), before, { status: 'PAUSED' });
    return succeed(rec, kind, before, { status: after.status, effectiveStatus: after.effectiveStatus }, now);
  }

  // Budget.
  if (live.dailyBudget === null) {
    return refuse(409, 'no_daily_budget', 'Nhóm quảng cáo này không dùng ngân sách ngày (có thể là ngân sách trọn đời hoặc ngân sách ở chiến dịch). Hãy đổi trong Ads Manager.');
  }
  const liveMinor = budgetToMinorUnits(live.dailyBudget, currency);
  const basis = safeJson<{ dailyBudget?: number | null }>(rec.metrics_json, {}).dailyBudget;
  if (typeof basis === 'number' && basis > 0 && Math.abs(budgetToMinorUnits(basis, currency) - liveMinor) > 1) {
    return refuse(409, 'budget_changed', 'Ngân sách trên Meta đã khác lúc máy đề xuất. Chờ lần soát sau để có đề xuất mới.', { liveBudget: live.dailyBudget });
  }

  // 4. At most +20%, at most once in 3 days.
  const capMinor = Math.floor(liveMinor * (1 + APPLY_LIMITS.maxIncrease));
  const wantedMinor = input.amount === undefined ? capMinor : budgetToMinorUnits(input.amount, currency);
  if (wantedMinor <= liveMinor) return refuse(400, 'invalid_amount', 'Ngân sách mới phải cao hơn ngân sách hiện tại.');
  if (wantedMinor > capMinor) {
    return refuse(409, 'over_limit', `Mỗi lần chỉ tăng tối đa ${Math.round(APPLY_LIMITS.maxIncrease * 100)}% so với ngân sách hiện tại.`, { liveBudget: live.dailyBudget, maxBudget: budgetFromMinorUnits(capMinor, currency) });
  }
  const since = now() - APPLY_LIMITS.budgetCooldownSec;
  const appliedRecently = listFbAdsActionsFor(rec.object_id, 'budget', since).length > 0;
  const doneByHand = listFbAdsRecommendations(rec.account_id, ['done'])
    .some((r) => r.id !== rec.id && r.action === 'up' && r.object_id === rec.object_id && r.updated_at >= since);
  if (appliedRecently || doneByHand) {
    return refuse(409, 'cooldown', 'Nhóm quảng cáo này đã được tăng ngân sách trong 3 ngày qua. Mỗi nhóm chỉ tăng một lần trong 3 ngày.');
  }

  // 5. Write, then read back.
  const amount = budgetFromMinorUnits(wantedMinor, currency) as number;
  const before = { dailyBudget: live.dailyBudget };
  let after: EntityState;
  try {
    await setDailyBudget(rec.object_id, amount, currency, target);
    after = await readEntityState(rec.object_id, currency, target);
  } catch (err) {
    return fail(err, before, { dailyBudget: amount });
  }
  if (after.dailyBudget === null || Math.abs(budgetToMinorUnits(after.dailyBudget, currency) - wantedMinor) > 1) {
    return fail(new Error(`read back daily budget ${after.dailyBudget ?? '(none)'}`), before, { dailyBudget: amount });
  }
  return succeed(rec, kind, before, { dailyBudget: after.dailyBudget }, now);
}

// 6. Audit with before and after; the recommendation is done.
function succeed(rec: FbAdsRecommendationRow, kind: ApplyKind, before: Record<string, unknown>, after: Record<string, unknown>, now: () => number): ApplyResult {
  insertFbAdsAction({ accountId: rec.account_id, recId: rec.id, level: rec.level, objectId: rec.object_id, kind, before, after, ok: true, atSec: now() });
  currentContext()?.audit?.log('ads.apply', `${rec.level}:${rec.object_id}`, { account: rec.account_id, recommendation: rec.id, kind, before, after }, 'owner');
  updateFbAdsRecommendation(rec.id, { state: 'done', snoozedUntil: null });
  return { status: 200, body: { ok: true, kind, before, after } };
}

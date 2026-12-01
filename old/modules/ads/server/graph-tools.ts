/**
 * Read-only Meta Ads calls over the Graph API, through Composio's proxy.
 *
 * The ads snapshot and account sync were written against `METAADS_*` tools, but
 * the `metaads` toolkit only ships METAADS_GET_INSIGHTS and METAADS_READ_ADSETS
 * (there is no tool to list ad accounts, campaigns or ads), and
 * METAADS_GET_INSIGHTS mangles an object `time_range` (Meta answers "time_range
 * must be non-empty"). So the same five read operations are served from the
 * Graph API with the connection's own token, keeping the old slug names as the
 * vocabulary so the callers and their argument shapes stay as they were.
 *
 * Only these five GET reads are reachable through metaRead; any other slug is
 * refused. The two writes at the end of this file (pause, daily budget) are
 * separate functions that only apply.ts imports, behind the owner's click and
 * the guards there; they are never ModuleActions or integration commands.
 */

import { graphProxy, type FbCallTarget } from '../../_lib/composio.js';
import { budgetFromMinorUnits, budgetToMinorUnits } from './metrics.js';

export const READ_SLUGS = [
  'METAADS_GET_AD_ACCOUNTS',
  'METAADS_LIST_CAMPAIGNS',
  'METAADS_READ_ADSETS',
  'METAADS_LIST_ADS',
  'METAADS_GET_INSIGHTS',
] as const;

type ReadSlug = (typeof READ_SLUGS)[number];

export interface GraphReadRequest {
  path: string;
  query: Record<string, string | number | boolean>;
}

const csv = (v: unknown): string | undefined => {
  if (Array.isArray(v)) return v.map(String).join(',');
  return typeof v === 'string' && v ? v : undefined;
};

function actPath(id: unknown): string {
  const s = String(id ?? '').trim();
  if (!/^(act_)?\d+$/.test(s)) throw new Error('graph read: bad ad account id');
  return s.startsWith('act_') ? s : `act_${s}`;
}

function put(q: GraphReadRequest['query'], key: string, value: string | number | undefined): void {
  if (value !== undefined && value !== '') q[key] = value;
}

/** Maps a (slug, tool-style args) pair to the Graph request that answers it. Pure; exported for tests. */
export function toGraphRequest(slug: string, args: Record<string, unknown>): GraphReadRequest {
  if (!(READ_SLUGS as readonly string[]).includes(slug)) throw new Error(`graph read: ${slug} is not a read-only ads operation`);
  const query: GraphReadRequest['query'] = {};
  put(query, 'fields', csv(args.fields));
  put(query, 'limit', typeof args.limit === 'number' ? args.limit : undefined);
  put(query, 'after', typeof args.after === 'string' ? args.after : undefined);

  switch (slug as ReadSlug) {
    case 'METAADS_GET_AD_ACCOUNTS':
      return { path: '/me/adaccounts', query };
    case 'METAADS_LIST_CAMPAIGNS':
      return { path: `/${actPath(args.ad_account_id)}/campaigns`, query };
    case 'METAADS_READ_ADSETS':
      return { path: `/${actPath(args.ad_account_id)}/adsets`, query };
    case 'METAADS_LIST_ADS':
      return { path: `/${actPath(args.ad_account_id)}/ads`, query };
    case 'METAADS_GET_INSIGHTS': {
      put(query, 'level', typeof args.level === 'string' ? args.level : undefined);
      const range = args.time_range as { since?: unknown; until?: unknown } | undefined;
      if (range && typeof range.since === 'string' && typeof range.until === 'string') {
        query.time_range = JSON.stringify({ since: range.since, until: range.until });
      }
      put(query, 'time_increment', typeof args.time_increment === 'number' || typeof args.time_increment === 'string' ? args.time_increment : undefined);
      put(query, 'breakdowns', csv(args.breakdowns));
      return { path: `/${actPath(args.object_id)}/insights`, query };
    }
  }
}

/**
 * Meta answers `spend`, `impressions` and `reach` as "0" for some accounts and
 * days when they are asked for together with action-type fields (`actions`,
 * `action_values`, `video_thruplay_watched_actions`, sometimes `clicks`) —
 * at any level, with or without breakdowns (seen 2026-10-21, not consistent
 * from one call to the next). Asked for apart, both halves are right. So an
 * insights read that mixes the two groups is split, every page of each half
 * is read, and the rows are merged on day + ids + breakdown values.
 */
const isActivityField = (f: string): boolean => f.includes('action') || f.includes('click');
const isKeyField = (f: string): boolean => f === 'date_start' || f === 'date_stop' || f.endsWith('_id');
const MONEY_FIELDS = new Set(['spend', 'impressions', 'reach', 'frequency', 'cpm', 'cpp']);
const MERGE_KEYS = ['date_start', 'date_stop', 'account_id', 'campaign_id', 'adset_id', 'ad_id', 'publisher_platform', 'platform_position', 'age', 'gender', 'country', 'region', 'device_platform', 'impression_device'];
const SPLIT_MAX_PAGES = 10;

/** The two field lists of a split read, or null when the read is safe as it is. Pure; exported for tests. */
export function splitInsightsFields(slug: string, args: Record<string, unknown>): { money: string; activity: string } | null {
  if (slug !== 'METAADS_GET_INSIGHTS') return null;
  const fields = (csv(args.fields) ?? '').split(',').map((f) => f.trim()).filter(Boolean);
  const activity = fields.filter(isActivityField);
  const money = fields.filter((f) => !isActivityField(f));
  if (!activity.length || !money.some((f) => MONEY_FIELDS.has(f))) return null;
  const keys = fields.filter(isKeyField);
  if (!keys.includes('date_start')) keys.unshift('date_start');
  return { money: [...new Set([...keys, ...money])].join(','), activity: [...new Set([...keys, ...activity])].join(',') };
}

interface GraphBody { data?: Record<string, unknown>[]; paging?: { next?: unknown; cursors?: { after?: unknown } } }

async function readAllPages(path: string, query: GraphReadRequest['query'], target: FbCallTarget): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  let after: string | undefined;
  for (let page = 0; page < SPLIT_MAX_PAGES; page++) {
    const res = await graphProxy<GraphBody>({ method: 'GET', path, query: { ...query, ...(after ? { after } : {}) } }, target);
    out.push(...(res.data?.data ?? []));
    const next = res.data?.paging?.cursors?.after;
    if (!res.data?.paging?.next || typeof next !== 'string') break;
    after = next;
  }
  return out;
}

/**
 * Runs one of the read operations and returns the Graph body (`{ data: [...], paging }`).
 * A split insights read comes back whole, without `paging`. Throws the typed Composio errors.
 */
export async function metaRead<T = unknown>(slug: string, args: Record<string, unknown>, target: FbCallTarget): Promise<T> {
  const split = splitInsightsFields(slug, args);
  if (!split) {
    const req = toGraphRequest(slug, args);
    const res = await graphProxy<T>({ method: 'GET', path: req.path, query: req.query }, target);
    return res.data;
  }
  const { after: _ignored, ...rest } = args;
  const money = toGraphRequest(slug, { ...rest, fields: split.money });
  const activity = toGraphRequest(slug, { ...rest, fields: split.activity });
  const [a, b] = await Promise.all([
    readAllPages(money.path, money.query, target),
    readAllPages(activity.path, activity.query, target),
  ]);
  const keys = [...new Set([...MERGE_KEYS, ...(csv(args.breakdowns) ?? '').split(',').map((k) => k.trim()).filter(Boolean)])];
  const key = (r: Record<string, unknown>) => keys.map((k) => String(r[k] ?? '')).join('|');
  const extra = new Map(b.map((r) => [key(r), r]));
  const data = a.map((r) => {
    const k = key(r);
    const more = extra.get(k);
    extra.delete(k);
    return more ? { ...more, ...r } : r;
  });
  data.push(...extra.values());
  return { data } as T;
}

// ── Owner-approved writes ─────────────────────────────────────────────
// Reached only from apply.ts (POST /recommendations/:id/apply, owner principal,
// writeEnabled on). No campaign creation, targeting or creative edits: just
// pausing a campaign / ad set and changing an ad set's daily budget.

/** Meta object ids are numeric; anything else never reaches the Graph API. */
const ENTITY_ID = /^\d{1,30}$/;

function entityPath(id: string): string {
  if (!ENTITY_ID.test(id)) throw new Error('graph write: bad object id');
  return `/${id}`;
}

export interface EntityState {
  id: string;
  name: string;
  /** The status the owner sets (ACTIVE / PAUSED / ...). */
  status: string;
  effectiveStatus: string;
  /** Daily budget in the account currency (null when the object has none, e.g. a lifetime budget). */
  dailyBudget: number | null;
}

/** Reads the live state of a campaign or ad set (one GET). */
export async function readEntityState(id: string, currency: string, target: FbCallTarget): Promise<EntityState> {
  const res = await graphProxy<Record<string, unknown>>({
    method: 'GET', path: entityPath(id), query: { fields: 'id,name,status,effective_status,daily_budget' },
  }, target);
  const d = res.data ?? {};
  const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
  return {
    id: str(d.id) || id,
    name: str(d.name),
    status: str(d.status).toUpperCase(),
    effectiveStatus: str(d.effective_status).toUpperCase(),
    dailyBudget: budgetFromMinorUnits(d.daily_budget as string | number | undefined, currency),
  };
}

function assertSuccess(data: unknown, what: string): void {
  if ((data as { success?: unknown } | null)?.success !== true) throw new Error(`graph write: Meta did not confirm ${what}`);
}

/** Sets a campaign or an ad set to PAUSED. */
export async function pauseEntity(id: string, target: FbCallTarget): Promise<void> {
  const res = await graphProxy({ method: 'POST', path: entityPath(id), query: { status: 'PAUSED' } }, target);
  assertSuccess(res.data, 'the pause');
}

/** Sets an ad set's daily budget; `amount` is in the account currency and is sent in its minor units. */
export async function setDailyBudget(adsetId: string, amount: number, currency: string, target: FbCallTarget): Promise<void> {
  const minor = budgetToMinorUnits(amount, currency);
  const res = await graphProxy({ method: 'POST', path: entityPath(adsetId), query: { daily_budget: minor } }, target);
  assertSuccess(res.data, 'the budget change');
}

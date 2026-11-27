// crm's services for one module context: exporter (+ giai_doan sync), orders, ranking, portrait.
// The routes in index.ts call these; nothing here is reachable by an agent (crm declares no actions).
import type { ModuleContext } from '../../../src/modules/sdk.js';
import type { CareCustomersApi, CareCustomerView } from '../../care/server/customers-service.js';
import { createExporter, type CrmExporter } from './exporter.js';
import { createOrders, type CrmOrders } from './orders.js';
import { buildBotPrompt, createPortraitStore, groupsOf, parseBotTraits, portraitBlock, PORTRAIT_PATH, recount, summarize, writePortraitNote } from './portrait.js';
import { createRanking, readNoteFacts, type CrmRanking } from './ranking.js';
import { weightsProblem, type Rank, type Weights } from './score.js';
import { createFieldSync, type FieldSync } from './sync.js';
import { hypothesisLine, MIN_SOLID } from './traits.js';

export interface CrmServices {
  exporter: CrmExporter;
  orders: CrmOrders;
  ranking: CrmRanking;
  sync: FieldSync;
  portrait: ReturnType<typeof createPortraitStore>;
  care(): CareCustomersApi | undefined;
  folderId(): string | undefined;
  /** every care customer (all pages) */
  allCustomers(): CareCustomerView[];
  /** after an order / rating / weights change: recompute ranks, write the notes that changed, tell the screens */
  afterDataChange(): Promise<void>;
  top(): TopDto;
  /** owner pressed "Cập nhật chân dung": write the portrait note; with agentId, ask that bot first */
  refreshPortrait(opts: { agentId?: string | null }): Promise<{ path: string | null; botError: string | null; botTraits: number }>;
  setWeights(w: unknown): Weights;
}

export interface TopRow {
  id: string;
  ten: string;
  the: string[];
  rank: Rank | null;
  total: number | null;
  revenue: number;
  onTime: number;
  referral: number;
  ease: number | null;
  revenueTotal: number;
  orderCount: number;
  lateCount: number;
  missing: string[];
}

export interface TopTrait {
  text: string;
  a: number;
  b: number;
  source: 'du-lieu' | 'bot';
}

export interface TopDto {
  weights: Weights;
  /** orders recorded in total; 0 = the screen shows how to record the first one, and no number */
  orderCount: number;
  folderConfigured: boolean;
  /** false without a notes folder: referrals cannot be counted (shown as unknown, not 0) */
  referralsKnown: boolean;
  rows: TopRow[];
  sizeA: number;
  sizeRest: number;
  /** customers with orders but no total yet (missing a criterion) */
  unranked: number;
  traits: TopTrait[];
  /** why there is no data trait */
  traitsReason: string | null;
  hypothesis: string | null;
  portraitPath: string | null;
  portraitAtMs: number | null;
  lookalikes: Array<{ id: string; ten: string; matched: number; of: number }>;
}

const services = new WeakMap<ModuleContext, CrmServices>();

/** the stored weights, or undefined (= defaults) */
function readWeights(ctx: ModuleContext): Weights | undefined {
  const r = ctx.db.prepare('SELECT revenue, on_time, referral, ease FROM crm_weights WHERE id = 1').get() as
    | { revenue: number; on_time: number; referral: number; ease: number }
    | undefined;
  return r ? { revenue: r.revenue, onTime: r.on_time, referral: r.referral, ease: r.ease } : undefined;
}

export function crmServices(ctx: ModuleContext): CrmServices {
  const have = services.get(ctx);
  if (have) return have;
  const care = () => ctx.modules.get<{ customers?: CareCustomersApi }>('care')?.customers;
  const folderId = () => {
    const v = ctx.settings.get<unknown>('folderId');
    return typeof v === 'string' && v.trim() ? v.trim() : undefined;
  };
  const sync = createFieldSync(ctx.db);
  const orders = createOrders(ctx.db);
  const ranking = createRanking({
    db: ctx.db,
    orders,
    notes: ctx.brain.notes,
    folderId,
    weights: () => readWeights(ctx),
    exists: (id) => {
      const c = care();
      return c ? !!c.get(id) : true;
    },
  });
  const portrait = createPortraitStore(ctx.db);
  const exporter = createExporter({
    db: ctx.db,
    notes: ctx.brain.notes,
    care,
    folderId,
    attention: ctx.attention,
    log: ctx.log,
    sync,
    extras: (id) => ({ orders: orders.forCustomer(id), rank: ranking.rankOf(id) }),
  });

  function allCustomers(): CareCustomerView[] {
    const c = care();
    if (!c) return [];
    const out: CareCustomerView[] = [];
    let after: string | null = null;
    for (let i = 0; i < 1000; i++) {
      const page = c.list({ after, limit: 500 });
      out.push(...page.items);
      after = page.next;
      if (!after) break;
    }
    return out;
  }

  function groupsNow() {
    const facts = readNoteFacts(ctx.brain.notes, folderId());
    const { rows, weights } = ranking.compute(facts);
    const views = new Map(allCustomers().map((v) => [v.id, v]));
    return { rows, weights, facts, views, groups: groupsOf(rows, views, facts) };
  }

  const svc: CrmServices = {
    exporter,
    orders,
    ranking,
    sync,
    portrait,
    care,
    folderId,
    allCustomers,

    async afterDataChange() {
      ranking.recompute();
      ctx.events.emit('customers.changed', {});
      await exporter.run().catch((err) => ctx.log.warn({ err: err instanceof Error ? err.message : String(err) }, 'crm: ghi lại ghi chú sau khi đổi đơn lỗi'));
    },

    setWeights(w) {
      const problem = weightsProblem(w);
      if (problem) throw Object.assign(new Error(problem), { code: 'bad_request' });
      const o = w as Weights;
      const clean: Weights = { revenue: o.revenue, onTime: o.onTime, referral: o.referral, ease: o.ease };
      // crm_weights also refuses a set that does not add up to 100 (CHECK), whoever writes it
      ctx.db
        .prepare(
          `INSERT INTO crm_weights (id, revenue, on_time, referral, ease, updated_at) VALUES (1, @revenue, @onTime, @referral, @ease, @at)
           ON CONFLICT(id) DO UPDATE SET revenue = excluded.revenue, on_time = excluded.on_time, referral = excluded.referral, ease = excluded.ease, updated_at = excluded.updated_at`,
        )
        .run({ ...clean, at: Date.now() });
      return clean;
    },

    top() {
      const { rows, weights, facts, views, groups } = groupsNow();
      const { summary, matches } = summarize(groups);
      const saved = portrait.get();
      const bot = saved ? recount(saved.bot, groups) : [];
      const name = (id: string) => views.get(id)?.displayName ?? id;
      const orderCount = orders.count();
      const live = rows.filter((r) => views.has(r.id));
      const fid = folderId();
      const noteExists = fid ? !!ctx.brain.notes.read({ folderId: fid, relPath: PORTRAIT_PATH }) : false;
      return {
        weights,
        orderCount,
        folderConfigured: !!fid,
        referralsKnown: facts.known,
        rows: live.map((r) => ({
          id: r.id,
          ten: name(r.id),
          the: views.get(r.id)?.tags ?? [],
          rank: r.rank,
          total: r.total,
          revenue: r.revenue,
          onTime: r.onTime,
          referral: r.referral,
          ease: r.ease,
          revenueTotal: r.revenueTotal,
          orderCount: r.orderCount,
          lateCount: r.lateCount,
          missing: r.missing,
        })),
        sizeA: summary.sizeA,
        sizeRest: summary.sizeRest,
        unranked: live.filter((r) => r.total === null).length,
        traits: [
          ...summary.traits.map((t) => ({ text: t.text, a: t.inA.length, b: t.inRest.length, source: 'du-lieu' as const })),
          ...bot.map((t) => ({ text: t.text, a: t.a, b: t.b, source: 'bot' as const })),
        ],
        traitsReason: summary.reason,
        hypothesis: summary.sizeA > 0 && summary.sizeA < MIN_SOLID ? hypothesisLine(summary.sizeA) : null,
        portraitPath: noteExists ? PORTRAIT_PATH : null,
        portraitAtMs: saved?.computedAt ?? null,
        lookalikes: matches.slice(0, 10).map((m) => ({ id: m.id, ten: name(m.id), matched: m.matched, of: m.of })),
      };
    },

    async refreshPortrait(opts) {
      const { groups, views } = groupsNow();
      const at = Date.now();
      let botError: string | null = null;
      let botTraits = portrait.get()?.bot ?? [];
      let agentId: string | null = portrait.get()?.agentId ?? null;
      if (opts.agentId) {
        if (groups.a.length === 0) botError = 'Chưa có khách hạng A để so.';
        else if (!ctx.agents.get(opts.agentId)) botError = 'Không tìm thấy bot này.';
        else {
          const { prompt, moduleContext } = buildBotPrompt(groups, views);
          const res = await ctx.agents.runLean({ agentId: opts.agentId, title: 'Tìm điểm chung của nhóm khách tốt nhất', prompt, moduleContext, timeoutMs: 120_000 });
          if (!res.ok) botError = res.error ?? 'Bot không trả lời.';
          else {
            botTraits = parseBotTraits(res.output, new Set(groups.a.map((c) => c.id)), new Set(groups.rest.map((c) => c.id)));
            agentId = opts.agentId;
            if (!botTraits.length) botError = 'Bot không nêu được điểm chung nào kiểm lại được.';
          }
        }
      }
      portrait.save(at, agentId, botTraits);
      const fid = folderId();
      if (!fid) return { path: null, botError, botTraits: botTraits.length };
      const { summary, matches } = summarize(groups);
      const block = portraitBlock({ summary, bot: recount(botTraits, groups), matches, nameOf: (id) => views.get(id)?.displayName ?? id, atMs: at });
      const path = writePortraitNote(ctx.brain.notes, fid, block, { atMs: at, sizeA: summary.sizeA, sizeRest: summary.sizeRest });
      return { path, botError, botTraits: botTraits.length };
    },
  };
  services.set(ctx, svc);
  return svc;
}

export function dropServices(ctx: ModuleContext): CrmServices | undefined {
  const s = services.get(ctx);
  services.delete(ctx);
  return s;
}

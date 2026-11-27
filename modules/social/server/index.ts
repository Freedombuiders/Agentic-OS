/**
 * Module social (T12): the shop's own YouTube and Instagram channels. Account linking, account numbers, the
 * account's own videos and posts (not only what KOL Studio published) and per-milestone snapshots, every 30
 * minutes through ctx.schedule, charged to marketing's hourly Composio budget. Works without KOL Studio.
 *
 * Provides `socialFeed` (modules/_lib/social-feed.ts): a durable feed + read of one post with its snapshots, read by
 * learn with its own cursor. The Facebook numbers stay in marketing; the screens combine both.
 *
 * The owner may read a platform through Treg instead (settings source_youtube / source_instagram): public numbers of
 * the linked channel, paid per call within the owner's Treg caps and this module's monthly Treg budget, at most once an
 * hour per channel. Linking stays Composio's. When the module is not allowed in Kết nối › Treg, the channel page says
 * so with the link; the sync never falls back to Composio for a platform set to Treg.
 */
import { configureComposio } from '../../_lib/composio.js';
import type { SocialPlatform } from '../../_lib/social-stats/index.js';
import { defineModule, type ModuleContext } from '../../../src/modules/sdk.js';
import { createSocialFeed } from './feed.js';
import { registerRoutes } from './routes.js';
import { createSocial, type MetricKit, type Social } from './service.js';
import type { SocialSourceId } from './source.js';
import { createTregSocialSource } from './treg-source.js';

const TICK_MS = 30 * 60_000;

let social: Social | null = null;

const tregBudget = (ctx: ModuleContext) => {
  const v = Number(ctx.settings.get<number>('treg_budget_usd', 0));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 10_000) : 0;
};

function build(ctx: ModuleContext): Social {
  const now = () => Math.floor(Date.now() / 1000);
  return createSocial({
    db: ctx.db,
    log: ctx.log,
    kit: () => ctx.modules.get<{ metricKit?: MetricKit }>('marketing')?.metricKit,
    maxPosts: () => Number(ctx.settings.get<number>('max_posts', 30)),
    attention: ctx.attention,
    sourceChoice: (platform: SocialPlatform): SocialSourceId => (ctx.settings.get<string>(`source_${platform}`, 'composio') === 'treg' ? 'treg' : 'composio'),
    tregSource: createTregSocialSource({ db: ctx.db, treg: () => ctx.integrations.treg(), budgetUsd: () => tregBudget(ctx), now }),
    tregState: () => {
      const a = ctx.integrations.treg().available();
      return { ok: a.ok, reason: a.ok ? null : a.reason, budgetUsd: tregBudget(ctx) };
    },
    tregEveryMin: () => Number(ctx.settings.get<number>('treg_every_min', 60)),
  });
}

export default defineModule({
  routes(app, ctx) {
    social ??= build(ctx);
    registerRoutes(app, () => social);
  },

  start(ctx) {
    configureComposio({ getApiKey: () => ctx.connections.secret('COMPOSIO_API_KEY'), log: ctx.log });
    social = build(ctx);
    const s = social;
    const tick = () => {
      if (ctx.settings.get<boolean>('enabled', true) === false) return undefined;
      return s.sync().then((r) => {
        if (r.snapshots || r.expired.length || r.failed.length) ctx.log.info({ ...r }, 'social: đã lấy số liệu kênh');
      });
    };
    ctx.schedule.every('stats', TICK_MS, tick);
    // first pass shortly after start (not awaited: Composio calls may take a while)
    const first = setTimeout(() => void tick()?.catch((err) => ctx.log.error({ err }, 'social: lượt đầu lỗi')), 60_000);
    first.unref?.();
    stopFirst = () => clearTimeout(first);
  },

  stop() {
    stopFirst?.();
    stopFirst = null;
    social = null;
  },

  provides: () => ({
    /** durable feed of the account's own posts and their milestone snapshots (contract: modules/_lib/social-feed.ts) */
    socialFeed: createSocialFeed(() => social),
    /** state of a platform's channel (Đã kết nối, Hết hạn…), for other screens */
    channelStatus: (platform: 'youtube' | 'instagram') => social?.channelStatus(platform),
  }),
});

let stopFirst: (() => void) | null = null;

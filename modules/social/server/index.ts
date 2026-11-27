/**
 * Module social (T12): the shop's own YouTube and Instagram channels. Account linking, account numbers, the
 * account's own videos and posts (not only what KOL Studio published) and per-milestone snapshots, every 30
 * minutes through ctx.schedule, charged to marketing's hourly Composio budget. Works without KOL Studio.
 *
 * Provides `socialFeed` (modules/_lib/social-feed.ts): a durable feed + read of one post with its snapshots, read by
 * learn with its own cursor. The Facebook numbers stay in marketing; the screens combine both.
 */
import { configureComposio } from '../../_lib/composio.js';
import { defineModule, type ModuleContext } from '../../../src/modules/sdk.js';
import { createSocialFeed } from './feed.js';
import { registerRoutes } from './routes.js';
import { createSocial, type MetricKit, type Social } from './service.js';

const TICK_MS = 30 * 60_000;

let social: Social | null = null;

function build(ctx: ModuleContext): Social {
  return createSocial({
    db: ctx.db,
    log: ctx.log,
    kit: () => ctx.modules.get<{ metricKit?: MetricKit }>('marketing')?.metricKit,
    maxPosts: () => Number(ctx.settings.get<number>('max_posts', 30)),
    attention: ctx.attention,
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

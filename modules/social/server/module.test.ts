// social through the real module manager next to marketing, without KOL Studio: migration, routes, the 10-minute
// refresh limit, ER from marketing's metric kit and the socialFeed provide.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../_lib/composio.js', async (orig) => ({ ...(await orig<typeof import('../../_lib/composio.js')>()), hasComposioKey: () => true }));

import type { SocialFeed } from '../../_lib/social-feed.js';
import { createModuleManager } from '../../../src/modules/manager.js';
import { createTestHarness, type TestHarness } from '../../../src/modules/test-deps.js';
import { _setSocialExecutor, _setSocialLister } from './source.js';
import { conn } from './test-kit.js';
import type { ChannelPageDto, OverviewDto } from './types.js';

const MODULES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const iso = (sec: number) => new Date(sec * 1000).toISOString();

let h: TestHarness | undefined;
afterEach(() => {
  h?.cleanup();
  _setSocialExecutor(null);
  _setSocialLister(null);
});

describe('social with the module manager', () => {
  it('runs without KOL Studio: link Instagram, refresh, read the screens and the feed', async () => {
    h = createTestHarness({ modulesDir: MODULES_DIR });
    h.fakes.connections.set('composio', { id: 'composio', type: 'composio' } as never);
    const mgr = createModuleManager(h.deps, { fromDist: false });
    (h.deps as { modules: unknown }).modules = mgr;
    await mgr.add('marketing', { installAgents: false });
    await mgr.add('social', { installAgents: false });
    for (const t of mgr.get('social')!.manifest.tables) expect(h.deps.db.prepare('SELECT 1 FROM sqlite_master WHERE name = ?').get(t), t).toBeTruthy();

    const now = Math.floor(Date.now() / 1000);
    _setSocialLister(async (toolkit) => [conn('ca_ig', 'instagram')].filter((c) => c.toolkit === toolkit));
    _setSocialExecutor(async (slug, args) => {
      switch (slug) {
        case 'INSTAGRAM_GET_USER_INFO': return { user_id: '1784', username: 'trasen', account_type: 'BUSINESS', followers_count: 2050, media_count: 61 };
        case 'INSTAGRAM_GET_IG_USER_MEDIA': return { data: [{ id: 'm1', caption: 'Reel', media_product_type: 'REELS', timestamp: iso(now - 5000), like_count: 50, comments_count: 10 }] };
        case 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS': return { data: [{ name: 'reach', values: [{ value: 600 }] }] };
        default: throw new Error(`unexpected ${slug} ${JSON.stringify(args)}`);
      }
    });

    const app = new Hono();
    mgr.mount(app);
    const call = (method: string, p: string, body?: unknown) =>
      app.request(`/api/m/social${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });

    expect((await call('POST', '/accounts', { platform: 'instagram', connectionId: 'ca_ig' })).status).toBe(201);
    const first = await call('POST', '/refresh');
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ accounts: 1, posts: 1, snapshots: 1 });
    expect((await call('POST', '/refresh')).status).toBe(429);

    const page = (await (await call('GET', '/channel/instagram?days=7&milestone=1h')).json()) as ChannelPageDto;
    expect(page.state).toBe('connected');
    expect(page.rows[0]).toMatchObject({ reach: 600, likes: 50, comments: 10 });
    expect(page.rows[0]!.er).toBeCloseTo(10);
    const o = (await (await call('GET', '/overview?days=28')).json()) as OverviewDto;
    expect(o.channels.map((c) => c.state)).toEqual(['not-linked', 'connected']);
    expect((await call('GET', '/channel/tiktok')).status).toBe(404);

    const feed = mgr.provides<{ socialFeed: SocialFeed }>('social')!.socialFeed;
    const events = feed.since(0).events;
    expect(events.map((e) => e.kind)).toEqual(['published', 'snapshot']);
    expect(feed.get(events[0]!.postId)!.snapshots[0]).toMatchObject({ milestone: '1h', reach: 600 });
    expect(mgr.provides('kol')).toBeUndefined();
    await mgr.remove('social');
    await mgr.remove('marketing');
    await mgr.stop();
  });
});

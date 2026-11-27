// The whole chain through the real module manager: social reads a YouTube channel (Composio faked), learn turns its
// videos into bai-dang notes with so_do, and the Facebook statistics of learn do not count them.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../_lib/composio.js', async (orig) => ({ ...(await orig<typeof import('../../_lib/composio.js')>()), hasComposioKey: () => true }));

import { createModuleManager } from '../../../src/modules/manager.js';
import { createTestHarness, type TestHarness } from '../../../src/modules/test-deps.js';
import { _setSocialExecutor, _setSocialLister } from '../../social/server/source.js';
import { conn } from '../../social/server/test-kit.js';

const MODULES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const iso = (sec: number) => new Date(sec * 1000).toISOString();

let h: TestHarness | undefined;
afterEach(() => {
  h?.cleanup();
  _setSocialExecutor(null);
  _setSocialLister(null);
});

describe('learn + social', () => {
  it('a YouTube video of the shop becomes a note with its milestone numbers', async () => {
    h = createTestHarness({ modulesDir: MODULES_DIR });
    const brainDir = path.join(h.root, 'brain');
    fs.mkdirSync(brainDir);
    (h.deps.brain as { folders: () => unknown[] }).folders = () => [{ id: 'b1', name: 'Trà sen', path: brainDir }];
    h.fakes.connections.set('composio', { id: 'composio', type: 'composio' } as never);
    const mgr = createModuleManager(h.deps, { fromDist: false });
    (h.deps as { modules: unknown }).modules = mgr;
    const app = new Hono();
    mgr.mount(app);

    const now = Math.floor(Date.now() / 1000);
    const video = { id: { videoId: 'aaaaaaaaaa1' }, snippet: { title: 'Cách ướp trà sen', publishedAt: iso(now - 5000) } };
    _setSocialLister(async (t) => [conn('ca_yt', 'youtube')].filter((c) => c.toolkit === t));
    _setSocialExecutor(async (slug) => {
      if (slug === 'YOUTUBE_GET_CHANNEL_STATISTICS') return { items: [{ id: 'UC1', snippet: { title: 'Trà Sen Việt', customUrl: 'trasen' }, statistics: { subscriberCount: '1120', viewCount: '86300', videoCount: '24' } }] };
      if (slug === 'YOUTUBE_LIST_CHANNEL_VIDEOS') return { items: [video] };
      if (slug === 'YOUTUBE_GET_VIDEO_DETAILS_BATCH') return { items: [{ id: 'aaaaaaaaaa1', snippet: video.snippet, statistics: { viewCount: '900', likeCount: '40', commentCount: '5' } }] };
      throw new Error(`unexpected ${slug}`);
    });

    await mgr.add('marketing', { installAgents: false });
    await mgr.add('social', { installAgents: false });
    await mgr.add('learn', { installAgents: false });
    mgr.updateSettings('learn', { folder: 'b1' });

    expect((await app.request('/api/m/social/accounts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ platform: 'youtube', connectionId: 'ca_yt' }) })).status).toBe(201);
    expect(await (await app.request('/api/m/social/refresh', { method: 'POST' })).json()).toMatchObject({ posts: 1, snapshots: 1 });

    const learn = mgr.provides<{ socialNotes: { syncNow(): Promise<unknown> } }>('learn')!.socialNotes;
    expect(await learn.syncNow()).toMatchObject({ state: 'ok', created: 1 });
    const files = fs.readdirSync(path.join(brainDir, 'noi-dung', 'bai'));
    expect(files).toHaveLength(1);
    const text = fs.readFileSync(path.join(brainDir, 'noi-dung', 'bai', files[0]!), 'utf8');
    expect(text).toContain('nen_tang: youtube');
    expect(text).toMatch(/so_do:\n {2}- moc: 1h\n.*\n {4}luot_xem: 900\n {4}thich: 40\n {4}binh_luan: 5\n/);
    expect(text).not.toMatch(/\n {4}er:/);

    // Facebook statistics stay Facebook-only
    const lab = (await (await app.request('/api/m/learn/content-lab?days=90&moc=1h')).json()) as { stats: { totals: { posts: number } } };
    expect(lab.stats.totals.posts).toBe(0);

    await mgr.remove('learn');
    await mgr.remove('social');
    await mgr.remove('marketing');
    await mgr.stop();
  });
});

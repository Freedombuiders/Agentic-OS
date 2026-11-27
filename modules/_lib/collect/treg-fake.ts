// Test helper: the real Treg service (core caps, Treg's own spend log) on an in-memory DB, over a fake treg.to.
// No test reaches the real service. Not imported by production code.
import { vi } from 'vitest';
import { makeHarness } from '../../../src/integrations/test-harness.js';
import { createFakeTreg, GOOD_TOKEN, type FakeTreg } from '../../../src/integrations/treg/test-fake.js';
import type { TregModuleClient } from '../../../src/modules/sdk.js';
import { TREG_CHANNEL_ENDPOINTS } from './treg-source.js';

export interface TregKit {
  h: ReturnType<typeof makeHarness>;
  fake: FakeTreg;
  /** ctx.integrations.treg() as the module would get it */
  client(moduleId: string): TregModuleClient;
  /** save the owner's Treg settings (Kết nối › Treg) */
  connect(values?: Record<string, string>): Promise<void>;
  cleanup(): void;
}

/** Catalog prices of the pinned endpoints, as treg.to showed them on 27/11/2026. */
export const PINNED_PRICES: Record<string, { usd: number; type: string }> = {
  [TREG_CHANNEL_ENDPOINTS.tiktok]: { usd: 0.0005, type: 'per_success' },
  [TREG_CHANNEL_ENDPOINTS.instagram]: { usd: 0.002, type: 'per_call' },
  [TREG_CHANNEL_ENDPOINTS.youtube]: { usd: 0.0009, type: 'per_success' },
  'crawl4ai.youtube.channel.profile': { usd: 0.0009, type: 'per_success' },
  'crawl4ai.instagram.user.profile': { usd: 0.00084, type: 'per_success' },
  'crawl4ai.instagram.user.posts': { usd: 0.0009, type: 'per_success' },
};

export function makeTregKit(): TregKit {
  const fake = createFakeTreg();
  const h = makeHarness({}, { tregFetch: fake.fetch });
  vi.stubGlobal('fetch', fake.fetch); // the connection test on save uses global fetch
  for (const [id, p] of Object.entries(PINNED_PRICES)) fake.prices[id] = { ...p, method: 'POST' };
  return {
    h,
    fake,
    client: (moduleId) => h.service.treg.forModule(moduleId),
    async connect(values = {}) {
      const res = await h.service.credentials.put('treg', { token: GOOD_TOKEN, modules: 'dream, social', cap_day_usd: '1', cap_month_usd: '5', cap_call_usd: '0.1', ...values });
      if (!res.ok) throw new Error(`treg connect failed: ${JSON.stringify(res)}`);
      fake.requests.length = 0;
    },
    cleanup: () => h.cleanup(),
  };
}

// Answers of the pinned channel endpoints: the catalog's captured example responses (27/11/2026), trimmed.

export const TIKTOK_ANSWER = {
  meta: { blocked: [], from_cache: true, partial: false, warnings: [] },
  recipe: 'tiktok-user-videos',
  version: 2,
  rows: [
    {
      author: { followers: 2000000, name: 'NASA', username: 'nasa' }, cover: 'https://p16-common-sign.tiktokcdn.com/x', created_at: '2026-11-24T17:21:28Z',
      description: 'NASA’s mission reached across the globe', duration_s: 122.0, hashtags: [], post_id: '7695090484124929293',
      stats: { comments: 106, likes: 3466, plays: 33900, saves: 240, shares: 58 }, url: 'https://www.tiktok.com/@nasa/video/7695090484124929293',
    },
    { post_id: '7695000000000000001', url: 'https://www.tiktok.com/@nasa/video/7695000000000000001', created_at: '2026-11-20T10:00:00Z', stats: { plays: 1200 } },
    { description: 'no id, skipped' },
  ],
};

export const INSTAGRAM_ANSWER = {
  output: {
    data: {
      nextCursor: 'wOWiXouAF',
      reels: [
        { caption: 'Volume up', comments: 2005, createdUtc: 1789412287, durationSeconds: 58.05, id: '3986188199829823669', likes: 182227, shortcode: 'DdRyQxKteC1', username: 'astro_jessica', views: 7911597 },
        { id: '3986188199829823670', shortcode: 'DdRyQxKteC2', createdUtc: 1789000000, views: 1000, likes: 10, comments: 1 },
      ],
    },
    found: true,
  },
  provider: 'AnyAPI',
  items: 12,
};

export const YOUTUBE_ANSWER = {
  recipe: 'youtube-channel-videos',
  version: 3,
  rows: [
    { description: null, published: '10 days ago', thumbnail: 'https://i.ytimg.com/vi/ONAuUyml0yI/hqdefault.jpg', title: "We're trying something new...", url: 'https://www.youtube.com/watch?v=ONAuUyml0yI', video_id: 'ONAuUyml0yI', views: 1284476 },
    { published: '5 hours ago', title: 'Short', url: 'https://www.youtube.com/shorts/AAAAAAAAAAA', video_id: 'AAAAAAAAAAA', views: 900 },
  ],
};

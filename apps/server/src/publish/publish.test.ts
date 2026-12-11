// Cổng đăng theo brand: kênh phải thuộc brand, việc Kane phải được duyệt, AIOS tự gọi Rocket (bot không cầm token), không đăng trùng.
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { brandPublishSchema, isDirectPublishTool, isSocialPublishAction, marketingBrandSchema } from '@aios/shared';
import { makeKit, type Kit } from '../brain/testkit.js';
import type { RocketClient } from '../marketing/rocket.js';
import { saveCatalog } from '../marketing/workspace/store.js';
import { brandAssets } from './assets.js';
import { brandPublish, brandTargets, listRequests, refreshRequest } from './service.js';
import { inBrandFolder } from './routes.js';
import { TOOLS } from '../mcp/tools.js';
import { settingsOf } from '../pg/settings.js';

let kit: Kit;
beforeEach(async () => {
  kit = makeKit();
  const ins = kit.ctx.db.prepare('INSERT INTO mkt_channels (id, platform, name, external_id, social_account_id, can_publish, status) VALUES (?,?,?,?,?,?,?)');
  await ins.run('facebook:1', 'facebook', 'Page Tony', '1', '501', 1, 'active');
  await ins.run('facebook:2', 'facebook', 'Page Tony 2', '2', '502', 1, 'active');
  await ins.run('youtube:y', 'youtube', 'YT Tony', 'y', null, 0, 'active');
  await ins.run('facebook:9', 'facebook', 'Page Rocket', '9', '509', 1, 'active');
  void settingsOf(kit.ctx.db).set('marketing.rocket.token', 'enc');
  const tony = marketingBrandSchema.parse({ id: 'tony', name: 'Tony', status: 'active', channelIds: ['facebook:1', 'facebook:2', 'youtube:y'] });
  const rocket = marketingBrandSchema.parse({ id: 'rocket', name: 'Rocket', status: 'active', channelIds: ['facebook:9'] });
  await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [tony, rocket], personas: [] });
});
afterEach(async () => await kit.cleanup());

function fakeRocket(status = 'published') {
  const calls: Array<{ name: string; args: any }> = [];
  let n = 0;
  const client: RocketClient = {
    async callTool<T>(name: string, args: Record<string, unknown> = {}) {
      calls.push({ name, args });
      if (name === 'prepare_media_upload') return { fileId: '77', uploadUrl: 'https://up.example/77', method: 'PUT', headers: { 'Content-Type': 'video/mp4' } } as T;
      if (name === 'finalize_media_upload') return { ok: true } as T;
      if (name === 'schedule_post') {
        if (!args.confirm) return { ok: true, targets: [] } as T;
        n++;
        const acct = (args.targets as any[])[0].socialAccountId;
        return { post: { id: `p${n}`, status, targets: [{ socialAccountId: acct, status, permalink: status === 'published' ? `https://fb.com/p${n}` : null, externalPostId: `x${n}` }] } } as T;
      }
      if (name === 'get_post') return { id: args.postId, targets: [{ socialAccountId: '501', status: 'published', permalink: 'https://fb.com/late' }] } as T;
      throw new Error(`không mong đợi ${name}`);
    },
    async rest<T>() { return {} as T; },
  };
  return { client, calls };
}
const put: Array<{ url: string; size: number }> = [];
const fakeFetch = (async (url: string, init: RequestInit) => { put.push({ url, size: (init.body as Uint8Array).length }); return new Response('', { status: 200 }); }) as unknown as typeof fetch;
const input = (o: Record<string, unknown>) => brandPublishSchema.parse({ ownerApproved: true, ...o });

describe('brand_targets', () => {
  it('kênh của brand + đường đăng: có socialAccountId → Rocket, YouTube chưa nối Rocket → chưa đăng được', async () => {
    const t = await brandTargets(kit.ctx, 'tony');
    expect(t.targets.map((x) => [x.channelId, x.route, x.ready])).toEqual([['facebook:1', 'rocket', true], ['facebook:2', 'rocket', true], ['youtube:y', 'none', false]]);
    expect(t.targets[2]!.reason).toMatch(/Rocket AI/);
    await expect((async () => await brandTargets(kit.ctx, 'khong-co'))()).rejects.toThrow(/Không có thương hiệu/);
  });
});

describe('brand_publish', () => {
  it('chặn kênh không thuộc brand (không gọi Rocket)', async () => {
    const r = fakeRocket();
    await expect(brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:9'], text: 'Chào' }), 'bot', { rocket: r.client })).rejects.toThrow(/không thuộc brand Tony/);
    expect(r.calls).toHaveLength(0);
  });

  it('bài chữ: AIOS gọi schedule_post (kiểm trước, rồi confirm) đúng socialAccountId, ghi nhật ký, gửi lại không đăng trùng', async () => {
    const r = fakeRocket();
    const res = await brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:1', 'youtube:y'], text: 'Chào cả nhà' }), 'bot', { rocket: r.client, sleep: async () => {} });
    expect(res.results.map((x) => [x.channelId, x.status])).toEqual([['facebook:1', 'posted'], ['youtube:y', 'failed']]);
    const sched = r.calls.filter((c) => c.name === 'schedule_post');
    expect(sched.map((c) => c.args.confirm)).toEqual([false, true]);
    expect(sched[1]!.args).toMatchObject({ baseText: 'Chào cả nhà', publishNow: true, targets: [{ socialAccountId: '501', postType: 'text' }] });
    expect(await listRequests(kit.ctx, { brandId: 'tony' })).toMatchObject([{ channelId: 'facebook:1', status: 'posted', permalink: 'https://fb.com/p1', route: 'rocket', by: 'bot' }]);
    const again = await brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:1'], text: 'Chào cả nhà' }), 'bot', { rocket: r.client });
    expect(again.results[0]!.note).toMatch(/KHÔNG đăng lại/);
    expect(r.calls.filter((c) => c.name === 'schedule_post')).toHaveLength(2);
  });

  it('video: tải lên Rocket một lần cho mọi kênh, đăng reel theo khung 9:16', async () => {
    const file = path.join(kit.dataDir, 'v.mp4');
    fs.writeFileSync(file, Buffer.alloc(1234));
    put.length = 0;
    const r = fakeRocket();
    const res = await brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:1', 'facebook:2'], text: 'Reel', file }), 'owner', { rocket: r.client, fetch: fakeFetch, sleep: async () => {} });
    expect(res.ok).toBe(true);
    expect(r.calls.filter((c) => c.name === 'prepare_media_upload')).toHaveLength(1);
    expect(put).toEqual([{ url: 'https://up.example/77', size: 1234 }]);
    const sched = r.calls.filter((c) => c.name === 'schedule_post' && c.args.confirm);
    expect(sched.map((c) => [c.args.targets[0].socialAccountId, c.args.targets[0].postType, c.args.mediaFileIds])).toEqual([['501', 'reel', ['77']], ['502', 'reel', ['77']]]);
  });

  it('đang xử lý → brand_publish_status hỏi lại Rocket và ghi link', async () => {
    const r = fakeRocket('publishing');
    const res = await brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:1'], text: 'Chờ' }), 'bot', { rocket: r.client, sleep: async () => {} });
    expect(res.results[0]!.status).toBe('posted');
    const r2 = fakeRocket('publishing');
    r2.client.callTool = (async (name: string, args: any) => {
      if (name === 'get_post') return { targets: [{ socialAccountId: '501', status: 'publishing' }] };
      return fakeRocket('publishing').client.callTool(name, args);
    }) as RocketClient['callTool'];
    const res2 = await brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:2'], text: 'Chờ 2' }), 'bot', { rocket: r2.client, sleep: async () => {} });
    expect(res2.results[0]!.status).toBe('processing');
    const done = await refreshRequest(kit.ctx, res2.results[0]!.requestId!, { rocket: fakeRocket().client });
    expect(done).toMatchObject({ status: 'posted', permalink: 'https://fb.com/late' });
  });

  it('việc Kane chưa duyệt bị từ chối; khác brand bị từ chối', async () => {
    await kit.ctx.db.prepare("INSERT INTO kane_jobs (id,title,media,stage,brand_id,channel_ids_json,created_at,updated_at) VALUES ('kj_1','Bài','short','review','tony','[\"facebook:1\"]','2026-12-01','2026-12-01')").run();
    const r = fakeRocket();
    await expect(brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:1'], kaneJobId: 'kj_1' }), 'bot', { rocket: r.client })).rejects.toThrow(/chưa được duyệt/);
    await expect(brandPublish(kit.ctx, input({ brandId: 'rocket', channelIds: ['facebook:9'], kaneJobId: 'kj_1' }), 'bot', { rocket: r.client })).rejects.toThrow(/không phải rocket/);
    expect(r.calls).toHaveLength(0);
  });

  it('dryRun chỉ kiểm, không gọi Rocket', async () => {
    const r = fakeRocket();
    const res = await brandPublish(kit.ctx, input({ brandId: 'tony', channelIds: ['facebook:1'], text: 'x', dryRun: true }), 'bot', { rocket: r.client });
    expect(res).toMatchObject({ dryRun: true, ok: true, results: [{ status: 'checked' }] });
    expect(r.calls).toHaveLength(0);
  });

  it('MCP có brands_list, brand_targets, brand_assets, brand_publish, brand_publish_status', () => {
    const names = TOOLS.map((t) => t.name);
    for (const n of ['brands_list', 'brand_targets', 'brand_assets', 'brand_publish', 'brand_publish_status']) expect(names).toContain(n);
  });
});

describe('kho tài sản brand', () => {
  it('quét thư mục B-roll khai báo, bỏ tệp ẩn và tệp không phải media; chặn đọc ngoài thư mục', () => {
    const dir = path.join(kit.dataDir, 'broll');
    fs.mkdirSync(path.join(dir, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.mp4'), 'x');
    fs.writeFileSync(path.join(dir, 'sub', 'b.mov'), 'yy');
    fs.writeFileSync(path.join(dir, '.hidden.mp4'), 'z');
    fs.writeFileSync(path.join(dir, 'note.txt'), 'z');
    const brand = marketingBrandSchema.parse({ id: 'tony', name: 'Tony', library: { folders: [{ kind: 'broll', path: dir }] } });
    const r = brandAssets(kit.ctx, brand);
    expect(r.assets.map((a) => [a.name, a.kind, a.media])).toEqual([['a.mp4', 'broll', 'video'], [path.join('sub', 'b.mov'), 'broll', 'video']]);
    expect(r.counts.broll).toBe(2);
    expect(inBrandFolder([dir], path.join(dir, 'sub', 'b.mov'))).toBe(true);
    expect(inBrandFolder([dir], path.join(kit.dataDir, 'v.mp4'))).toBe(false);
    expect(brandAssets(kit.ctx, marketingBrandSchema.parse({ id: 'x', name: 'X', library: { folders: [{ kind: 'photo', path: '/khong/co' }] } })).warnings[0]).toMatch(/không có trên máy/);
  });
});

describe('nhận diện công cụ đăng thẳng', () => {
  it('Rocket và Composio', () => {
    expect(isDirectPublishTool('rocket', null, 'schedule_post')).toBe(true);
    expect(isDirectPublishTool(null, 'https://aios.rocketai.dev/api/mcp', 'publish_page_post')).toBe(true);
    expect(isDirectPublishTool('rocket', null, 'list_posts')).toBe(false);
    expect(isSocialPublishAction('INSTAGRAM_POST_IG_USER_MEDIA')).toBe(true);
    expect(isSocialPublishAction('YOUTUBE_UPLOAD_VIDEO')).toBe(true);
    expect(isSocialPublishAction('FACEBOOK_CREATE_POST')).toBe(true);
    expect(isSocialPublishAction('YOUTUBE_LIST_CHANNEL_VIDEOS')).toBe(false);
    expect(isSocialPublishAction('GMAIL_SEND_EMAIL')).toBe(false);
  });
});

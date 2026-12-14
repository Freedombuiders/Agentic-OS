// Đăng Instagram qua Composio: chọn tài khoản, đưa file lên, tạo container, đăng, thử lại, chặn trùng, ghi Kho nội dung.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { makeKit, type Kit } from '../../brain/testkit.js';
import { ComposioError, type ComposioClient } from '../../composio/client.js';
import { createContent, getContent } from '../../mcp/content.js';
import { setSetting } from '../../mcp/settings.js';
import { TOOLS } from '../../mcp/tools.js';
import { checkCaption, getPost, idOf, listPosts, pickAccount, startPublish, type IgAccount, type InstagramDeps } from './publish.js';

let kit: Kit;
let video: string;
beforeEach(async () => {
  kit = makeKit();
  setSetting(kit.ctx, 'learn.folder', 'chinh');
  for (const [ig, ca, user] of [['IG1', 'ca_1', 'tonyhoang'], ['IG2', 'ca_2', 'shop']]) {
    await kit.ctx.db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, enabled, status) VALUES (?, 'instagram', ?, ?, 1, 'active')").run(`instagram:${ig}`, `@${user}`, ig);
    await kit.ctx.db.prepare('INSERT INTO mkt_ig_accounts (ig_user_id, connected_account_id, username, checked_at) VALUES (?,?,?,?)').run(ig, ca, user, '2026-12-01');
  }
  video = path.join(kit.dataDir, 'reel.mp4');
  fs.writeFileSync(video, Buffer.from('fake mp4 bytes'));
});
afterEach(async () => await kit.cleanup());

const CAPTION = 'Claude làm web như pro.\n\n#Claude #AIDesign';

interface Opts { publish?: (n: number) => unknown; media?: () => unknown; recent?: () => unknown; statuses?: Record<string, string> }
function fake(o: Opts = {}) {
  const calls: Array<{ slug: string; args: Record<string, unknown>; id: string }> = [];
  const uploads: Array<Record<string, unknown>> = [];
  let publishes = 0;
  const client = {
    async listConnectedAccounts() {
      const st = o.statuses ?? {};
      return [{ id: 'ca_1', status: st.ca_1 ?? 'ACTIVE' }, { id: 'ca_2', status: st.ca_2 ?? 'ACTIVE' }];
    },
    async uploadFile(u: Record<string, unknown>) { uploads.push(u); return { name: u.name, mimetype: u.mimetype, s3key: 'proj/instagram/up/1' }; },
    async execute(slug: string, args: Record<string, unknown>, x: { connectedAccountId: string }) {
      calls.push({ slug, args, id: x.connectedAccountId });
      if (slug === 'INSTAGRAM_POST_IG_USER_MEDIA') return { id: 'C100' };
      if (slug === 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH') { publishes++; return o.publish ? o.publish(publishes) : { id: 'M200' }; }
      if (slug === 'INSTAGRAM_GET_IG_MEDIA') return o.media ? o.media() : { id: 'M200', permalink: 'https://www.instagram.com/reel/abc/', timestamp: '2026-12-04T03:00:00+0000', caption: CAPTION };
      if (slug === 'INSTAGRAM_GET_IG_USER_MEDIA') return o.recent ? o.recent() : { data: [] };
      throw new Error(`không mong đợi ${slug}`);
    },
  } as unknown as ComposioClient;
  const deps: InstagramDeps = { client, userIdOf: async () => 'u1', sleep: async () => {}, retryDelayMs: 0, now: () => new Date('2026-12-04T02:59:00Z') };
  return { calls, uploads, deps, publishes: () => publishes };
}

describe('Instagram: kiểm đầu vào', () => {
  it('caption, id, chọn tài khoản', () => {
    expect(checkCaption('a'.repeat(2201))).toMatch(/2200/);
    expect(checkCaption(Array.from({ length: 31 }, (_, i) => `#t${i}`).join(' '))).toMatch(/31 hashtag/);
    expect(checkCaption(CAPTION)).toBeNull();
    expect(idOf({ id: '1' })).toBe('1');
    expect(idOf({ data: { id: 2 } })).toBe('2');
    expect(idOf({})).toBeNull();
    const accs: IgAccount[] = [
      { igUserId: 'IG1', channelId: 'instagram:IG1', username: 'tonyhoang', name: 'T', connectedAccountId: 'ca_1', status: 'ACTIVE' },
      { igUserId: 'IG2', channelId: 'instagram:IG2', username: 'shop', name: 'S', connectedAccountId: 'ca_2', status: 'EXPIRED' },
    ];
    expect(pickAccount(accs).igUserId).toBe('IG1'); // chỉ một tài khoản đang ACTIVE
    expect(pickAccount(accs, '@TonyHoang').igUserId).toBe('IG1');
    expect(pickAccount(accs, 'instagram:IG1').igUserId).toBe('IG1');
    expect(() => pickAccount(accs, 'shop')).toThrow(/EXPIRED/);
    expect(() => pickAccount(accs, 'nobody')).toThrow(/Không có tài khoản/);
    expect(() => pickAccount([])).toThrow(/Chưa có tài khoản/);
  });

  it('từ chối file sai, đường dẫn tương đối, thiếu tài khoản khi có nhiều', async () => {
    const { deps, calls } = fake();
    const png = path.join(kit.dataDir, 'a.png'); fs.writeFileSync(png, 'x');
    expect(await startPublish(kit.ctx, { file: png, caption: 'x', account: 'IG1' }, 'bot', deps)).toMatchObject({ ok: false, error: expect.stringMatching(/JPG/) });
    expect(await startPublish(kit.ctx, { file: 'reel.mp4', caption: 'x', account: 'IG1' }, 'bot', deps)).toMatchObject({ ok: false, error: expect.stringMatching(/tuyệt đối/) });
    expect(await startPublish(kit.ctx, { file: video, url: 'https://x.com/a.mp4', caption: 'x', account: 'IG1' }, 'bot', deps)).toMatchObject({ ok: false });
    expect(await startPublish(kit.ctx, { url: 'http://127.0.0.1:4480/a.mp4', caption: 'x', account: 'IG1' }, 'bot', deps)).toMatchObject({ ok: false, error: expect.stringMatching(/https/) });
    expect(await startPublish(kit.ctx, { file: video, caption: 'x' }, 'bot', deps)).toMatchObject({ ok: false, error: expect.stringMatching(/2 tài khoản/) });
    expect(calls).toEqual([]);
    expect(await listPosts(kit.ctx)).toEqual([]);
  });

  it('tool cần ownerApproved', () => {
    const t = TOOLS.find((x) => x.name === 'instagram_post')!;
    expect(t.schema.safeParse({ file: video, caption: 'x' }).success).toBe(false);
    expect(t.schema.safeParse({ file: video, caption: 'x', ownerApproved: true }).success).toBe(true);
    expect(TOOLS.some((x) => x.name === 'instagram_accounts') && TOOLS.some((x) => x.name === 'instagram_post_status')).toBe(true);
  });
});

describe('Instagram: đăng', () => {
  it('Reel từ file: đưa lên Composio, tạo container, đăng, ghi Social + Kho nội dung', async () => {
    const { deps, calls, uploads } = fake();
    const { item } = await createContent(kit.ctx, { title: 'Reel Claude', body: CAPTION, intent: {}, channels: [], status: 'ready', assets: [], tags: [] }, 'bot:test');
    const r = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: '@tonyhoang', contentId: item.id }, 'bot', deps);
    expect(r).toMatchObject({ ok: true, post: { status: 'posted', mediaId: 'M200', permalink: 'https://www.instagram.com/reel/abc/', kind: 'reel', warnings: [] } });

    expect(uploads).toEqual([expect.objectContaining({ toolkit: 'instagram', tool: 'INSTAGRAM_POST_IG_USER_MEDIA', name: 'reel.mp4', mimetype: 'video/mp4' })]);
    const create = calls.find((c) => c.slug === 'INSTAGRAM_POST_IG_USER_MEDIA')!;
    expect(create.id).toBe('ca_1');
    expect(create.args).toEqual({
      ig_user_id: 'me', media_type: 'REELS', share_to_feed: true, caption: CAPTION,
      video_file: { name: 'reel.mp4', mimetype: 'video/mp4', s3key: 'proj/instagram/up/1' },
    });
    expect(calls.find((c) => c.slug === 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH')!.args).toMatchObject({ ig_user_id: 'me', creation_id: 'C100', max_wait_seconds: 240 });

    const post = await kit.ctx.db.prepare("SELECT channel_id, platform, post_type, permalink, external_post_id FROM mkt_posts WHERE id = 'instagram:IG1#M200'").get();
    expect(post).toEqual({ channel_id: 'instagram:IG1', platform: 'instagram', post_type: 'reel', permalink: 'https://www.instagram.com/reel/abc/', external_post_id: 'M200' });
    const c = await getContent(kit.ctx, item.id);
    expect(c).toMatchObject({ status: 'published', externalPostId: 'M200', permalink: 'https://www.instagram.com/reel/abc/', channelId: 'instagram:IG1' });
  });

  it('gọi lại cùng bài không đăng lần hai', async () => {
    const { deps, calls } = fake();
    const a = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', deps);
    const b = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', deps);
    expect(b).toMatchObject({ ok: true, duplicate: true });
    if (a.ok && b.ok) expect(b.post.id).toBe(a.post.id);
    expect(calls.filter((c) => c.slug === 'INSTAGRAM_POST_IG_USER_MEDIA')).toHaveLength(1);
    // Caption khác là bài khác.
    await startPublish(kit.ctx, { file: video, caption: `${CAPTION} v2`, account: 'IG1' }, 'bot', deps);
    expect(calls.filter((c) => c.slug === 'INSTAGRAM_POST_IG_USER_MEDIA')).toHaveLength(2);
  });

  it('video chưa xử lý xong: thử lại publish với cùng container', async () => {
    const f = fake({ publish: (n) => { if (n < 3) throw new ComposioError('Media not ready (9007)', 'tool'); return { id: 'M300' }; } });
    const r = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', f.deps);
    expect(r).toMatchObject({ ok: true, post: { status: 'posted', mediaId: 'M300' } });
    expect(f.publishes()).toBe(3);
    expect(new Set(f.calls.filter((c) => c.slug === 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH').map((c) => c.args.creation_id))).toEqual(new Set(['C100']));
  });

  it('publish báo lỗi nhưng bài đã lên: ghép theo caption, không thử lại', async () => {
    const f = fake({
      publish: () => { throw new ComposioError('Không kết nối được Composio.', 'network'); },
      recent: () => ({ data: [{ id: 'M999', caption: CAPTION, timestamp: '2026-12-04T03:00:00+0000' }] }),
      media: () => ({ id: 'M999', permalink: 'https://www.instagram.com/reel/zzz/', caption: CAPTION, timestamp: '2026-12-04T03:00:00+0000' }),
    });
    const r = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', f.deps);
    expect(r).toMatchObject({ ok: true, post: { status: 'posted', mediaId: 'M999', warnings: [expect.stringMatching(/ghép theo caption/)] } });
    expect(f.publishes()).toBe(1);
  });

  it('container hỏng: báo lỗi, không thử lại', async () => {
    const f = fake({ publish: () => { throw new ComposioError('Container status_code: ERROR (unsupported aspect ratio)', 'tool'); } });
    const r = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', f.deps);
    expect(r).toMatchObject({ ok: true, post: { status: 'failed', error: expect.stringMatching(/bước đăng/) } });
    expect(f.publishes()).toBe(1);
    // Lần lỗi không chặn đăng lại.
    const again = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', fake().deps);
    expect(again).toMatchObject({ ok: true, post: { status: 'posted' } });
  });

  it('caption trên Instagram khác bản gửi: cảnh báo', async () => {
    const f = fake({ media: () => ({ id: 'M200', permalink: 'https://www.instagram.com/reel/abc/', caption: 'Claude làm web như pro.\n\n' }) });
    const r = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', f.deps);
    expect(r).toMatchObject({ ok: true, post: { status: 'posted', warnings: [expect.stringMatching(/Caption trên Instagram khác/)] } });
  });

  it('ảnh jpg và url công khai', async () => {
    const f = fake();
    const r = await startPublish(kit.ctx, { url: 'https://cdn.example.com/a.jpg', caption: 'Ảnh', account: 'IG2' }, 'bot', f.deps);
    expect(r).toMatchObject({ ok: true, post: { kind: 'image', status: 'posted' } });
    expect(f.uploads).toEqual([]);
    const create = f.calls.find((c) => c.slug === 'INSTAGRAM_POST_IG_USER_MEDIA')!;
    expect(create).toMatchObject({ id: 'ca_2', args: { ig_user_id: 'me', image_url: 'https://cdn.example.com/a.jpg', caption: 'Ảnh' } });
    expect(create.args.media_type).toBeUndefined();
  });

  it('chạy quá thời gian chờ thì trả running, xong sau thì status cập nhật', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const f = fake({ publish: (async () => { await gate; return { id: 'M400' }; }) as never });
    // waitMs đủ để các bước trước (ghi CSDL) xong cả khi máy bận; bước publish bị chặn ở gate nên vẫn quá hạn.
    const r = await startPublish(kit.ctx, { file: video, caption: CAPTION, account: 'IG1' }, 'bot', { ...f.deps, waitMs: 1000 });
    expect(r).toMatchObject({ ok: true, post: { status: 'running', step: 'publish' } });
    release();
    for (let i = 0; i < 200 && r.ok && (await getPost(kit.ctx, r.post.id))?.status !== 'posted'; i++) await new Promise((x) => setTimeout(x, 10));
    if (r.ok) expect(await getPost(kit.ctx, r.post.id)).toMatchObject({ status: 'posted', mediaId: 'M400' });
  });
});

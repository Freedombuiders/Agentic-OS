// LinkedIn qua Composio: chọn tài khoản, thoát ký tự, ghi lịch sử, cập nhật Kho nội dung, bài trùng, xoá.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeKit, type Kit } from '../brain/testkit.js';
import { ComposioError, type ComposioClient } from '../composio/client.js';
import { createContent, getContent } from '../mcp/content.js';
import { setSetting } from '../mcp/settings.js';
import { TOOLS } from '../mcp/tools.js';
import { listAccounts, listPosts, parsePostUrn, publish, removePost, toLittleText } from './service.js';

let kit: Kit;
beforeEach(() => { kit = makeKit(); setSetting(kit.ctx, 'learn.folder', 'chinh'); });
afterEach(async () => await kit.cleanup());

const PROFILE = { id: 'sW8ucE17is', localizedFirstName: 'Hoang', localizedLastName: 'Tran', localizedHeadline: 'AI', vanityName: 'hoanghd218', profileUrl: 'https://www.linkedin.com/in/hoanghd218' };

function fake(opts: { create?: () => unknown } = {}) {
  const calls: Array<{ slug: string; args: Record<string, unknown>; id: string }> = [];
  const client = {
    async listConnectedAccounts() {
      return [
        { id: 'ca_old', toolkit: { slug: 'linkedin' }, status: 'ACTIVE', created_at: '2026-08-01' },
        { id: 'ca_new', toolkit: { slug: 'linkedin' }, status: 'ACTIVE', created_at: '2026-10-01' },
        { id: 'ca_dead', toolkit: { slug: 'linkedin' }, status: 'EXPIRED', created_at: '2026-11-01' },
      ];
    },
    async execute(slug: string, args: Record<string, unknown>, o: { connectedAccountId: string }) {
      calls.push({ slug, args, id: o.connectedAccountId });
      if (slug === 'LINKEDIN_GET_MY_INFO') return PROFILE;
      if (slug === 'LINKEDIN_CREATE_LINKED_IN_POST') return opts.create ? opts.create() : { x_restli_id: 'urn:li:share:7534431808206155776' };
      if (slug === 'LINKEDIN_DELETE_LINKED_IN_POST') return {};
      throw new Error(`không mong đợi ${slug}`);
    },
  } as unknown as ComposioClient;
  return { calls, deps: { client, userIdOf: async () => 'u1' } };
}

describe('LinkedIn', () => {
  it('thoát ký tự little text, giữ hashtag', () => {
    expect(toLittleText('Giá (VND) [mới] @ban *đậm* #AIOS')).toBe('Giá \\(VND\\) \\[mới\\] \\@ban \\*đậm\\* #AIOS');
    expect(parsePostUrn({ x_restli_id: 'urn:li:share:1' })).toBe('urn:li:share:1');
    expect(parsePostUrn({ response_data: { headers: 'x urn:li:ugcPost:22 y' } })).toBe('urn:li:ugcPost:22');
    expect(parsePostUrn({})).toBeNull();
  });

  it('mỗi người một tài khoản, bỏ kết nối hết hạn, mặc định là kết nối mới nhất', async () => {
    const { deps } = fake();
    const r = await listAccounts(kit.ctx, deps);
    expect(r.accounts).toEqual([{ id: 'ca_new', name: 'Hoang Tran', headline: 'AI', profileUrl: 'https://www.linkedin.com/in/hoanghd218', authorUrn: 'urn:li:person:sW8ucE17is' }]);
    expect(r.defaultAccountId).toBe('ca_new');
  });

  it('đăng bài: gửi đúng tham số, ghi lịch sử, cập nhật nội dung', async () => {
    const { calls, deps } = fake();
    const { item } = await createContent(kit.ctx, { title: 'Bài LinkedIn', body: 'x', intent: {}, channels: [], status: 'ready', assets: [], tags: [] }, 'bot:test');
    const r = await publish(kit.ctx, { text: 'Chào (mọi người) #AI', contentId: item.id }, 'bot', deps);
    expect(r).toMatchObject({ ok: true, postUrn: 'urn:li:share:7534431808206155776', url: 'https://www.linkedin.com/feed/update/urn:li:share:7534431808206155776/', account: 'Hoang Tran', visibility: 'PUBLIC', warnings: [] });
    const create = calls.find((c) => c.slug === 'LINKEDIN_CREATE_LINKED_IN_POST')!;
    expect(create.id).toBe('ca_new');
    expect(create.args).toEqual({ author: 'urn:li:person:sW8ucE17is', commentary: 'Chào \\(mọi người\\) #AI', visibility: 'PUBLIC', lifecycleState: 'PUBLISHED' });
    const c = await getContent(kit.ctx, item.id);
    expect(c.status).toBe('published');
    expect(c.permalink).toBe('https://www.linkedin.com/feed/update/urn:li:share:7534431808206155776/');
    expect((await listPosts(kit.ctx))[0]).toMatchObject({ status: 'posted', text: 'Chào (mọi người) #AI', source: 'bot', contentId: item.id });
  });

  it('bài trùng: báo lỗi kèm link bài cũ, không ghi là đã đăng', async () => {
    const { deps } = fake({ create: () => { throw new ComposioError('{"message":"Content is a duplicate of urn:li:share:999","status":422}', 'tool'); } });
    const r = await publish(kit.ctx, { text: 'lặp' }, 'bot', deps);
    expect(r).toMatchObject({ ok: false, existingUrl: 'https://www.linkedin.com/feed/update/urn:li:share:999/' });
    expect((await listPosts(kit.ctx))[0]).toMatchObject({ status: 'failed', postUrn: null });
  });

  it('quá dài hoặc chưa có tài khoản thì không gọi Composio đăng', async () => {
    const { calls, deps } = fake();
    expect((await publish(kit.ctx, { text: 'a'.repeat(3001) }, 'bot', deps)).ok).toBe(false);
    expect((await publish(kit.ctx, { text: 'hi', accountId: 'ca_dead' }, 'bot', deps)).ok).toBe(false);
    expect(calls.some((c) => c.slug === 'LINKEDIN_CREATE_LINKED_IN_POST')).toBe(false);
  });

  it('chỉ xoá bài do AIOS đăng', async () => {
    const { calls, deps } = fake();
    expect((await removePost(kit.ctx, 'urn:li:share:1', deps)).ok).toBe(false);
    await publish(kit.ctx, { text: 'xoá tôi' }, 'bot', deps);
    expect(await removePost(kit.ctx, 'urn:li:share:7534431808206155776', deps)).toEqual({ ok: true });
    expect(calls.at(-1)).toMatchObject({ slug: 'LINKEDIN_DELETE_LINKED_IN_POST', args: { share_id: '7534431808206155776' }, id: 'ca_new' });
    expect((await listPosts(kit.ctx))[0]?.status).toBe('deleted');
  });

  it('MCP: có 3 tool, linkedin_post bắt buộc ownerApproved', () => {
    const t = TOOLS.find((x) => x.name === 'linkedin_post')!;
    expect(TOOLS.map((x) => x.name)).toEqual(expect.arrayContaining(['linkedin_accounts', 'linkedin_post', 'linkedin_delete_post']));
    expect(t.schema.safeParse({ text: 'hi' }).success).toBe(false);
    expect(t.schema.safeParse({ text: 'hi', ownerApproved: true }).success).toBe(true);
  });
});

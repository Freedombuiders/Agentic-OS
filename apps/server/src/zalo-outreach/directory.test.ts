import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import type { ZaloApiLike, ZaloLibLike } from '../zalo/types.js';
import { getZaloManager } from '../zalo/registry.js';
import { listGroups, listFriends, pacing, syncFriends, syncGroups } from './directory.js';
import { createScan, getScan } from './scan.js';
import { addToCrm, exportCsv, listMembers } from './members.js';
import { outreachDirectoryRoutes } from './routes-directory.js';

pacing.batchMs = 0;
pacing.chunkMs = 0;

class FakeApi implements ZaloApiLike {
  listener = Object.assign(new EventEmitter(), { start: () => { setTimeout(() => (this.listener as unknown as EventEmitter).emit('connected'), 0); }, stop: () => {} }) as unknown as ZaloApiLike['listener'];
  groups: Record<string, any> = {};
  friends: any[] = [];
  linkPages: any[] = [];
  getOwnId() { return 'me'; }
  async sendMessage() { return { message: null }; }
  async getUserInfo() { return {}; }
  async getAllGroups() { return { gridVerMap: Object.fromEntries(Object.keys(this.groups).map((k) => [k, '1'])) }; }
  async getGroupInfo(ids: string | string[]) {
    const arr = [ids].flat();
    for (const id of arr) if (this.groups[id]?.boom) throw new Error('boom');
    return { gridInfoMap: Object.fromEntries(arr.filter((i) => this.groups[i]).map((i) => [i, this.groups[i]])) };
  }
  async getGroupMembersInfo(ids: string | string[]) {
    return { profiles: Object.fromEntries([ids].flat().map((u) => [`${u}_0`, { displayName: `Tên ${u}`, zaloName: `zn${u}`, avatar: `a/${u}` }])) };
  }
  async getAllFriends() { return this.friends; }
  async getGroupLinkInfo({ memberPage }: { link: string; memberPage?: number }) { return this.linkPages[(memberPage ?? 1) - 1]; }
}

const until = async (fn: () => boolean | Promise<boolean>, ms = 2000) => { const t = Date.now(); while (!(await fn())) { if (Date.now() - t > ms) throw new Error('timeout'); await new Promise((r) => setTimeout(r, 10)); } };

async function setup() {
  process.env.AIOS_ENCRYPTION_KEY = 'test-key';
  const ctx: ServerContext = { db: openDb(':memory:'), dataDir: '/tmp/x', log: () => {} };
  const api = new FakeApi();
  const lib: ZaloLibLike = {
    async loginQR(onEvent) {
      const h = { abort() {}, retry() {} };
      onEvent({ type: 'credentials', creds: { imei: 'I', cookie: [], userAgent: 'UA' } }, h);
      return api;
    },
    async login() { return api; },
  };
  const mgr = getZaloManager(ctx, { lib, echoDelayMs: 0 });
  const sid = mgr.startLogin();
  await until(() => mgr.getLogin(sid)?.phase === 'ok');
  await until(async () => (await mgr.listAccounts())[0]?.connection === 'connected');
  return { ctx, api, mgr, acc: (await mgr.listAccounts())[0]!.id };
}
const grp = (name: string, mems: string[], extra: any = {}) => ({ name, totalMember: mems.length, memVerList: mems.map((m) => `${m}_1`), adminIds: [], ...extra });

describe('zalo-outreach: danh bạ nhóm & quét thành viên', () => {
  it('syncGroups upsert, left_at, cập nhật thread nhóm sẵn có', async () => {
    const { ctx, api, mgr, acc } = await setup();
    await ctx.db.prepare("INSERT INTO zalo_threads (account_id, peer_id, kind, name) VALUES (?, 'g1', 'group', 'cũ')").run(acc);
    api.groups = { g1: grp('Nhóm 1', ['u1', 'u2'], { adminIds: [acc], fullAvt: 'img' }), g2: grp('Nhóm 2', ['u3']) };
    expect(await syncGroups(ctx, mgr, acc)).toBe(2);
    let gs = await listGroups(ctx, acc);
    expect(gs.map((g) => g.name)).toEqual(['Nhóm 1', 'Nhóm 2']);
    expect(gs[0]!.isAdmin).toBe(true);
    expect(gs[0]!.avatar).toBe('img');
    expect(((await ctx.db.prepare("SELECT name, member_count FROM zalo_threads WHERE peer_id='g1'").get()) as any)).toEqual({ name: 'Nhóm 1', member_count: 2 });
    expect(await ctx.db.prepare("SELECT COUNT(*) n FROM zalo_threads").get()).toEqual({ n: 1 });
    delete api.groups.g2;
    await syncGroups(ctx, mgr, acc);
    gs = await listGroups(ctx, acc);
    expect(gs.map((g) => g.groupId)).toEqual(['g1']);
    expect(await ctx.db.prepare("SELECT left_at FROM zalo_groups WHERE group_id='g2'").get()).not.toEqual({ left_at: null });
    api.groups.g2 = grp('Nhóm 2', ['u3']);
    await syncGroups(ctx, mgr, acc);
    expect(await listGroups(ctx, acc)).toHaveLength(2);
  });

  it('quét 2 nhóm, một nhóm lỗi → partial; gộp thành viên, lọc, CRM, CSV', async () => {
    const { ctx, api, mgr, acc } = await setup();
    api.groups = { g1: grp('Nhóm 1', ['u1', 'u2', acc], { adminIds: ['u1'] }), g2: grp('Nhóm 2', ['u2', 'u3']), g3: { boom: true } };
    await syncGroups(ctx, mgr, acc).catch(() => undefined);
    api.groups.g3 = grp('Nhóm 3', ['u9']);
    await syncGroups(ctx, mgr, acc);
    api.groups.g3 = { boom: true };
    const scan = await createScan(ctx, mgr, { accountId: acc, source: 'groups', groupIds: ['g1', 'g3', 'g2'] });
    await until(async () => !['queued', 'running'].includes((await getScan(ctx, scan.id))!.state));
    const s = (await getScan(ctx, scan.id))!;
    expect(s.state).toBe('partial');
    expect(s.scannedGroups).toBe(3);
    expect(s.memberCount).toBe(4);

    api.friends = [{ userId: 'u2', displayName: 'Bạn' }];
    expect(await syncFriends(ctx, mgr, acc)).toBe(1);
    expect(await listFriends(ctx, acc, 'bạn')).toHaveLength(1);

    const f = { accountId: acc, friend: 'all', admin: 'all', page: 1, pageSize: 50 } as const;
    const all = await listMembers(ctx, { ...f });
    expect(all.total).toBe(3);
    const u2 = all.members.find((m) => m.uid === 'u2')!;
    expect(u2.groups.map((g) => g.name)).toEqual(['Nhóm 1', 'Nhóm 2']);
    expect(u2.isFriend).toBe(true);
    expect(all.members.find((m) => m.uid === 'u1')!.isAdmin).toBe(true);
    expect((await listMembers(ctx, { ...f, friend: 'no' })).total).toBe(2);
    expect((await listMembers(ctx, { ...f, admin: 'yes' })).members.map((m) => m.uid)).toEqual(['u1']);
    expect((await listMembers(ctx, { ...f, groupId: 'g2' })).total).toBe(2);
    expect((await listMembers(ctx, { ...f, q: 'Tên u3' })).total).toBe(1);

    expect(await addToCrm(ctx, { accountId: acc, uids: ['u1', 'u2', 'zzz'], tags: ['vip'] })).toEqual({ created: 2, skipped: 1 });
    expect(await addToCrm(ctx, { accountId: acc, uids: ['u1', 'u2'], tags: [] })).toEqual({ created: 0, skipped: 2 });
    expect((await listMembers(ctx, { ...f })).members.filter((m) => m.inCrm)).toHaveLength(2);
    const c = (await ctx.db.prepare("SELECT * FROM crm_contacts WHERE external_id='zalo:u1'").get()) as any;
    expect(JSON.parse(c.tags)).toEqual(['zalo-nhom', 'vip']);
    expect(c.zalo).toBe('u1');

    const csv = await exportCsv(ctx, { ...f });
    expect(csv.startsWith('﻿uid,tên,tên Zalo,là bạn,quản trị,nhóm')).toBe(true);
    expect(csv.split('\r\n').filter(Boolean)).toHaveLength(4);
  });

  it('quét theo link: phân trang memberPage', async () => {
    const { ctx, api, mgr, acc } = await setup();
    api.linkPages = [
      { groupId: 'L1', name: 'Nhóm link', totalMember: 3, hasMoreMember: 1, currentMems: [{ id: 'a', dName: 'A' }, { id: 'b', dName: 'B' }] },
      { groupId: 'L1', name: 'Nhóm link', totalMember: 3, hasMoreMember: 0, currentMems: [{ id: 'c', dName: 'C', zaloName: 'cc' }] },
    ];
    const scan = await createScan(ctx, mgr, { accountId: acc, source: 'link', link: 'https://zalo.me/g/abc' });
    await until(async () => !['queued', 'running'].includes((await getScan(ctx, scan.id))!.state));
    expect(await getScan(ctx, scan.id)).toMatchObject({ state: 'completed', memberCount: 3, scannedGroups: 1 });
    const r = await listMembers(ctx, { accountId: acc, friend: 'all', admin: 'all', page: 1, pageSize: 50 });
    expect(r.total).toBe(3);
    expect(r.members[0]!.groups).toEqual([{ id: 'L1', name: 'Nhóm link' }]);
  });

  it('nick chưa kết nối → failed; route trả 400/404', async () => {
    const { ctx, mgr, acc } = await setup();
    await ctx.db.prepare("INSERT INTO zalo_accounts (id, label) VALUES ('off','x')").run();
    const scan = await createScan(ctx, mgr, { accountId: 'off', source: 'groups', groupIds: ['g1'] });
    await until(async () => (await getScan(ctx, scan.id))!.state === 'failed');
    expect((await getScan(ctx, scan.id))!.error).toContain('chưa kết nối');
    const app = outreachDirectoryRoutes(ctx);
    expect((await app.request('/scans', { method: 'POST', body: '{}' })).status).toBe(400);
    expect((await app.request('/scans/999')).status).toBe(404);
    expect((await app.request(`/members?accountId=${acc}`)).status).toBe(200);
  });
});

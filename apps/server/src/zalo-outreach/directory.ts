import type { ServerContext } from '../context.js';
import type { ZaloManager } from '../zalo/manager.js';
import type { ZgFriend, ZgGroup, ZgLinkPreview, ZgSentRequest } from '@aios/shared';
import { callApi, OutreachError, requireAccount, sleep } from './errors.js';

/** Nhịp nghỉ giữa các lô gọi Zalo (test chỉnh về 0). */
export const pacing = { batchMs: 800, chunkMs: 1000 };

const BATCH = 20;
const missing = (what: string) => new OutreachError(409, `Phiên Zalo hiện không hỗ trợ ${what}.`);

/** Đồng bộ danh sách nhóm của nick. */
export async function syncGroups(ctx: ServerContext, mgr: ZaloManager, accountId: string): Promise<number> {
  await requireAccount(ctx, accountId);
  const all = await callApi(mgr, accountId, async (api) => {
    if (!api.getAllGroups) throw missing('xem danh sách nhóm');
    return api.getAllGroups();
  });
  const ids = Object.keys(all?.gridVerMap ?? {});
  type Info = { name?: string; avt?: string; fullAvt?: string; totalMember?: number; adminIds?: string[]; creatorId?: string };
  const infos: Record<string, Info> = {};
  for (let i = 0; i < ids.length; i += BATCH) {
    const part = ids.slice(i, i + BATCH);
    try {
      const r = await callApi(mgr, accountId, async (api) => {
        if (!api.getGroupInfo) throw missing('xem thông tin nhóm');
        return api.getGroupInfo(part);
      });
      Object.assign(infos, r?.gridInfoMap ?? {});
    } catch (e) {
      if (e instanceof OutreachError && e.status === 409) throw e;
      /* lô lỗi: giữ nhóm với dữ liệu cũ */
    }
    if (i + BATCH < ids.length) await sleep(pacing.batchMs);
  }
  const db = ctx.db;
  const up = db.prepare(`INSERT INTO zalo_groups (account_id, group_id, name, avatar, total_member, is_admin, creator_id, left_at, synced_at)
    VALUES (@a, @g, @n, @av, @t, @adm, @cr, NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
    ON CONFLICT(account_id, group_id) DO UPDATE SET
      name=CASE WHEN @hasInfo=1 THEN @n ELSE name END, avatar=CASE WHEN @hasInfo=1 THEN @av ELSE avatar END,
      total_member=CASE WHEN @hasInfo=1 THEN @t ELSE total_member END, is_admin=CASE WHEN @hasInfo=1 THEN @adm ELSE is_admin END,
      creator_id=CASE WHEN @hasInfo=1 THEN @cr ELSE creator_id END, left_at=NULL, synced_at=excluded.synced_at`);
  const th = db.prepare("UPDATE zalo_threads SET name=CASE WHEN @n<>'' THEN @n ELSE name END, avatar=COALESCE(@av, avatar), member_count=CASE WHEN @hasInfo=1 THEN @t ELSE member_count END WHERE account_id=@a AND peer_id=@g AND kind='group'");
  await db.transaction(async () => {
        for (const g of ids) {
          const i = infos[g];
          const p = {
            a: accountId, g, hasInfo: i ? 1 : 0, n: i?.name ?? '', av: i ? i.fullAvt || i.avt || null : null, t: i?.totalMember ?? 0,
            adm: i && (i.creatorId === accountId || (i.adminIds ?? []).map(String).includes(accountId)) ? 1 : 0, cr: i?.creatorId ?? null,
          };
          await up.run(p);
          if (i) await th.run(p);
        }
        const now = new Date().toISOString();
        const rows = (await db.prepare('SELECT group_id FROM zalo_groups WHERE account_id=? AND left_at IS NULL').all(accountId)) as { group_id: string }[];
        const keep = new Set(ids);
        const left = db.prepare('UPDATE zalo_groups SET left_at=? WHERE account_id=? AND group_id=?');
        for (const r of rows) if (!keep.has(r.group_id)) await left.run(now, accountId, r.group_id);
      })();
  return ids.length;
}

export async function listGroups(ctx: ServerContext, accountId: string): Promise<ZgGroup[]> {
  const rows = (await ctx.db.prepare(`SELECT g.group_id, g.name, g.avatar, g.total_member, g.is_admin, g.synced_at,
      (SELECT COUNT(*) FROM zalo_scan_members m WHERE m.account_id=g.account_id AND m.group_id=g.group_id) AS scanned,
      (SELECT MAX(m.last_seen) FROM zalo_scan_members m WHERE m.account_id=g.account_id AND m.group_id=g.group_id) AS last_scanned,
      (SELECT c.id FROM zalo_threads t JOIN care_conversations c ON c.thread_id=t.id WHERE t.account_id=g.account_id AND t.peer_id=g.group_id LIMIT 1) AS conv
    FROM zalo_groups g WHERE g.account_id=? AND g.left_at IS NULL ORDER BY g.name COLLATE NOCASE, g.group_id`).all(accountId)) as any[];
  return rows.map((r) => ({
    groupId: r.group_id, name: r.name, avatar: r.avatar ?? null, totalMember: r.total_member, isAdmin: !!r.is_admin,
    scannedMembers: r.scanned, lastScannedAt: r.last_scanned ?? null, conversationId: r.conv ?? null, syncedAt: r.synced_at,
  }));
}

export async function linkPreview(ctx: ServerContext, mgr: ZaloManager, accountId: string, link: string): Promise<ZgLinkPreview> {
  await requireAccount(ctx, accountId);
  const r = await callApi(mgr, accountId, async (api) => {
    if (!api.getGroupLinkInfo) throw missing('xem trước link nhóm');
    return api.getGroupLinkInfo({ link, memberPage: 1 });
  });
  if (!r?.groupId) throw new OutreachError(400, 'Link nhóm không hợp lệ hoặc đã hết hạn.');
  const joined = !!await ctx.db.prepare('SELECT 1 FROM zalo_groups WHERE account_id=? AND group_id=? AND left_at IS NULL').get(accountId, r.groupId);
  return { groupId: r.groupId, name: r.name ?? '', desc: r.desc ?? '', avatar: r.fullAvt || r.avt || null, totalMember: r.totalMember ?? 0, joined };
}

export async function joinLink(ctx: ServerContext, mgr: ZaloManager, accountId: string, link: string): Promise<void> {
  await requireAccount(ctx, accountId);
  await callApi(mgr, accountId, async (api) => {
    if (!api.joinGroupLink) throw missing('vào nhóm bằng link');
    return api.joinGroupLink(link);
  });
}

export async function leaveGroup(ctx: ServerContext, mgr: ZaloManager, accountId: string, groupId: string): Promise<void> {
  await requireAccount(ctx, accountId);
  await callApi(mgr, accountId, async (api) => {
    if (!api.leaveGroup) throw missing('rời nhóm');
    return api.leaveGroup(groupId, true);
  });
  await ctx.db.prepare("UPDATE zalo_groups SET left_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE account_id=? AND group_id=?").run(accountId, groupId);
}

export async function syncFriends(ctx: ServerContext, mgr: ZaloManager, accountId: string): Promise<number> {
  await requireAccount(ctx, accountId);
  const COUNT = 20000;
  const all: { userId: string; displayName?: string; zaloName?: string; avatar?: string; phoneNumber?: string }[] = [];
  for (let page = 1; page <= 50; page++) {
    const part = await callApi(mgr, accountId, async (api) => {
      if (!api.getAllFriends) throw missing('xem danh sách bạn bè');
      return api.getAllFriends(COUNT, page);
    });
    const arr = Array.isArray(part) ? part : [];
    all.push(...arr);
    if (arr.length < COUNT) break;
    await sleep(pacing.batchMs);
  }
  const db = ctx.db;
  const ins = db.prepare('INSERT OR REPLACE INTO zalo_friends (account_id, uid, name, zalo_name, avatar, phone) VALUES (?, ?, ?, ?, ?, ?)');
  await db.transaction(async () => {
        await db.prepare('DELETE FROM zalo_friends WHERE account_id=?').run(accountId);
        for (const f of all) if (f?.userId) await ins.run(accountId, String(f.userId), f.displayName || f.zaloName || '', f.zaloName || '', f.avatar || null, f.phoneNumber || null);
      })();
  return all.length;
}

export async function listFriends(ctx: ServerContext, accountId: string, q?: string): Promise<ZgFriend[]> {
  const like = q?.trim() ? `%${q.trim().replace(/[%_\\]/g, (c) => '\\' + c)}%` : null;
  return ((await ctx.db.prepare(`SELECT uid, name, zalo_name, avatar, phone FROM zalo_friends WHERE account_id=@a
    ${like ? "AND (name LIKE @l ESCAPE '\\' OR zalo_name LIKE @l ESCAPE '\\' OR uid LIKE @l ESCAPE '\\' OR phone LIKE @l ESCAPE '\\')" : ''} ORDER BY name COLLATE NOCASE, uid`)
      .all(like ? { a: accountId, l: like } : { a: accountId })) as any[]).map((r) => ({ uid: r.uid, name: r.name, zaloName: r.zalo_name, avatar: r.avatar ?? null, phone: r.phone ?? null }));
}

export async function listSentRequests(ctx: ServerContext, mgr: ZaloManager, accountId: string): Promise<ZgSentRequest[]> {
  await requireAccount(ctx, accountId);
  const r = await callApi(mgr, accountId, async (api) => {
    if (!api.getSentFriendRequest) throw missing('xem lời mời đã gửi');
    return api.getSentFriendRequest();
  });
  return Object.values(r ?? {}).map((x) => {
    const t = Number(x.fReqInfo?.time);
    return {
      uid: String(x.userId), name: x.displayName || x.zaloName || '', avatar: x.avatar || null, message: x.fReqInfo?.message ?? '',
      sentAt: Number.isFinite(t) && t > 0 ? new Date(t < 1e12 ? t * 1000 : t).toISOString() : null,
    };
  });
}

export async function undoRequest(ctx: ServerContext, mgr: ZaloManager, accountId: string, uid: string): Promise<void> {
  await requireAccount(ctx, accountId);
  await callApi(mgr, accountId, async (api) => {
    if (!api.undoFriendRequest) throw missing('thu hồi lời mời kết bạn');
    return api.undoFriendRequest(uid);
  });
}

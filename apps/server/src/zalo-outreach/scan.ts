import type { ServerContext } from '../context.js';
import type { ZaloManager } from '../zalo/manager.js';
import { getZaloManager } from '../zalo/registry.js';
import type { ZgScan, ZgScanCreate, ZgScanState } from '@aios/shared';
import { pacing } from './directory.js';
import { callApi, OutreachError, requireAccount, sleep } from './errors.js';

const CHUNK = 50;
const MAX_LINK_PAGES = 100;
const running = new Set<string>();

interface ScanRow {
  id: number; account_id: string; source: 'groups' | 'link'; group_ids: string; link: string | null; state: ZgScanState;
  total_groups: number; scanned_groups: number; member_count: number; error: string | null; created_at: string; finished_at: string | null;
}
const toScan = (r: ScanRow): ZgScan => ({
  id: r.id, accountId: r.account_id, source: r.source, link: r.link, groupIds: JSON.parse(r.group_ids || '[]'), state: r.state,
  totalGroups: r.total_groups, scannedGroups: r.scanned_groups, memberCount: r.member_count, error: r.error, createdAt: r.created_at, finishedAt: r.finished_at,
});

export async function getScan(ctx: ServerContext, id: number): Promise<ZgScan | null> {
  const r = (await ctx.db.prepare('SELECT * FROM zalo_group_scans WHERE id=?').get(id)) as ScanRow | undefined;
  return r ? toScan(r) : null;
}
export async function listScans(ctx: ServerContext, accountId: string): Promise<ZgScan[]> {
  return ((await ctx.db.prepare('SELECT * FROM zalo_group_scans WHERE account_id=? ORDER BY id DESC LIMIT 30').all(accountId)) as ScanRow[]).map(toScan);
}

/** Tạo lượt quét (xếp hàng) và chạy nền. */
export async function createScan(ctx: ServerContext, mgr: ZaloManager, input: ZgScanCreate): Promise<ZgScan> {
  await requireAccount(ctx, input.accountId);
  const ids = input.source === 'groups' ? [...new Set(input.groupIds)] : [];
  const r = await ctx.db.prepare('INSERT INTO zalo_group_scans (account_id, source, group_ids, link, total_groups) VALUES (?, ?, ?, ?, ?)')
      .run(input.accountId, input.source, JSON.stringify(ids), input.source === 'link' ? input.link : null, input.source === 'link' ? 1 : ids.length);
  const id = Number(r.lastInsertRowid);
  void pump(ctx, mgr, input.accountId);
  return (await getScan(ctx, id))!;
}

export async function cancelScan(ctx: ServerContext, id: number): Promise<ZgScan> {
  const s = await getScan(ctx, id);
  if (!s) throw new OutreachError(404, 'Không tìm thấy lượt quét.');
  if (s.state === 'queued' || s.state === 'running') {
    await ctx.db.prepare("UPDATE zalo_group_scans SET state='cancelled', finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND state IN ('queued','running')").run(id);
  }
  return (await getScan(ctx, id))!;
}

/** Gọi khi server khởi động: lượt quét dở của tiến trình cũ được xếp hàng lại. */
export async function resumeScans(ctx: ServerContext): Promise<void> {
  await ctx.db.prepare("UPDATE zalo_group_scans SET state='queued', started_at=NULL WHERE state='running'").run();
  const accs = (await ctx.db.prepare("SELECT DISTINCT account_id FROM zalo_group_scans WHERE state='queued'").all()) as { account_id: string }[];
  const mgr = getZaloManager(ctx);
  for (const a of accs) void pump(ctx, mgr, a.account_id);
}

/** Chạy lần lượt các lượt quét xếp hàng của một nick (mỗi nick một lượt tại một thời điểm). */
async function pump(ctx: ServerContext, mgr: ZaloManager, accountId: string): Promise<void> {
  if (running.has(accountId)) return;
  running.add(accountId);
  try {
    for (;;) {
      const row = (await ctx.db.prepare("SELECT * FROM zalo_group_scans WHERE account_id=? AND state='queued' ORDER BY id LIMIT 1").get(accountId)) as ScanRow | undefined;
      if (!row) break;
      await ctx.db.prepare("UPDATE zalo_group_scans SET state='running', started_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").run(row.id);
      try {
        await runScan(ctx, mgr, row);
      } catch (e) {
        await finish(ctx, row.id, 'failed', e instanceof Error ? e.message : String(e));
      }
    }
  } finally {
    running.delete(accountId);
  }
}

const isCancelled = async (ctx: ServerContext, id: number) => ((await ctx.db.prepare('SELECT state FROM zalo_group_scans WHERE id=?').get(id)) as { state: string } | undefined)?.state === 'cancelled';
async function finish(ctx: ServerContext, id: number, state: ZgScanState, error: string | null = null): Promise<void> {
  await ctx.db.prepare("UPDATE zalo_group_scans SET state=?, error=?, finished_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND state<>'cancelled'").run(state, error, id);
}

interface Mem { uid: string; name: string; zaloName: string; avatar: string | null; isAdmin: boolean }

async function saveMembers(ctx: ServerContext, scanId: number, accountId: string, groupId: string, mems: Mem[]): Promise<void> {
  const db = ctx.db;
  const up = db.prepare(`INSERT INTO zalo_scan_members (account_id, group_id, uid, name, zalo_name, avatar, is_admin, scan_id)
    VALUES (@a, @g, @u, @n, @z, @av, @adm, @s)
    ON CONFLICT(account_id, group_id, uid) DO UPDATE SET
      name=CASE WHEN excluded.name<>'' THEN excluded.name ELSE name END, zalo_name=CASE WHEN excluded.zalo_name<>'' THEN excluded.zalo_name ELSE zalo_name END,
      avatar=COALESCE(excluded.avatar, avatar), is_admin=excluded.is_admin, scan_id=excluded.scan_id, last_seen=strftime('%Y-%m-%dT%H:%M:%fZ','now')`);
  const ppl = db.prepare("INSERT INTO zalo_people (account_id, uid, name, avatar, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(account_id, uid) DO UPDATE SET name=CASE WHEN excluded.name<>'' THEN excluded.name ELSE name END, avatar=COALESCE(excluded.avatar, avatar), updated_at=datetime('now')");
  await db.transaction(async () => {
        for (const m of mems) {
          await up.run({ a: accountId, g: groupId, u: m.uid, n: m.name, z: m.zaloName, av: m.avatar, adm: m.isAdmin ? 1 : 0, s: scanId });
          if (m.name || m.avatar) await ppl.run(accountId, m.uid, m.name, m.avatar);
        }
      })();
}
const countMembers = async (ctx: ServerContext, scanId: number) => ((await ctx.db.prepare('SELECT COUNT(*) AS n FROM zalo_scan_members WHERE scan_id=?').get(scanId)) as { n: number }).n;
const progress = async (ctx: ServerContext, scanId: number, scanned: number) =>
  await ctx.db.prepare('UPDATE zalo_group_scans SET scanned_groups=?, member_count=? WHERE id=?').run(scanned, await countMembers(ctx, scanId), scanId);

async function runScan(ctx: ServerContext, mgr: ZaloManager, row: ScanRow): Promise<void> {
  if (!mgr.isConnected(row.account_id)) return await finish(ctx, row.id, 'failed', 'Nick Zalo chưa kết nối. Chờ vài giây hoặc đăng nhập lại rồi quét lại.');
  if (row.source === 'link') return runLinkScan(ctx, mgr, row);
  const accountId = row.account_id;
  const ids: string[] = JSON.parse(row.group_ids || '[]');
  let done = 0;
  let failed = 0;
  let lastErr = '';
  for (const gid of ids) {
    if (await isCancelled(ctx, row.id)) return;
    try {
      await scanGroup(ctx, mgr, row.id, accountId, gid);
    } catch (e) {
      if (e instanceof OutreachError && e.status === 409) return await finish(ctx, row.id, 'failed', e.message);
      failed++;
      lastErr = e instanceof Error ? e.message : String(e);
    }
    done++;
    await progress(ctx, row.id, done);
    if (done < ids.length) await sleep(pacing.batchMs);
  }
  if (await isCancelled(ctx, row.id)) return;
  if (failed === 0) await finish(ctx, row.id, 'completed');
  else if (failed === ids.length) await finish(ctx, row.id, 'failed', lastErr || 'Không quét được nhóm nào.');
  else await finish(ctx, row.id, 'partial', `${failed}/${ids.length} nhóm không quét được: ${lastErr}`);
}

async function scanGroup(ctx: ServerContext, mgr: ZaloManager, scanId: number, accountId: string, gid: string): Promise<void> {
  const info = await callApi(mgr, accountId, async (api) => {
    if (!api.getGroupInfo) throw new OutreachError(409, 'Phiên Zalo hiện không hỗ trợ xem thông tin nhóm.');
    return api.getGroupInfo(gid);
  });
  const g = info?.gridInfoMap?.[gid];
  if (!g) throw new Error(`Không lấy được thông tin nhóm ${gid}.`);
  const uids = [...new Set([
    ...(g.memberIds ?? []).map(String),
    ...(g.memVerList ?? []).map((v) => String(v).split('_')[0] ?? ''),
    ...(g.currentMems ?? []).map((m) => String(m?.id ?? '')),
  ])].filter((u) => u && u !== accountId);
  const admins = new Set([...(g.adminIds ?? []).map(String), ...(g.creatorId ? [String(g.creatorId)] : [])]);
  const direct = new Map((g.currentMems ?? []).filter((m) => m?.id).map((m) => [String(m.id), m]));
  for (let i = 0; i < uids.length; i += CHUNK) {
    if (await isCancelled(ctx, scanId)) return;
    const part = uids.slice(i, i + CHUNK);
    let prof: Record<string, { displayName?: string; zaloName?: string; avatar?: string }> = {};
    try {
      const r = await callApi(mgr, accountId, async (api) => (api.getGroupMembersInfo ? api.getGroupMembersInfo(part) : { profiles: {} }));
      prof = r?.profiles ?? {};
    } catch (e) {
      if (e instanceof OutreachError && e.status === 409) throw e;
      /* lô hồ sơ lỗi: vẫn lưu uid trần */
    }
    await saveMembers(ctx, scanId, accountId, gid, part.map((u) => {
            const p = prof[u] ?? prof[`${u}_0`];
            const d = direct.get(u);
            return {
              uid: u, name: p?.displayName || p?.zaloName || d?.dName || d?.zaloName || '', zaloName: p?.zaloName || d?.zaloName || '',
              avatar: p?.avatar || d?.avatar || null, isAdmin: admins.has(u),
            };
          }));
    await ctx.db.prepare('UPDATE zalo_group_scans SET member_count=? WHERE id=?').run(await countMembers(ctx, scanId), scanId);
    if (i + CHUNK < uids.length) await sleep(pacing.chunkMs);
  }
}

async function runLinkScan(ctx: ServerContext, mgr: ZaloManager, row: ScanRow): Promise<void> {
  const accountId = row.account_id;
  const link = row.link ?? '';
  let gid = '';
  for (let page = 1; page <= MAX_LINK_PAGES; page++) {
    if (await isCancelled(ctx, row.id)) return;
    const r = await callApi(mgr, accountId, async (api) => {
      if (!api.getGroupLinkInfo) throw new OutreachError(409, 'Phiên Zalo hiện không hỗ trợ xem trước link nhóm.');
      return api.getGroupLinkInfo({ link, memberPage: page });
    });
    if (!r?.groupId) return await finish(ctx, row.id, 'failed', 'Link nhóm không hợp lệ hoặc đã hết hạn.');
    gid = r.groupId;
    await ctx.db.prepare(`INSERT INTO zalo_scan_link_groups (account_id, group_id, name, link, total_member) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(account_id, group_id) DO UPDATE SET name=excluded.name, link=excluded.link, total_member=excluded.total_member`)
            .run(accountId, gid, r.name ?? '', link, r.totalMember ?? 0);
    const admins = new Set([...(r.adminIds ?? []).map(String), ...(r.creatorId ? [String(r.creatorId)] : [])]);
    await saveMembers(ctx, row.id, accountId, gid, (r.currentMems ?? []).filter((m) => m?.id && String(m.id) !== accountId).map((m) => ({
            uid: String(m.id), name: m.dName || m.zaloName || '', zaloName: m.zaloName || '', avatar: m.avatar || null, isAdmin: admins.has(String(m.id)),
          })));
    await ctx.db.prepare('UPDATE zalo_group_scans SET member_count=? WHERE id=?').run(await countMembers(ctx, row.id), row.id);
    if (!r.hasMoreMember) break;
    await sleep(pacing.chunkMs);
  }
  await progress(ctx, row.id, 1);
  if (!await isCancelled(ctx, row.id)) await finish(ctx, row.id, 'completed');
}

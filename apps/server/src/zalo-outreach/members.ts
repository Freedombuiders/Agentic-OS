import type { ServerContext } from '../context.js';
import type { ZgMember, ZgMemberFilter, ZgMemberPage, ZgToCrm, ZgToCrmResult } from '@aios/shared';
import { seqMap } from "../lib/seq.js";

const esc = (s: string) => s.replace(/[%_\\]/g, (c) => '\\' + c);

function where(f: ZgMemberFilter): { sql: string; having: string; p: Record<string, unknown> } {
  const p: Record<string, unknown> = { a: f.accountId };
  let sql = 'm.account_id=@a AND m.uid<>@a';
  if (f.groupId) { sql += ' AND m.group_id=@g'; p.g = f.groupId; }
  const q = f.q?.trim();
  if (q) { sql += " AND (m.name LIKE @q ESCAPE '\\' OR m.zalo_name LIKE @q ESCAPE '\\' OR m.uid LIKE @q ESCAPE '\\')"; p.q = `%${esc(q)}%`; }
  const h: string[] = [];
  const fr = 'EXISTS (SELECT 1 FROM zalo_friends z WHERE z.account_id=@a AND z.uid=m.uid)';
  if (f.friend === 'yes') h.push(fr); else if (f.friend === 'no') h.push(`NOT ${fr}`);
  if (f.admin === 'yes') h.push('MAX(m.is_admin)=1'); else if (f.admin === 'no') h.push('MAX(m.is_admin)=0');
  return { sql, having: h.length ? 'HAVING ' + h.join(' AND ') : '', p };
}

export async function listMembers(ctx: ServerContext, f: ZgMemberFilter): Promise<ZgMemberPage> {
  const w = where(f);
  const db = ctx.db;
  const total = ((await db.prepare(`SELECT COUNT(*) AS n FROM (SELECT m.uid FROM zalo_scan_members m WHERE ${w.sql} GROUP BY m.uid ${w.having}) t`).get(w.p)) as { n: number }).n;
  const rows = (await db.prepare(`SELECT m.uid, MAX(m.name) AS name, MAX(m.zalo_name) AS zalo_name, MAX(m.avatar) AS avatar, MAX(m.is_admin) AS is_admin, MAX(m.last_seen) AS last_seen,
      EXISTS (SELECT 1 FROM zalo_friends z WHERE z.account_id=@a AND z.uid=m.uid) AS is_friend,
      EXISTS (SELECT 1 FROM crm_contacts c WHERE c.external_id='zalo:'||m.uid AND c.deleted_at IS NULL) AS in_crm
    FROM zalo_scan_members m WHERE ${w.sql} GROUP BY m.uid ${w.having}
    ORDER BY CASE WHEN MAX(m.name)='' THEN 1 ELSE 0 END, MAX(m.name) COLLATE NOCASE, m.uid LIMIT @lim OFFSET @off`)
      .all({ ...w.p, lim: f.pageSize, off: (f.page - 1) * f.pageSize })) as any[];
  const gstmt = db.prepare(`SELECT m.group_id AS id, COALESCE(NULLIF(g.name,''), NULLIF(l.name,''), m.group_id) AS name FROM zalo_scan_members m
    LEFT JOIN zalo_groups g ON g.account_id=m.account_id AND g.group_id=m.group_id
    LEFT JOIN zalo_scan_link_groups l ON l.account_id=m.account_id AND l.group_id=m.group_id
    WHERE m.account_id=? AND m.uid=? ORDER BY name COLLATE NOCASE`);
  const members: ZgMember[] = await seqMap(rows, async (r) => ({
        uid: r.uid, name: r.name, zaloName: r.zalo_name, avatar: r.avatar ?? null, isFriend: !!r.is_friend, isAdmin: !!r.is_admin,
        groups: (await gstmt.all(f.accountId, r.uid)) as { id: string; name: string }[], inCrm: !!r.in_crm, lastSeen: r.last_seen,
      }));
  return { members, total };
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export async function exportCsv(ctx: ServerContext, f: ZgMemberFilter): Promise<string> {
  const lines = [['uid', 'tên', 'tên Zalo', 'là bạn', 'quản trị', 'nhóm'].join(',')];
  for (let page = 1; ; page++) {
    const { members } = await listMembers(ctx, { ...f, page, pageSize: 500 });
    for (const m of members) lines.push([m.uid, m.name, m.zaloName, m.isFriend ? 'có' : 'không', m.isAdmin ? 'có' : 'không', m.groups.map((g) => g.name).join('; ')].map(csvCell).join(','));
    if (members.length < 500) break;
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}

export async function addToCrm(ctx: ServerContext, input: ZgToCrm): Promise<ZgToCrmResult> {
  const db = ctx.db;
  const tags = JSON.stringify([...new Set(['zalo-nhom', ...input.tags])]);
  const info = db.prepare("SELECT MAX(name) AS name, MAX(zalo_name) AS zn FROM zalo_scan_members WHERE account_id=? AND uid=?");
  const exists = db.prepare("SELECT 1 FROM crm_contacts WHERE external_id=?");
  const ins = db.prepare("INSERT INTO crm_contacts (name, zalo, source, tags, external_id) VALUES (?, ?, 'Quét nhóm Zalo', ?, ?)");
  let created = 0;
  let skipped = 0;
  await db.transaction(async () => {
        for (const uid of new Set(input.uids)) {
          const ext = `zalo:${uid}`;
          const m = (await info.get(input.accountId, uid)) as { name: string | null; zn: string | null };
          if (await exists.get(ext) || m.name === null && m.zn === null) { skipped++; continue; }
          await ins.run(m.name || m.zn || `Zalo ${uid}`, uid, tags, ext);
          created++;
        }
      })();
  return { created, skipped };
}

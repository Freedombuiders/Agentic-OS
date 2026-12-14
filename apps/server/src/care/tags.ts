// Thẻ hội thoại, mẫu trả lời nhanh và meta Pancake cho hộp thư Chăm sóc (bảng ở migration 0007_care_tags_pancake).
import type { CarePancakeMeta, CareQuickReply, CareTag, CareThreadTag } from '@aios/shared';
import type { ServerContext } from '../context.js';

export interface ThreadExtras { tags: CareThreadTag[]; pancake: CarePancakeMeta | null }

const parseArr = (s: string | null | undefined): string[] => {
  try { const a = JSON.parse(s ?? '[]') as unknown; return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
};

/** Thẻ + meta Pancake của nhiều thread (id zalo_threads) trong hai câu truy vấn. */
export async function threadExtras(ctx: ServerContext, threadIds: number[]): Promise<Map<number, ThreadExtras>> {
  const out = new Map<number, ThreadExtras>();
  if (!threadIds.length) return out;
  for (const id of threadIds) out.set(Number(id), { tags: [], pancake: null });
  const ids = JSON.stringify(threadIds);
  const tagRows = (await ctx.db.prepare(
    `SELECT tt.thread_id, t.id, t.name, t.color FROM care_thread_tags tt JOIN care_tags t ON t.id=tt.tag_id
     WHERE tt.thread_id IN (SELECT value::bigint FROM json_array_elements_text(?::json)) ORDER BY t.position, t.id`,
  ).all(ids)) as { thread_id: number; id: number; name: string; color: string | null }[];
  for (const r of tagRows) out.get(Number(r.thread_id))?.tags.push({ id: Number(r.id), name: r.name, color: r.color });
  const pk = (await ctx.db.prepare(
    `SELECT * FROM pancake_threads WHERE thread_id IN (SELECT value::bigint FROM json_array_elements_text(?::json))`,
  ).all(ids)) as { thread_id: number; account_id: string; conversation_id: string; assignee_ids: string; unread_count: number; last_sent_by: string | null; has_phone: number; post_id: string | null; ad_ids: string }[];
  if (pk.length) {
    const staff = (await ctx.db.prepare(
      'SELECT account_id, user_id, name FROM pancake_staff WHERE account_id IN (SELECT DISTINCT value FROM json_array_elements_text(?::json))',
    ).all(JSON.stringify([...new Set(pk.map((r) => r.account_id))]))) as { account_id: string; user_id: string; name: string }[];
    const names = new Map(staff.map((s) => [`${s.account_id}|${s.user_id}`, s.name]));
    for (const r of pk) {
      let lastSentBy: string | null = null;
      try { const l = r.last_sent_by ? JSON.parse(r.last_sent_by) as { admin_name?: string; name?: string } : null; lastSentBy = l?.admin_name || l?.name || null; } catch { /* bỏ */ }
      const e = out.get(Number(r.thread_id));
      if (e) e.pancake = {
        conversationId: r.conversation_id,
        assignees: parseArr(r.assignee_ids).map((id) => ({ id, name: names.get(`${r.account_id}|${id}`) ?? id.slice(0, 8) })),
        unreadOnPancake: Number(r.unread_count) || 0,
        lastSentBy,
        hasPhone: !!r.has_phone,
        postId: r.post_id,
        adIds: parseArr(r.ad_ids),
      };
    }
  }
  return out;
}

/** Id thread có thẻ này (lọc danh sách hội thoại). */
export async function threadIdsWithTag(ctx: ServerContext, tagId: number): Promise<Set<number>> {
  const rows = (await ctx.db.prepare('SELECT thread_id FROM care_thread_tags WHERE tag_id=?').all(tagId)) as { thread_id: number }[];
  return new Set(rows.map((r) => Number(r.thread_id)));
}

const toTag = (r: any): CareTag => ({ id: Number(r.id), accountId: r.account_id, name: r.name, color: r.color, description: r.description ?? '', source: r.source === 'pancake' ? 'pancake' : 'local', archived: !!r.archived });

export async function listTags(ctx: ServerContext, accountId?: string | null): Promise<CareTag[]> {
  const rows = accountId
    ? await ctx.db.prepare('SELECT * FROM care_tags WHERE account_id=? ORDER BY position, id').all(accountId)
    : await ctx.db.prepare('SELECT * FROM care_tags ORDER BY account_id, position, id').all();
  return (rows as any[]).map(toTag);
}

export async function createLocalTag(ctx: ServerContext, v: { accountId: string; name: string; color?: string | null }): Promise<CareTag> {
  const pos = ((await ctx.db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM care_tags WHERE account_id=?').get(v.accountId)) as { n: number }).n;
  const r = await ctx.db.prepare("INSERT INTO care_tags (account_id, source, name, color, position) VALUES (?, 'local', ?, ?, ?)").run(v.accountId, v.name, v.color ?? null, pos);
  return toTag(await ctx.db.prepare('SELECT * FROM care_tags WHERE id=?').get(r.lastInsertRowid));
}

const toQuickReply = (r: any): CareQuickReply => {
  let parts: CareQuickReply['parts'] = [];
  try { parts = JSON.parse(r.parts_json ?? '[]'); } catch { /* bỏ */ }
  if (!parts.length && r.text) parts = [{ text: r.text, images: [], files: [] }];
  return { id: Number(r.id), accountId: r.account_id ?? null, source: r.source === 'pancake' ? 'pancake' : 'local', shortcut: r.shortcut ?? '', topic: r.topic ?? '', topicColor: r.topic_color ?? null, text: r.text ?? '', parts };
};

/** Mẫu của một nick (kèm mẫu dùng chung). Không truyền nick = tất cả. */
export async function listQuickReplies(ctx: ServerContext, accountId?: string | null): Promise<CareQuickReply[]> {
  const rows = accountId
    ? await ctx.db.prepare('SELECT * FROM care_quick_replies WHERE account_id=? OR account_id IS NULL ORDER BY (account_id IS NULL), position, id').all(accountId)
    : await ctx.db.prepare('SELECT * FROM care_quick_replies ORDER BY account_id, position, id').all();
  return (rows as any[]).map(toQuickReply);
}

export async function createLocalQuickReply(ctx: ServerContext, v: { accountId: string | null; shortcut: string; topic: string; text: string }): Promise<CareQuickReply> {
  const r = await ctx.db.prepare("INSERT INTO care_quick_replies (account_id, source, shortcut, topic, text, parts_json, position) VALUES (?, 'local', ?, ?, ?, ?, 1000000)")
    .run(v.accountId, v.shortcut, v.topic, v.text, JSON.stringify([{ text: v.text, images: [], files: [] }]));
  return toQuickReply(await ctx.db.prepare('SELECT * FROM care_quick_replies WHERE id=?').get(r.lastInsertRowid));
}

/** Xoá mẫu AIOS tạo (mẫu Pancake sửa trên Pancake). */
export async function deleteLocalQuickReply(ctx: ServerContext, id: number): Promise<boolean> {
  return (await ctx.db.prepare("DELETE FROM care_quick_replies WHERE id=? AND source='local'").run(id)).changes > 0;
}

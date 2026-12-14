// Lưu phần "quanh tin nhắn" của Pancake vào hộp thư Chăm sóc: thẻ, mẫu trả lời nhanh, nhân viên, và meta từng hội thoại
// (người được gán, chưa đọc, id khách, nguồn quảng cáo). Bảng: migration 0007_care_tags_pancake.
import type { ServerContext } from '../context.js';
import { htmlToText } from './normalize.js';
import type { PancakeConversation, PancakePageMeta, PancakeUser } from './client.js';

const nowIso = () => new Date().toISOString();

/** Id thẻ trong hội thoại Pancake: số, chuỗi số, hoặc object {id}. Bỏ null. */
export function tagIdsOf(c: Pick<PancakeConversation, 'tags'>): string[] {
  const out: string[] = [];
  for (const t of c.tags ?? []) {
    const id = t && typeof t === 'object' ? t.id : t;
    if (id !== undefined && id !== null && String(id) !== '') out.push(String(id));
  }
  return [...new Set(out)];
}

/**
 * Ghi thẻ, mẫu trả lời nhanh, chủ đề của page. Thẻ/mẫu Pancake đã bị xoá trên Pancake thì xoá ở AIOS
 * (thẻ: xoá luôn liên kết với hội thoại). Thẻ tạo trong AIOS (source='local') không đụng tới.
 */
export async function savePageMeta(ctx: ServerContext, accountId: string, meta: PancakePageMeta): Promise<{ tags: number; quickReplies: number }> {
  const db = ctx.db;
  const at = nowIso();
  const topics = new Map(meta.topics.map((t) => [String(t.id), t]));
  await db.transaction(async () => {
    const keepTags: string[] = [];
    for (const [i, t] of meta.tags.entries()) {
      if (t?.id === undefined || t.id === null) continue;
      const ext = String(t.id);
      keepTags.push(ext);
      await db.prepare(
        `INSERT INTO care_tags (account_id, source, ext_id, name, color, description, archived, position, updated_at)
         VALUES (?, 'pancake', ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (account_id, ext_id) DO UPDATE SET name=excluded.name, color=excluded.color, description=excluded.description,
           archived=excluded.archived, position=excluded.position, updated_at=excluded.updated_at, source='pancake'`,
      ).run(accountId, ext, (t.text ?? '').trim() || `Thẻ ${ext}`, t.color ?? null, t.description ?? '', t.is_deactive ? 1 : 0, i, at);
    }
    await db.prepare("DELETE FROM care_tags WHERE account_id=? AND source='pancake' AND ext_id NOT IN (SELECT value FROM json_array_elements_text(?::json))").run(accountId, JSON.stringify(keepTags));

    const keepQr: string[] = [];
    for (const [i, q] of meta.quickReplies.entries()) {
      if (!q?.id) continue;
      keepQr.push(String(q.id));
      const parts = (q.messages ?? []).map((m) => ({
        text: m.message ? htmlToText(m.message) : '',
        images: (m.photos ?? []).map((p) => ({ url: p.url ?? null, name: p.name ?? null })).filter((p) => p.url),
        files: (m.files ?? []).map((f) => ({ url: f.url ?? null, name: f.name ?? null })).filter((f) => f.url),
      }));
      const topic = q.topic_id ? topics.get(String(q.topic_id)) : undefined;
      await db.prepare(
        `INSERT INTO care_quick_replies (account_id, source, ext_id, shortcut, topic, topic_color, text, parts_json, position, updated_at)
         VALUES (?, 'pancake', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (account_id, ext_id) DO UPDATE SET shortcut=excluded.shortcut, topic=excluded.topic, topic_color=excluded.topic_color,
           text=excluded.text, parts_json=excluded.parts_json, position=excluded.position, updated_at=excluded.updated_at`,
      ).run(accountId, String(q.id), (q.shortcut ?? '').trim(), topic?.text ?? '', topic?.color ?? null, parts.map((p) => p.text).filter(Boolean).join('\n\n'), JSON.stringify(parts), i, at);
    }
    await db.prepare("DELETE FROM care_quick_replies WHERE account_id=? AND source='pancake' AND ext_id NOT IN (SELECT value FROM json_array_elements_text(?::json))").run(accountId, JSON.stringify(keepQr));
  })();
  return { tags: meta.tags.length, quickReplies: meta.quickReplies.length };
}

/** Nhân viên của page: thay toàn bộ danh sách. */
export async function saveStaff(ctx: ServerContext, accountId: string, users: PancakeUser[]): Promise<void> {
  const db = ctx.db;
  const at = nowIso();
  await db.transaction(async () => {
    await db.prepare('DELETE FROM pancake_staff WHERE account_id=?').run(accountId);
    for (const u of users) {
      if (!u?.id) continue;
      await db.prepare('INSERT INTO pancake_staff (account_id, user_id, name, fb_id, role, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING')
        .run(accountId, String(u.id), u.name ?? '', u.fb_id ?? null, u.role_in_page ?? null, u.status_in_page ?? u.status ?? null, at);
    }
  })();
}

/** Id thread trong app của một hội thoại Pancake (chưa có = chưa đồng bộ tin nào). */
export async function threadIdOf(ctx: ServerContext, accountId: string, conversationId: string): Promise<number | null> {
  const r = (await ctx.db.prepare('SELECT id FROM zalo_threads WHERE account_id=? AND peer_id=?').get(accountId, conversationId)) as { id: number } | undefined;
  return r?.id ?? null;
}

/**
 * Thay các thẻ nguồn Pancake của một thread bằng danh sách id thẻ Pancake (id lạ, chưa có trong care_tags, như thẻ hệ thống âm,
 * chỉ giữ trong pancake_threads.raw_tag_ids). Thẻ AIOS tự tạo (source='local') giữ nguyên.
 */
export async function applyPancakeTags(ctx: ServerContext, accountId: string, threadId: number, extIds: string[]): Promise<void> {
  const db = ctx.db;
  await db.prepare(
    `DELETE FROM care_thread_tags WHERE thread_id=? AND tag_id IN (SELECT id FROM care_tags WHERE account_id=? AND source='pancake')
       AND tag_id NOT IN (SELECT id FROM care_tags WHERE account_id=? AND ext_id IN (SELECT value FROM json_array_elements_text(?::json)))`,
  ).run(threadId, accountId, accountId, JSON.stringify(extIds));
  await db.prepare(
    `INSERT INTO care_thread_tags (thread_id, tag_id) SELECT ?, id FROM care_tags
       WHERE account_id=? AND ext_id IN (SELECT value FROM json_array_elements_text(?::json)) ON CONFLICT DO NOTHING`,
  ).run(threadId, accountId, JSON.stringify(extIds));
}

/**
 * Ghi meta một hội thoại từ danh sách hội thoại Pancake (hoặc webhook 'conversation'). Thread chưa có trong app thì bỏ qua.
 * version (webhook): bản cũ hơn bản đã ghi thì bỏ.
 */
export async function saveConversationMeta(ctx: ServerContext, accountId: string, c: PancakeConversation & { version?: number | null }): Promise<boolean> {
  const threadId = await threadIdOf(ctx, accountId, c.id);
  if (!threadId) return false;
  const db = ctx.db;
  const old = (await db.prepare('SELECT version FROM pancake_threads WHERE thread_id=?').get(threadId)) as { version: number | null } | undefined;
  if (c.version != null && old?.version != null && Number(old.version) >= Number(c.version)) return false;
  const tagIds = c.tags === undefined ? null : tagIdsOf(c);
  const customer = c.customers?.[0];
  await db.prepare(
    `INSERT INTO pancake_threads (thread_id, account_id, conversation_id, customer_id, psid, assignee_ids, unread_count, seen, last_sent_by, has_phone, post_id, ad_ids, raw_tag_ids, pk_updated_at, last_customer_at, version, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (thread_id) DO UPDATE SET
       customer_id=COALESCE(excluded.customer_id, pancake_threads.customer_id),
       psid=COALESCE(excluded.psid, pancake_threads.psid),
       assignee_ids=CASE WHEN ? THEN excluded.assignee_ids ELSE pancake_threads.assignee_ids END,
       unread_count=CASE WHEN ? THEN excluded.unread_count ELSE pancake_threads.unread_count END,
       seen=CASE WHEN ? THEN excluded.seen ELSE pancake_threads.seen END,
       last_sent_by=COALESCE(excluded.last_sent_by, pancake_threads.last_sent_by),
       has_phone=CASE WHEN ? THEN excluded.has_phone ELSE pancake_threads.has_phone END,
       post_id=COALESCE(excluded.post_id, pancake_threads.post_id),
       ad_ids=CASE WHEN ? THEN excluded.ad_ids ELSE pancake_threads.ad_ids END,
       raw_tag_ids=CASE WHEN ? THEN excluded.raw_tag_ids ELSE pancake_threads.raw_tag_ids END,
       pk_updated_at=COALESCE(excluded.pk_updated_at, pancake_threads.pk_updated_at),
       last_customer_at=COALESCE(excluded.last_customer_at, pancake_threads.last_customer_at),
       version=COALESCE(excluded.version, pancake_threads.version),
       synced_at=excluded.synced_at`,
  ).run(
    threadId, accountId, c.id, customer?.id ?? null, c.from_psid ?? customer?.fb_id ?? null,
    JSON.stringify(c.assignee_ids ?? []), c.unread_count ?? (c.seen === false ? 1 : 0), c.seen === false ? 0 : 1,
    c.last_sent_by ? JSON.stringify(c.last_sent_by) : null, c.has_phone ? 1 : 0, c.post_id ?? null, JSON.stringify(c.ad_ids ?? []),
    JSON.stringify(tagIds ?? []), c.updated_at ?? null, c.last_customer_interactive_at ?? null, c.version ?? null, nowIso(),
    c.assignee_ids !== undefined, c.unread_count !== undefined || c.seen !== undefined, c.seen !== undefined, c.has_phone !== undefined,
    c.ad_ids !== undefined, tagIds !== null,
  );
  if (tagIds !== null) await applyPancakeTags(ctx, accountId, threadId, tagIds);
  return true;
}

/** Id khách Pancake đã lưu của hội thoại (token tài khoản cần nó để đọc tin). */
export async function storedCustomerId(ctx: ServerContext, accountId: string, conversationId: string): Promise<string | null> {
  const r = (await ctx.db.prepare('SELECT customer_id FROM pancake_threads WHERE account_id=? AND conversation_id=?').get(accountId, conversationId)) as { customer_id: string | null } | undefined;
  return r?.customer_id ?? null;
}

// Đăng bài LinkedIn qua Composio (toolkit linkedin, kết nối của chủ ở Composio). docs/LINKEDIN.md
// Chỉ bài chữ (link dán trong bài): lệnh LINKEDIN_CREATE_LINKED_IN_POST của Composio không nhận ảnh/video.
import type { ServerContext } from '../context.js';
import { ComposioError, type ComposioClient } from '../composio/client.js';
import { getComposioService } from '../composio/service.js';
import { updateContent } from '../mcp/content.js';
import { setPublication } from '../kane/jobs.js';
import { settingsOf } from '../pg/settings.js';

export class LinkedInError extends Error {}

export const LINKEDIN_MAX_CHARS = 3000;
export const LINKEDIN_VISIBILITIES = ['PUBLIC', 'CONNECTIONS'] as const;
export type LinkedInVisibility = (typeof LINKEDIN_VISIBILITIES)[number];

const K_DEFAULT = 'linkedin.default_account';
const PROFILE_TTL_MS = 30 * 60_000;

export interface LinkedInAccount {
  id: string;
  name: string;
  headline: string | null;
  profileUrl: string | null;
  authorUrn: string;
}

export interface LinkedInPostRow {
  id: number; postUrn: string | null; url: string | null; accountId: string; authorName: string | null;
  text: string; visibility: string; status: string; error: string | null; contentId: string | null; kaneJobId: string | null;
  source: string; createdAt: string; deletedAt: string | null;
}

/** Thay được trong test. Mặc định lấy client + user_id từ Composio của AIOS. */
export interface LinkedInDeps {
  client?: ComposioClient | null;
  userIdOf?: (connectedAccountId: string) => Promise<string | undefined>;
  now?: () => Date;
}

function resolve(ctx: ServerContext, deps: LinkedInDeps) {
  const svc = getComposioService(ctx);
  const client = deps.client !== undefined ? deps.client : svc.client();
  if (!client) throw new LinkedInError('Chưa nhập API key Composio ở AIOS › Cài đặt, nên chưa đăng LinkedIn được.');
  const userIdOf = deps.userIdOf ?? ((id: string) => svc.accountUserId(client, id));
  return { client, userIdOf, now: deps.now ?? (() => new Date()) };
}

/**
 * Commentary của Posts API là "little text": các ký tự dưới đây phải thoát bằng "\", không thì LinkedIn cắt bài
 * ngay tại ký tự đó. Giữ "#" để hashtag vẫn bấm được.
 */
export function toLittleText(s: string): string {
  return s.replace(/[\\|{}[\]()<>*_~@]/g, (c) => `\\${c}`);
}

export const postUrl = (urn: string) => `https://www.linkedin.com/feed/update/${urn}/`;

const URN_RE = /urn:li:(?:share|ugcPost):\d+/;
/** Mã bài trong kết quả Composio (x_restli_id, share_id hoặc bất kỳ chỗ nào có urn). */
export function parsePostUrn(data: unknown): string | null {
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>;
    for (const k of ['x_restli_id', 'share_id', 'id']) {
      const v = d[k];
      if (typeof v === 'string' && URN_RE.test(v)) return v.match(URN_RE)![0];
    }
  }
  return JSON.stringify(data ?? null).match(URN_RE)?.[0] ?? null;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
function profileOf(id: string, data: unknown): LinkedInAccount | null {
  const d = (data && typeof data === 'object' ? ((data as { response_dict?: unknown }).response_dict ?? data) : {}) as Record<string, unknown>;
  const authorUrn = str(d.author_id) ?? (str(d.sub) ? `urn:li:person:${d.sub}` : null) ?? (str(d.id) ? `urn:li:person:${d.id}` : null);
  if (!authorUrn) return null;
  const name = str(d.name) ?? ([str(d.localizedFirstName) ?? str(d.given_name), str(d.localizedLastName) ?? str(d.family_name)].filter(Boolean).join(' ') || 'LinkedIn');
  const vanity = str(d.vanityName);
  return { id, name, headline: str(d.localizedHeadline), profileUrl: str(d.profileUrl) ?? (vanity ? `https://www.linkedin.com/in/${vanity}` : null), authorUrn };
}

const cache = new WeakMap<ServerContext, Map<string, { at: number; p: LinkedInAccount }>>();

/** Tài khoản LinkedIn đang hoạt động trên Composio, mỗi người một dòng (nối trùng thì giữ kết nối mới nhất). */
export async function listAccounts(ctx: ServerContext, deps: LinkedInDeps = {}): Promise<{ accounts: LinkedInAccount[]; defaultAccountId: string | null; errors: string[] }> {
  const { client, userIdOf, now } = resolve(ctx, deps);
  const raw = (await client.listConnectedAccounts(['linkedin']))
    .filter((a) => String(a.toolkit?.slug ?? 'linkedin').toLowerCase() === 'linkedin' && String(a.status ?? '').toUpperCase() === 'ACTIVE')
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
  let mem = cache.get(ctx);
  if (!mem) { mem = new Map(); cache.set(ctx, mem); }
  const accounts: LinkedInAccount[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const a of raw) {
    const id = String(a.id);
    let p = mem.get(id);
    if (!p || now().getTime() - p.at > PROFILE_TTL_MS) {
      try {
        const prof = profileOf(id, await client.execute('LINKEDIN_GET_MY_INFO', {}, { connectedAccountId: id, userId: await userIdOf(id) }));
        if (!prof) { errors.push(`${id}: không đọc được hồ sơ LinkedIn.`); continue; }
        p = { at: now().getTime(), p: prof };
        mem.set(id, p);
      } catch (e) {
        errors.push(`${id}: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
    }
    if (seen.has(p.p.authorUrn)) continue;
    seen.add(p.p.authorUrn);
    accounts.push(p.p);
  }
  const saved = (settingsOf(ctx.db).get(K_DEFAULT) ?? undefined);
  const defaultAccountId = accounts.find((x) => x.id === saved)?.id ?? accounts[0]?.id ?? null;
  return { accounts, defaultAccountId, errors };
}

function rowOut(r: Record<string, unknown>): LinkedInPostRow {
  return {
    id: r.id as number, postUrn: r.post_urn as string | null, url: r.url as string | null, accountId: r.composio_account_id as string,
    authorName: r.author_name as string | null, text: r.text as string, visibility: r.visibility as string, status: r.status as string,
    error: r.error as string | null, contentId: r.content_id as string | null, kaneJobId: r.kane_job_id as string | null,
    source: r.source as string, createdAt: r.created_at as string, deletedAt: r.deleted_at as string | null,
  };
}

export async function listPosts(ctx: ServerContext, limit = 20): Promise<LinkedInPostRow[]> {
  return ((await ctx.db.prepare('SELECT * FROM linkedin_posts ORDER BY id DESC LIMIT ?').all(limit)) as Record<string, unknown>[]).map(rowOut);
}

export interface PublishInput {
  text: string;
  visibility?: LinkedInVisibility;
  accountId?: string;
  contentId?: string;
  kaneJobId?: string;
}
export type PublishResult =
  | { ok: true; postUrn: string; url: string; account: string; visibility: LinkedInVisibility; warnings: string[] }
  | { ok: false; error: string; existingUrl?: string; warnings: string[] };

export async function publish(ctx: ServerContext, input: PublishInput, source: 'bot' | 'owner', deps: LinkedInDeps = {}): Promise<PublishResult> {
  const text = input.text.trim();
  if (!text) return { ok: false, error: 'Bài trống.', warnings: [] };
  if (text.length > LINKEDIN_MAX_CHARS) return { ok: false, error: `Bài dài ${text.length} ký tự, LinkedIn cho tối đa ${LINKEDIN_MAX_CHARS}. Rút gọn rồi gửi lại.`, warnings: [] };
  const visibility = input.visibility ?? 'PUBLIC';
  const { client, userIdOf, now } = resolve(ctx, deps);
  const { accounts, defaultAccountId, errors } = await listAccounts(ctx, { ...deps, client });
  const acc = accounts.find((a) => a.id === (input.accountId ?? defaultAccountId));
  if (!acc) {
    const why = input.accountId ? `Không có tài khoản LinkedIn ${input.accountId} đang hoạt động.` : 'Chưa có tài khoản LinkedIn nào đang hoạt động trên Composio.';
    return { ok: false, error: `${why} Chủ nối LinkedIn ở AIOS › Cài đặt › Composio.${errors.length ? ` Lỗi: ${errors.join('; ')}` : ''}`, warnings: [] };
  }

  const at = now().toISOString();
  const insert = async (o: { urn: string | null; url: string | null; status: string; error: string | null }) =>
    await ctx.db.prepare(`INSERT INTO linkedin_posts (post_urn, url, composio_account_id, author_urn, author_name, text, visibility, status, error, content_id, kane_job_id, source, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .run(o.urn, o.url, acc.id, acc.authorUrn, acc.name, text, visibility, o.status, o.error, input.contentId ?? null, input.kaneJobId ?? null, source, at);

  const warnings: string[] = [];
  const markKane = async (p: Parameters<typeof setPublication>[3]) => {
    if (!input.kaneJobId) return;
    try { await setPublication(ctx, input.kaneJobId, 'linkedin', p, true); } catch (e) { warnings.push(`Không ghi được vào việc Kane ${input.kaneJobId}: ${e instanceof Error ? e.message : e}`); }
  };

  let data: unknown;
  try {
    data = await client.execute('LINKEDIN_CREATE_LINKED_IN_POST', {
      author: acc.authorUrn, commentary: toLittleText(text), visibility, lifecycleState: 'PUBLISHED',
    }, { connectedAccountId: acc.id, userId: await userIdOf(acc.id) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const dup = /duplicate of (urn:li:(?:share|ugcPost):\d+)/i.exec(msg)?.[1];
    const error = dup ? 'LinkedIn báo bài này trùng với một bài đã có, nên không đăng lại.' : `LinkedIn/Composio báo lỗi: ${msg}`;
    await insert({ urn: null, url: null, status: 'failed', error });
    await markKane({ status: 'failed', error: error.slice(0, 500) });
    ctx.log(`linkedin: đăng lỗi (${msg})`);
    if (!(e instanceof ComposioError) && !dup) throw e;
    return { ok: false, error, ...(dup ? { existingUrl: postUrl(dup) } : {}), warnings };
  }

  const urn = parsePostUrn(data);
  if (!urn) {
    // Đăng có thể đã lên nhưng không có mã bài: không gửi lại để tránh đăng trùng.
    const error = 'Composio báo thành công nhưng không trả mã bài. Đừng đăng lại; nhờ chủ kiểm trang LinkedIn.';
    await insert({ urn: null, url: acc.profileUrl, status: 'posted', error });
    warnings.push(error);
    await markKane({ status: 'posted', url: acc.profileUrl ? `${acc.profileUrl}/recent-activity/all/` : null, account: acc.name, postedAt: at });
    return { ok: true, postUrn: '', url: acc.profileUrl ?? '', account: acc.name, visibility, warnings };
  }
  const url = postUrl(urn);
  await insert({ urn, url, status: 'posted', error: null });
  ctx.log(`linkedin: đã đăng ${urn} (${source})`);

  if (input.contentId) {
    try { await updateContent(ctx, input.contentId, { status: 'published', externalPostId: urn, permalink: url, publishedAt: at }); }
    catch (e) { warnings.push(`Không cập nhật được nội dung ${input.contentId}: ${e instanceof Error ? e.message : e}`); }
  }
  await markKane({ status: 'posted', url, account: acc.name, postedAt: at });
  return { ok: true, postUrn: urn, url, account: acc.name, visibility, warnings };
}

/** Chỉ xoá bài do AIOS đăng (có trong linkedin_posts). */
export async function removePost(ctx: ServerContext, postUrn: string, deps: LinkedInDeps = {}): Promise<{ ok: boolean; error?: string }> {
  const r = (await ctx.db.prepare("SELECT * FROM linkedin_posts WHERE post_urn = ? AND status = 'posted'").get(postUrn)) as Record<string, unknown> | undefined;
  if (!r) return { ok: false, error: 'Chỉ xoá được bài do AIOS đăng và còn trên LinkedIn. Xem linkedin_accounts › recentPosts.' };
  const { client, userIdOf, now } = resolve(ctx, deps);
  const acct = String(r.composio_account_id);
  try {
    await client.execute('LINKEDIN_DELETE_LINKED_IN_POST', { share_id: postUrn.split(':').pop() }, { connectedAccountId: acct, userId: await userIdOf(acct) });
  } catch (e) {
    if (e instanceof ComposioError) return { ok: false, error: `LinkedIn/Composio báo lỗi: ${e.message}` };
    throw e;
  }
  await ctx.db.prepare("UPDATE linkedin_posts SET status = 'deleted', deleted_at = ? WHERE id = ?").run(now().toISOString(), r.id);
  ctx.log(`linkedin: đã xoá ${postUrn}`);
  return { ok: true };
}

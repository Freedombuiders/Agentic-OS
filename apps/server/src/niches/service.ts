// Ngách nghiên cứu dùng chung cho nhiều brand (docs/NICHES.md).
// Kênh Dream 100 thuộc một ngách (dream_channels.niche_id); brand theo dõi ngách qua hồ sơ Brain (brand.nicheIds).
// Hai brand cùng lấy một video gốc: AIOS ghi lại và cảnh báo khi còn trong khoảng giãn cách của ngách.
import type { IdeaUse, Niche, NicheInput, NicheSummary } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { safeCatalog } from '../channels/profiles.js';
import { slugify } from '../products/brain.js';
import { seqFilter } from "../lib/seq.js";

export class NicheError extends Error {
  constructor(message: string, readonly status: 400 | 404 | 409 = 400) { super(message); }
}

interface NicheRow { id: string; name: string; description: string; owner: string; spacing_days: number; created_at: string; updated_at: string }

/** Giãn cách khi video gốc không thuộc ngách nào. */
export const DEFAULT_SPACING_DAYS = 7;
const DAY = 86_400_000;

const toNiche = (r: NicheRow): Niche => ({
  id: r.id, name: r.name, description: r.description, owner: r.owner, spacingDays: r.spacing_days, createdAt: r.created_at, updatedAt: r.updated_at,
});

async function brandsFollowing(ctx: ServerContext): Promise<Map<string, Array<{ id: string; name: string }>>> {
  const m = new Map<string, Array<{ id: string; name: string }>>();
  for (const b of (await safeCatalog(ctx)).catalog.brands) for (const n of b.nicheIds) m.set(n, [...(m.get(n) ?? []), { id: b.id, name: b.name }]);
  return m;
}

export async function getNiche(ctx: ServerContext, id: string): Promise<Niche | null> {
  const r = (await ctx.db.prepare('SELECT * FROM niches WHERE id = ?').get(id)) as NicheRow | undefined;
  return r ? toNiche(r) : null;
}

export async function listNiches(ctx: ServerContext): Promise<NicheSummary[]> {
  const rows = (await ctx.db.prepare(`SELECT n.*,
      (SELECT COUNT(*) FROM dream_channels c WHERE c.niche_id = n.id AND c.hidden = 0) channel_count,
      (SELECT COUNT(*) FROM dream_videos v JOIN dream_channels c ON c.id = v.channel_id WHERE c.niche_id = n.id) video_count
    FROM niches n ORDER BY n.name`).all()) as Array<NicheRow & { channel_count: number; video_count: number }>;
  const brands = await brandsFollowing(ctx);
  return rows.map((r) => ({ ...toNiche(r), channelCount: r.channel_count, videoCount: r.video_count, brands: brands.get(r.id) ?? [] }));
}

export async function createNiche(ctx: ServerContext, input: NicheInput): Promise<Niche> {
  const base = slugify(input.name) || 'ngach';
  let id = base;
  for (let i = 2; await getNiche(ctx, id); i++) id = `${base}-${i}`;
  const now = new Date().toISOString();
  await ctx.db.prepare('INSERT INTO niches (id, name, description, owner, spacing_days, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(id, input.name, input.description, input.owner, input.spacingDays, now, now);
  return (await getNiche(ctx, id))!;
}

export async function updateNiche(ctx: ServerContext, id: string, patch: Partial<NicheInput>): Promise<Niche> {
  const cur = await getNiche(ctx, id);
  if (!cur) throw new NicheError('Không có ngách này.', 404);
  const next = { ...cur, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as Niche;
  await ctx.db.prepare('UPDATE niches SET name = ?, description = ?, owner = ?, spacing_days = ?, updated_at = ? WHERE id = ?')
        .run(next.name, next.description, next.owner, next.spacingDays, new Date().toISOString(), id);
  return (await getNiche(ctx, id))!;
}

/** Xoá ngách: kênh Dream của ngách trở về "chưa xếp ngách". Brand còn theo dõi thì không xoá (hồ sơ Brain sẽ trỏ vào ngách mất). */
export async function deleteNiche(ctx: ServerContext, id: string): Promise<void> {
  if (!await getNiche(ctx, id)) throw new NicheError('Không có ngách này.', 404);
  const following = (await brandsFollowing(ctx)).get(id) ?? [];
  if (following.length) throw new NicheError(`Ngách đang được ${following.map((b) => b.name).join(', ')} theo dõi. Bỏ ngách khỏi các brand đó (Thương hiệu › Định vị) trước khi xoá.`, 409);
  await ctx.db.transaction(async () => {
        await ctx.db.prepare('UPDATE dream_channels SET niche_id = NULL WHERE niche_id = ?').run(id);
        await ctx.db.prepare('DELETE FROM niches WHERE id = ?').run(id);
      })();
}

/** Ngách brand theo dõi (bỏ mã không còn trong bảng). */
export async function nichesOfBrand(ctx: ServerContext, brandId: string): Promise<string[]> {
  const b = (await safeCatalog(ctx)).catalog.brands.find((x) => x.id === brandId);
  if (!b) return [];
  return await seqFilter(b.nicheIds, async (id) => !!await getNiche(ctx, id));
}

/** Gắn hoặc bỏ ngách của một kênh Dream. */
export async function setChannelNiche(ctx: ServerContext, channelId: string, nicheId: string | null): Promise<void> {
  if (nicheId && !await getNiche(ctx, nicheId)) throw new NicheError('Không có ngách này.', 404);
  await ctx.db.prepare('UPDATE dream_channels SET niche_id = ? WHERE id = ?').run(nicheId, channelId);
}

interface UseRow { id: number; video_id: string; brand_id: string; status: string; angle: string | null; created_at: number; spacing: number | null }

/** Brand đã lấy từng video gốc làm ý tưởng. conflict = còn trong khoảng giãn cách của ngách chứa video. */
export async function ideaUses(ctx: ServerContext, videoIds: string[], now = Date.now()): Promise<Map<string, IdeaUse[]>> {
  const out = new Map<string, IdeaUse[]>();
  const ids = [...new Set(videoIds.filter(Boolean))];
  if (!ids.length) return out;
  const names = new Map((await safeCatalog(ctx)).catalog.brands.map((b) => [b.id, b.name]));
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    const rows = (await ctx.db.prepare(`SELECT i.id, i.video_id, i.brand_id, i.status, i.angle, i.created_at, n.spacing_days spacing
      FROM dream_ideas i LEFT JOIN dream_videos v ON v.id = i.video_id LEFT JOIN dream_channels c ON c.id = v.channel_id LEFT JOIN niches n ON n.id = c.niche_id
      WHERE i.brand_id IS NOT NULL AND i.status <> 'discarded' AND i.video_id IN (${chunk.map(() => '?').join(',')})`).all(...chunk)) as UseRow[];
    for (const r of rows) {
      const daysAgo = Math.max(0, Math.floor((now - r.created_at) / DAY));
      const spacing = r.spacing ?? DEFAULT_SPACING_DAYS;
      const use: IdeaUse = { brandId: r.brand_id, brandName: names.get(r.brand_id) ?? r.brand_id, ideaId: r.id, status: r.status, angle: r.angle, daysAgo, conflict: daysAgo < spacing };
      out.set(r.video_id, [...(out.get(r.video_id) ?? []), use]);
    }
  }
  return out;
}

/**
 * Kiểm trước khi brand lấy một video gốc làm ý tưởng. Brand khác đã lấy video này trong khoảng giãn cách và dùng cùng góc
 * thì từ chối (hai kênh cùng ngách đăng cùng một thứ sẽ giành khán giả của nhau). Khác góc thì cho, kèm cảnh báo.
 */
export async function checkIdeaUse(ctx: ServerContext, o: { videoId: string | null; brandId: string | null; angle: string | null }): Promise<{ others: IdeaUse[]; warning: string | null }> {
  if (!o.videoId || !o.brandId) return { others: [], warning: null };
  const others = ((await ideaUses(ctx, [o.videoId])).get(o.videoId) ?? []).filter((u) => u.brandId !== o.brandId);
  const near = others.filter((u) => u.conflict);
  if (!near.length) return { others, warning: null };
  const same = near.filter((u) => o.angle && u.angle === o.angle);
  const list = near.map((u) => `${u.brandName} (${u.daysAgo === 0 ? 'hôm nay' : `${u.daysAgo} ngày trước`}${u.angle ? `, góc ${u.angle}` : ''})`).join('; ');
  if (same.length) throw new NicheError(`Video gốc này vừa được ${list} lấy với cùng góc "${o.angle}". Chọn góc khác hoặc chờ hết khoảng giãn cách của ngách.`, 409);
  return { others, warning: `Video gốc này cũng đang được ${list} dùng. Giữ góc khác, hook khác và đăng lệch ngày để không giành khán giả của nhau.` };
}

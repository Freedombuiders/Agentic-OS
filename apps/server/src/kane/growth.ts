// Tăng trưởng và học: bài thắng (≥ 3× mức nền của chính kênh), bảng xếp hạng kênh, nhân bài sang kênh khác.
import { CHANNEL_GOLD_RATIO, nextSlots, type KaneGrowth, type KaneIdea, type KaneLeaderRow, type KaneWinner, kaneRemixSchema } from '@aios/shared';
import type { z } from 'zod';
import type { ServerContext } from '../context.js';
import { brandOfChannels, listProfiles, safeCatalog } from '../channels/profiles.js';
import { channelBaseline } from './ranking.js';
import { checkBrandChannels, getJob, listPublications } from './jobs.js';
import { createIdea, KaneError, patchIdea } from './store.js';
import { seqFilter } from "../lib/seq.js";

const DAY = 86_400_000;
type Mile = 'h24' | 'h72' | 'd7';
const MILE_OF: Record<string, Mile> = { '24h': 'h24', '3d': 'h72', '7d': 'd7' };

interface PostView {
  jobId: string | null; title: string; url: string | null; postedAt: string | null; views: number; milestone: Mile; hook: string; formatName: string | null;
}

/** Bài của kênh đăng từ sinceIso: bài Kane đã đăng (số đo mốc mới nhất) và bài đồng bộ chưa trùng bài Kane (số đo chụp mới nhất). */
async function channelPosts(ctx: ServerContext, channelId: string, sinceIso: string): Promise<PostView[]> {
  const out: PostView[] = [];
  const urls = new Set<string>();
  const kane = (await ctx.db.prepare(
      `SELECT p.job_id, p.url, p.posted_at, p.hook, p.h24, p.h72, p.d7, j.title, f.name f_name FROM kane_publications p JOIN kane_jobs j ON j.id = p.job_id
       LEFT JOIN kane_formats f ON f.id = j.format_id WHERE p.channel_id = ? AND p.status = 'posted'`,
    ).all(channelId)) as { job_id: string; url: string | null; posted_at: string | null; hook: string; h24: number | null; h72: number | null; d7: number | null; title: string; f_name: string | null }[];
  for (const r of kane) {
    if (r.url) urls.add(r.url);
    if (!r.posted_at || r.posted_at < sinceIso) continue;
    const m: [Mile, number | null][] = [['d7', r.d7], ['h72', r.h72], ['h24', r.h24]];
    const best = m.find(([, v]) => v !== null);
    if (best) out.push({ jobId: r.job_id, title: r.title, url: r.url, postedAt: r.posted_at, views: best[1]!, milestone: best[0], hook: r.hook, formatName: r.f_name });
  }
  const synced = (await ctx.db.prepare(
      `SELECT p.id, p.title, p.text, p.permalink, COALESCE(p.published_at, p.sort_at) at FROM mkt_posts p
      WHERE p.channel_id = ? AND COALESCE(p.published_at, p.sort_at) >= ? AND p.status NOT IN ('scheduled','draft')`,
    ).all(channelId, sinceIso)) as { id: string; title: string | null; text: string; permalink: string | null; at: string }[];
  const snap = ctx.db.prepare('SELECT milestone, age_hours, views FROM mkt_post_metrics WHERE post_id = ? AND views IS NOT NULL ORDER BY captured_at DESC LIMIT 1');
  for (const s of synced) {
    if (s.permalink && urls.has(s.permalink)) continue;
    const m = (await snap.get(s.id)) as { milestone: string | null; age_hours: number | null; views: number } | undefined;
    if (!m) continue;
    const milestone = (m.milestone && MILE_OF[m.milestone]) || ((m.age_hours ?? 0) >= 168 ? 'd7' : (m.age_hours ?? 0) >= 72 ? 'h72' : 'h24');
    out.push({ jobId: null, title: (s.title || s.text.split('\n')[0] || '').slice(0, 100), url: s.permalink, postedAt: s.at, views: m.views, milestone, hook: '', formatName: null });
  }
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function kaneGrowth(ctx: ServerContext, q: { brandId?: string; channelId?: string; days?: number } = {}, now = new Date()): Promise<KaneGrowth> {
  const days = Math.max(1, Math.min(90, Math.round(q.days ?? 7)));
  const { catalog } = await safeCatalog(ctx);
  const owners = await brandOfChannels(ctx, catalog);
  const profiles = await listProfiles(ctx);
  const channels = ((await ctx.db.prepare('SELECT id, platform, name FROM mkt_channels ORDER BY platform, name').all()) as { id: string; platform: string; name: string }[])
    .filter((c) => (owners.has(c.id) || profiles.get(c.id)?.slots.length) && (!q.brandId || owners.get(c.id)?.id === q.brandId) && (!q.channelId || c.id === q.channelId));
  const since = new Date(now.getTime() - days * DAY).toISOString();
  const since7 = new Date(now.getTime() - 7 * DAY).toISOString();
  const since30 = new Date(now.getTime() - 30 * DAY).toISOString();
  const winners: KaneWinner[] = [];
  const leaderboard: KaneLeaderRow[] = [];

  for (const ch of channels) {
    const brand = owners.get(ch.id) ?? null;
    const profile = profiles.get(ch.id);
    const posts30 = await channelPosts(ctx, ch.id, since30);
    const base = await channelBaseline(ctx, ch.id);
    const remix = brand ? await seqFilter(brand.channelIds, async (id) => id !== ch.id && !!await ctx.db.prepare('SELECT 1 FROM mkt_channels WHERE id = ?').get(id)) : [];
    if (base) {
      for (const p of posts30.filter((x) => (x.postedAt ?? '') >= since)) {
        const ratio = round2(p.views / base);
        if (ratio >= CHANNEL_GOLD_RATIO) {
          winners.push({ jobId: p.jobId, title: p.title, channelId: ch.id, channelName: ch.name, platform: ch.platform, url: p.url, views: p.views, ratio, milestone: p.milestone, postedAt: p.postedAt, formatName: p.formatName, hook: p.hook, remixChannelIds: remix });
        }
      }
    }
    const recent = posts30.filter((x) => (x.postedAt ?? '') >= since7);
    const total = recent.reduce((a, p) => a + p.views, 0);
    const ratios = base ? posts30.map((p) => p.views / base) : [];
    const planned = profile ? nextSlots(profile.slots, new Date(now.getTime() - days * DAY), 2000, days + 2).filter((d) => d.getTime() <= now.getTime()).length : 0;
    leaderboard.push({
      channelId: ch.id, name: ch.name, platform: ch.platform, brandId: brand?.id ?? null, brandName: brand?.name ?? null,
      views7d: recent.length ? total : null, baseline: base, lift: base && recent.length ? round2(total / recent.length / base) : null,
      winRate: ratios.length ? round2(ratios.filter((r) => r >= CHANNEL_GOLD_RATIO).length / ratios.length) : null,
      postsPlanned: planned, postsDone: posts30.filter((x) => (x.postedAt ?? '') >= since).length,
    });
  }
  winners.sort((a, b) => b.ratio - a.ratio);
  leaderboard.sort((a, b) => (b.lift ?? -1) - (a.lift ?? -1) || a.name.localeCompare(b.name));
  return { winners: winners.slice(0, 30), leaderboard };
}

/** Nhân bài thắng sang kênh khác: tạo một ý tưởng (shortlist) cùng format và ý đồ, mang tất cả kênh được chọn. */
export async function remixJob(ctx: ServerContext, id: string, input: z.infer<typeof kaneRemixSchema>): Promise<KaneIdea[]> {
  const j = await getJob(ctx, id);
  if (!j.brandId) throw new KaneError('Việc này chưa gắn thương hiệu nên chưa nhân sang kênh khác được.', 409);
  const { ids } = await checkBrandChannels(ctx, j.brandId, input.channelIds);
  const names = (await listPublications(ctx, id)).map((p) => p.channelName ?? p.platform).join(', ');
  const idea = await createIdea(ctx, {
      title: `Remix: ${j.title}`.slice(0, 200),
      summary: `${input.note ? `${input.note}\n\n` : ''}Làm lại bài đã thắng "${j.title}"${names ? ` (đăng ở ${names})` : ''} cho kênh khác: đổi hook và ví dụ hợp chủ đề của từng kênh, giữ cấu trúc đã thắng. Việc gốc ${j.id}.`.slice(0, 2000),
      formatId: j.formatId, eov: j.intent.eov, angle: j.intent.angle, lastDab: j.intent.lastDab, rank: null, hypothesis: j.intent.hypothesis, media: j.media,
      brandId: j.brandId, channelIds: ids, videoId: null,
    }, 'manual');
  return [await patchIdea(ctx, idea.id, { status: 'shortlist' })];
}

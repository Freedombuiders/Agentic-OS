// Lịch theo kênh: bài đã đăng, đã xếp giờ, đang chờ duyệt, lỗi, bài đồng bộ từ nền tảng và khung giờ còn trống.
import { nextSlots, type KaneCalendar, type KaneCalendarChannel, type KaneCalendarItem } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { brandOfChannels, listProfiles, safeCatalog } from '../channels/profiles.js';
import { KaneError } from './store.js';

const DAY = 86_400_000;
const MAX_DAYS = 62;
const minuteKey = (iso: string): string => new Date(iso).toISOString().slice(0, 16);

function parseRange(from?: string, to?: string, now = new Date()): { from: Date; to: Date } {
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const parse = (v: string | undefined, d: Date, endOfDay: boolean): Date => {
    if (!v) return d;
    const t = new Date(v);
    if (Number.isNaN(t.getTime())) throw new KaneError('Khoảng ngày không hợp lệ.');
    // Chỉ có ngày (YYYY-MM-DD) thì tính tới hết ngày đó theo giờ địa phương.
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(t.getFullYear(), t.getMonth(), t.getDate() + (endOfDay ? 1 : 0)) : t;
  };
  const a = parse(from, day0, false);
  const b = parse(to, new Date(a.getTime() + 14 * DAY), true);
  if (b.getTime() <= a.getTime()) throw new KaneError('Ngày kết thúc phải sau ngày bắt đầu.');
  if (b.getTime() - a.getTime() > MAX_DAYS * DAY) throw new KaneError(`Khoảng ngày tối đa ${MAX_DAYS} ngày.`);
  return { from: a, to: b };
}

interface PubJoin { job_id: string; channel_id: string; status: string; slot_at: string | null; posted_at: string | null; url: string | null; title: string; stage: string; created_at: string }

export async function kaneCalendar(ctx: ServerContext, q: { from?: string; to?: string; brandId?: string; ownerId?: string } = {}, now = new Date()): Promise<KaneCalendar> {
  const { from, to } = parseRange(q.from, q.to, now);
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const { catalog } = await safeCatalog(ctx);
  const brands = await brandOfChannels(ctx, catalog);
  const profiles = await listProfiles(ctx);
  const channels = (await ctx.db.prepare('SELECT id, platform, name FROM mkt_channels ORDER BY platform, name').all()) as { id: string; platform: string; name: string }[];
  const inRange = (iso: string | null | undefined): iso is string => !!iso && iso >= fromIso && iso < toIso;
  const rows: KaneCalendarChannel[] = [];
  let openSlots = 0;

  for (const ch of channels) {
    const profile = profiles.get(ch.id);
    const brand = brands.get(ch.id) ?? null;
    if (!brand && !profile?.slots.length) continue;
    if (q.brandId && brand?.id !== q.brandId) continue;
    if (q.ownerId && profile?.ownerId !== q.ownerId) continue;

    const items: KaneCalendarItem[] = [];
    const kaneUrls = new Set<string>();
    const pubs = (await ctx.db.prepare(
          `SELECT p.job_id, p.channel_id, p.status, p.slot_at, p.posted_at, p.url, j.title, j.stage, j.created_at
         FROM kane_publications p JOIN kane_jobs j ON j.id = p.job_id WHERE p.channel_id = ? AND j.stage != 'discarded'`,
        ).all(ch.id)) as PubJoin[];
    for (const p of pubs) {
      if (p.url) kaneUrls.add(p.url);
      const base = { title: p.title, jobId: p.job_id, url: p.url, source: 'kane' as const };
      if (p.status === 'posted') { if (inRange(p.posted_at)) items.push({ ...base, at: p.posted_at, status: 'posted' }); continue; }
      if (p.status === 'failed') { const at = p.slot_at ?? p.created_at; if (inRange(at)) items.push({ ...base, at, status: 'failed' }); continue; }
      if (p.status !== 'pending') continue;
      if ((p.stage === 'approved' || p.stage === 'published') && inRange(p.slot_at)) items.push({ ...base, at: p.slot_at, status: 'scheduled' });
      else if (p.stage === 'review') { const at = p.slot_at ?? now.toISOString(); if (inRange(at)) items.push({ ...base, at, status: 'review' }); }
    }
    const synced = (await ctx.db.prepare(
          `SELECT id, status, title, text, permalink, COALESCE(published_at, scheduled_at, sort_at) at FROM mkt_posts
        WHERE channel_id = ? AND COALESCE(published_at, scheduled_at, sort_at) >= ? AND COALESCE(published_at, scheduled_at, sort_at) < ?`,
        ).all(ch.id, fromIso, toIso)) as { id: string; status: string; title: string | null; text: string; permalink: string | null; at: string }[];
    for (const s of synced) {
      if (s.permalink && kaneUrls.has(s.permalink)) continue;
      const st = s.status.toLowerCase();
      if (st.includes('draft')) continue;
      const status = st.includes('fail') || st.includes('error') ? 'failed' : st.includes('schedul') ? 'scheduled' : 'posted';
      items.push({ at: s.at, status, title: (s.title || s.text.split('\n')[0] || '').slice(0, 100), jobId: null, url: s.permalink, source: 'synced' });
    }

    // Khung giờ trong khoảng: có bài ở khung đó (cùng phút) thì đã đầy, còn lại và chưa qua thì trống.
    const slots = profile ? nextSlots(profile.slots, new Date(from.getTime() - 1), 2000, MAX_DAYS + 2).filter((d) => d.getTime() < to.getTime()) : [];
    const taken = new Set(items.map((i) => minuteKey(i.at)));
    let filled = 0;
    for (const sl of slots) {
      const iso = sl.toISOString();
      if (taken.has(minuteKey(iso))) { filled += 1; continue; }
      if (sl.getTime() > now.getTime()) items.push({ at: iso, status: 'open', title: '', jobId: null, url: null, source: 'slot' });
    }
    openSlots += items.filter((i) => i.status === 'open').length;
    items.sort((a, b) => a.at.localeCompare(b.at));
    rows.push({ channelId: ch.id, name: ch.name, platform: ch.platform, brandId: brand?.id ?? null, brandName: brand?.name ?? null, ownerId: profile?.ownerId ?? null, slots: slots.length, filled, items });
  }

  const ids = new Set(rows.map((r) => r.channelId));
  const approvedUnscheduled = ((await ctx.db.prepare(
      "SELECT p.channel_id FROM kane_publications p JOIN kane_jobs j ON j.id = p.job_id WHERE j.stage = 'approved' AND p.status = 'pending' AND p.slot_at IS NULL",
    ).all()) as { channel_id: string }[]).filter((r) => ids.has(r.channel_id)).length;
  return { from: fromIso, to: toIso, channels: rows, openSlots, approvedUnscheduled };
}

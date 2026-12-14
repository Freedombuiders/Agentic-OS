// Hồ sơ kênh (mkt_channel_profiles) và brand của kênh (hồ sơ Brain, brand.channelIds).
// Dùng chung cho module channels (màn /channels), kane (gói bối cảnh, xếp khung giờ) và MCP channel_brief.
import { channelProfileSchema, type ChannelBrief, type ChannelProfile, type MarketingBrand, type MarketingCatalog } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { workspace } from '../marketing/workspace/store.js';
import { seqMap } from "../lib/seq.js";

interface ProfileRow {
  channel_id: string; topic: string; audience: string; pillars_json: string; language: string; market: string; goal: string;
  persona_id: string | null; look_id: string | null; voice_id: string | null; video_mode: string | null; template_ref: string | null;
  aspect: string; media_json: string; slots_json: string; owner_id: string | null; reviewer_id: string | null; mode: string; notes: string; updated_at: string;
}

const json = <T>(s: string, d: T): T => { try { return JSON.parse(s) as T; } catch { return d; } };

/** Hồ sơ đã lưu, hoặc mặc định nếu chưa lưu. configured cho biết đã lưu chưa. */
export async function getProfile(ctx: ServerContext, channelId: string): Promise<{ profile: ChannelProfile; configured: boolean }> {
  const r = (await ctx.db.prepare('SELECT * FROM mkt_channel_profiles WHERE channel_id = ?').get(channelId)) as ProfileRow | undefined;
  if (!r) return { profile: channelProfileSchema.parse({}), configured: false };
  const parsed = channelProfileSchema.safeParse({
    topic: r.topic, audience: r.audience, pillars: json(r.pillars_json, []), language: r.language, market: r.market ?? 'VN', goal: r.goal,
    personaId: r.persona_id, lookId: r.look_id, voiceId: r.voice_id, videoMode: r.video_mode, templateRef: r.template_ref,
    aspect: r.aspect, media: json(r.media_json, []), slots: json(r.slots_json, []), ownerId: r.owner_id, reviewerId: r.reviewer_id,
    mode: r.mode, notes: r.notes,
  });
  return { profile: parsed.success ? parsed.data : channelProfileSchema.parse({}), configured: true };
}

/** Mọi hồ sơ đã lưu, theo channelId. */
export async function listProfiles(ctx: ServerContext): Promise<Map<string, ChannelProfile>> {
  const ids = (await ctx.db.prepare('SELECT channel_id FROM mkt_channel_profiles').all()) as { channel_id: string }[];
  return new Map(await seqMap(ids, async (r) => [r.channel_id, (await getProfile(ctx, r.channel_id)).profile]));
}

/** Ghi đè toàn bộ hồ sơ (không gồm brand; brand đổi qua hồ sơ Brain). */
export async function saveProfile(ctx: ServerContext, channelId: string, p: ChannelProfile): Promise<ChannelProfile> {
  const v = channelProfileSchema.parse(p);
  await ctx.db.prepare(
        `INSERT INTO mkt_channel_profiles (channel_id, topic, audience, pillars_json, language, market, goal, persona_id, look_id, voice_id, video_mode, template_ref, aspect, media_json, slots_json, owner_id, reviewer_id, mode, notes, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(channel_id) DO UPDATE SET topic=excluded.topic, audience=excluded.audience, pillars_json=excluded.pillars_json, language=excluded.language, market=excluded.market, goal=excluded.goal,
       persona_id=excluded.persona_id, look_id=excluded.look_id, voice_id=excluded.voice_id, video_mode=excluded.video_mode, template_ref=excluded.template_ref, aspect=excluded.aspect,
       media_json=excluded.media_json, slots_json=excluded.slots_json, owner_id=excluded.owner_id, reviewer_id=excluded.reviewer_id, mode=excluded.mode, notes=excluded.notes, updated_at=excluded.updated_at`,
      ).run(channelId, v.topic, v.audience, JSON.stringify(v.pillars), v.language, v.market, v.goal, v.personaId, v.lookId, v.voiceId, v.videoMode, v.templateRef, v.aspect,
        JSON.stringify(v.media), JSON.stringify(v.slots), v.ownerId, v.reviewerId, v.mode, v.notes, new Date().toISOString());
  return v;
}

/** Hồ sơ Brain; lỗi đọc (chưa có kho, ghi chú hỏng) thì trả catalog rỗng để màn kênh vẫn chạy. */
export async function safeCatalog(ctx: ServerContext): Promise<{ catalog: MarketingCatalog; folderId: string | null; hash: string | null }> {
  try {
    const w = await workspace(ctx);
    return { catalog: w.catalog, folderId: w.folderId, hash: w.hash };
  } catch {
    return { catalog: { version: 1, brands: [], personas: [] }, folderId: null, hash: null };
  }
}

/** channelId → brand chứa kênh đó. */
export async function brandOfChannels(ctx: ServerContext, catalogIn?: MarketingCatalog): Promise<Map<string, MarketingBrand>> {
  const catalog = catalogIn ?? (await safeCatalog(ctx)).catalog;
  const m = new Map<string, MarketingBrand>();
  for (const b of catalog.brands) for (const id of b.channelIds) m.set(id, b);
  return m;
}

/** Kênh "của mình": thuộc một brand trong hồ sơ. Chưa gán kênh nào cho brand thì rơi về quy ước cũ (tên có "Tony Hoang"). */
export async function isOwnChannel(ctx: ServerContext, channel: { id: string; name: string }, brandsIn?: Map<string, MarketingBrand>): Promise<boolean> {
  const brands = brandsIn ?? (await brandOfChannels(ctx));
  if (brands.size) return brands.has(channel.id);
  return /tony hoang/i.test(channel.name);
}

interface ChannelRow { id: string; platform: string; name: string; url: string | null }

/** Lớp "kênh" của gói bối cảnh: hồ sơ kênh + nhân vật/diện mạo/giọng (kênh trước, brand sau). baseline do bên gọi điền nếu có. */
export async function channelBrief(ctx: ServerContext, channelId: string, catalogIn?: MarketingCatalog, baseline: number | null = null): Promise<ChannelBrief | null> {
  const catalog = catalogIn ?? (await safeCatalog(ctx)).catalog;
  const ch = (await ctx.db.prepare('SELECT id, platform, name, url FROM mkt_channels WHERE id = ?').get(channelId)) as ChannelRow | undefined;
  if (!ch) return null;
  const { profile } = await getProfile(ctx, channelId);
  const brand = catalog.brands.find((b) => b.channelIds.includes(channelId)) ?? null;
  const personaId = profile.personaId ?? brand?.defaultPersonaId ?? null;
  const persona = personaId ? catalog.personas.find((p) => p.id === personaId) ?? null : null;
  const look = persona ? (profile.lookId ? persona.looks.find((l) => l.id === profile.lookId) : persona.looks.find((l) => l.aspect === profile.aspect) ?? persona.looks[0]) ?? null : null;
  const voiceId = profile.voiceId ?? persona?.voiceByLang?.[profile.language as "vi" | "en"] ?? persona?.defaultVoiceId ?? null;
  const voice = persona && voiceId ? persona.voices.find((v) => v.id === voiceId) ?? null : null;
  return {
    id: ch.id, name: ch.name, platform: ch.platform, url: ch.url,
    topic: profile.topic, audience: profile.audience || brand?.audience || '', pillars: profile.pillars.length ? profile.pillars : brand?.pillars ?? [],
    language: profile.language, market: profile.market, goal: profile.goal, aspect: profile.aspect, media: profile.media, videoMode: profile.videoMode, templateRef: profile.templateRef,
    persona: persona ? { id: persona.id, name: persona.name, identity: persona.identity.slice(0, 2000) } : null,
    look: look ? { id: look.id, name: look.name, kind: look.kind, description: look.description.slice(0, 1000) } : null,
    voice: voice ? { id: voice.id, name: voice.name, provider: voice.provider, voiceId: voice.voiceId } : null,
    mode: profile.mode, baseline,
  };
}

// Dữ liệu dùng chung cho test Kane: kênh, hồ sơ thương hiệu (Brain) và hồ sơ kênh.
import { marketingBrandSchema } from '@aios/shared';
import type { ChannelProfile } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { saveProfile } from '../channels/profiles.js';
import { saveCatalog } from '../marketing/workspace/store.js';

export const CH = { yt: 'youtube:yt1', fb: 'facebook:fb1', fb2: 'facebook:fb2', tt: 'tiktok:tt1', ig: 'instagram:ig1' } as const;
const CHANNELS: Array<[string, string, string]> = [[CH.yt, 'youtube', 'Kênh YT'], [CH.fb, 'facebook', 'Page FB 1'], [CH.fb2, 'facebook', 'Page FB 2'], [CH.tt, 'tiktok', 'TikTok 1'], [CH.ig, 'instagram', 'IG 1']];
export const DISPATCH_CHANNELS = [CH.yt, CH.fb];

/** Kênh + brand "brand-1" chứa mọi kênh trên. Gọi một lần sau makeKit(). */
export async function seedBrand(ctx: ServerContext, brandId = 'brand-1', channelIds: string[] = CHANNELS.map((c) => c[0])): Promise<void> {
  const ins = ctx.db.prepare('INSERT OR IGNORE INTO mkt_channels (id, platform, name, external_id, url) VALUES (?,?,?,?,?)');
  for (const [id, platform, name] of CHANNELS) await ins.run(id, platform, name, id.split(':')[1], `https://${platform}.example/${id.split(':')[1]}`);
  const brand = marketingBrandSchema.parse({ id: brandId, name: 'Brand Một', status: 'active', audience: 'Chủ doanh nghiệp nhỏ', voice: 'Thân thiện', channelIds });
  await saveCatalog(ctx, 'chinh', null, { version: 1, brands: [brand], personas: [] });
}

export async function setProfile(ctx: ServerContext, channelId: string, over: Partial<ChannelProfile>): Promise<void> {
  await saveProfile(ctx, channelId, { topic: '', audience: '', pillars: [], language: 'vi', market: 'VN', goal: '', personaId: null, lookId: null, voiceId: null, videoMode: null, templateRef: null, aspect: '9:16', media: [], slots: [], ownerId: null, reviewerId: null, mode: 'review', notes: '', ...over });
}

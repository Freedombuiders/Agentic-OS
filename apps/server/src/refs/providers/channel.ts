// Nguồn @ "kênh" (Kho video): page/kênh YouTube, TikTok, Instagram, Threads thuộc một thương hiệu hoặc KOL.
import { VL_PLATFORM_LABEL } from '@aios/shared';
import { listBrands, listChannels, listKols } from '../../video-library/service.js';
import type { RefProvider } from '../registry.js';

export const channelProvider: RefProvider = {
  kind: 'kenh',
  label: 'Kênh',
  aliases: ['channel', 'page'],
  async list(ctx) {
    const [chs, brands, kols] = await Promise.all([listChannels(ctx), listBrands(ctx), listKols(ctx)]);
    const owner = (k: string, id: string) => (k === 'brand' ? brands.find((b) => b.id === id)?.name : kols.find((x) => x.id === id)?.name) ?? id;
    return chs.map((c) => ({ id: c.id, name: c.name, summary: `${VL_PLATFORM_LABEL[c.platform]} · ${owner(c.ownerKind, c.ownerId)}`, thumbUrl: null, search: `${c.handle} ${c.platform}` }));
  },
  async detail(ctx, id) {
    return (await listChannels(ctx)).find((c) => c.id === id) ?? null;
  },
  howTo:
    'Kênh sẽ đăng: làm đúng tỉ lệ/độ dài của nền tảng (platform). AIOS chưa tự đăng bài; chủ đăng xong thì ghi link bằng video_post_add (channelId = id này).',
};

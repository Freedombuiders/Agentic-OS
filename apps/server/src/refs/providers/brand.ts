// Nguồn @ "thương hiệu" (catalog Marketing): màu, font, logo, giọng, CTA, quy tắc. Video gắn thương hiệu này khi ghi vào Kho video.
import { listBrands, listKols } from '../../video-library/service.js';
import { refHandle } from '@aios/shared';
import { resolveAsset, workspace } from '../../marketing/workspace/store.js';
import type { RefProvider } from '../registry.js';

export const brandProvider: RefProvider = {
  kind: 'thuong-hieu',
  label: 'Thương hiệu',
  aliases: ['brand', 'th'],
  async list(ctx) {
    return (await listBrands(ctx)).map((b) => ({ id: b.id, name: b.name, summary: b.colors.slice(0, 4).join(' '), thumbUrl: b.logoUrl,
      thumbFile: () => {
        if (!b.logoUrl) return null;
        const params = new URL(b.logoUrl, 'http://localhost').searchParams;
        return resolveAsset(ctx, params.get('folderId') ?? '', params.get('path') ?? '');
      }, search: b.id }));
  },
  async detail(ctx, id) {
    const b = (await workspace(ctx)).catalog.brands.find((x) => x.id === id);
    if (!b) return null;
    return {
      id: b.id, name: b.name, positioning: b.positioning, audience: b.audience, pillars: b.pillars, voice: b.voice, rules: b.rules, cta: b.cta,
      colors: b.colors, font: b.font, logo: b.logo, style: b.style,
      kols: (await listKols(ctx)).filter((k) => b.kolIds.includes(k.id))
        .map((k) => ({ id: k.id, name: k.name, mention: `@${refHandle(k.name)}`, main: k.id === b.defaultKolId })),
    };
  },
  howTo:
    'Thương hiệu của video: dùng colors/font cho chữ trên video, giọng (voice, style) và CTA cho lời thoại, tôn trọng rules (điều không được nói). ' +
    'Logo theo style.brandLevel. kols = KOL AI của thương hiệu: chủ @ thương hiệu mà không @ nhân vật thì dùng KOL main (gọi cast_refs với id đó); chủ @ nhân vật thì nhân vật đó thắng. ' +
    'Khi ghi video vào Kho video (video_register) đặt brandId = id này.',
};

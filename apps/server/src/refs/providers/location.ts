// Nguồn @ "bối cảnh": thư viện bối cảnh (Video Studio › Locations).
import { getLocation, listLocations, locationForBot } from '../../cast/locations.js';
import type { RefProvider } from '../registry.js';

export const locationProvider: RefProvider = {
  kind: 'boi-canh',
  label: 'Bối cảnh',
  aliases: ['location', 'loc', 'bc', 'canh', 'noi'],
  async list(ctx) {
    return (await listLocations(ctx)).map((l) => {
      const img = l.images.find((i) => i.status === 'approved') ?? l.images[0];
      return {
        id: l.id, name: l.name, summary: l.description.slice(0, 120),
        thumbFile: img?.path,
        thumbUrl: img ? `/api/cast/locations/${l.id}/image/${img.ratio.replace(':', 'x')}?v=${encodeURIComponent(l.updatedAt)}` : null,
        search: `${l.description} ${l.notes}`,
      };
    });
  },
  async detail(ctx, id) {
    return locationForBot(await getLocation(ctx, id));
  },
  howTo:
    'Bối cảnh dùng chung cho mọi cảnh quay ở nơi này: truyền tên bối cảnh vào cast_refs {location} (cảnh có nhân vật) để ảnh bối cảnh đã duyệt thành ảnh tham chiếu; ' +
    'cảnh không người thì gửi thẳng ảnh đúng tỉ lệ làm tham chiếu. Chép description/lighting/palette vào prompt, giữ nguyên chi tiết để các cảnh khớp nhau.',
};

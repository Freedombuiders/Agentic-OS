// Nguồn @ "nhân vật": thư viện nhân vật (Video Studio › Characters).
import { CAST_HOW_TO, castForBot, findCast, listCast } from '../../cast/service.js';
import type { RefProvider } from '../registry.js';

export const castProvider: RefProvider = {
  kind: 'nhan-vat',
  label: 'Nhân vật',
  aliases: ['cast', 'character', 'nv', 'avatar'],
  async list(ctx) {
    return (await listCast(ctx)).map((c) => ({
      id: c.id, name: c.name,
      summary: [c.role, c.packComplete ? 'bộ ảnh đủ' : 'bộ ảnh chưa đủ'].filter(Boolean).join(' · '),
      thumbFile: c.imagePath,
      thumbUrl: c.hasImage ? `/api/cast/${c.id}/image?v=${encodeURIComponent(c.updatedAt)}` : null,
      search: `${c.role} ${c.notes}`,
    }));
  },
  async detail(ctx, id) {
    return castForBot(await findCast(ctx, id));
  },
  howTo:
    'Nhân vật trong video: mỗi cảnh có người gọi cast_refs {characters:[tên], shot, outfits?, location?, ratio} lấy ảnh tham chiếu đã duyệt + refsLine ' +
    '(đặt đầu prompt, không tả lại khuôn mặt), giọng lấy voiceBlock. Ảnh vừa tạo/khung đầu clip chấm bằng cast_judge, dưới ngưỡng thì làm lại tối đa 2 lần. ' +
    `Luật thư viện nhân vật: ${CAST_HOW_TO.join(' ')}`,
};

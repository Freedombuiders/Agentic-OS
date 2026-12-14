// Phòng Kế toán không có việc nền định kỳ; lúc khởi động chỉ chép skill vào Kho kiến thức.
import type { Feature } from '../context.js';
import { seedKeToanSkills } from './skills.js';

export const keToanFeature: Feature = {
  name: 'ke-toan',
  async start(ctx) {
    await seedKeToanSkills(ctx);
  },
  stop() {
    /* không có tiến trình nền */
  },
};

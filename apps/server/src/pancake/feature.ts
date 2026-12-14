import type { Feature } from '../context.js';
import { getZaloManager } from '../zalo/registry.js';
import { getPancake, type PancakeService } from './service.js';

let current: PancakeService | null = null;

/** Kênh Pancake: nối vào ZaloManager (gửi tin của nick 'pk:…') rồi chạy đồng bộ nền. Chạy sau zaloFeature (cần wireCare). */
export const pancakeFeature: Feature = {
  name: 'pancake',
  start(ctx) {
    current = getPancake(ctx);
    getZaloManager(ctx).setExternalChannel(current);
    current.start();
  },
  stop() {
    current?.stop();
    current = null;
  },
};

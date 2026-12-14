import type { Feature } from '../context.js';
import { wireCare } from '../care/wire.js';
import { cancelAllBotTimers } from '../care/bot.js';
import { getZaloManager } from './registry.js';

let current: Awaited<ReturnType<typeof getZaloManager>> | null = null;

export const zaloFeature: Feature = {
  name: 'zalo',
  async start(ctx) {
    wireCare(ctx);
    current = getZaloManager(ctx);
    await current.start();
  },
  async stop() {
    cancelAllBotTimers();
    await current?.stop().catch(() => {});
    current = null;
  },
};

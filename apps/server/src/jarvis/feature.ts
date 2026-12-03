import type { Feature } from '../context.js';
import type { JarvisCall } from '@aios/shared';
import { emitJarvis, jarvisSubscriberCount } from './events.js';
import { fetchLiveCall } from './genbot.js';

let timer: NodeJS.Timeout | null = null;
let stopped = true;
let last: string | null = 'init';

const sig = (c: JarvisCall | null) => (c ? `${c.callId ?? ''}|${c.botId ?? ''}` : null);

export const jarvisFeature: Feature = {
  name: 'jarvis',
  start(ctx) {
    stopped = false;
    last = 'init';
    const tick = async () => {
      if (stopped) return;
      try {
        const call = await fetchLiveCall(ctx);
        const s = sig(call);
        if (s !== last) {
          const first = last === 'init';
          last = s;
          if (!(first && !call)) emitJarvis({ type: 'call', call });
        }
      } catch {
        /* GenBot chưa chạy: bỏ qua, lần sau dò lại */
      }
      if (!stopped) timer = setTimeout(() => void tick(), jarvisSubscriberCount() > 0 ? 2000 : 15_000);
    };
    timer = setTimeout(() => void tick(), 2000);
  },
  stop() {
    stopped = true;
    if (timer) clearTimeout(timer);
    timer = null;
  },
};

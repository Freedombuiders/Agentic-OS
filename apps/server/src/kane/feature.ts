// Việc nền của Kane: chép skill vào Brain và đề xuất ý tưởng mỗi ngày.
// Lịch theo cùng kiểu quét Dream 100 (dream/service.ts tick): mỗi phút kiểm, tới giờ mà hôm nay chưa chạy thì chạy, máy bật muộn thì chạy bù.
// dream/feature.ts bật/tắt vòng này cùng lịch quét Dream, nên không có bộ hẹn giờ thứ hai trong main.ts.
import type { Feature, ServerContext } from '../context.js';
import { dispatchIdeas, type KaneDeps } from './jobs.js';
import { tickKaneSchedule } from './schedule.js';
import { seedKaneSkills } from './skills.js';
import { getKaneSettings, KaneError } from './store.js';

const LAST_DAY = 'kane.last_ideas_day';
const p2 = (n: number) => String(n).padStart(2, '0');
export const localDayOf = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** Tới giờ ideasTime và hôm nay chưa đề xuất thì giao kane-ideas. Trả true khi đã bắt đầu giao. */
export function tickKane(ctx: ServerContext, at: Date = new Date(), deps: KaneDeps = {}): boolean {
  const time = getKaneSettings(ctx).ideasTime;
  if (!time) return false;
  if (`${p2(at.getHours())}:${p2(at.getMinutes())}` < time) return false;
  const day = localDayOf(at);
  const last = (ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(LAST_DAY) as { value: string } | undefined)?.value;
  if (last === day) return false;
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(LAST_DAY, day);
  dispatchIdeas(ctx, null, deps).then(
    (t) => ctx.log(`kane: đã giao bot ${t.botName} đề xuất ý tưởng hằng ngày`),
    (e) => ctx.log(`kane: không giao được đề xuất ý tưởng hằng ngày: ${e instanceof KaneError ? e.message : (e as Error).message}`),
  );
  return true;
}

let timer: NodeJS.Timeout | null = null;

export const kaneFeature: Feature = {
  name: 'kane',
  start(ctx) {
    if (timer) clearInterval(timer);
    seedKaneSkills(ctx);
    timer = setInterval(() => {
      try {
        tickKane(ctx);
      } catch (e) {
        ctx.log(`kane: lịch ý tưởng lỗi: ${(e as Error).message}`);
      }
      tickKaneSchedule(ctx).catch((e) => ctx.log(`kane: lịch đăng/số đo lỗi: ${(e as Error).message}`));
    }, 60_000);
    timer.unref();
  },
  stop() {
    if (timer) clearInterval(timer);
    timer = null;
  },
};

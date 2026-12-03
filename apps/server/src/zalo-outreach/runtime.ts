// Đồng hồ/ngủ/ngẫu nhiên có thể thay trong test; mã thật dùng mặc định.
export interface OutreachRuntime {
  now: () => Date;
  /** Ngủ ms; trả sớm khi signal bị huỷ. */
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  random: () => number;
}

const realSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    const onAbort = () => done();
    function done() { clearTimeout(t); signal?.removeEventListener('abort', onAbort); resolve(); }
    signal?.addEventListener('abort', onAbort, { once: true });
  });

const defaults: OutreachRuntime = { now: () => new Date(), sleep: realSleep, random: Math.random };
export const rt: OutreachRuntime = { ...defaults };

export function setOutreachRuntime(p: Partial<OutreachRuntime>): void { Object.assign(rt, p); }
export function resetOutreachRuntime(): void { Object.assign(rt, defaults); }

/** Số nguyên ngẫu nhiên trong [min, max] giây → ms. */
export function randomDelayMs(minSec: number, maxSec: number): number {
  const lo = Math.min(minSec, maxSec);
  const hi = Math.max(minSec, maxSec);
  return Math.round((lo + rt.random() * (hi - lo)) * 1000);
}

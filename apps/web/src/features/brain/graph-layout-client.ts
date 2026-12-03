// The page's handle on the force layout: a Web Worker when the browser has one, else the same code on the main
// thread in short slices (tests, browsers without workers). Positions arrive as [x0, y0, x1, y1, …].
import { ForceLayout, type ForceParams, type LayoutInput } from './graph-layout';

export type LayoutMessage =
  | { type: 'init'; input: LayoutInput }
  | { type: 'pin'; i: number; x: number; y: number }
  | { type: 'release'; i: number }
  | { type: 'params'; params: Partial<ForceParams> }
  | { type: 'stop' };

export interface LayoutHandle {
  /** hold node i at (x, y) in graph units (dragging a dot) */
  pin(i: number, x: number, y: number): void;
  release(i: number): void;
  /** đổi thông số lực khi đang chạy (và đánh thức mô phỏng) */
  setParams(p: Partial<ForceParams>): void;
  stop(): void;
}

export function startLayout(input: LayoutInput, onTick: (pos: Float32Array, done: boolean) => void): LayoutHandle {
  if (typeof Worker !== 'undefined') {
    try {
      const w = new Worker(new URL('./graph-layout.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<{ type: 'tick'; pos: Float32Array; done: boolean }>) => {
        if (e.data.type === 'tick') onTick(e.data.pos, e.data.done);
      };
      const send = (m: LayoutMessage) => w.postMessage(m);
      send({ type: 'init', input });
      return {
        pin: (i, x, y) => send({ type: 'pin', i, x, y }),
        release: (i) => send({ type: 'release', i }),
        setParams: (params) => send({ type: 'params', params }),
        stop: () => {
          send({ type: 'stop' });
          w.terminate();
        },
      };
    } catch {
      /* no worker here: same code on the main thread */
    }
  }
  return mainThread(input, onTick);
}

function mainThread(input: LayoutInput, onTick: (pos: Float32Array, done: boolean) => void): LayoutHandle {
  const layout = new ForceLayout(input);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  const loop = () => {
    timer = null;
    if (stopped) return;
    const t0 = Date.now();
    do layout.tick();
    while (!layout.done && Date.now() - t0 < 8);
    onTick(layout.snapshot(), layout.done);
    if (!layout.done) timer = setTimeout(loop, 16);
  };
  const wake = () => {
    if (!timer && !stopped) timer = setTimeout(loop, 0);
  };
  wake();
  return {
    pin(i, x, y) {
      layout.pin(i, { x, y });
      layout.reheat(0.3);
      wake();
    },
    setParams(p) {
      layout.setParams(p);
      wake();
    },
    release(i) {
      layout.pin(i, null);
      layout.cool();
      wake();
    },
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
    },
  };
}

// Runs the brain graph's force layout off the main thread, so dragging and zooming stay smooth while it settles.
// Protocol (graph-layout-client.ts): in  {type:'init', input} | {type:'pin', i, x, y} | {type:'release', i} | {type:'params', params} | {type:'stop'}
//                                     out {type:'tick', pos: Float32Array (transferred), done: boolean}
import { ForceLayout } from './graph-layout';
import type { LayoutMessage } from './graph-layout-client';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<LayoutMessage>) => void) | null;
  postMessage(m: unknown, transfer?: Transferable[]): void;
};

let layout: ForceLayout | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let lastPost = 0;
const POST_EVERY = 33; // ~30 lần/giây là đủ mượt, đỡ tốn sao chép khi có hàng nghìn chấm

/** tick for a frame-sized slice, then post the positions */
function loop(): void {
  timer = null;
  if (!layout) return;
  const t0 = performance.now();
  do layout.tick();
  while (!layout.done && performance.now() - t0 < 12);
  const now = performance.now();
  if (layout.done || now - lastPost >= POST_EVERY) {
    lastPost = now;
    const pos = layout.snapshot();
    scope.postMessage({ type: 'tick', pos, done: layout.done }, [pos.buffer]);
  }
  if (!layout.done) timer = setTimeout(loop, 0);
}

function wake(): void {
  if (!timer) timer = setTimeout(loop, 0);
}

scope.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    layout = new ForceLayout(m.input);
    wake();
  } else if (!layout) {
    return;
  } else if (m.type === 'pin') {
    layout.pin(m.i, { x: m.x, y: m.y });
    layout.reheat(0.3);
    wake();
  } else if (m.type === 'release') {
    layout.pin(m.i, null);
    layout.cool();
    wake();
  } else if (m.type === 'params') {
    layout.setParams(m.params);
    wake();
  } else if (m.type === 'stop') {
    layout = null;
    if (timer) clearTimeout(timer);
    timer = null;
  }
};

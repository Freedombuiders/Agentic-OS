import type { Feature, ServerContext } from '../context.js';
import { ensureConfig } from './folders.js';
import { reindex } from './index.js';
import { createBrainWatch, type BrainWatch } from './watch.js';
import { getBrainState } from './state.js';

let watcher: BrainWatch | null = null;
let started: ServerContext | null = null;

/** Gọi sau khi đổi danh sách thư mục (brain.yaml): lập chỉ mục thư mục mới / dọn thư mục đã gỡ, dựng lại watcher. */
export async function afterFoldersChanged(ctx: ServerContext): Promise<void> {
  try {
    await reindex(ctx);
    await getBrainState(ctx).onFoldersChanged?.();
  } catch (e) {
    ctx.log(`brain: cập nhật sau khi đổi thư mục lỗi (${e instanceof Error ? e.message : e})`);
  }
}

export const brainFeature: Feature = {
  name: 'brain',
  async start(ctx) {
    started = ctx;
    ensureConfig(ctx);
    const r = await reindex(ctx); // quét tăng dần theo mtime: nhanh khi không có gì đổi
    if (r.indexed || r.removed) ctx.log(`brain: lập chỉ mục ${r.indexed} ghi chú, gỡ ${r.removed}`);
    watcher = createBrainWatch(ctx);
    getBrainState(ctx).onFoldersChanged = () => watcher?.refresh() ?? Promise.resolve();
    await watcher.start();
  },
  async stop() {
    await watcher?.stop();
    watcher = null;
    if (started) {
      const s = getBrainState(started);
      s.onFoldersChanged = undefined;
      s.usage.flush();
      await s.commits.stop();
    }
    started = null;
  },
};

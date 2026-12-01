// Trạng thái trong bộ nhớ của Kho kiến thức, mỗi ServerContext một bản (hàng đợi commit, bản ghi gần đây để watcher bỏ qua, sự kiện SSE).
import { EventEmitter } from 'node:events';
import type { BrainChanged } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createBrainGit, createCommitQueue, type BrainGit, type CommitQueue } from './git.js';
import { createBrainUsage, type BrainUsage } from './usage.js';

/** Bản ghi của chính app được watcher nhận ra trong ngần này ms. */
export const OWN_WRITE_TTL_MS = 10_000;

export interface BrainState {
  git: BrainGit;
  commits: CommitQueue;
  usage: BrainUsage;
  ownWrites: Map<string, { hash: string; at: number }>;
  events: EventEmitter;
  /** feature.ts đăng ký: dựng lại watcher sau khi đổi danh sách thư mục */
  onFoldersChanged?: () => Promise<void>;
}

const states = new WeakMap<ServerContext, BrainState>();

export function getBrainState(ctx: ServerContext): BrainState {
  let s = states.get(ctx);
  if (!s) {
    const git = createBrainGit();
    const events = new EventEmitter();
    events.setMaxListeners(100);
    s = {
      git,
      commits: createCommitQueue({ git, log: ctx.log }),
      usage: createBrainUsage(ctx),
      ownWrites: new Map(),
      events,
    };
    states.set(ctx, s);
  }
  return s;
}

export function emitChanged(ctx: ServerContext, e: BrainChanged): void {
  getBrainState(ctx).events.emit('changed', e);
}

export function rememberOwn(ctx: ServerContext, folderId: string, rel: string, hash: string): void {
  const m = getBrainState(ctx).ownWrites;
  const now = Date.now();
  for (const [k, v] of m) if (now - v.at > OWN_WRITE_TTL_MS) m.delete(k);
  m.set(`${folderId}\0${rel}`, { hash, at: now });
}

export function isOwnWrite(ctx: ServerContext, folderId: string, rel: string, hash: string): boolean {
  const w = getBrainState(ctx).ownWrites.get(`${folderId}\0${rel}`);
  return !!w && w.hash === hash && Date.now() - w.at <= OWN_WRITE_TTL_MS;
}

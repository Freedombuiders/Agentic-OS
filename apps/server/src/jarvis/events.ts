// Bus sự kiện trong tiến trình cho Jarvis: công cụ MCP và vòng dò cuộc gọi đẩy vào, SSE /api/jarvis/events đọc ra.
import crypto from 'node:crypto';
import type { JarvisEvent, JarvisScreen, JarvisScreenInput } from '@aios/shared';

type Draft = JarvisEvent extends infer E ? (E extends JarvisEvent ? Omit<E, 'id' | 'at'> : never) : never;

const RING = 50;
const ring: JarvisEvent[] = [];
const subs = new Set<(e: JarvisEvent) => void>();
let screen: JarvisScreen | null = null;

export function emitJarvis(e: Draft, opts: { keep?: boolean } = {}): JarvisEvent {
  const full = { ...e, id: crypto.randomUUID(), at: new Date().toISOString() } as JarvisEvent;
  if (opts.keep !== false) {
    ring.push(full);
    if (ring.length > RING) ring.shift();
  }
  for (const fn of [...subs]) {
    try {
      fn(full);
    } catch {
      /* một người nghe lỗi không làm hỏng các người khác */
    }
  }
  return full;
}

export const recentJarvisEvents = (): JarvisEvent[] => [...ring];
export function subscribeJarvis(fn: (e: JarvisEvent) => void): () => void {
  subs.add(fn);
  return () => void subs.delete(fn);
}
export const jarvisSubscriberCount = () => subs.size;

type ScreenIn = Pick<JarvisScreenInput, 'path' | 'title'> & Partial<Omit<JarvisScreenInput, 'path' | 'title'>>;
type Waiter = { resolve: (s: JarvisScreen | null) => void; timer: Awaited<ReturnType<typeof setTimeout>> };
const waiters = new Map<string, Waiter>();

/**
 * Lưu màn hình một tab vừa báo. Tab bị ẩn (sau tab khác) không đè lên màn hình của tab đang hiện,
 * trừ khi chưa có gì. Báo kèm reqId thì trả lời luôn cho requestScreen đang chờ.
 */
export function setScreen(s: ScreenIn): JarvisScreen {
  const next: JarvisScreen = {
    path: s.path,
    title: s.title,
    text: s.text ?? '',
    entities: s.entities ?? [],
    visible: s.visible ?? true,
    ...(s.reqId ? { reqId: s.reqId } : {}),
    at: new Date().toISOString(),
  };
  if (next.visible || !screen || !screen.visible) screen = next;
  if (s.reqId && next.visible) {
    const w = waiters.get(s.reqId);
    if (w) {
      waiters.delete(s.reqId);
      clearTimeout(w.timer);
      w.resolve(next);
    }
  }
  return next;
}
export const getScreen = (): JarvisScreen | null => screen;

/**
 * Xin tab đang hiện báo lại màn hình ngay (qua SSE screen_request), chờ tối đa `timeoutMs`.
 * Không tab nào trả lời kịp (không mở AIOS, hoặc mọi tab đều ẩn) thì dùng bản đã lưu gần nhất.
 */
export function requestScreen(timeoutMs = 1500): Promise<{ screen: JarvisScreen | null; fresh: boolean }> {
  if (!subs.size) return Promise.resolve({ screen, fresh: false });
  const reqId = crypto.randomUUID();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiters.delete(reqId);
      resolve({ screen, fresh: false });
    }, timeoutMs);
    waiters.set(reqId, { timer, resolve: (s) => resolve({ screen: s, fresh: true }) });
    emitJarvis({ type: 'screen_request', reqId }, { keep: false });
  });
}

/** Chỉ dùng cho test. */
export function resetJarvisEvents() {
  ring.length = 0;
  subs.clear();
  screen = null;
  for (const w of waiters.values()) clearTimeout(w.timer);
  waiters.clear();
}

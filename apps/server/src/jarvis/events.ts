// Bus sự kiện trong tiến trình cho Jarvis: công cụ MCP và vòng dò cuộc gọi đẩy vào, SSE /api/jarvis/events đọc ra.
import crypto from 'node:crypto';
import type { JarvisEvent, JarvisScreen } from '@aios/shared';

type Draft = JarvisEvent extends infer E ? (E extends JarvisEvent ? Omit<E, 'id' | 'at'> : never) : never;

const RING = 50;
const ring: JarvisEvent[] = [];
const subs = new Set<(e: JarvisEvent) => void>();
let screen: JarvisScreen | null = null;

export function emitJarvis(e: Draft): JarvisEvent {
  const full = { ...e, id: crypto.randomUUID(), at: new Date().toISOString() } as JarvisEvent;
  ring.push(full);
  if (ring.length > RING) ring.shift();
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

export function setScreen(s: { path: string; title: string; text?: string }): JarvisScreen {
  screen = { path: s.path, title: s.title, text: s.text ?? '', at: new Date().toISOString() };
  return screen;
}
export const getScreen = (): JarvisScreen | null => screen;

/** Chỉ dùng cho test. */
export function resetJarvisEvents() {
  ring.length = 0;
  subs.clear();
  screen = null;
}

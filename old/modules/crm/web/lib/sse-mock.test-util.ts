// A stand-in for '@/lib/sse' in page tests: components subscribe with useEvents, tests push events with `emit`.
// Use with: vi.mock('@/lib/sse', () => import('../lib/sse-mock.test-util'));
import { useEffect } from 'preact/hooks';

type Handler = (e: { type: string; name?: string; payload?: unknown }) => void;
const handlers = new Set<{ types: string[] | '*'; fn: Handler }>();

export function useEvents(types: string[] | '*', fn: Handler): void {
  useEffect(() => {
    const h = { types, fn };
    handlers.add(h);
    return () => void handlers.delete(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn]);
}

export const onSseReconnect = (_h: () => void) => () => undefined;
export const subscribeEvents = () => () => undefined;

export function emit(e: { type: string; name?: string; payload?: unknown }): void {
  for (const h of [...handlers]) if (h.types === '*' || h.types.includes(e.type)) h.fn(e);
}

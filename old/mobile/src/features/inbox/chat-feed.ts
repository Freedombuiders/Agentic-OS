/**
 * The messages of one open chat, kept outside React so the paging and polling rules are testable on their own.
 *
 * - `load()` gets the newest 40. `loadOlder()` pages back with the computer's `olderCursor`.
 * - `poll()` asks only for messages newer than the newest one held (`after=`), every 5 seconds while the chat is open
 *   (the screen drives the timer). SSE through the tunnel is not reliable on mobile networks, so this version polls.
 * - Messages are kept oldest first and never duplicated (by id), whatever order the answers come back in.
 * - A failed poll keeps what is shown and tries again next time; only a failed first load is an error state.
 */
import type { MachineApi } from '@/api/machine';
import type { MobileMessage } from '../../../../packages/api-types/src/index';

export const POLL_MS = 5_000;

export interface ChatFeedState {
  status: 'loading' | 'ready' | 'error';
  items: MobileMessage[];
  olderCursor: string | null;
  newerCursor: string | null;
  loadingOlder: boolean;
  error: unknown;
}

const INITIAL: ChatFeedState = { status: 'loading', items: [], olderCursor: null, newerCursor: null, loadingOlder: false, error: null };

export class ChatFeed {
  private state: ChatFeedState = INITIAL;
  private listeners = new Set<() => void>();
  private polling = false;
  private generation = 0;

  constructor(private readonly machine: MachineApi, private readonly conversationId: string) {}

  getState = (): ChatFeedState => this.state;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  private set(patch: Partial<ChatFeedState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  private merge(more: MobileMessage[]): MobileMessage[] {
    const byId = new Map(this.state.items.map((m) => [m.id, m]));
    for (const m of more) byId.set(m.id, m);
    return [...byId.values()].sort((a, b) => (a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : a.id < b.id ? -1 : 1));
  }

  async load(): Promise<void> {
    const gen = ++this.generation;
    if (this.state.items.length === 0) this.set({ status: 'loading', error: null });
    try {
      const page = await this.machine.messages(this.conversationId);
      if (gen !== this.generation) return;
      this.set({ status: 'ready', items: this.merge(page.items), olderCursor: page.olderCursor, newerCursor: page.newerCursor, error: null });
    } catch (error) {
      if (gen !== this.generation) return;
      if (this.state.items.length === 0) this.set({ status: 'error', error });
    }
  }

  async loadOlder(): Promise<void> {
    const before = this.state.olderCursor;
    if (!before || this.state.loadingOlder) return;
    this.set({ loadingOlder: true });
    try {
      const page = await this.machine.messages(this.conversationId, { before });
      this.set({ items: this.merge(page.items), olderCursor: page.olderCursor, loadingOlder: false });
    } catch {
      this.set({ loadingOlder: false });
    }
  }

  /** Returns how many new messages arrived. */
  async poll(): Promise<number> {
    if (this.polling || this.state.status !== 'ready') return 0;
    const after = this.state.newerCursor;
    if (!after) {
      await this.load();
      return 0;
    }
    this.polling = true;
    try {
      const page = await this.machine.messages(this.conversationId, { after });
      const before = this.state.items.length;
      const items = this.merge(page.items);
      this.set({ items, newerCursor: page.newerCursor ?? after });
      return items.length - before;
    } catch {
      return 0;
    } finally {
      this.polling = false;
    }
  }
}

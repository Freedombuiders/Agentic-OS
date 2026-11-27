import { createMachineClient } from '@/api/machine';
import { fakeInbox, message } from '@/test/fake-inbox';
import { DEVICE_TOKEN, TUNNEL, fakeMachine } from '@/test/fake-machine';
import { ChatFeed } from './chat-feed';

function setup(inbox = fakeInbox()) {
  const m = fakeMachine({ handle: inbox.handle });
  const api = createMachineClient({ getConnection: () => ({ machineId: 'mac_1', tunnelUrl: TUNNEL, token: DEVICE_TOKEN }), refreshAddress: async () => null, onUnauthorized: () => undefined, fetch: m.fetchImpl });
  return { m, inbox, feed: new ChatFeed(api, 'c1') };
}

describe('ChatFeed', () => {
  it('loads the newest page, then polls only for newer messages, without duplicates', async () => {
    const s = setup();
    await s.feed.load();
    expect(s.feed.getState()).toMatchObject({ status: 'ready', newerCursor: 'cur-m1' });
    expect(await s.feed.poll()).toBe(0);
    s.inbox.state.messages.push(message({ id: 'm2', text: 'Còn không shop?', sentAt: '2026-11-27T09:05:00.000Z' }));
    expect(await s.feed.poll()).toBe(1);
    expect(s.feed.getState().items.map((x) => x.id)).toEqual(['m1', 'm2']);
    expect(s.feed.getState().newerCursor).toBe('cur-m2');
    const polls = s.m.calls.map((c) => new URL(c.url).search).filter(Boolean);
    expect(polls).toEqual(['?after=cur-m1', '?after=cur-m1']);
  });

  it('a failed poll keeps what is shown; a failed first load is an error with nothing shown', async () => {
    const s = setup();
    await s.feed.load();
    s.m.state.alive.clear();
    expect(await s.feed.poll()).toBe(0);
    expect(s.feed.getState()).toMatchObject({ status: 'ready', items: [expect.objectContaining({ id: 'm1' })] });
    const t = setup();
    t.m.state.alive.clear();
    await t.feed.load();
    expect(t.feed.getState()).toMatchObject({ status: 'error', items: [] });
  });

  it('keeps messages in time order whatever order they arrive in', async () => {
    const s = setup(fakeInbox({ messages: [message({ id: 'b', sentAt: '2026-11-27T09:02:00.000Z' }), message({ id: 'a', sentAt: '2026-11-27T09:01:00.000Z' })] }));
    await s.feed.load();
    expect(s.feed.getState().items.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

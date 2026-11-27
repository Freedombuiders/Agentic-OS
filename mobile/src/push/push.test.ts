import { createMachineClient } from '@/api/machine';
import { fakeInbox } from '@/test/fake-inbox';
import { DEVICE_TOKEN, TUNNEL, fakeMachine } from '@/test/fake-machine';
import { fakeNotifications, memoryPrefs } from '@/test/helpers';
import { disablePush, enablePush, loadPushPrefs, normaliseTime, refreshPushRegistration, routeForTap, saveQuietHours, utcOffsetMinutes } from './push';

function setup(notify = fakeNotifications()) {
  const inbox = fakeInbox();
  const m = fakeMachine({ handle: inbox.handle });
  const machine = createMachineClient({ getConnection: () => ({ machineId: 'mac_1', tunnelUrl: TUNNEL, token: DEVICE_TOKEN }), refreshAddress: async () => null, onUnauthorized: () => undefined, fetch: m.fetchImpl });
  const storage = memoryPrefs();
  return { inbox, m, machine, storage, notify, deps: { adapter: notify.adapter, machine, storage, now: () => new Date('2026-11-27T09:00:00.000Z') } };
}

describe('push on the phone', () => {
  it('turning on asks the OS once, then gives the computer the Expo token and the quiet hours', async () => {
    const s = setup();
    await saveQuietHours(s.deps, { start: '22:00', end: '07:00' });
    expect(s.inbox.state.pushTokens).toEqual([]); // still off: nothing sent
    expect(await enablePush(s.deps)).toBe('on');
    expect(s.notify.state.requested).toBe(1);
    expect(s.inbox.state.pushTokens).toEqual([
      { token: 'ExponentPushToken[test-token-123456]', quietHours: { start: '22:00', end: '07:00' }, utcOffsetMinutes: utcOffsetMinutes(new Date('2026-11-27T09:00:00.000Z')) },
    ]);
    expect(await loadPushPrefs(s.storage)).toEqual({ enabled: true, quietHours: { start: '22:00', end: '07:00' } });
    // the token itself is never stored on the phone
    expect([...s.storage.values.values()].join()).not.toContain('ExponentPushToken');
  });

  it('refused permission or no real device: stays off and tells the computer nothing', async () => {
    const denied = setup(fakeNotifications({ grant: 'denied' }));
    expect(await enablePush(denied.deps)).toBe('denied');
    const sim = setup(fakeNotifications({ supported: false }));
    expect(await enablePush(sim.deps)).toBe('unsupported');
    expect([...denied.inbox.state.pushTokens, ...sim.inbox.state.pushTokens]).toEqual([]);
    expect((await loadPushPrefs(denied.storage)).enabled).toBe(false);
  });

  it('turning off sends a null token; quiet hours changes go to the computer while on', async () => {
    const s = setup();
    await enablePush(s.deps);
    await saveQuietHours(s.deps, { start: '23:00', end: '06:30' });
    await disablePush(s.deps);
    expect(s.inbox.state.pushTokens.map((b: any) => [b.token, b.quietHours])).toEqual([
      ['ExponentPushToken[test-token-123456]', null],
      ['ExponentPushToken[test-token-123456]', { start: '23:00', end: '06:30' }],
      [null, { start: '23:00', end: '06:30' }],
    ]);
  });

  it('re-sends the token at start only when on and allowed; never throws', async () => {
    const s = setup(fakeNotifications({ permission: 'granted' }));
    await refreshPushRegistration(s.deps);
    expect(s.inbox.state.pushTokens).toEqual([]);
    await enablePush(s.deps);
    await refreshPushRegistration(s.deps);
    expect(s.inbox.state.pushTokens).toHaveLength(2);
    s.m.state.alive.clear();
    await expect(refreshPushRegistration(s.deps)).resolves.toBeUndefined();
  });

  it('a tapped notification opens its chat, or Cần bạn for anything else', async () => {
    const s = setup();
    s.inbox.state.pushRefs.set('ref12345678', { type: 'conversation', conversationId: 'c 1' });
    s.inbox.state.pushRefs.set('ref87654321', { type: 'attention' });
    expect(await routeForTap(s.machine, { ref: 'ref12345678' })).toBe('/inbox/c%201');
    expect(await routeForTap(s.machine, { ref: 'ref87654321' })).toBe('/');
    expect(await routeForTap(s.machine, { ref: 'unknownref1' })).toBe('/');
    expect(await routeForTap(s.machine, { ref: '../../x' })).toBe('/');
    expect(await routeForTap(s.machine, {})).toBe('/');
  });

  it('normalises typed times', () => {
    expect(normaliseTime('7:05')).toBe('07:05');
    expect(normaliseTime('22:00')).toBe('22:00');
    expect(normaliseTime('24:00')).toBeNull();
    expect(normaliseTime('abc')).toBeNull();
  });
});

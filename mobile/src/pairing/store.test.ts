import { CloudError } from '@/api/errors';
import { MachineError } from '@/api/machine';
import { DEVICE_TOKEN, TUNNEL, fakeMachine, machine, pairedSecrets, ticket } from '@/test/fake-machine';
import { fakeApi, makePairing, memorySecrets } from '@/test/helpers';
import { INFO_KEY, TOKEN_KEY } from './store';

const NEW_TUNNEL = 'https://new-address-77.trycloudflare.com';

describe('PairingStore', () => {
  it('starts unpaired without a stored token, and paired with one (without calling the computer)', async () => {
    const m = fakeMachine();
    const empty = makePairing(fakeApi(), { fetch: m.fetchImpl });
    await empty.bootstrap();
    expect(empty.getState()).toEqual({ status: 'unpaired', notice: null });

    const stored = makePairing(fakeApi(), { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await stored.bootstrap();
    expect(stored.getState()).toMatchObject({ status: 'paired', info: { machineId: 'mac_1', tunnelUrl: TUNNEL } });
    expect(m.calls).toHaveLength(0);
  });

  it('pairs: ticket from the cloud, POST /mobile/pair at the tunnel, token in secure storage only', async () => {
    const m = fakeMachine();
    const requestPairTicket = jest.fn(async () => ticket());
    const secrets = memorySecrets();
    const store = makePairing(fakeApi({ requestPairTicket }), { secrets, fetch: m.fetchImpl });
    await store.bootstrap();
    const out = await store.pair(machine(), 'iPhone của Lan');
    expect(out.type).toBe('ok');
    expect(requestPairTicket).toHaveBeenCalledWith('mac_1');
    expect(m.calls[0]).toMatchObject({ method: 'POST', url: `${TUNNEL}/mobile/pair`, body: { ticket: 'eyJ.test.ticket', label: 'iPhone của Lan' } });
    expect(secrets.values.get(TOKEN_KEY)).toBe(DEVICE_TOKEN);
    expect(JSON.parse(secrets.values.get(INFO_KEY)!)).toMatchObject({ machineId: 'mac_1', machineLabel: 'Máy ở tiệm', deviceId: 'dev_1', tunnelUrl: TUNNEL });
    expect(JSON.stringify(store.getState())).not.toContain(DEVICE_TOKEN);
    // and the client now reaches the computer
    expect((await store.api.attention()).items).toHaveLength(1);
  });

  it('a computer with its phone link off: the cloud says machine_offline and nothing is stored', async () => {
    const secrets = memorySecrets();
    const store = makePairing(fakeApi({ requestPairTicket: async () => { throw new CloudError('bad_request', 409, 'machine_offline'); } }), { secrets });
    await store.bootstrap();
    const out = await store.pair(machine(), 'x');
    expect(out).toMatchObject({ type: 'error', error: { code: 'machine_offline' } });
    expect(secrets.values.size).toBe(0);
    expect(store.getState().status).toBe('unpaired');
  });

  it('refuses a tunnel address that is not https', async () => {
    const store = makePairing(fakeApi({ requestPairTicket: async () => ticket(machine({ tunnelUrl: 'http://evil.example.com' })) }));
    await store.bootstrap();
    const out = await store.pair(machine({ tunnelUrl: 'http://evil.example.com' }), 'x');
    expect(out.type === 'error' && out.error instanceof MachineError && out.error.kind).toBe('offline');
  });

  it('a refused ticket is reported and leaves the old pairing in place', async () => {
    const m = fakeMachine();
    m.state.pairStatus = 401;
    m.state.pairBody = { error: { code: 'invalid_ticket', message: 'x', reason: 'expired' } };
    const secrets = memorySecrets(pairedSecrets());
    const store = makePairing(fakeApi({ requestPairTicket: async () => ticket() }), { secrets, fetch: m.fetchImpl });
    await store.bootstrap();
    const out = await store.pair(machine(), 'x');
    expect(out).toMatchObject({ type: 'error', error: { kind: 'invalid_ticket', reason: 'expired' } });
    expect(store.getState().status).toBe('paired');
    expect(secrets.values.get(TOKEN_KEY)).toBe(DEVICE_TOKEN);
  });

  it('unpair asks the computer to forget this phone, then clears storage', async () => {
    const m = fakeMachine();
    const secrets = memorySecrets(pairedSecrets());
    const store = makePairing(fakeApi(), { secrets, fetch: m.fetchImpl });
    await store.bootstrap();
    await store.unpair();
    expect(m.calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual(['DELETE /mobile/me']);
    expect(m.state.revoked).toBe(true);
    expect(secrets.values.size).toBe(0);
    expect(store.getState()).toEqual({ status: 'unpaired', notice: null });
  });

  it('unpair while the computer is offline still unpairs here', async () => {
    const m = fakeMachine({ alive: [] });
    const secrets = memorySecrets(pairedSecrets());
    const store = makePairing(fakeApi({ getMachine: async () => machine() }), { secrets, fetch: m.fetchImpl });
    await store.bootstrap();
    await store.unpair();
    expect(secrets.values.size).toBe(0);
    expect(store.getState().status).toBe('unpaired');
  });

  it('401 from the computer: the pairing is forgotten with a "revoked" notice', async () => {
    const m = fakeMachine();
    m.state.revoked = true;
    const secrets = memorySecrets(pairedSecrets());
    const store = makePairing(fakeApi(), { secrets, fetch: m.fetchImpl });
    await store.bootstrap();
    await expect(store.api.me()).rejects.toMatchObject({ kind: 'unauthorized' });
    await Promise.resolve();
    expect(store.getState()).toEqual({ status: 'unpaired', notice: 'revoked' });
    expect(secrets.values.size).toBe(0);
  });

  it('the address changed: the cloud is asked once, the new address is used and remembered', async () => {
    const m = fakeMachine({ alive: [NEW_TUNNEL] });
    const getMachine = jest.fn(async () => machine({ tunnelUrl: NEW_TUNNEL }));
    const secrets = memorySecrets(pairedSecrets());
    const store = makePairing(fakeApi({ getMachine }), { secrets, fetch: m.fetchImpl });
    await store.bootstrap();
    expect((await store.api.attention()).items).toHaveLength(1);
    expect(getMachine).toHaveBeenCalledTimes(1);
    expect(store.getState()).toMatchObject({ status: 'paired', info: { tunnelUrl: NEW_TUNNEL } });
    expect(JSON.parse(secrets.values.get(INFO_KEY)!).tunnelUrl).toBe(NEW_TUNNEL);
    // next call goes straight to the new address
    await store.api.me();
    expect(getMachine).toHaveBeenCalledTimes(1);
  });

  it('offline computer: one question to the cloud, then a clear offline error', async () => {
    const m = fakeMachine({ alive: [] });
    const getMachine = jest.fn(async () => machine());
    const store = makePairing(fakeApi({ getMachine }), { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await store.bootstrap();
    await expect(store.api.attention()).rejects.toMatchObject({ kind: 'offline' });
    expect(getMachine).toHaveBeenCalledTimes(1);
    expect(store.getState().status).toBe('paired');
  });
});

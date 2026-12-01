// Mock of /api/mobile/* (Cài đặt › Điện thoại) for the UI preview and tests.
type Handler = (params: string[], q: URLSearchParams, body: any) => unknown;
export const mobileMockRoutes: Array<[string, string, Handler]> = [];

let enabled = false;
const devices = [
  { id: 'dev_1', label: 'iPhone của Lan', scopes: ['read', 'approve', 'reply'], createdAt: '2026-11-20T08:00:00.000Z', lastSeenAt: '2026-11-27T07:30:00.000Z', revokedAt: null as string | null },
];
const status = () => ({
  enabled,
  gateway: { listening: enabled, host: '127.0.0.1', port: 4382 },
  tunnel: enabled ? { state: 'running', url: 'https://quiet-river-1234.trycloudflare.com', error: null, restarts: 0 } : { state: 'off', url: null, error: null, restarts: 0 },
  cloud: { signedIn: true, account: 'chu@example.com', machineId: enabled ? 'mac_1' : null, machineLabel: enabled ? 'Máy ở tiệm' : null, lastReport: enabled ? { ok: true, at: new Date().toISOString(), error: null } : null },
  devices: devices.filter((d) => !d.revokedAt).length,
});

mobileMockRoutes.push(['GET', '/mobile/status', status]);
mobileMockRoutes.push(['POST', '/mobile/enable', (_p, _q, b) => {
  if (b?.confirm !== true) throw new Error('confirm required');
  enabled = true;
  return status();
}]);
mobileMockRoutes.push(['POST', '/mobile/disable', () => { enabled = false; return status(); }]);
mobileMockRoutes.push(['GET', '/mobile/devices', () => ({ items: devices })]);
mobileMockRoutes.push(['DELETE', '/mobile/devices/:id', ([id]) => {
  const d = devices.find((x) => x.id === id);
  if (d) d.revokedAt = new Date().toISOString();
  return { ok: true };
}]);

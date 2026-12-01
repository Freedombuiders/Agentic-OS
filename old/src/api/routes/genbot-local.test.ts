// The list of bots of the GenBot app on this machine: only loopback, only what the screen needs.
import { describe, expect, it } from 'vitest';
import { genbotLocalUiUrl, mapLocalBots } from './genbot.js';

describe('GenBot on this machine', () => {
  it('reads only from this machine', () => {
    expect(genbotLocalUiUrl({})).toBe('http://127.0.0.1:8799');
    expect(genbotLocalUiUrl({ AIOS_GENBOT_UI_URL: 'http://localhost:9000/x' })).toBe('http://localhost:9000');
    expect(genbotLocalUiUrl({ AIOS_GENBOT_UI_URL: 'http://evil.example' })).toBe('http://127.0.0.1:8799');
    expect(genbotLocalUiUrl({ AIOS_GENBOT_UI_URL: 'https://127.0.0.1:8799' })).toBe('http://127.0.0.1:8799');
  });

  it('keeps id, name, description, busy and the AIOS agents wired to each bot; drops messages and persona', () => {
    const raw = {
      bots: [
        { id: '8d76e264-3d34-454f-9209-82c62f43f1aa', name: 'Tony Hoang CEO', description: 'Trợ lý', busy: true, messages: [{ text: 'bí mật' }], soul: 'persona', cwd: '/Users/x' },
        { id: 'bad id/..', name: 'x' },
        { id: 'b2', name: '' },
      ],
    };
    const agents = [
      { id: 'bot-tro-ly', name: 'Bot Trợ lý', runtime: 'genbot', runtimeOptions: { bot_id: '8d76e264-3d34-454f-9209-82c62f43f1aa' } },
      { id: 'old', name: 'Old', runtime: 'claude', runtimeOptions: { bot_id: 'b2' } },
    ] as never;
    const out = mapLocalBots(raw, agents);
    expect(out).toEqual([
      { id: '8d76e264-3d34-454f-9209-82c62f43f1aa', name: 'Tony Hoang CEO', description: 'Trợ lý', busy: true, linked: [{ id: 'bot-tro-ly', name: 'Bot Trợ lý' }] },
      { id: 'b2', name: 'b2', description: '', busy: false, linked: [] },
    ]);
    expect(JSON.stringify(out)).not.toContain('bí mật');
    expect(mapLocalBots(null, [])).toEqual([]);
  });
});

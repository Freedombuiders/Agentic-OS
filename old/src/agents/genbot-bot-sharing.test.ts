// One GenBot bot per company: an agent may not reuse a bot_id that another agent uses with other brain folders.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AgentConfig } from '../core/types.js';
import { tempRegistry, writeFile } from '../shared/test-kit.js';
import { GenbotBotSharedError, findBotSharingConflict, grantedBrainFolders } from './genbot-bot-sharing.js';

const grant = (folders: string[]) => Object.fromEntries(folders.map((f) => [f, { read: ['**'], write: [] }]));
const input = (botId: string, folders: string[], name = 'Bot') => ({
  name,
  runtime: 'genbot' as const,
  runtimeOptions: { base_url: 'http://127.0.0.1:8800', bot_id: botId },
  access: { brain: grant(folders), memory: { team: false, private: false }, skills: [], connections: {}, modules: {} },
});
const yaml = (botId: string, folder: string | null) =>
  `name: Bot ${folder ?? 'trống'}\nruntime: genbot\nruntime_options:\n  base_url: http://127.0.0.1:8800\n  bot_id: "${botId}"\n` +
  (folder ? `access:\n  brain:\n    ${folder}: { read: ["**"] }\n` : '');

describe('one GenBot bot per company', () => {
  it('refuses to create an agent on a bot already used with another brain folder, in Vietnamese, and writes nothing', () => {
    const t = tempRegistry();
    const reg = t.registry();
    reg.create('cskh-a', input('bot_cskh', ['cong-ty-a'], 'CSKH A'));
    let err: unknown;
    try {
      reg.create('cskh-b', input('bot_cskh', ['cong-ty-b'], 'CSKH B'));
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(GenbotBotSharedError);
    expect((err as GenbotBotSharedError).code).toBe('conflict');
    const msg = (err as Error).message;
    expect(msg).toContain('Bot GenBot "bot_cskh" đã được agent "CSKH A" (cskh-a) dùng với thư mục brain "cong-ty-a"');
    expect(msg).toContain('"cong-ty-b"');
    expect(msg).toContain('trộn dữ liệu');
    expect(reg.get('cskh-b')).toBeUndefined();
    expect(fs.existsSync(path.join(t.agentsDir, 'cskh-b'))).toBe(false);
  });

  it('an agent with no brain folder cannot share the bot of a company either', () => {
    const reg = tempRegistry().registry();
    reg.create('cskh-a', input('bot_x', ['cong-ty-a']));
    expect(() => reg.create('khac', input('bot_x', []))).toThrow(/không thư mục nào/);
  });

  it('allows the same bot for agents with exactly the same folders, and agents without a bot id', () => {
    const reg = tempRegistry().registry();
    reg.create('a1', input('bot_x', ['cong-ty-a', 'chung']));
    expect(() => reg.create('a2', input('bot_x', ['chung', 'cong-ty-a']))).not.toThrow();
    reg.create('b1', input('', ['cong-ty-b']));
    expect(() => reg.create('b2', input('', ['cong-ty-c']))).not.toThrow();
    // a folder entry with no globs grants nothing, so it does not count as a company
    const a3 = input('bot_x', ['cong-ty-a', 'chung']);
    a3.access.brain['cong-ty-z'] = { read: [], write: [] };
    expect(() => reg.create('a3', a3)).not.toThrow();
  });

  it('refuses an update that points an agent at another company\'s bot, or grants a bot-sharing agent another folder', () => {
    const reg = tempRegistry().registry();
    reg.create('a1', input('bot_a', ['cong-ty-a']));
    reg.create('a2', input('bot_a', ['cong-ty-a']));
    reg.create('b1', input('bot_b', ['cong-ty-b']));
    expect(() => reg.update('b1', { runtimeOptions: { base_url: 'http://127.0.0.1:8800', bot_id: 'bot_a' } })).toThrow(GenbotBotSharedError);
    expect(reg.require('b1').runtimeOptions.bot_id).toBe('bot_b');
    const a2 = reg.require('a2');
    expect(() => reg.update('a2', { access: { ...a2.access, brain: grant(['cong-ty-a', 'cong-ty-b']) } })).toThrow(GenbotBotSharedError);
    expect(grantedBrainFolders(reg.require('a2'))).toEqual(['cong-ty-a']);
    // unrelated edits still work
    expect(reg.update('a2', { name: 'Đổi tên' }).name).toBe('Đổi tên');
  });

  it('refuses to load the second agent sharing a bot with other folders, and says why', () => {
    const t = tempRegistry();
    writeFile(path.join(t.agentsDir, 'a-cong-ty-a', 'agent.yaml'), yaml('bot_chung', 'cong-ty-a'));
    writeFile(path.join(t.agentsDir, 'b-cong-ty-b', 'agent.yaml'), yaml('bot_chung', 'cong-ty-b'));
    writeFile(path.join(t.agentsDir, 'c-cong-ty-a', 'agent.yaml'), yaml('bot_chung', 'cong-ty-a'));
    const reg = t.registry();
    expect(reg.list().map((a) => a.id)).toEqual(['a-cong-ty-a', 'c-cong-ty-a']);
    expect(reg.errors()).toEqual([expect.objectContaining({ id: 'b-cong-ty-b', message: expect.stringContaining('Bot GenBot "bot_chung"') })]);
  });

  it('refuses to install a template on a bot another company uses, and removes the copied folder', () => {
    const t = tempRegistry();
    const reg = t.registry();
    reg.create('a1', input('bot_a', ['cong-ty-a']));
    const tpl = path.join(t.root, 'tpl', 'mau');
    writeFile(path.join(tpl, 'agent.yaml'), yaml('bot_a', 'cong-ty-b'));
    expect(() => reg.installTemplate(tpl, 'mau')).toThrow(GenbotBotSharedError);
    expect(fs.existsSync(path.join(t.agentsDir, 'mau'))).toBe(false);
  });

  it('only GenBot agents count', () => {
    const base = { id: 'x', name: 'X', runtimeOptions: { bot_id: 'b' }, access: { brain: grant(['a']) } };
    const other = { ...base, id: 'y', access: { brain: grant(['b']) } };
    expect(findBotSharingConflict({ ...base, runtime: 'mock' } as Pick<AgentConfig, 'runtime'> & typeof base, [{ ...other, runtime: 'genbot' }])).toBeNull();
    expect(findBotSharingConflict({ ...base, runtime: 'genbot' }, [{ ...other, runtime: 'genbot' }])).toBeInstanceOf(GenbotBotSharedError);
  });
});

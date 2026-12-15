import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { canBotRead, canBotWrite, setAccess } from '../brain/access.js';
import { loadFolders, configFile } from '../brain/folders.js';
import { search } from '../brain/index.js';
import { BRAIN_DRAFTS, BRAIN_PATHS, BUSINESS_BRAIN } from '@aios/shared';
import { BRAIN_TOOLS } from '../brain/mcp-tools.js';
import { readNote } from '../brain/notes.js';
import { makeKit, type Kit } from '../brain/testkit.js';
import { createCipher } from '../crypto.js';
import { getSetting } from '../mcp/settings.js';
import { copyMissing, installVault, loadTeam, SOURCE, type Team } from './vault.js';
import { syncTeam } from './sync.js';

let kit: Kit;
beforeEach(() => { kit = makeKit(); });
afterEach(() => kit.cleanup());

describe('Brain OS Starter', () => {
  it('đủ tài liệu, plugin và skill. Chép lại giữ ghi chú và chỉ có một kho, bot chỉ đọc tầng doanh nghiệp', () => {
    fs.unlinkSync(configFile(kit.ctx));
    const team = installVault(kit.ctx);
    expect(team).toHaveLength(16);
    expect(team.every((b) => b.soul.includes(BRAIN_DRAFTS) && !b.soul.includes('{{agent'))).toBe(true);
    expect(new Set(team.flatMap((b) => b.skills.map((s) => s.name))).size).toBe(50);
    expect(team.find((b) => b.name === 'Jimmy')?.skills).toHaveLength(9);
    expect(team.find((b) => b.name === 'Casey')?.skills).toHaveLength(41);
    const note = path.join(kit.dataDir, 'brain-os', '_agent', 'routing-rules.md');
    fs.writeFileSync(note, 'Nguyên tắc của tôi');
    installVault(kit.ctx);
    expect(fs.readFileSync(note, 'utf8')).toBe('Nguyên tắc của tôi');
    expect(loadFolders(kit.ctx).map((f) => f.id)).toEqual(['chinh']);
    expect(search(kit.ctx, 'Jarvis', { folders: ['chinh'] }).length).toBeGreaterThan(0);
  });

  it('gộp kho cũ, không trùng dữ liệu, vẫn tra cứu được tài liệu công ty', () => {
    const old = path.join(kit.dataDir, 'brain');
    const root = path.join(kit.dataDir, 'brain-os');
    fs.mkdirSync(path.join(old, '45 KOL AI'), { recursive: true });
    fs.writeFileSync(path.join(old, '45 KOL AI', 'portrait.png'), 'image');
    fs.writeFileSync(configFile(kit.ctx), JSON.stringify({ folders: [
      { id: 'chinh', path: old }, { id: 'brain-os', path: path.join(root, BUSINESS_BRAIN) },
      { id: 'brain-os-drafts', path: path.join(root, BRAIN_DRAFTS) },
    ] }));
    installVault(kit.ctx);
    fs.writeFileSync(path.join(root, 'private.md'), 'privatenotefortest');
    fs.writeFileSync(path.join(root, BUSINESS_BRAIN, 'company.md'), 'privatenotefortest');
    installVault(kit.ctx);
    expect(fs.readFileSync(path.join(root, BRAIN_PATHS.kol, 'portrait.png'), 'utf8')).toBe('image');
    expect(fs.existsSync(old)).toBe(false);
    expect(loadFolders(kit.ctx)).toHaveLength(1);
    expect(search(kit.ctx, 'privatenotefortest')).toHaveLength(2);
    expect(search(kit.ctx, 'privatenotefortest', { companyOnly: 'chinh' }).map((h) => h.path)).toEqual([BUSINESS_BRAIN + '/company.md']);
  });

  it('giữ nguyên kho ngoài và dừng khi gặp đường dẫn riêng', () => {
    kit.write('personal.md', 'riêng');
    expect(() => installVault(kit.ctx)).toThrow('đường dẫn riêng');
    expect(fs.readFileSync(path.join(kit.dir, 'personal.md'), 'utf8')).toBe('riêng');
  });

  it('không ghi theo symlink', () => {
    const dir = fs.mkdtempSync(path.join(kit.dataDir, 'source-'));
    fs.mkdirSync(path.join(dir, 'nested'));
    fs.writeFileSync(path.join(dir, 'nested', 'x'), 'x');
    fs.symlinkSync(kit.dataDir, path.join(kit.dir, 'nested'), os.platform() === 'win32' ? 'junction' : 'dir');
    expect(() => copyMissing(dir, kit.dir)).toThrow('thư mục thường');
    expect(fs.existsSync(path.join(kit.dataDir, 'x'))).toBe(false);
  });

  it('dừng trước khi ghi khi có bot khác trùng tên hoặc danh sách lỗi', async () => {
    const team = loadTeam(SOURCE);
    for (const bad of [{ bots: [{ name: 'gary', id: 'other' }] }, {}]) {
      const requests: string[] = [];
      const api: typeof fetch = async (_, init) => {
        requests.push(init?.method ?? 'GET');
        return Response.json(bad);
      };
      await expect(syncTeam(kit.ctx, team, { ui: 'http://localhost', fetch: api })).rejects.toThrow();
      expect(requests).toEqual(['GET']);
    }
  });

  it('lỗi giữa chừng chạy tiếp được, không nhân đôi, không ghi đè hướng dẫn, quyền riêng hoặc khoá', async () => {
    fs.unlinkSync(configFile(kit.ctx));
    installVault(kit.ctx);
    const specs = loadTeam(SOURCE).slice(0, 2);
    const bots: { name: string; id: string; soul: string }[] = [];
    let fail = true;
    let mutations = 0;
    const api: typeof fetch = async (url, init) => {
      const [id, endpoint] = new URL(String(url)).pathname.split('/').slice(3);
      const body = init?.body && JSON.parse(String(init.body));
      if (init?.method && init.method !== 'GET') mutations++;
      if (!id && !body) return Response.json({ bots });
      if (!id) {
        const bot = { id: 'bot' + bots.length, name: body.name, soul: '' };
        bots.push(bot);
        return Response.json({ bot }, { status: 201 });
      }
      const bot = bots.find((b) => b.id === id)!;
      if (endpoint === 'soul') return Response.json({ soul: bot.soul });
      if (endpoint === 'bot-api') return Response.json(body ? { key: 'fake-test-key' } : { enabled: false });
      if (init?.method === 'PATCH') {
        if (fail) return Response.json({}, { status: 400 });
        bot.soul = body.soul;
        return Response.json({ bot });
      }
      throw new Error('API không mong đợi');
    };
    const run = (team: Team) => syncTeam(kit.ctx, team, { ui: 'http://localhost', fetch: api, cipher: createCipher('test') });
    await expect(run(specs)).rejects.toThrow('HTTP 400');
    fail = false;
    expect(await run(specs)).toMatchObject({ created: 1, linked: 2 });
    const id = (kit.ctx.db.prepare("SELECT id FROM bots WHERE name = 'Jarvis'").get() as { id: string }).id;
    expect(canBotRead(kit.ctx, id, 'chinh')).toBe(true);
    expect(canBotWrite(kit.ctx, id, 'chinh', BUSINESS_BRAIN + '/03 Offer & Sản Phẩm/test.md')).toBe(false);
    expect(canBotWrite(kit.ctx, id, 'chinh', BRAIN_DRAFTS + '/../test.md')).toBe(false);
    const privatePath = '_agent/routing-rules.md';
    expect(() => readNote(kit.ctx, 'chinh', privatePath, { kind: 'bot', id })).toThrow('quyền đọc');
    const read = BRAIN_TOOLS.find((t) => t.name === 'kien_thuc_doc')!;
    expect(await read.run(kit.ctx, { folderId: 'chinh', path: privatePath } as never)).toContain('chỉ được đọc');
    const write = BRAIN_TOOLS.find((t) => t.name === 'kien_thuc_ghi')!;
    expect(await write.run(kit.ctx, { folderId: 'chinh', path: BRAIN_DRAFTS + '/test.md', bot: 'Jarvis', noi_dung: 'draft' } as never)).toMatchObject({ ok: true });
    expect(canBotWrite(kit.ctx, id, 'chinh', 'test.md')).toBe(false);
    expect(canBotWrite(kit.ctx, id, 'chinh', BRAIN_DRAFTS + '/test.md')).toBe(true);
    setAccess(kit.ctx, id, { read: [], write: [] });
    bots[0]!.soul = 'Tuỳ chỉnh';
    mutations = 0;
    expect(await run(specs)).toMatchObject({ created: 0, linked: 2 });
    expect(mutations).toBe(0);
    expect(bots[0]!.soul).toBe('Tuỳ chỉnh');
    expect(canBotWrite(kit.ctx, id, 'chinh', BRAIN_DRAFTS + '/test.md')).toBe(false);
    expect(getSetting(kit.ctx, 'jarvis.genbot_bot_id')).toBe('bot0');
    expect(getSetting(kit.ctx, 'jarvis.ceo_bot_id')).toBe('bot1');
  });
});

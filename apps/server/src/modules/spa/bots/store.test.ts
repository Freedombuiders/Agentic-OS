// Bộ test hợp đồng cho SpaBotStore (cài đặt đội bot, khách nhắc trong lời giao việc, nhật ký):
// CÙNG một bộ chạy trên SQLite cũ và Postgres (PGlite). Bảng AIOS bots/agent_tasks không thuộc store này.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SPA_BOT_SETTINGS_DEFAULT } from '@aios/shared';
import { createRealPgSpaDb, SPA_TEST_PG_URL } from '../db/testkit.js';
import { SPA_BACKENDS, type SpaTestBackend } from '../testkit.js';
import { spaBotRoutes } from './routes.js';
import { pgBotStore } from './store.js';
import { buildSpaAskMessage } from './team.js';
import { spaBotGuide } from './tools.js';

describe.each(SPA_BACKENDS)('SpaBotStore — %s', (_name, make) => {
  let b: SpaTestBackend;
  beforeEach(async () => {
    b = await make();
  });
  afterEach(async () => b.close());

  it('chưa lưu gì: trả mặc định; lưu gộp routines, bỏ khoá rỗng', async () => {
    expect(await b.stores.bots.getBotSettings()).toEqual({ ...SPA_BOT_SETTINGS_DEFAULT, routines: {} });
    const s1 = await b.stores.bots.saveBotSettings({ channel: 'zalo-oa', routines: { 'dieu-phoi': 'r1', kho: 'r2' } });
    expect(s1).toMatchObject({ channel: 'zalo-oa', routines: { 'dieu-phoi': 'r1', kho: 'r2' } });
    const s2 = await b.stores.bots.saveBotSettings({ handoff: 'Lễ tân Lan', routines: { kho: '' } });
    expect(s2).toMatchObject({ channel: 'zalo-oa', handoff: 'Lễ tân Lan', routines: { 'dieu-phoi': 'r1' } });
    expect(await b.stores.bots.getBotSettings()).toEqual(s2);
    // Hàng hỏng / sai schema: quay về mặc định thay vì ném lỗi.
    await expect(b.stores.bots.saveBotSettings({ channel: 'khong-co' as never })).rejects.toThrow();
    expect(await b.stores.bots.getBotSettings()).toEqual(s2);
  });

  it('updateBotSettings ghi nhật ký cùng lúc; auditBot ghi thao tác GenBot', async () => {
    await b.stores.bots.updateBotSettings({ clinicName: 'Lenxy Q1' }, 'st_test');
    await b.stores.bots.auditBot({ actorId: 'st_test', action: 'bot.setup', entityId: 'lenxy-spa', after: { ready: false } });
    const logs = await b.rows('spa_audit_log', { entity: 'spa_bot' }, 'action');
    expect(logs.map((l) => [l.action, l.entity_id])).toEqual([
      ['bot.settings', 'settings'],
      ['bot.setup', 'lenxy-spa'],
    ]);
    expect((await b.stores.bots.getBotSettings()).clinicName).toBe('Lenxy Q1');
  });

  it('khách nhắc trong lời giao việc: có, đã xoá, không có', async () => {
    await b.insert('spa_customer', { id: 'c1', code: 'KH-1', full_name: 'Anh Tuấn', phone: '0911111111' });
    await b.insert('spa_customer', { id: 'c2', code: 'KH-2', full_name: 'Chị Mai', phone: '0922222222', deleted_at: '2026-01-02T00:00:00+07:00' });
    expect(await b.stores.bots.botCustomer('c1')).toEqual({ code: 'KH-1', full_name: 'Anh Tuấn', deleted: false });
    expect(await b.stores.bots.botCustomer('c2')).toEqual({ code: 'KH-2', full_name: 'Chị Mai', deleted: true });
    expect(await b.stores.bots.botCustomer('khong-co')).toBeNull();
    const msg = await buildSpaAskMessage(b.ctx, { role: 'gia-han', note: 'Nhắc gia hạn', customerId: 'c1' });
    expect(msg).toContain('Anh Tuấn (mã KH-1)');
    expect(await buildSpaAskMessage(b.ctx, { role: 'gia-han', note: '', customerId: 'c2' })).not.toContain('Chị Mai');
  });

  it('route PATCH /bots/settings và tool spa_bot_huong_dan đọc cùng store', async () => {
    const app = b.app((a) => a.route('/', spaBotRoutes(b.ctx, b.stores)), ['bot.settings'], 'st_test');
    const res = await app.request('/bots/settings', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ channel: 'zalo-oa', handoff: 'Lễ tân Lan' }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ channel: 'zalo-oa', handoff: 'Lễ tân Lan' });
    const bad = await app.request('/bots/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel: 1 }) });
    expect(bad.status).toBe(400);
    expect(await spaBotGuide(b.ctx, 'cong-no')).toMatchObject({ handoff: 'Lễ tân Lan', channel: 'Zalo OA / ZNS' });
    expect(await b.rows('spa_audit_log', { action: 'bot.settings' })).toHaveLength(1);
  });
});

describe.skipIf(!SPA_TEST_PG_URL)('SpaBotStore — Postgres thật, đồng thời', () => {
  it('hai lần lưu routine cùng lúc không ghi đè nhau', async () => {
    const { db, dispose } = await createRealPgSpaDb(4);
    try {
      const bots = pgBotStore(db);
      await Promise.all([
        bots.saveBotSettings({ routines: { 'dieu-phoi': 'r1' } }),
        bots.saveBotSettings({ routines: { kho: 'r2' } }),
        bots.saveBotSettings({ routines: { 'bao-cao-sang': 'r3' } }),
      ]);
      expect((await bots.getBotSettings()).routines).toEqual({ 'dieu-phoi': 'r1', kho: 'r2', 'bao-cao-sang': 'r3' });
    } finally {
      await dispose();
    }
  });
});

import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { getDreamBotId, NO_DREAM_BOT, runDreamBot, setDreamBotId } from './bot.js';
import { settingsOf } from '../pg/settings.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

const mk = () => ({ db: openDb(':memory:'), dataDir: '/tmp', log: () => {} });

describe('bot AI của Dream 100', () => {
  it('chưa chọn bot và không có bot Nội dung → lời nhắc chọn bot trong Dream', async () => {
    const r = await runDreamBot(mk(), { system: '', prompt: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe(NO_DREAM_BOT);
  });
  it('chưa chọn bot, không có bot Nội dung → dùng bot Chiến lược của Kho nội dung', async () => {
    const ctx = mk();
    addBotRow(ctx.db, { id: 's1', name: 'Bot Chiến lược', role: 'cskh', bot_id: 'genbot-1', base_url: 'http://127.0.0.1:8800' });
    void settingsOf(ctx.db).set('kane.settings', JSON.stringify({ bots: { strategist: 's1' } }));
    const r = await runDreamBot(ctx, { system: '', prompt: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Bot Chiến lược');
  });
  it('lưu, đọc, xoá lựa chọn; bot không tồn tại bị từ chối', () => {
    const ctx = mk();
    addBotRow(ctx.db, { id: 'b1', name: 'Bot A', role: 'cskh', bot_id: 'genbot-1', base_url: 'http://127.0.0.1:8800' });
    expect(() => setDreamBotId(ctx, 'khong-co')).toThrow();
    expect(setDreamBotId(ctx, 'b1')).toBe('b1');
    expect(getDreamBotId(ctx)).toBe('b1');
    expect(setDreamBotId(ctx, null)).toBeNull();
    expect(getDreamBotId(ctx)).toBeNull();
  });
  it('đã chọn bot thì gọi đúng bot đó (bot thiếu khoá → báo theo tên bot, không đổi sang bot khác)', async () => {
    const ctx = mk();
    addBotRow(ctx.db, { id: 'b1', name: 'Bot A', role: 'cskh', bot_id: 'genbot-1', base_url: 'http://127.0.0.1:8800' });
    setDreamBotId(ctx, 'b1');
    const r = await runDreamBot(ctx, { system: '', prompt: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Bot A');
  });
});

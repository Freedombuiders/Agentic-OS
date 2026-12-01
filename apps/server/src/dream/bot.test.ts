import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { getDreamBotId, NO_DREAM_BOT, runDreamBot, setDreamBotId } from './bot.js';

const mk = () => ({ db: openDb(':memory:'), dataDir: '/tmp', log: () => {} });

describe('bot AI của Dream 100', () => {
  it('chưa chọn bot và không có bot Nội dung → lời nhắc chọn bot trong Dream', async () => {
    const r = await runDreamBot(mk(), { system: '', prompt: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe(NO_DREAM_BOT);
  });
  it('lưu, đọc, xoá lựa chọn; bot không tồn tại bị từ chối', () => {
    const ctx = mk();
    ctx.db.prepare("INSERT INTO bots (id, name, role, bot_id, base_url) VALUES ('b1','Bot A','cskh','genbot-1','http://127.0.0.1:8800')").run();
    expect(() => setDreamBotId(ctx, 'khong-co')).toThrow();
    expect(setDreamBotId(ctx, 'b1')).toBe('b1');
    expect(getDreamBotId(ctx)).toBe('b1');
    expect(setDreamBotId(ctx, null)).toBeNull();
    expect(getDreamBotId(ctx)).toBeNull();
  });
  it('đã chọn bot thì gọi đúng bot đó (bot thiếu khoá → báo theo tên bot, không đổi sang bot khác)', async () => {
    const ctx = mk();
    ctx.db.prepare("INSERT INTO bots (id, name, role, bot_id, base_url) VALUES ('b1','Bot A','cskh','genbot-1','http://127.0.0.1:8800')").run();
    setDreamBotId(ctx, 'b1');
    const r = await runDreamBot(ctx, { system: '', prompt: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('Bot A');
  });
});

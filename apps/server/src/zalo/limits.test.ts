import { describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import { checkSend, dailyCap, isQuietHour, recordReject, recordSent, warmupWeek, type AccountLimitRow } from './limits.js';

async function setup(startedAgoDays: number, warm = 1) {
  const db = openDb(':memory:');
  const started = new Date(Date.now() - startedAgoDays * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');
  await db.prepare('INSERT INTO zalo_accounts (id,label,send_enabled,warmup_enabled,warmup_started_at) VALUES (?,?,1,?,?)').run('a1', 'Nick', warm, started);
  for (const p of ['p1', 'p2', 'p3']) await db.prepare("INSERT INTO zalo_threads (account_id,peer_id,kind) VALUES ('a1',?, 'dm')").run(p);
  const acc = async () => (await db.prepare('SELECT * FROM zalo_accounts WHERE id=?').get('a1')) as AccountLimitRow;
  return { db, acc };
}
const noon = (d = new Date()) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };

describe('limits', () => {
  it('giờ nghỉ 22:00-07:00', () => {
    const t = (h: number) => { const d = new Date(); d.setHours(h, 0, 0, 0); return d; };
    expect([6, 7, 21, 22, 23, 0].map((h) => isQuietHour(t(h)))).toEqual([true, false, false, true, true, true]);
  });
  it('nuôi nick tuần 1/2/3 và hết nuôi', async () => {
    const now = new Date();
    for (const [days, cap] of [[1, 30], [8, 80], [15, 150], [22, 1000]] as const) {
      const { acc } = await setup(days);
      expect(dailyCap((await acc()), now)).toBe(cap);
    }
    expect(warmupWeek(await (await setup(1, 0)).acc(), now)).toBe(0);
  });
  it('tuần 1: lượt 31 bị chặn', async () => {
    const { db, acc } = await setup(1);
    const now = noon();
    for (let i = 0; i < 30; i++) { await recordSent(db, 'a1', 1, new Date(now.getTime() + i * 60_000)); }
    const later = new Date(now.getTime() + 40 * 60_000);
    const r = await checkSend(db, (await acc()), 1, 'manual', later);
    expect(r).toMatchObject({ ok: false, code: 'LIMIT' });
  });
  it('trần 1000/ngày: lượt 1001 bị chặn', async () => {
    const { db, acc } = await setup(100);
    const now = noon();
    await db.prepare("INSERT INTO zalo_usage VALUES ('a1', ?, 'message', 1000)").run(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
    expect(await checkSend(db, (await acc()), 1, 'manual', now)).toMatchObject({ ok: false, code: 'LIMIT' });
  });
  it('20 tin / 30 giây: lượt 21 bị chặn', async () => {
    const { db, acc } = await setup(100);
    const now = noon();
    for (let i = 0; i < 20; i++) await recordSent(db, 'a1', 1, new Date(now.getTime() - 1000));
    expect(await checkSend(db, (await acc()), 1, 'manual', now)).toMatchObject({ ok: false, code: 'RATE' });
    expect((await checkSend(db, (await acc()), 1, 'manual', new Date(now.getTime() + 31_000))).ok).toBe(true);
  });
  it('ban đêm vẫn gửi được, kể cả tự động', async () => {
    const { db, acc } = await setup(100);
    const night = new Date(); night.setHours(23, 0, 0, 0);
    expect((await checkSend(db, (await acc()), 1, 'auto', night)).ok).toBe(true);
    expect((await checkSend(db, (await acc()), 1, 'manual', night)).ok).toBe(true);
  });
  it('từ chối nhận tin và tắt gửi', async () => {
    const { db, acc } = await setup(100);
    await db.prepare("INSERT INTO zalo_optouts (account_id, thread_id) VALUES ('a1', 1)").run();
    expect(await checkSend(db, (await acc()), 1, 'manual', noon())).toMatchObject({ code: 'OPTOUT' });
    await db.prepare("UPDATE zalo_accounts SET send_enabled=0").run();
    expect(await checkSend(db, (await acc()), 2, 'manual', noon())).toMatchObject({ code: 'SEND_OFF' });
  });
  it('khoá nick sau 3 lần từ chối liên tiếp trên >=2 hội thoại', async () => {
    const { db, acc } = await setup(100);
    for (let i = 0; i < 3; i++) expect(await recordReject(db, 'a1', 1)).toBeNull();
    await recordReject(db, 'a1', 2); await recordReject(db, 'a1', 2);
    expect(await recordReject(db, 'a1', 2)).toMatch(/từ chối liên tiếp/);
    expect(await checkSend(db, (await acc()), 3, 'manual', noon())).toMatchObject({ code: 'LOCKED' });
  });
  it('gửi thành công xoá chuỗi từ chối', async () => {
    const { db } = await setup(100);
    await recordReject(db, 'a1', 1); await recordReject(db, 'a1', 1); await recordSent(db, 'a1', 1);
    expect(await recordReject(db, 'a1', 1)).toBeNull();
    expect(await recordReject(db, 'a1', 1)).toBeNull();
  });
});

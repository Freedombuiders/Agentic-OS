import { describe, expect, it } from 'vitest';
import { openDb } from './db.js';
import { createCipher } from './crypto.js';

describe('db', () => {
  it('CSDL test (Postgres) có đủ bảng lõi, bảng module và bảng spa', async () => {
    const db = openDb(':memory:');
    const tables = ((await db.prepare("SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public'").all()) as { name: string }[]).map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining(['settings', 'bots', 'crm_deals', 'zalo_messages', 'kt_transactions', 'spa_customer', 'aios_kysely_migration']));
    await db.close();
  });
  it('mã hoá khứ hồi', () => {
    const c = createCipher('abc');
    const enc = c.encrypt('khoá-123');
    expect(enc.startsWith('v1:')).toBe(true);
    expect(c.decrypt(enc)).toBe('khoá-123');
  });
});

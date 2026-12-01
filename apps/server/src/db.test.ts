import { describe, expect, it } from 'vitest';
import { migrate, openDb } from './db.js';
import { createCipher } from './crypto.js';

describe('db', () => {
  it('migrate tạo bảng và chạy lại không đổi gì', () => {
    const db = openDb(':memory:');
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining(['settings', 'bots', '_migrations']));
    expect(migrate(db)).toEqual([]);
  });
  it('mã hoá khứ hồi', () => {
    const c = createCipher('abc');
    const enc = c.encrypt('khoá-123');
    expect(enc.startsWith('v1:')).toBe(true);
    expect(c.decrypt(enc)).toBe('khoá-123');
  });
});

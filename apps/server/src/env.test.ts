import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ensureEncryptionKey } from './env.js';

describe('env', () => {
  const saved = process.env.AIOS_ENCRYPTION_KEY;
  afterEach(() => {
    if (saved === undefined) delete process.env.AIOS_ENCRYPTION_KEY;
    else process.env.AIOS_ENCRYPTION_KEY = saved;
  });

  it('máy mới: tạo AIOS_ENCRYPTION_KEY, giữ nguyên dòng cũ của .env, lần sau không tạo lại', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-env-'));
    const file = path.join(dir, '.env');
    fs.writeFileSync(file, 'AIOS_PORT=4490');
    delete process.env.AIOS_ENCRYPTION_KEY;
    ensureEncryptionKey(file, () => {});
    const key = process.env.AIOS_ENCRYPTION_KEY;
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    const text = fs.readFileSync(file, 'utf8');
    expect(text.startsWith('AIOS_PORT=4490\n')).toBe(true);
    expect(text).toContain(`AIOS_ENCRYPTION_KEY=${key}`);
    ensureEncryptionKey(file, () => {});
    expect(fs.readFileSync(file, 'utf8')).toBe(text);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('không có .env thì tạo file', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-env-'));
    const file = path.join(dir, '.env');
    delete process.env.AIOS_ENCRYPTION_KEY;
    ensureEncryptionKey(file, () => {});
    expect(fs.readFileSync(file, 'utf8')).toMatch(/AIOS_ENCRYPTION_KEY=[0-9a-f]{64}\n$/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

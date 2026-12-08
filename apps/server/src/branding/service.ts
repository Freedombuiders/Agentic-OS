// Tên hiển thị của app: một dòng 'app.name' trong bảng settings (SQLite ctx.db), không lưu thì dùng DEFAULT_APP_NAME.
import type Database from 'better-sqlite3';
import { DEFAULT_APP_NAME, type Branding } from '@aios/shared';

const KEY = 'app.name';

export function getBranding(db: Database.Database): Branding {
  const v = (db.prepare('SELECT value FROM settings WHERE key = ?').get(KEY) as { value: string } | undefined)?.value?.trim();
  return v ? { appName: v, isDefault: false } : { appName: DEFAULT_APP_NAME, isDefault: true };
}

/** Lưu tên mới; null hoặc chuỗi rỗng thì xoá, quay về tên mặc định. */
export function setAppName(db: Database.Database, name: string | null): Branding {
  const v = name?.replace(/\s+/g, ' ').trim() ?? '';
  if (!v) db.prepare('DELETE FROM settings WHERE key = ?').run(KEY);
  else db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KEY, v);
  return getBranding(db);
}

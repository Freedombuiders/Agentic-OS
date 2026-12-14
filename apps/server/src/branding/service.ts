// Tên hiển thị của app: một dòng 'app.name' trong bảng settings (settingsOf(db)), không lưu thì dùng DEFAULT_APP_NAME.
import type { AiosDb } from '../db.js';
import { DEFAULT_APP_NAME, type Branding } from '@aios/shared';
import { settingsOf } from '../pg/settings.js';

const KEY = 'app.name';

export function getBranding(db: AiosDb): Branding {
  const v = (settingsOf(db).get(KEY) ?? undefined)?.trim();
  return v ? { appName: v, isDefault: false } : { appName: DEFAULT_APP_NAME, isDefault: true };
}

/** Lưu tên mới; null hoặc chuỗi rỗng thì xoá, quay về tên mặc định. */
export function setAppName(db: AiosDb, name: string | null): Branding {
  const v = name?.replace(/\s+/g, ' ').trim() ?? '';
  if (!v) void settingsOf(db).set(KEY, null);
  else void settingsOf(db).set(KEY, v);
  return getBranding(db);
}

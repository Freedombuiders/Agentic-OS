// Modules under a license other than the core's (module.json `license`, today only zalo: AGPL-3.0-only) are added only
// after the owner read what that means and agreed. The agreement is stored once per module (kv module.consent.<id>);
// the Module page, the setup wizard and Đề xuất cải tiến all go through this check.
import type { DB } from '../core/db.js';
import type { ModuleManifest } from './sdk.js';

const KEY = (id: string) => `module.consent.${id}`;

export interface LicenseConsent {
  at: string;
  license: string;
}

/** What the owner is told before agreeing (Vietnamese). Shown by the web too; keep the two in sync. */
export function consentNotice(manifest: Pick<ModuleManifest, 'id' | 'name' | 'license'>): string[] {
  const lines = [
    `Module ${manifest.name} theo giấy phép ${manifest.license}, khác giấy phép MIT của phần lõi.`,
    'Nếu bạn phát hành lại hoặc cho người khác dùng một bản đã sửa của module này qua mạng, bạn phải cung cấp mã nguồn của module đó theo AGPL.',
  ];
  if (manifest.id === 'zalo') {
    lines.push(
      'Module Zalo dùng thư viện không chính thức (zca-js) để đăng nhập nick Zalo cá nhân bằng QR. Zalo không hỗ trợ cách này: nick có thể bị hạn chế hoặc bị khoá, nhất là khi gửi nhiều tin. Hãy dùng một nick bạn chấp nhận rủi ro.',
    );
  }
  return lines;
}

export const needsConsent = (manifest: Pick<ModuleManifest, 'license'>): boolean => Boolean(manifest.license && manifest.license !== 'MIT');

export function readConsent(db: DB, id: string): LicenseConsent | null {
  const row = db.prepare('SELECT value FROM kv WHERE key = ?').get(KEY(id)) as { value: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value) as LicenseConsent;
  } catch {
    return null;
  }
}

/** True when the stored agreement is for the module's current license. */
export function hasConsent(db: DB, manifest: Pick<ModuleManifest, 'id' | 'license'>): boolean {
  if (!needsConsent(manifest)) return true;
  return readConsent(db, manifest.id)?.license === manifest.license;
}

export function recordConsent(db: DB, manifest: Pick<ModuleManifest, 'id' | 'license'>, now = new Date()): LicenseConsent {
  const c: LicenseConsent = { at: now.toISOString(), license: manifest.license ?? '' };
  db.prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KEY(manifest.id), JSON.stringify(c));
  return c;
}

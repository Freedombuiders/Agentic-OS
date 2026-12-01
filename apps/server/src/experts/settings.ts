// Cài đặt của "Theo dõi chuyên gia" trong bảng settings (khoá 'experts.*'). Khoá API (GitHub token, Treg) lưu mã hoá.
import type { ExpertRedditSource, ExpertSettings } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { createCipher, type Cipher } from '../crypto.js';

const P = 'experts.';

export function getSetting(ctx: Pick<ServerContext, 'db'>, key: string): string | null {
  const r = ctx.db.prepare('SELECT value FROM settings WHERE key=?').get(P + key) as { value: string } | undefined;
  return r?.value ?? null;
}

export function setSetting(ctx: Pick<ServerContext, 'db'>, key: string, value: string | null): void {
  if (value === null || value === '') ctx.db.prepare('DELETE FROM settings WHERE key=?').run(P + key);
  else ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(P + key, value);
}

const clamp = (v: unknown, fallback: number, min: number, max: number): number => {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function readSettings(ctx: Pick<ServerContext, 'db'>): ExpertSettings {
  const reddit = getSetting(ctx, 'reddit_source');
  return {
    enabled: getSetting(ctx, 'enabled') === '1',
    hour: Math.round(clamp(getSetting(ctx, 'hour'), 7, 0, 23)),
    outlierRatio: clamp(getSetting(ctx, 'outlier_ratio'), 3, 1.5, 50),
    botId: getSetting(ctx, 'bot_id'),
    brainFolder: (getSetting(ctx, 'brain_folder') ?? '').trim(),
    redditSource: (reddit === 'treg' || reddit === 'rss_treg' ? reddit : 'rss') as ExpertRedditSource,
    tregBudgetUsd: clamp(getSetting(ctx, 'treg_budget_usd'), 0, 0, 10_000),
  };
}

/** Đọc một khoá đã mã hoá; null khi chưa đặt hoặc không giải mã được. */
export function readSecret(ctx: Pick<ServerContext, 'db'>, key: string, cipher: Cipher = createCipher()): string | null {
  const v = getSetting(ctx, key);
  if (!v) return null;
  try {
    return cipher.decrypt(v).trim() || null;
  } catch {
    return null;
  }
}

export function writeSecret(ctx: Pick<ServerContext, 'db'>, key: string, value: string | null, cipher: Cipher = createCipher()): void {
  if (value === null) {
    setSetting(ctx, key, null);
    setSetting(ctx, `${key}_last4`, null);
    return;
  }
  setSetting(ctx, key, cipher.encrypt(value.trim()));
  setSetting(ctx, `${key}_last4`, value.trim().slice(-4));
}

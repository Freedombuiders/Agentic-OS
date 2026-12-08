// Chọn nơi lưu dữ liệu spa. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 2 và 7.
//
// Nguyên tắc: chọn TƯỜNG MINH, sai là dừng khởi động. Không bao giờ âm thầm quay về SQLite khi
// cấu hình Postgres hỏng, vì như thế nhân viên sẽ ghi tiền vào một DB khác mà không ai biết.

export type SpaDbConfig = { backend: 'legacy' } | { backend: 'postgres'; url: string };

export class SpaDbConfigError extends Error {}

/** Đọc SPA_DB_BACKEND (legacy | postgres) và SPA_DATABASE_URL. Mặc định legacy (SQLite chung của AIOS). */
export function readSpaDbConfig(env: NodeJS.ProcessEnv = process.env): SpaDbConfig {
  const backend = (env.SPA_DB_BACKEND ?? '').trim() || 'legacy';
  if (backend === 'legacy') return { backend: 'legacy' };
  if (backend !== 'postgres') {
    throw new SpaDbConfigError(`SPA_DB_BACKEND="${backend}" không hợp lệ. Chỉ nhận "legacy" hoặc "postgres".`);
  }
  const url = (env.SPA_DATABASE_URL ?? '').trim();
  if (!url) throw new SpaDbConfigError('SPA_DB_BACKEND=postgres nhưng thiếu SPA_DATABASE_URL.');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new SpaDbConfigError('SPA_DATABASE_URL không phải URL hợp lệ.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new SpaDbConfigError('SPA_DATABASE_URL phải bắt đầu bằng postgres:// hoặc postgresql://.');
  }
  return { backend: 'postgres', url };
}

/**
 * Backend thực sự đang gắn (ctx.spa) phải đúng backend cấu hình. Lệch nghĩa là main.ts chưa mở Postgres
 * (vd một entrypoint khác dựng app) → dừng, không để route âm thầm ghi vào SQLite.
 */
export function assertSpaBackendMatches(cfg: SpaDbConfig, actual: 'legacy' | 'postgres'): void {
  if (cfg.backend !== actual) {
    throw new SpaDbConfigError(
      `SPA_DB_BACKEND=${cfg.backend} nhưng dữ liệu spa đang gắn là ${actual}. Postgres phải được mở trước khi dựng route (main.ts › openSpaRuntime).`,
    );
  }
}

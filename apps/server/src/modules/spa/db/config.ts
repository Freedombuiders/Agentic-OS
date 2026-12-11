// Chọn nơi lưu dữ liệu spa. Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 2 và 7.
//
// Nguyên tắc: sai cấu hình là dừng khởi động, không âm thầm chạy với một CSDL khác.

export type SpaDbConfig = { backend: 'postgres'; url: string };

export class SpaDbConfigError extends Error {}

/**
 * Đọc SPA_DB_BACKEND và SPA_DATABASE_URL. Từ khi bỏ SQLite (giai đoạn 1), Postgres là BẮT BUỘC: SPA_DATABASE_URL
 * cũng là CSDL của phần lõi AIOS (pg/core.ts). "legacy" (SQLite) không còn chạy được.
 */
export function readSpaDbConfig(env: NodeJS.ProcessEnv = process.env): SpaDbConfig {
  const backend = (env.SPA_DB_BACKEND ?? '').trim() || 'postgres';
  if (backend === 'legacy') {
    throw new SpaDbConfigError('SPA_DB_BACKEND=legacy (SQLite) đã bỏ. Xoá dòng này hoặc đặt SPA_DB_BACKEND=postgres, rồi đặt SPA_DATABASE_URL.');
  }
  if (backend !== 'postgres') {
    throw new SpaDbConfigError(`SPA_DB_BACKEND="${backend}" không hợp lệ. Chỉ nhận "postgres".`);
  }
  const url = (env.SPA_DATABASE_URL ?? '').trim();
  if (!url) throw new SpaDbConfigError('Thiếu SPA_DATABASE_URL (Postgres của AIOS, vd postgres://<user>@127.0.0.1:5432/lenxy_spa). Cách cài: CLAUDE.md mục Postgres.');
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

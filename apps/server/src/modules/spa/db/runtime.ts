// Mở nguồn dữ liệu spa lúc server khởi động (main.ts), theo SPA_DB_BACKEND.
//   legacy   → không làm gì: spa dùng SQLite chung của AIOS (ctx.db).
//   postgres → mở pool, chạy migration còn thiếu, dựng store Postgres + chỗ lưu đăng nhập Google (ba_*) trên CÙNG CSDL.
// Lỗi (sai cấu hình, không kết nối được, migration hỏng) → ném ra để server DỪNG, không âm thầm quay về SQLite
// (nhân viên sẽ ghi tiền vào DB khác mà không ai biết). Xem docs/lenxy-smp/11-backend-postgres-s3.md mục 2, 7.
import { sql } from 'kysely';
import { spaBaPostgresDialect, type SpaLoginPg } from '../../../auth/better-auth.js';
import { pgSpaStores, type SpaStores } from '../stores.js';
import type { SpaDbConfig } from './config.js';
import { createSpaPg, migrateSpaPg, type SpaPg } from './pg.js';

export interface SpaRuntime {
  stores: SpaStores;
  /** Truyền cho createAuth → createSpaLogin để bảng ba_* nằm trên Postgres. */
  login: SpaLoginPg;
  pg: SpaPg;
  close(): Promise<void>;
}

/** Số kết nối pool của spa (một tiến trình AIOS). Đổi bằng SPA_DB_POOL_MAX. */
const poolMax = (env: NodeJS.ProcessEnv) => Math.max(2, Math.min(50, Number(env.SPA_DB_POOL_MAX) || 10));

export async function openSpaRuntime(
  cfg: SpaDbConfig,
  log: (m: string) => void,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SpaRuntime | null> {
  if (cfg.backend !== 'postgres') return null;
  const pg = createSpaPg(cfg.url, { max: poolMax(env) });
  try {
    await sql`SELECT 1`.execute(pg);
    // Một tiến trình AIOS duy nhất trên máy: chạy migration ngay lúc khởi động (Migrator có khoá riêng,
    // hai tiến trình cùng lúc vẫn an toàn). Khi tách nhiều instance (bước 4) thì chuyển sang lệnh deploy.
    const done = await migrateSpaPg(pg);
    if (done.length) log(`[spa] Postgres: đã chạy migration ${done.join(', ')}`);
  } catch (e) {
    await pg.destroy().catch(() => {});
    throw new Error(`[spa] Không mở được Postgres (SPA_DATABASE_URL): ${e instanceof Error ? e.message : String(e)}`);
  }
  const stores = pgSpaStores(pg);
  const baDialect = spaBaPostgresDialect(cfg.url, { max: 4 });
  log(`[spa] dữ liệu spa: Postgres ${redact(cfg.url)}`);
  return {
    stores,
    pg,
    login: { team: stores.team, baDialect },
    close: async () => {
      await pg.destroy();
    },
  };
}

/** URL bỏ mật khẩu, để log. */
export function redact(url: string): string {
  try {
    const u = new URL(url);
    if (u.password) u.password = '***';
    return u.toString();
  } catch {
    return 'postgres://…';
  }
}

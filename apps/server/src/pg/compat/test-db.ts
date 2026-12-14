// Postgres trong tiến trình (PGlite) cho test.
// Bản mẫu đã chạy đủ migration (spa + lõi) được dựng MỘT lần rồi lưu ra đĩa (node_modules/.cache, khoá theo nội dung các
// file migration). vitest setupFiles (test-setup.ts) nạp sẵn bản mẫu, nên openTestPgliteSync() mở được CSDL mới đồng bộ:
// mỗi lần gọi là một CSDL trống riêng, nạp từ bản mẫu (nhanh hơn chạy lại ~300 câu migration).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { Kysely, PGliteDialect, sql } from 'kysely';
import { migrateSpaPg, SPA_PG_PARSERS } from '../../modules/spa/db/pg.js';
import { migrateCorePg } from '../core.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type K = Kysely<any>;

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const SERVER_ROOT = path.resolve(import.meta.dirname, '../../..');
let template: Blob | null = null;

function migrationHash(): string {
  const h = createHash('sha256').update(TZ);
  for (const dir of ['src/pg/migrations', 'src/modules/spa/db/migrations']) {
    const abs = path.join(SERVER_ROOT, dir);
    for (const f of fs.readdirSync(abs).sort()) h.update(f).update(fs.readFileSync(path.join(abs, f)));
  }
  for (const f of ['src/pg/core.ts', 'src/modules/spa/db/pg.ts']) h.update(fs.readFileSync(path.join(SERVER_ROOT, f)));
  return h.digest('hex').slice(0, 16);
}

async function buildTemplate(): Promise<Blob> {
  const pglite = new PGlite({ parsers: SPA_PG_PARSERS });
  const k: K = new Kysely({ dialect: new PGliteDialect({ pglite }) });
  await migrateSpaPg(k);
  await migrateCorePg(k);
  // Múi giờ của tiến trình test, lưu vào CSDL để mọi phiên nạp từ mẫu đều dùng (như máy thật: Asia/Ho_Chi_Minh).
  await sql.raw(`ALTER DATABASE postgres SET timezone TO '${TZ}'`).execute(k);
  const blob = await pglite.dumpDataDir('none');
  await pglite.close();
  return blob;
}

/** Gọi một lần trước khi mở CSDL test (test-setup.ts). */
export async function prepareTestTemplate(): Promise<void> {
  if (template) return;
  const dir = path.join(SERVER_ROOT, 'node_modules/.cache/aios-pg');
  const file = path.join(dir, `template-${migrationHash()}.tar`);
  if (fs.existsSync(file)) {
    template = new Blob([fs.readFileSync(file)]);
    return;
  }
  template = await buildTemplate();
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, Buffer.from(await template.arrayBuffer()));
  fs.renameSync(tmp, file);
}

export function openTestPgliteSync(): { kysely: K; pglite: PGlite; close: () => Promise<void> } {
  if (!template) throw new Error('Chưa nạp bản mẫu Postgres test: thiếu setupFiles src/pg/compat/test-setup.ts trong vitest.config.');
  const pglite = new PGlite({ parsers: SPA_PG_PARSERS, loadDataDir: template });
  const kysely: K = new Kysely({ dialect: new PGliteDialect({ pglite }) });
  return {
    kysely,
    pglite,
    close: async () => {
      await kysely.destroy().catch(() => {});
      if (!pglite.closed) await pglite.close().catch(() => {});
    },
  };
}

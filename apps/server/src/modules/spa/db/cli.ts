// Lệnh vận hành Postgres của spa.
//   npm run spa:db -- migrate [url]   chạy migration còn thiếu (gọi đúng MỘT lần mỗi lần deploy, không phải mỗi instance)
//   npm run spa:db -- types   [url]   dựng DB tạm, chạy migration, sinh lại src/modules/spa/db/schema.gen.ts bằng kysely-codegen
//   npm run spa:db -- verify  [url]   như `types` nhưng chỉ kiểm schema.gen.ts có khớp migration không (dùng trong CI)
//   npm run spa:db -- import <file-sqlite> [url] [--replace] [--dry-run]
//                                     chép dữ liệu spa từ SQLite sang Postgres (chạy migration trước), đối soát từng hàng
//                                     trong cùng transaction; --dry-run chép + đối soát rồi cuộn lại. Xem import-sqlite.ts.
//   npm run spa:db -- backup  [url] [--keep=N]   pg_dump (định dạng custom) vào data/backups/spa-<thời điểm>.dump;
//                                     --keep=N chỉ giữ N bản mới nhất. Lịch hằng ngày: scripts/spa-backup.sh (launchd).
//                                     Khôi phục: createdb <db-mới> && pg_restore -d <db-mới> <file>.dump
// url mặc định lấy từ SPA_DATABASE_URL. Với types/verify, url là Postgres quản trị: lệnh tạo rồi xoá một DB tạm trên đó.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import { importSqliteToPg } from './import-sqlite.js';
import { createSpaPg, migrateSpaPg } from './pg.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, 'schema.gen.ts');

/** Kiểu ánh xạ: khớp SPA_PG_PARSERS (pg.ts) — int8 ra number an toàn, ngày/giờ ra chuỗi DTO. */
const TYPE_MAPPING = JSON.stringify({ int8: 'number', timestamptz: 'string', date: 'string', jsonb: 'unknown', json: 'unknown' });

async function main(): Promise<void> {
  const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  if (args[0] === 'import') {
    const [, file, impUrl = process.env.SPA_DATABASE_URL] = args;
    if (!file || !impUrl) {
      console.error('Cách dùng: spa:db import <file-sqlite> [postgres-url] [--replace] [--dry-run]');
      process.exit(2);
    }
    const db = createSpaPg(impUrl, { max: 2 });
    try {
      const done = await migrateSpaPg(db);
      if (done.length) console.log(`Đã chạy migration: ${done.join(', ')}`);
      const r = await importSqliteToPg(file, db, {
        replace: flags.has('--replace'),
        dryRun: flags.has('--dry-run'),
        log: (m) => console.log(m),
      });
      for (const w of r.warnings) console.log(`  (lưu ý) ${w}`);
      for (const c of r.checks) console.log(`  ✓ ${c}`);
      const total = r.tables.reduce((s, t) => s + t.rows, 0);
      console.log(`${r.dryRun ? 'Chạy thử xong (đã cuộn lại)' : 'Đã chép'}: ${total} hàng, ${r.tables.length} bảng.`);
    } finally {
      await db.destroy();
    }
    return;
  }
  if (args[0] === 'backup') {
    const bUrl = args[1] ?? process.env.SPA_DATABASE_URL;
    if (!bUrl) {
      console.error('Cách dùng: spa:db backup [postgres-url]  (hoặc đặt SPA_DATABASE_URL)');
      process.exit(2);
    }
    const dir = path.resolve(HERE, '../../../../../../data/backups');
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `spa-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`);
    execFileSync('pg_dump', ['--format=custom', '--no-owner', `--file=${file}`, bUrl], { stdio: 'inherit' });
    console.log(`Đã sao lưu: ${file}`);
    // --keep=N: chỉ giữ N bản spa-*.dump mới nhất (tên chứa thời điểm ISO nên sắp theo tên = theo thời gian).
    const keepArg = [...flags].find((f) => f.startsWith('--keep='));
    const keep = keepArg ? Number(keepArg.slice('--keep='.length)) : 0;
    if (keep > 0) {
      const old = readdirSync(dir).filter((f) => /^spa-.*\.dump$/.test(f)).sort().reverse().slice(keep);
      for (const f of old) rmSync(path.join(dir, f));
      if (old.length) console.log(`Đã xoá ${old.length} bản cũ (giữ ${keep}).`);
    }
    return;
  }
  const [cmd, argUrl] = args;
  const url = argUrl ?? process.env.SPA_DATABASE_URL;
  if (!cmd || !url) {
    console.error('Cách dùng: spa:db <migrate|types|verify> [postgres-url]  (hoặc đặt SPA_DATABASE_URL)');
    process.exit(2);
  }
  if (cmd === 'migrate') {
    const db = createSpaPg(url, { max: 1 });
    try {
      const done = await migrateSpaPg(db);
      console.log(done.length ? `Đã chạy: ${done.join(', ')}` : 'Không có migration mới.');
    } finally {
      await db.destroy();
    }
    return;
  }
  if (cmd !== 'types' && cmd !== 'verify') {
    console.error(`Lệnh không hợp lệ: ${cmd}`);
    process.exit(2);
  }
  const tmp = `spa_codegen_${randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const admin = createSpaPg(url, { max: 1 });
  await sql.raw(`CREATE DATABASE ${tmp}`).execute(admin);
  const tmpUrl = new URL(url);
  tmpUrl.pathname = `/${tmp}`;
  try {
    const db = createSpaPg(tmpUrl.toString(), { max: 1 });
    await migrateSpaPg(db);
    await db.destroy();
    execFileSync(
      'npx',
      [
        'kysely-codegen', '--dialect', 'postgres', '--url', tmpUrl.toString(), '--out-file', OUT,
        '--exclude-pattern', 'spa_kysely_migration*', '--type-mapping', TYPE_MAPPING,
        ...(cmd === 'verify' ? ['--verify'] : []),
      ],
      { stdio: 'inherit' },
    );
  } finally {
    await sql.raw(`DROP DATABASE IF EXISTS ${tmp}`).execute(admin);
    await admin.destroy();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

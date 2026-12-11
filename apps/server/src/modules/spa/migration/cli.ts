// Lệnh di trú Lenxy SMP (07-data-migration.md mục 3). Chạy từ gốc repo:
//
//   npx tsx apps/server/src/modules/spa/migration/cli.ts --step=extract              tách _bundle.json → <thực thể>.json
//   npx tsx apps/server/src/modules/spa/migration/cli.ts --step=all --dry-run        nạp thử + đối soát rồi rollback
//   npx tsx apps/server/src/modules/spa/migration/cli.ts --step=all --from=1 --to=12 nạp thật
//   npx tsx apps/server/src/modules/spa/migration/cli.ts --step=customers            một bước
//   npx tsx apps/server/src/modules/spa/migration/cli.ts --verify                     chỉ đối soát
//
// Tuỳ chọn:
//   --db=<file>            mặc định data/aios.db. NHỚ dừng dev server và sao lưu trước khi nạp thật.
//   --data=<thư mục>       mặc định data/legacy-myspa
//   --accept-usage=THE-LT-50[,…]  chủ đã đồng ý lấy số buổi đã dùng theo đơn hàng cho các thẻ này
//   --report=<file.md>     ghi ghi chú (trường thiếu / giá trị đoán) ra file
//
// Mã thoát ≠ 0 khi còn chỗ lệch phải dừng hoặc đối soát lệch.
import fs from 'node:fs';
import { openDb } from '../../../sqlite-legacy.js';
import { runExtract } from './extract/split.js';
import { runLoad, STEPS, type Step } from './load/index.js';
import { DEFAULT_DB, LEGACY_DIR } from './paths.js';
import { transform } from './transform/index.js';
import { formatVerify, verify } from './verify/index.js';

const args = new Map<string, string>();
for (const a of process.argv.slice(2)) {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
  if (m) args.set(m[1]!, m[2] ?? 'true');
}
const dataDir = args.get('data') ?? LEGACY_DIR;
const dbFile = args.get('db') ?? DEFAULT_DB;
const dryRun = args.has('dry-run');
const step = args.get('step') ?? (args.has('verify') ? 'verify' : 'all');

function pickSteps(): Step[] {
  if (step === 'all') {
    const from = Number(args.get('from') ?? 1);
    const to = Number(args.get('to') ?? STEPS.length);
    return STEPS.slice(from - 1, to);
  }
  if (!(STEPS as readonly string[]).includes(step)) throw new Error(`Bước "${step}" không có. Chọn: extract, verify, all, ${STEPS.join(', ')}`);
  return [step as Step];
}

async function main(): Promise<number> {
  if (step === 'extract') {
    runExtract(dataDir);
    return 0;
  }
  // Bộ nạp MySpa ghi vào SQLite. Spa đã chạy Postgres thì nạp vào SQLite là ghi vào DB không ai đọc nữa → chặn.
  // (Nạp lại từ MySpa: nạp vào một file SQLite riêng bằng --db=…, rồi `npm run spa:db -- import <file> --replace`.)
  if (process.env.SPA_DB_BACKEND?.trim() === 'postgres' && !args.has('db') && step !== 'verify') {
    console.error('SPA_DB_BACKEND=postgres: không nạp vào data/aios.db nữa. Dùng --db=<file riêng> rồi spa:db import.');
    return 2;
  }
  const db = openDb(dbFile);
  try {
    if (step === 'verify') {
      const rep = verify(db);
      console.log(formatVerify(rep));
      return rep.ok ? 0 : 2;
    }
    const model = transform(dataDir, { acceptUsageFromOrders: (args.get('accept-usage') ?? '').split(',').filter(Boolean) });
    if (args.has('report')) fs.writeFileSync(args.get('report')!, `# Ghi chú di trú\n\n${model.notes.map((n) => `- ${n}`).join('\n')}\n`);
    if (model.blockers.length) {
      console.error(`DỪNG: ${model.blockers.length} chỗ lệch, chưa ghi gì vào DB.\n- ${model.blockers.join('\n- ')}`);
      return 1;
    }
    const steps = pickSteps();
    const full = steps.length === STEPS.length;
    const { results, after } = runLoad(db, model, steps, { dryRun, afterLoad: full ? verify : undefined });
    for (const r of results) {
      const ins = Object.entries(r.inserted).map(([t, n]) => `${t}+${n}`).join(' ');
      const sk = Object.entries(r.skipped).map(([t, n]) => `${t}=${n}`).join(' ');
      console.log(`[${r.step}] ghi: ${ins || '—'}${sk ? `  | đã có, bỏ qua: ${sk}` : ''}`);
      for (const msg of r.messages) console.log(`   ${msg}`);
    }
    console.log(`\nGhi chú (${model.notes.length}):\n- ${model.notes.join('\n- ')}\n`);
    if (after) console.log(formatVerify(after));
    console.log(dryRun ? '\n[dry-run] đã ROLLBACK, DB không đổi.' : `\nĐã nạp vào ${dbFile}.`);
    return after && !after.ok ? 2 : 0;
  } finally {
    await db.close();
  }
}

try {
  process.exitCode = await main();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}

#!/usr/bin/env node
// Sao lưu nóng dữ liệu quan trọng (data/aios.db + .env + snapshot trạng thái Git) trước khi cập nhật code.
// Chạy an toàn trên cả macOS, Windows, Linux kể cả khi AIOS đang chạy (dùng API .backup() của better-sqlite3).
// Cách dùng: npm run update:backup

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function pad(n) {
  return String(n).padStart(2, '0');
}

function timestampSlug(d = new Date()) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function gitOut(args) {
  const res = spawnSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', stdio: 'pipe' });
  if (res.error || res.status !== 0) return '';
  return (res.stdout || '').trim();
}

async function backupSqlite(srcDb, destDb) {
  const { default: Database } = await import('better-sqlite3');
  const db = new Database(srcDb, { readonly: true });
  try {
    await db.backup(destDb);
  } finally {
    db.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const slug = `pre-update-${timestampSlug()}`;
  const backupRoot = path.join(REPO_ROOT, 'data', 'backups');
  const targetDir = path.join(backupRoot, slug);

  const srcDb = path.join(REPO_ROOT, 'data', 'aios.db');
  const srcEnv = path.join(REPO_ROOT, '.env');

  console.log(`=== SAO LƯU TRƯỚC KHI CẬP NHẬT (${slug}) ===`);
  if (dryRun) {
    console.log(`[DRY-RUN] Sẽ tạo thư mục: ${targetDir}`);
    console.log(`[DRY-RUN] DB nguồn: ${fs.existsSync(srcDb) ? srcDb : '(chưa có)'}`);
    console.log(`[DRY-RUN] .env nguồn: ${fs.existsSync(srcEnv) ? srcEnv : '(chưa có)'}`);
    return;
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const backedUp = [];
  if (fs.existsSync(srcDb)) {
    const destDb = path.join(targetDir, 'aios.db');
    await backupSqlite(srcDb, destDb);
    backedUp.push('aios.db');
    console.log(`[OK] Đã sao lưu nóng SQLite: ${destDb}`);
  } else {
    console.log('[INFO] Chưa có data/aios.db — bỏ qua.');
  }

  if (fs.existsSync(srcEnv)) {
    const destEnv = path.join(targetDir, '.env');
    fs.copyFileSync(srcEnv, destEnv);
    if (process.platform !== 'win32') {
      try { fs.chmodSync(destEnv, 0o600); } catch { /* ignore */ }
    }
    backedUp.push('.env');
    console.log(`[OK] Đã sao lưu cấu hình: ${destEnv}`);
  } else {
    console.log('[INFO] Chưa có .env — bỏ qua.');
  }

  const manifest = {
    createdAt: new Date().toISOString(),
    branch: gitOut(['rev-parse', '--abbrev-ref', 'HEAD']) || null,
    commit: gitOut(['rev-parse', 'HEAD']) || null,
    shallow: gitOut(['rev-parse', '--is-shallow-repository']) === 'true',
    dirtyFiles: gitOut(['status', '--porcelain']).split(/\r?\n/).filter(Boolean),
    files: backedUp,
  };
  fs.writeFileSync(path.join(targetDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  console.log(`[OK] Hoàn tất sao lưu tại: ${targetDir}`);
  console.log(`     Commit hiện tại: ${manifest.commit || '(không phải git repo)'} (nhánh: ${manifest.branch || '?'})`);
  if (manifest.dirtyFiles.length > 0) {
    console.log(`     Có ${manifest.dirtyFiles.length} file đang sửa cục bộ (vibe-coding) — hãy tạo nhánh backup Git trước khi merge.`);
  }
}

main().catch((err) => {
  console.error(`[LỖI] Sao lưu thất bại: ${err?.message || err}`);
  process.exit(1);
});

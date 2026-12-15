import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { ROOT, loadEnv } from '../env.js';
import { openDb } from '../db.js';
import { call } from '../genbot/bots.js';
import { createGenbotSupervisor, genbotServerState } from '../genbot/supervisor.js';
import { installClaudeSkills, installVault, loadTeam, SOURCE } from './vault.js';
import { syncTeam } from './sync.js';

const dataDir = path.join(ROOT, 'data');

/** Đối chiếu PID để tránh ghi nhầm GenBot của một bản clone khác đang chiếm cổng. */
async function waitForProject(ui: string) {
  const lease = path.join(dataDir, 'genbot', 'openmausbot-server.lease');
  for (let i = 0; i < 60; i++) {
    const state = genbotServerState();
    if (state.kind === 'missing' || state.kind === 'crashed') throw new Error(state.reason);
    const health = await call({}, ui + '/api/health').catch(() => null);
    if (health?.status === 200) {
      const pid = (health.data as { pid?: number })?.pid;
      if (!pid || !fs.existsSync(lease) || JSON.parse(fs.readFileSync(lease, 'utf8')).pid !== pid) {
        throw new Error(`${ui} không thuộc data/genbot của bản cài này. Kiểm tra các cổng trong .env.`);
      }
      return;
    }
    await wait(500);
  }
  throw new Error(`Không kết nối được ${ui}. Kiểm tra GenBot và .env rồi chạy lại npm run brain:sync.`);
}

async function main() {
  const action = process.argv[2];
  if (!['check', 'vault', 'sync', 'skills'].includes(action ?? '')) throw new Error('Chọn check, vault, skills hoặc sync.');
  const source = loadTeam(SOURCE);
  console.log(`Brain OS · 7 tầng, 14 plugin, ${source.length} bot, 50 skill video.`);
  if (action === 'check') return;
  if (action === 'skills') {
    const dest = path.join(os.homedir(), '.claude', 'skills');
    const added = installClaudeSkills(dest);
    console.log(`Đã chép ${added} skill video vào ${dest}. Giữ nguyên ${50 - added} thư mục có sẵn.`);
    return;
  }
  loadEnv();
  const ctx = { db: openDb(), dataDir, log: console.log };
  const supervisor = createGenbotSupervisor({ keepRunning: false });
  try {
    const team = installVault(ctx);
    if (action === 'vault') return;
    const port = Number(process.env.AIOS_GENBOT_SERVER_PORT);
    const webhook = Number(process.env.AIOS_GENBOT_WEBHOOK_PORT);
    const ui = `http://127.0.0.1:${port}`;
    if (!port || !webhook || process.env.AIOS_GENBOT_UI_URL?.replace(/\/+$/, '') !== ui ||
        process.env.GENBOT_BASE_URL?.replace(/\/+$/, '') !== `http://127.0.0.1:${webhook}` ||
        path.resolve(ROOT, process.env.AIOS_GENBOT_DATA_DIR ?? '') !== path.join(dataDir, 'genbot')) {
      throw new Error('Cần GenBot riêng tại data/genbot. Đối chiếu các biến GenBot trong .env với .env.example.');
    }
    if (!process.env.AIOS_ENCRYPTION_KEY?.trim()) throw new Error('Không thể lưu khoá mã hoá vào .env.');
    await supervisor.start(ctx);
    await waitForProject(ui);
    await syncTeam(ctx, team, { ui });
    console.log(`Chạy npm start, mở ${ui} và kết nối tài khoản AI của bạn.`);
  } finally {
    await supervisor.stop();
    ctx.db.close();
  }
}

main().catch((err) => {
  console.error('[Brain OS]', err instanceof Error ? err.message : 'Không thể cài đặt.');
  process.exitCode = 1;
});

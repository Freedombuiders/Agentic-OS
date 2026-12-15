#!/usr/bin/env node
// Kiểm chứng nghiệm thu đầu ra sau khi cài đặt Founder Agentic OS (macOS & Windows).
// Chỉ trả mã thoát 0 khi ĐẠT TOÀN BỘ tiêu chuẩn: công cụ nền + Claude Code + Codex, build, dịch vụ, MCP aios,
// Kho kiến thức Brain OS, đủ 38/38 bot (16 Brain OS + 14 Marketing + 8 MyAgenticOS) đã liên kết Bot API, và nguồn skill.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const BOT_GROUPS = [
  {
    key: 'brain-os',
    label: '16 bot Brain OS',
    file: 'template/brain-os/team.json',
    fixCmd: 'npm run brain:sync',
  },
  {
    key: 'marketing',
    label: '14 bot Marketing & Video',
    file: 'template/brain-os/marketing-bots.json',
    fixCmd: 'npm run marketing:bots',
  },
  {
    key: 'myagenticos',
    label: '8 bot mẫu MyAgenticOS',
    file: 'template/bots/manifest.json',
    fixCmd: 'npm run template:sync',
  },
];

const HIGGSFIELD_SKILLS = [
  'higgsfield-brandkit',
  'higgsfield-faceless-video',
  'higgsfield-generate',
  'higgsfield-marketplace-cards',
  'higgsfield-product-photoshoot',
  'higgsfield-soul-id',
  'higgsfield-video-explainer',
  'higgsfield-websites',
  'higgsfield-youtube-thumbnail',
];

export function parseEnvFile(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

export function loadExpectedBots(root = ROOT) {
  const groups = [];
  for (const g of BOT_GROUPS) {
    const full = path.join(root, g.file);
    if (!fs.existsSync(full)) {
      groups.push({ ...g, exists: false, expected: [] });
      continue;
    }
    const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.bots) ? parsed.bots : [];
    const expected = list
      .map((b) => String(b.name || b.id || '').trim())
      .filter(Boolean);
    groups.push({ ...g, exists: true, expected });
  }
  return groups;
}

const norm = (s) => String(s || '').trim().toLowerCase();

/**
 * Đối chiếu danh sách bot từ GET /api/genbot/bots với 3 manifest chuẩn (tổng 38 bot).
 * Trả chi tiết từng nhóm: tổng yêu cầu, đã tạo, đã liên kết (linked + botApi=on), thiếu và lỗi liên kết.
 */
export function evaluateBots(expectedGroups, liveBots) {
  const byName = new Map();
  const byId = new Map();
  for (const b of liveBots) {
    if (b?.name) byName.set(norm(b.name), b);
    if (b?.id) byId.set(norm(b.id), b);
  }

  let expectedTotal = 0;
  let foundTotal = 0;
  let linkedTotal = 0;
  const results = [];

  for (const g of expectedGroups) {
    const missing = [];
    const unlinked = [];
    const apiOff = [];
    let found = 0;
    let ready = 0;

    for (const want of g.expected) {
      expectedTotal++;
      const hit = byName.get(norm(want)) ?? byId.get(norm(want));
      if (!hit) {
        missing.push(want);
        continue;
      }
      found++;
      foundTotal++;
      if (!hit.linked) {
        unlinked.push(want);
      } else if (hit.botApi !== 'on') {
        apiOff.push(want);
      } else {
        ready++;
        linkedTotal++;
      }
    }

    results.push({
      key: g.key,
      label: g.label,
      fixCmd: g.fixCmd,
      manifestExists: g.exists,
      expected: g.expected.length,
      found,
      ready,
      missing,
      unlinked,
      apiOff,
      ok: g.exists && missing.length === 0 && unlinked.length === 0 && apiOff.length === 0,
    });
  }

  return {
    ok: results.every((r) => r.ok) && expectedTotal > 0,
    expectedTotal,
    foundTotal,
    linkedTotal,
    liveTotal: liveBots.length,
    groups: results,
  };
}

function runCmd(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32', timeout: 8000 });
  if (r.error || r.status !== 0) return null;
  return (r.stdout || r.stderr || '').trim().split(/\r?\n/)[0] || 'ok';
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function runVerification({ root = ROOT, envOverride = null } = {}) {
  const envPath = path.join(root, '.env');
  const envFile = fs.existsSync(envPath) ? parseEnvFile(fs.readFileSync(envPath, 'utf8')) : {};
  const env = { ...envFile, ...process.env, ...(envOverride || {}) };
  const aiosPort = Number(env.AIOS_PORT) || 4580;
  const aiosUrl = `http://127.0.0.1:${aiosPort}`;

  const checks = [];
  const add = (id, label, ok, detail, fix = null, required = true) => {
    checks.push({ id, label, ok: Boolean(ok), detail, fix, required });
  };

  // 1. Công cụ nền & AI CLI bắt buộc
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  add('node', 'Node.js >= 22 (khuyến nghị 24 LTS)', nodeMajor >= 22, `v${process.versions.node}`, 'Cài Node.js 24 LTS');
  const gitVer = runCmd('git', ['--version']);
  add('git', 'Git CLI', Boolean(gitVer), gitVer || 'Chưa cài', 'Cài Git');
  const ffmpegVer = runCmd('ffmpeg', ['-version']);
  add('ffmpeg', 'FFmpeg', Boolean(ffmpegVer), ffmpegVer ? ffmpegVer.slice(0, 60) : 'Chưa cài', 'Cài FFmpeg');
  const claudeVer = runCmd('claude', ['--version']);
  add('claude', 'Claude Code CLI (claude)', Boolean(claudeVer), claudeVer || 'Chưa cài', 'macOS: curl -fsSL https://claude.ai/install.sh | bash · Windows: irm https://claude.ai/install.ps1 | iex');
  const codexVer = runCmd('codex', ['--version']);
  add('codex', 'OpenAI Codex CLI (codex)', Boolean(codexVer), codexVer || 'Chưa cài', 'npm install -g @openai/codex');
  const dockerVer = runCmd('docker', ['--version']);
  const dockerDaemon = dockerVer ? runCmd('docker', ['info', '--format', '{{.ServerVersion}}']) : null;
  add(
    'docker',
    'Docker (cho máy tính ảo / CUA GenBot)',
    Boolean(dockerVer),
    dockerVer ? (dockerDaemon ? `${dockerVer} (daemon v${dockerDaemon} đang chạy)` : `${dockerVer} (chưa bật Docker Desktop/OrbStack)`) : 'Chưa cài',
    'macOS: brew install --cask docker (hoặc orbstack) · Windows: winget install -e --id Docker.DockerDesktop',
  );

  // 2. Build & file cấu hình
  const hasServerBuild = fs.existsSync(path.join(root, 'apps/server/dist/main.js'));
  const hasWebBuild = fs.existsSync(path.join(root, 'apps/web/dist/index.html'));
  add('build', 'Build AIOS (server + web)', hasServerBuild && hasWebBuild, hasServerBuild && hasWebBuild ? 'Đã có dist/' : 'Thiếu dist/', 'npm run build');

  const hasEnvKey = Boolean(envFile.AIOS_ENCRYPTION_KEY && envFile.AIOS_ENCRYPTION_KEY.trim().length >= 16);
  add('env', 'File .env & AIOS_ENCRYPTION_KEY', fs.existsSync(envPath) && hasEnvKey, hasEnvKey ? 'Đã có khoá mã hoá' : 'Thiếu .env hoặc AIOS_ENCRYPTION_KEY', 'npm run brain:setup');

  // 3. Nguồn skill & mẫu video
  const missingHf = HIGGSFIELD_SKILLS.filter((s) => !fs.existsSync(path.join(root, 'vendor/higgsfield-skills', s, 'SKILL.md')));
  const hasReaSkill = fs.existsSync(path.join(root, 'vendor/rea-video/skills/rea-video/SKILL.md'));
  add(
    'marketing-skill-sources',
    'Nguồn 10 skill Marketing (9 Higgsfield + rea-video)',
    missingHf.length === 0 && hasReaSkill,
    missingHf.length === 0 && hasReaSkill ? 'Đủ 10/10 nguồn skill' : `Thiếu: ${[...missingHf, ...(hasReaSkill ? [] : ['rea-video'])].join(', ')}`,
    'git pull --ff-only',
  );

  const reaBin = runCmd('rea-video', ['--help']) || (fs.existsSync(path.join(root, 'vendor/rea-video/.venv')) ? '.venv sẵn sàng' : null);
  add('rea-video-cli', 'CLI rea-video', Boolean(reaBin), reaBin ? 'Đã cài' : 'Chưa cài', 'npm run rea-video:setup');

  const hasFlowCatalog = fs.existsSync(path.join(root, 'data/flow-templates/catalog.json'));
  add('flow-templates', 'Kho mẫu Video Studio (88 mẫu)', hasFlowCatalog, hasFlowCatalog ? 'Đã có data/flow-templates/' : 'Thiếu data/flow-templates/catalog.json', 'git pull --ff-only');

  // 4. Kiểm tra dịch vụ sống: AIOS health, MCP aios, Brain OS
  let health = null;
  try {
    health = await fetchJson(`${aiosUrl}/api/health`);
    add('health', `AIOS & GenBot (${aiosUrl}/api/health)`, Boolean(health.ok && health.genbot?.reachable), `ok=${health.ok}, genbot.reachable=${health.genbot?.reachable}`, 'npm start');
  } catch (e) {
    add('health', `AIOS & GenBot (${aiosUrl}/api/health)`, false, `Không kết nối được: ${e.message}`, 'npm start');
  }

  try {
    const mcp = await fetchJson(`${aiosUrl}/api/mcp-link`);
    const ok = Boolean(mcp?.status?.registered && mcp?.status?.enabled);
    add('mcp', 'MCP "aios" trong GenBot', ok, `registered=${mcp?.status?.registered}, enabled=${mcp?.status?.enabled}`, 'Đợi 15–30s sau npm start hoặc kiểm tra /api/mcp-link');
  } catch (e) {
    add('mcp', 'MCP "aios" trong GenBot', false, `Lỗi đọc /api/mcp-link: ${e.message}`, 'npm start');
  }

  try {
    const folders = await fetchJson(`${aiosUrl}/api/brain/folders`);
    const list = Array.isArray(folders) ? folders : folders?.items || folders?.folders || [];
    const mainBrain = list.find((f) => f.id === 'chinh');
    const ok = Boolean(mainBrain && mainBrain.exists && Number(mainBrain.docs || 0) > 0);
    add('brain', 'Kho kiến thức Brain OS (chinh)', ok, mainBrain ? `${mainBrain.name}: ${mainBrain.docs} ghi chú` : 'Chưa đăng ký kho chinh', 'npm run brain:sync');
  } catch (e) {
    add('brain', 'Kho kiến thức Brain OS (chinh)', false, `Lỗi đọc /api/brain/folders: ${e.message}`, 'npm run brain:sync');
  }

  // 5. Nghiệm thu đủ 38 bot (16 Brain OS + 14 Marketing + 8 MyAgenticOS)
  let botReport = null;
  try {
    const gb = await fetchJson(`${aiosUrl}/api/genbot/bots`);
    const liveBots = Array.isArray(gb) ? gb : gb?.bots || [];
    const expectedGroups = loadExpectedBots(root);
    botReport = evaluateBots(expectedGroups, liveBots);

    add(
      'bots-total',
      `Tổng đội bot (${botReport.expectedTotal} bot bắt buộc)`,
      botReport.ok,
      `${botReport.foundTotal}/${botReport.expectedTotal} đã tạo · ${botReport.linkedTotal}/${botReport.expectedTotal} đã liên kết Bot API (tổng trên GenBot: ${botReport.liveTotal})`,
      'Chạy lại lệnh đồng bộ tương ứng của nhóm thiếu bên dưới',
    );

    for (const g of botReport.groups) {
      const parts = [`${g.ready}/${g.expected} sẵn sàng`];
      if (g.missing.length) parts.push(`thiếu ${g.missing.length}: ${g.missing.join(', ')}`);
      if (g.unlinked.length) parts.push(`chưa link: ${g.unlinked.join(', ')}`);
      if (g.apiOff.length) parts.push(`Bot API tắt: ${g.apiOff.join(', ')}`);
      add(`bots-${g.key}`, `Đội ${g.label}`, g.ok, parts.join(' | '), g.fixCmd);
    }
  } catch (e) {
    add('bots-total', 'Tổng đội bot (38 bot bắt buộc)', false, `Lỗi đọc /api/genbot/bots: ${e.message}`, 'npm start');
  }

  const failed = checks.filter((c) => c.required && !c.ok);
  return {
    ok: failed.length === 0,
    aiosUrl,
    failedCount: failed.length,
    totalCount: checks.length,
    checks,
    botReport,
  };
}

// Chỉ chạy CLI khi gọi trực tiếp
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const asJson = process.argv.includes('--json');
  runVerification()
    .then((res) => {
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(`\n=== KIỂM TRA NGHIỆM THU SETUP — FOUNDER AGENTIC OS ===`);
        for (const c of res.checks) {
          const icon = c.ok ? '✅ PASS' : '❌ FAIL';
          console.log(`${icon} | ${c.label}: ${c.detail}`);
          if (!c.ok && c.fix) console.log(`         ↳ Cách sửa: ${c.fix}`);
        }
        console.log(`\nKết quả: ${res.ok ? 'PASS TOÀN BỘ' : `FAIL (${res.failedCount}/${res.totalCount} hạng mục chưa đạt)`}\n`);
      }
      process.exit(res.ok ? 0 : 1);
    })
    .catch((e) => {
      console.error('Lỗi kiểm tra setup:', e);
      process.exit(1);
    });
}

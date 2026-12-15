#!/usr/bin/env node
// Tự động gán domain qua Cloudflare Tunnel bằng `cloudflared` CLI (không cần vào Dashboard).
// Dùng trực tiếp bởi AI Agent (Claude Code / Codex) hoặc người dùng:
//   npm run domain:setup -- tenmien.vn
//   npm run domain:setup -- --os app.tenmien.vn --bot gb.tenmien.vn
//   npm run domain:setup -- --status
//   npm run domain:setup -- tenmien.vn --dry-run

import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..');

const LAUNCH_AGENT_LABEL = 'com.founderos.cloudflared';

/** Các hậu tố tên miền 2 tầng phổ biến (để kiểm tra 2 subdomain chung 1 domain gốc). */
const MULTI_PART_TLDS = new Set([
  'com.vn', 'net.vn', 'org.vn', 'edu.vn', 'gov.vn', 'int.vn', 'ac.vn', 'biz.vn', 'info.vn', 'name.vn', 'pro.vn', 'health.vn',
  'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'me.uk',
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
  'co.jp', 'ne.jp', 'or.jp', 'go.jp', 'ac.jp',
  'com.sg', 'net.sg', 'org.sg', 'edu.sg', 'gov.sg',
  'com.my', 'net.my', 'org.my', 'edu.my', 'gov.my',
  'co.th', 'in.th', 'ac.th', 'go.th', 'or.th',
  'co.id', 'or.id', 'ac.id', 'go.id', 'web.id',
  'com.tw', 'org.tw', 'edu.tw', 'gov.tw',
  'com.hk', 'org.hk', 'edu.hk', 'gov.hk',
  'co.kr', 'or.kr', 'go.kr', 'ac.kr',
  'co.nz', 'org.nz', 'govt.nz', 'ac.nz',
  'com.br', 'org.br', 'net.br', 'gov.br',
  'com.mx', 'org.mx', 'gob.mx',
  'co.in', 'net.in', 'org.in', 'gov.in', 'ac.in',
]);

const HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Chuẩn hoá hostname (bỏ https://, đường dẫn, dấu /, viết thường). */
export function normalizeHost(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.trim().toLowerCase();
  s = s.replace(/^https?:\/\//, '');
  s = s.replace(/\/.*$/, '');
  s = s.replace(/:\d+$/, '');
  s = s.replace(/\.+$/, '');
  return s;
}

/** Lấy tên miền gốc (registrable domain / eTLD+1) để kiểm tra SameSite=Strict. */
export function registrableDomain(host) {
  const clean = normalizeHost(host);
  if (!HOSTNAME_RE.test(clean)) return null;
  const parts = clean.split('.');
  if (parts.length < 2) return null;
  if (parts.length >= 3) {
    const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
    if (MULTI_PART_TLDS.has(lastTwo)) {
      return parts.slice(-3).join('.');
    }
  }
  return parts.slice(-2).join('.');
}

/** Kiểm tra và sinh cặp (osHost, botHost, rootDomain) hợp lệ. */
export function resolveDomainPair({ domain, osHost, botHost }) {
  let osH = normalizeHost(osHost || '');
  let botH = normalizeHost(botHost || '');
  const rootArg = normalizeHost(domain || '');

  if (rootArg && !osH && !botH) {
    if (!HOSTNAME_RE.test(rootArg)) {
      throw new Error(`Tên miền không hợp lệ: "${domain}". Ví dụ đúng: congty.vn`);
    }
    const base = registrableDomain(rootArg);
    // Nếu người dùng truyền trực tiếp domain gốc (vd congty.vn) -> os.congty.vn & bot.congty.vn
    // Nếu người dùng truyền subdomain (vd ai.congty.vn) -> os.ai.congty.vn & bot.ai.congty.vn (vẫn cùng eTLD+1)
    if (!base) throw new Error(`Không xác định được tên miền gốc từ "${domain}".`);
    osH = `os.${rootArg}`;
    botH = `bot.${rootArg}`;
  } else if (rootArg && (!osH || !botH)) {
    osH = osH || `os.${rootArg}`;
    botH = botH || `bot.${rootArg}`;
  }

  if (!osH || !botH) {
    throw new Error('Cần truyền tên miền gốc (vd: npm run domain:setup -- tenmien.vn) hoặc cả --os và --bot.');
  }
  if (!HOSTNAME_RE.test(osH)) throw new Error(`Subdomain AIOS không hợp lệ: "${osH}"`);
  if (!HOSTNAME_RE.test(botH)) throw new Error(`Subdomain GenBot không hợp lệ: "${botH}"`);
  if (osH === botH) throw new Error(`Subdomain AIOS và GenBot không được trùng nhau ("${osH}").`);

  const osRoot = registrableDomain(osH);
  const botRoot = registrableDomain(botH);
  if (!osRoot || !botRoot || osRoot !== botRoot) {
    throw new Error(
      `Hai subdomain BẮT BUỘC phải cùng một tên miền gốc để khung nhúng GenBot gửi được cookie SameSite=Strict ` +
      `(hiện tại: "${osH}" thuộc "${osRoot}" ≠ "${botH}" thuộc "${botRoot}").`,
    );
  }

  return { osHost: osH, botHost: botH, rootDomain: osRoot };
}

/** Tạo tên tunnel an toàn từ domain gốc. */
export function defaultTunnelName(rootDomain) {
  const slug = normalizeHost(rootDomain).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `aios-${slug || 'tunnel'}`.slice(0, 48);
}

/** Đọc file .env thành Map (không mutate). */
export function parseEnvText(text) {
  const out = new Map();
  for (const line of String(text || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out.set(key, val);
  }
  return out;
}

/** Cập nhật (hoặc thêm mới) các biến vào nội dung .env, giữ nguyên toàn bộ biến và chú thích khác. */
export function upsertEnvContent(existingText, updates) {
  const lines = existingText ? existingText.replace(/\r\n/g, '\n').split('\n') : [];
  const remaining = new Map(Object.entries(updates));
  const out = [];

  for (const line of lines) {
    const match = line.match(/^\s*(?:#\s*)?([A-Z0-9_]+)\s*=/);
    if (match && remaining.has(match[1])) {
      const key = match[1];
      const isCommented = /^\s*#/.test(line);
      // Nếu là dòng đang active thì thay trực tiếp tại chỗ; nếu dòng bị comment (# AIOS_PUBLIC_URL=...) thì bỏ comment và gán giá trị mới
      if (!isCommented || !lines.some((l) => new RegExp(`^\\s*${key}\\s*=`).test(l))) {
        out.push(`${key}=${remaining.get(key)}`);
        remaining.delete(key);
        continue;
      }
    }
    out.push(line);
  }

  if (remaining.size > 0) {
    if (out.length > 0 && out[out.length - 1].trim() !== '') out.push('');
    for (const [k, v] of remaining.entries()) {
      out.push(`${k}=${v}`);
    }
  }

  return out.join('\n').replace(/\n*$/, '\n');
}

/** Sinh nội dung file ~/.cloudflared/aios-config.yml */
export function buildTunnelConfigYaml({ tunnelId, credentialsFile, osHost, botHost, aiosPort, genbotPort }) {
  const credEscaped = String(credentialsFile).replace(/'/g, "''");
  return [
    '# Tự động tạo bởi scripts/setup-cloudflare-domain.mjs (Founder Agentic OS)',
    `tunnel: ${tunnelId}`,
    `credentials-file: '${credEscaped}'`,
    '',
    'ingress:',
    `  - hostname: ${osHost}`,
    `    service: http://127.0.0.1:${aiosPort}`,
    `  - hostname: ${botHost}`,
    `    service: http://127.0.0.1:${genbotPort}`,
    '  - service: http_status:404',
    '',
  ].join('\n');
}

/** Sinh file LaunchAgent plist cho macOS (chạy nền không cần sudo). */
export function buildMacLaunchAgentPlist({ cloudflaredBin, configPath, logPath, label = LAUNCH_AGENT_LABEL }) {
  const esc = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    `  <key>Label</key><string>${esc(label)}</string>`,
    '  <key>ProgramArguments</key>',
    '  <array>',
    `    <string>${esc(cloudflaredBin)}</string>`,
    '    <string>tunnel</string>',
    '    <string>--config</string>',
    `    <string>${esc(configPath)}</string>`,
    '    <string>run</string>',
    '  </array>',
    '  <key>RunAtLoad</key><true/>',
    '  <key>KeepAlive</key><true/>',
    `  <key>StandardOutPath</key><string>${esc(logPath)}</string>`,
    `  <key>StandardErrorPath</key><string>${esc(logPath)}</string>`,
    '</dict>',
    '</plist>',
    '',
  ].join('\n');
}

/** Phân tích tham số CLI. */
export function parseArgs(argv) {
  const opts = {
    domain: '',
    osHost: '',
    botHost: '',
    tunnelName: '',
    dryRun: false,
    status: false,
    relogin: false,
    noInstall: false,
    noService: false,
    noRestartGenbot: false,
    createPasscodeName: '',
    passcodeRole: 'admin',
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--status') opts.status = true;
    else if (a === '--relogin') opts.relogin = true;
    else if (a === '--no-install') opts.noInstall = true;
    else if (a === '--no-service') opts.noService = true;
    else if (a === '--no-restart-genbot') opts.noRestartGenbot = true;
    else if (a === '--os' && argv[i + 1]) opts.osHost = argv[++i];
    else if (a === '--bot' && argv[i + 1]) opts.botHost = argv[++i];
    else if (a === '--tunnel' && argv[i + 1]) opts.tunnelName = argv[++i];
    else if (a === '--create-passcode' && argv[i + 1]) opts.createPasscodeName = argv[++i];
    else if (a === '--passcode-role' && argv[i + 1]) opts.passcodeRole = argv[++i];
    else if (!a.startsWith('-') && !opts.domain) opts.domain = a;
    else throw new Error(`Tham số không hỗ trợ: ${a}. Chạy kèm --help để xem hướng dẫn.`);
  }
  return opts;
}

function printHelp() {
  console.log(`
Founder Agentic OS — Gán domain tự động qua Cloudflare Tunnel CLI (cloudflared)

Cách dùng:
  npm run domain:setup -- <tenmien.vn> [tuỳ chọn]
  npm run domain:setup -- --os os.tenmien.vn --bot bot.tenmien.vn [tuỳ chọn]
  npm run domain:setup -- --status

Tuỳ chọn:
  --os <host>                Subdomain cho Agentic OS (mặc định: os.<tenmien.vn>)
  --bot <host>               Subdomain cho GenBot Server (mặc định: bot.<tenmien.vn>)
  --tunnel <ten>             Tên Cloudflare Tunnel (mặc định: aios-<tenmien>)
  --relogin                  Đăng nhập lại Cloudflare (dùng khi đổi sang tên miền khác)
  --create-passcode <ten>    Tự tạo luôn mã đăng nhập AIOS (khi AIOS đang chạy cục bộ)
  --passcode-role <role>     Vai trò cho mã đăng nhập: admin (mặc định) hoặc member
  --dry-run                  Chỉ xem trước kế hoạch, không sửa file / không gọi Cloudflare
  --status                   Kiểm tra trạng thái domain, cloudflared, .env và health
  --no-install               Không tự cài cloudflared nếu máy chưa có
  --no-service               Không cài tự khởi chạy nền (chỉ ghi config + .env)
  --no-restart-genbot        Không dừng tiến trình GenBot cũ sau khi cập nhật .env
  -h, --help                 Hiện hướng dẫn này
`.trim());
}

function runCmd(cmd, args, { inherit = false, allowFail = false, env } = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
    env: env ?? process.env,
    shell: false,
  });
  if (res.error && !allowFail) throw res.error;
  if (res.status !== 0 && !allowFail) {
    const detail = [res.stdout, res.stderr].filter(Boolean).join('\n').trim();
    const err = new Error(`Lệnh thất bại (${cmd} ${args.join(' ')}): ${detail || `exit ${res.status}`}`);
    err.stdout = res.stdout || '';
    err.stderr = res.stderr || '';
    err.status = res.status;
    throw err;
  }
  return res;
}

function findCloudflaredBin(platform = process.platform) {
  const candidates = platform === 'win32'
    ? [
        'cloudflared.exe',
        'cloudflared',
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'cloudflared', 'cloudflared.exe'),
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'cloudflared', 'cloudflared.exe'),
      ]
    : [
        'cloudflared',
        '/opt/homebrew/bin/cloudflared',
        '/usr/local/bin/cloudflared',
        '/usr/bin/cloudflared',
      ];

  for (const bin of candidates) {
    const res = spawnSync(bin, ['--version'], { encoding: 'utf8', stdio: 'pipe' });
    if (!res.error && res.status === 0) {
      if (path.isAbsolute(bin)) return bin;
      const whichCmd = platform === 'win32' ? 'where' : 'which';
      const loc = spawnSync(whichCmd, [bin], { encoding: 'utf8', stdio: 'pipe' });
      const resolved = (loc.stdout || '').split(/\r?\n/).map((l) => l.trim()).find(Boolean);
      return resolved || bin;
    }
  }
  return null;
}

function ensureCloudflaredInstalled({ dryRun, noInstall }) {
  let bin = findCloudflaredBin();
  if (bin) {
    const v = runCmd(bin, ['--version'], { allowFail: true }).stdout?.trim();
    console.log(`[OK] Đã có cloudflared: ${bin} (${v || 'installed'})`);
    return bin;
  }
  if (noInstall) {
    throw new Error('Chưa cài cloudflared CLI và đã bật --no-install.');
  }

  console.log('[1/7] Chưa có cloudflared CLI → tiến hành tự động cài đặt...');
  if (dryRun) {
    console.log('  [DRY-RUN] Sẽ cài cloudflared qua brew (macOS) hoặc winget (Windows).');
    return 'cloudflared';
  }

  if (process.platform === 'darwin') {
    runCmd('brew', ['install', 'cloudflared'], { inherit: true });
  } else if (process.platform === 'win32') {
    runCmd(
      'winget',
      ['install', '-e', '--id', 'Cloudflare.cloudflared', '--accept-source-agreements', '--accept-package-agreements'],
      { inherit: true },
    );
  } else {
    throw new Error(
      'Chưa tự cài cloudflared trên Linux. Cài theo: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/ rồi chạy lại.',
    );
  }

  bin = findCloudflaredBin();
  if (!bin) {
    throw new Error('Đã cài cloudflared nhưng chưa tìm thấy trong PATH. Hãy mở lại terminal và chạy lại lệnh.');
  }
  console.log(`[OK] Cài cloudflared thành công: ${bin}`);
  return bin;
}

function readProjectEnv() {
  const envPath = path.join(REPO_ROOT, '.env');
  const examplePath = path.join(REPO_ROOT, '.env.example');
  const raw = fs.existsSync(envPath)
    ? fs.readFileSync(envPath, 'utf8')
    : (fs.existsSync(examplePath) ? fs.readFileSync(examplePath, 'utf8') : '');
  const map = parseEnvText(raw);
  return {
    envPath,
    exists: fs.existsSync(envPath),
    raw,
    map,
    aiosPort: Number(map.get('AIOS_PORT')) || 4580,
    genbotPort: Number(map.get('AIOS_GENBOT_SERVER_PORT')) || 9799,
    genbotDataDir: map.get('AIOS_GENBOT_DATA_DIR') || 'data/genbot',
  };
}

function parseTunnelList(stdout) {
  const text = String(stdout || '').trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function stopGenbotLeaseIfAlive(genbotDataDir, { dryRun }) {
  const absDir = path.isAbsolute(genbotDataDir) ? genbotDataDir : path.resolve(REPO_ROOT, genbotDataDir);
  const leasePath = path.join(absDir, 'openmausbot-server.lease');
  if (!fs.existsSync(leasePath)) return false;

  let pid = null;
  try {
    const data = JSON.parse(fs.readFileSync(leasePath, 'utf8'));
    if (Number.isSafeInteger(data?.pid) && data.pid > 0) pid = data.pid;
  } catch {
    return false;
  }
  if (!pid) return false;

  let alive = false;
  try {
    process.kill(pid, 0);
    alive = true;
  } catch (e) {
    alive = e?.code === 'EPERM';
  }
  if (!alive) return false;

  if (dryRun) {
    console.log(`  [DRY-RUN] Sẽ dừng tiến trình GenBot cũ (PID ${pid}) để nhận cờ domain mới khi AIOS khởi động lại.`);
    return true;
  }

  try {
    process.kill(pid, 'SIGTERM');
    console.log(`[OK] Đã gửi tín hiệu dừng GenBot Server cũ (PID ${pid}) để nạp cờ --public-url / --embed-origin / --sso-redirect mới.`);
    return true;
  } catch (e) {
    console.warn(`[WARN] Không dừng được GenBot PID ${pid}: ${e.message}`);
    return false;
  }
}

function installBackgroundService({ cloudflaredBin, configPath, dryRun }) {
  const dataDir = path.join(REPO_ROOT, 'data');
  const logPath = path.join(dataDir, 'cloudflared.log');

  if (process.platform === 'darwin') {
    const agentsDir = path.join(os.homedir(), 'Library', 'LaunchAgents');
    const plistPath = path.join(agentsDir, `${LAUNCH_AGENT_LABEL}.plist`);
    const plist = buildMacLaunchAgentPlist({ cloudflaredBin, configPath, logPath });
    const uid = typeof process.getuid === 'function' ? process.getuid() : '';

    if (dryRun) {
      console.log(`  [DRY-RUN] Sẽ ghi LaunchAgent ${plistPath} và nạp bằng launchctl (không cần sudo).`);
      return { kind: 'launchd', plistPath, logPath };
    }

    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(agentsDir, { recursive: true });
    fs.writeFileSync(plistPath, plist, 'utf8');

    // Gỡ bản cũ (nếu có) rồi nạp lại sạch
    runCmd('launchctl', ['bootout', `gui/${uid}/${LAUNCH_AGENT_LABEL}`], { allowFail: true });
    runCmd('launchctl', ['unload', plistPath], { allowFail: true });

    const boot = runCmd('launchctl', ['bootstrap', `gui/${uid}`, plistPath], { allowFail: true });
    if (boot.status !== 0) {
      // Fallback trên macOS cũ hoặc môi trường không có gui domain
      const load = runCmd('launchctl', ['load', '-w', plistPath], { allowFail: true });
      if (load.status !== 0) {
        console.warn('[WARN] launchctl không nạp được LaunchAgent trong phiên này; chuyển sang chạy nền trực tiếp.');
        const outFd = fs.openSync(logPath, 'a');
        const child = spawn(cloudflaredBin, ['tunnel', '--config', configPath, 'run'], {
          detached: true,
          stdio: ['ignore', outFd, outFd],
        });
        child.unref();
        return { kind: 'detached', pid: child.pid, logPath };
      }
    } else {
      runCmd('launchctl', ['kickstart', '-k', `gui/${uid}/${LAUNCH_AGENT_LABEL}`], { allowFail: true });
    }
    console.log(`[OK] Đã cài & bật LaunchAgent chạy nền (không cần sudo): ${plistPath}`);
    return { kind: 'launchd', plistPath, logPath };
  }

  if (process.platform === 'win32') {
    const startupDir = path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup',
    );
    const vbsPath = path.join(startupDir, 'FounderOS-Cloudflared.vbs');
    const cmdLine = `"${cloudflaredBin}" tunnel --config "${configPath}" run`;
    const vbs = [
      'Set sh = CreateObject("WScript.Shell")',
      `sh.Run "${cmdLine.replace(/"/g, '""')}", 0, False`,
      '',
    ].join('\r\n');

    if (dryRun) {
      console.log(`  [DRY-RUN] Sẽ ghi Startup launcher ${vbsPath} và chạy nền cloudflared (không cần Admin).`);
      return { kind: 'windows-startup', vbsPath, logPath };
    }

    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(startupDir, { recursive: true });
    fs.writeFileSync(vbsPath, vbs, 'utf8');

    // Dừng tiến trình cloudflared cũ dùng aios-config.yml nếu có
    runCmd(
      'powershell.exe',
      [
        '-NoProfile', '-Command',
        "Get-CimInstance Win32_Process -Filter \"Name='cloudflared.exe'\" | Where-Object { $_.CommandLine -like '*aios-config.yml*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }",
      ],
      { allowFail: true },
    );

    const outFd = fs.openSync(logPath, 'a');
    const child = spawn(cloudflaredBin, ['tunnel', '--config', configPath, 'run'], {
      detached: true,
      windowsHide: true,
      stdio: ['ignore', outFd, outFd],
    });
    child.unref();
    console.log(`[OK] Đã cài tự khởi chạy Startup (${vbsPath}) và bật nền cloudflared (PID ${child.pid}).`);
    return { kind: 'windows-startup', vbsPath, pid: child.pid, logPath };
  }

  // Linux fallback: chạy nền trực tiếp + hướng dẫn systemd
  if (dryRun) {
    console.log('  [DRY-RUN] Sẽ chạy nền cloudflared và ghi log vào data/cloudflared.log.');
    return { kind: 'detached', logPath };
  }
  fs.mkdirSync(dataDir, { recursive: true });
  const outFd = fs.openSync(logPath, 'a');
  const child = spawn(cloudflaredBin, ['tunnel', '--config', configPath, 'run'], {
    detached: true,
    stdio: ['ignore', outFd, outFd],
  });
  child.unref();
  console.log(`[OK] Đã bật nền cloudflared (PID ${child.pid}). Log: ${logPath}`);
  return { kind: 'detached', pid: child.pid, logPath };
}

async function fetchJsonSafe(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* ignore */ }
    return { ok: res.ok, status: res.status, json, text: text.slice(0, 200) };
  } catch (e) {
    return { ok: false, status: 0, error: e?.message || String(e) };
  } finally {
    clearTimeout(timer);
  }
}

async function createPasscodeLocal({ aiosPort, name, role }) {
  const code = String(crypto.randomInt(10_000_000, 99_999_999)); // 8 chữ số an toàn hơn 6 số
  const url = `http://127.0.0.1:${aiosPort}/api/passcodes`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, role, code }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn(`[WARN] Không tạo được passcode tự động (${res.status}): ${data?.error || 'unknown'}`);
      return null;
    }
    return { code, item: data.item };
  } catch (e) {
    console.warn(`[WARN] AIOS cục bộ chưa mở ở cổng ${aiosPort}, bỏ qua bước tạo passcode (${e.message}).`);
    return null;
  }
}

async function showStatus() {
  const env = readProjectEnv();
  const bin = findCloudflaredBin();
  const cfDir = path.join(os.homedir(), '.cloudflared');
  const certPath = path.join(cfDir, 'cert.pem');
  const configPath = path.join(cfDir, 'aios-config.yml');

  console.log('=== TRẠNG THÁI CLOUDFLARE DOMAIN (Founder Agentic OS) ===');
  console.log(`- cloudflared CLI      : ${bin || 'CHƯA CÀI'}`);
  console.log(`- Cloudflare cert.pem  : ${fs.existsSync(certPath) ? certPath : 'CHƯA ĐĂNG NHẬP'}`);
  console.log(`- Config tunnel AIOS   : ${fs.existsSync(configPath) ? configPath : 'CHƯA TẠO'}`);
  console.log(`- AIOS_PORT            : ${env.aiosPort}`);
  console.log(`- AIOS_GENBOT_PORT     : ${env.genbotPort}`);
  console.log(`- AIOS_PUBLIC_URL      : ${env.map.get('AIOS_PUBLIC_URL') || '(chưa đặt)'}`);
  console.log(`- AIOS_GENBOT_PUBLIC_URL: ${env.map.get('AIOS_GENBOT_PUBLIC_URL') || '(chưa đặt)'}`);

  const localAios = await fetchJsonSafe(`http://127.0.0.1:${env.aiosPort}/api/health`, 3000);
  const localGb = await fetchJsonSafe(`http://127.0.0.1:${env.genbotPort}/api/health`, 3000);
  console.log(`- Local AIOS health    : ${localAios.ok ? 'OK' : `FAIL (${localAios.error || localAios.status})`}`);
  console.log(`- Local GenBot health  : ${localGb.ok ? 'OK' : `FAIL (${localGb.error || localGb.status})`}`);

  const pubAios = env.map.get('AIOS_PUBLIC_URL');
  const pubGb = env.map.get('AIOS_GENBOT_PUBLIC_URL');
  if (pubAios) {
    const r = await fetchJsonSafe(`${pubAios.replace(/\/+$/, '')}/api/health`, 6000);
    console.log(`- Public AIOS health   : ${r.ok ? 'OK' : `FAIL (${r.error || r.status})`}`);
  }
  if (pubGb) {
    const r = await fetchJsonSafe(`${pubGb.replace(/\/+$/, '')}/api/health`, 6000);
    console.log(`- Public GenBot health : ${r.ok ? 'OK' : `FAIL (${r.error || r.status})`}`);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }
  if (opts.status) {
    await showStatus();
    return;
  }

  const { osHost, botHost, rootDomain } = resolveDomainPair(opts);
  const tunnelName = opts.tunnelName || defaultTunnelName(rootDomain);
  const env = readProjectEnv();
  const cfDir = path.join(os.homedir(), '.cloudflared');
  const certPath = path.join(cfDir, 'cert.pem');
  const configPath = path.join(cfDir, 'aios-config.yml');

  console.log('=== CẤU HÌNH CLOUDFLARE DOMAIN TỰ ĐỘNG ===');
  console.log(`  • Domain gốc  : ${rootDomain}`);
  console.log(`  • Agentic OS  : https://${osHost}  ──► http://127.0.0.1:${env.aiosPort}`);
  console.log(`  • GenBot      : https://${botHost} ──► http://127.0.0.1:${env.genbotPort}`);
  console.log(`  • Tunnel name : ${tunnelName}`);
  if (opts.dryRun) console.log('  • Chế độ      : DRY-RUN (chỉ mô phỏng, không thay đổi hệ thống)');
  console.log('');

  // Bước 1: Cài cloudflared CLI nếu thiếu
  const cloudflaredBin = ensureCloudflaredInstalled(opts);

  // Bước 2: Đăng nhập Cloudflare 1 lần (chỉ bước này cần user bấm Authorize)
  if (opts.relogin && fs.existsSync(certPath)) {
    if (opts.dryRun) {
      console.log(`  [DRY-RUN] Sẽ sao lưu ${certPath} và mở cloudflared tunnel login.`);
    } else {
      fs.renameSync(certPath, `${certPath}.bak-${Date.now()}`);
    }
  }
  if (!fs.existsSync(certPath)) {
    console.log('');
    console.log('[2/7] [USER] Mở đăng nhập Cloudflare 1 lần duy nhất...');
    console.log(`      → Trình duyệt sẽ mở trang Cloudflare: hãy chọn đúng domain "${rootDomain}" và bấm Authorize.`);
    if (opts.dryRun) {
      console.log('  [DRY-RUN] Sẽ chạy: cloudflared tunnel login');
    } else {
      runCmd(cloudflaredBin, ['tunnel', 'login'], { inherit: true });
      if (!fs.existsSync(certPath)) {
        throw new Error(`Không thấy ${certPath} sau khi đăng nhập Cloudflare. Hãy chạy lại và bấm Authorize.`);
      }
      console.log(`[OK] Đã lưu chứng chỉ Cloudflare: ${certPath}`);
    }
  } else {
    console.log(`[2/7] [OK] Đã có chứng chỉ đăng nhập Cloudflare: ${certPath}`);
  }

  // Bước 3: Tạo mới hoặc dùng lại Tunnel hiện có
  let tunnelId = '<TUNNEL_ID>';
  let credentialsFile = path.join(cfDir, '<TUNNEL_ID>.json');
  console.log(`[3/7] Kiểm tra / tạo Cloudflare Tunnel "${tunnelName}"...`);
  if (opts.dryRun) {
    console.log(`  [DRY-RUN] Sẽ kiểm tra tunnel "${tunnelName}" và tạo nếu chưa có.`);
  } else {
    const listRes = runCmd(cloudflaredBin, ['tunnel', 'list', '-o', 'json']);
    const tunnels = parseTunnelList(listRes.stdout).filter((t) => !t.deleted_at);
    const existing = tunnels.find((t) => t.name === tunnelName);
    const existingCred = existing ? path.join(cfDir, `${existing.id}.json`) : '';

    if (existing && fs.existsSync(existingCred)) {
      tunnelId = existing.id;
      credentialsFile = existingCred;
      console.log(`[OK] Dùng lại Tunnel sẵn có: ${tunnelName} (${tunnelId})`);
    } else {
      let createName = tunnelName;
      if (existing && !fs.existsSync(existingCred)) {
        // Tunnel đã có trên Cloudflare nhưng mất file credentials trên máy này → tạo tên mới sạch
        createName = `${tunnelName}-${Date.now().toString(36).slice(-4)}`.slice(0, 48);
        console.log(`[INFO] Tunnel "${tunnelName}" đã có trên Cloudflare nhưng thiếu file .json trên máy này → tạo tunnel mới "${createName}".`);
      }
      const createRes = runCmd(cloudflaredBin, ['tunnel', 'create', createName]);
      const match = `${createRes.stdout}\n${createRes.stderr}`.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
      if (match) {
        tunnelId = match[0];
      } else {
        const after = parseTunnelList(runCmd(cloudflaredBin, ['tunnel', 'list', '-o', 'json']).stdout);
        const found = after.find((t) => t.name === createName && !t.deleted_at);
        if (!found) throw new Error(`Tạo tunnel "${createName}" xong nhưng không đọc được Tunnel ID.`);
        tunnelId = found.id;
      }
      credentialsFile = path.join(cfDir, `${tunnelId}.json`);
      if (!fs.existsSync(credentialsFile)) {
        throw new Error(`Không tìm thấy file credentials sau khi tạo tunnel: ${credentialsFile}`);
      }
      console.log(`[OK] Đã tạo Tunnel mới: ${createName} (${tunnelId})`);
    }
  }

  // Bước 4: Tự động tạo 2 bản ghi DNS CNAME proxied
  console.log(`[4/7] Gán DNS CNAME tự động cho ${osHost} và ${botHost}...`);
  if (opts.dryRun) {
    console.log(`  [DRY-RUN] cloudflared tunnel route dns --overwrite-dns ${tunnelId} ${osHost}`);
    console.log(`  [DRY-RUN] cloudflared tunnel route dns --overwrite-dns ${tunnelId} ${botHost}`);
  } else {
    for (const host of [osHost, botHost]) {
      try {
        runCmd(cloudflaredBin, ['tunnel', 'route', 'dns', '--overwrite-dns', tunnelId, host]);
        console.log(`[OK] Đã trỏ DNS ${host} ──► ${tunnelId}.cfargotunnel.com`);
      } catch (e) {
        const msg = `${e.message || ''}\n${e.stderr || ''}`;
        if (/zone|not found|permission|unauthorized|cert/i.test(msg)) {
          throw new Error(
            `Không tạo được bản ghi DNS cho "${host}". Có thể cert.pem hiện tại thuộc tên miền khác.\n` +
            `→ Chạy lại với cờ --relogin để chọn đúng domain "${rootDomain}":\n` +
            `  npm run domain:setup -- ${rootDomain} --relogin\n` +
            `Chi tiết: ${msg.trim()}`,
          );
        }
        throw e;
      }
    }
  }

  // Bước 5: Ghi ~/.cloudflared/aios-config.yml & kiểm tra ingress
  console.log(`[5/7] Tạo file cấu hình ${configPath} và kiểm tra ingress...`);
  const yaml = buildTunnelConfigYaml({
    tunnelId,
    credentialsFile,
    osHost,
    botHost,
    aiosPort: env.aiosPort,
    genbotPort: env.genbotPort,
  });
  if (opts.dryRun) {
    console.log('  [DRY-RUN] Nội dung aios-config.yml:\n' + yaml.split('\n').map((l) => '    ' + l).join('\n'));
  } else {
    fs.mkdirSync(cfDir, { recursive: true });
    fs.writeFileSync(configPath, yaml, 'utf8');
    runCmd(cloudflaredBin, ['tunnel', '--config', configPath, 'ingress', 'validate']);
    console.log(`[OK] Đã ghi & xác thực ingress: ${configPath}`);
  }

  // Bước 6: Cài dịch vụ chạy nền & cập nhật .env
  console.log('[6/7] Cài dịch vụ chạy nền cloudflared & cập nhật .env...');
  if (!opts.noService) {
    installBackgroundService({ cloudflaredBin, configPath, dryRun: opts.dryRun });
  } else {
    console.log('  [SKIP] Bỏ qua cài dịch vụ nền (--no-service).');
  }

  const nextEnv = upsertEnvContent(env.raw, {
    AIOS_PUBLIC_URL: `https://${osHost}`,
    AIOS_GENBOT_PUBLIC_URL: `https://${botHost}`,
  });
  if (opts.dryRun) {
    console.log(`  [DRY-RUN] Sẽ cập nhật ${env.envPath}:`);
    console.log(`    AIOS_PUBLIC_URL=https://${osHost}`);
    console.log(`    AIOS_GENBOT_PUBLIC_URL=https://${botHost}`);
  } else {
    fs.writeFileSync(env.envPath, nextEnv, 'utf8');
    console.log(`[OK] Đã cập nhật ${env.envPath} (giữ nguyên toàn bộ key hiện có).`);
  }

  if (!opts.noRestartGenbot) {
    stopGenbotLeaseIfAlive(env.genbotDataDir, { dryRun: opts.dryRun });
  }

  // Bước 7: Tạo passcode (nếu yêu cầu) & hướng dẫn kiểm tra
  if (opts.createPasscodeName && !opts.dryRun) {
    const created = await createPasscodeLocal({
      aiosPort: env.aiosPort,
      name: opts.createPasscodeName,
      role: opts.passcodeRole === 'member' ? 'member' : 'admin',
    });
    if (created) {
      console.log('');
      console.log(`[OK] Đã tạo Mã đăng nhập cho "${opts.createPasscodeName}" (${opts.passcodeRole}): ${created.code}`);
      console.log('     (Lưu mã này lại ngay — hệ thống chỉ lưu bản băm, không xem lại được.)');
    }
  }

  console.log('');
  console.log('=== HOÀN TẤT THIẾT LẬP CLOUDFLARE TUNNEL ===');
  console.log(`1. Khởi động lại AIOS (npm start) để nạp AIOS_PUBLIC_URL & tự bật lại GenBot kèm cờ domain mới.`);
  console.log(`2. Kiểm tra đầu-cuối:`);
  console.log(`   curl -fsS https://${osHost}/api/health`);
  console.log(`   curl -fsS https://${botHost}/api/health`);
  console.log(`3. Mở ẩn danh https://${osHost} để đăng nhập (GB-SSO hoặc Passcode) và kiểm tra khung /genbot.`);
}

// Chỉ chạy main() khi được thực thi trực tiếp (không chạy khi import trong unit test)
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main().catch((err) => {
    console.error(`\n[LỖI] ${err?.message || err}`);
    process.exit(1);
  });
}

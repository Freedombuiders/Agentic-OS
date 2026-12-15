#!/usr/bin/env node
// Đồng bộ 9 skill Higgsfield (vendor/higgsfield-skills) và skill rea-video (vendor/rea-video)
// vào toàn bộ các bot thuộc đội Marketing trong GenBot riêng của dự án (data/genbot).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  /* chưa có .env thì dùng mặc định */
}

const DATA_DIR = path.join(ROOT, 'data');
const GENBOT_DATA_DIR = path.resolve(ROOT, process.env.AIOS_GENBOT_DATA_DIR || 'data/genbot');
const GENBOT_UI = (process.env.AIOS_GENBOT_UI_URL || 'http://127.0.0.1:9799').replace(/\/+$/, '');
const HF_VENDOR_DIR = path.join(ROOT, 'vendor', 'higgsfield-skills');
const REA_VENDOR_DIR = path.join(ROOT, 'vendor', 'rea-video');

const TEMPLATE_MARKETING_IDS = new Set([
  'aios-nghien-cuu',
  'aios-kich-ban',
  'aios-video-ai',
  'aios-qc-brand',
  'aios-quang-cao',
]);

const SKIP_NAMES = new Set(['.git', '.gitkeep', '.DS_Store', '.env', 'node_modules', '__pycache__']);

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, status: res.status, data };
}

async function verifyProjectGenbot() {
  const leasePath = path.join(GENBOT_DATA_DIR, 'openmausbot-server.lease');
  const health = await jsonFetch(`${GENBOT_UI}/api/health`).catch(() => null);
  if (!health?.ok) {
    throw new Error(`Không kết nối được GenBot tại ${GENBOT_UI}. Hãy chạy "npm run dev" hoặc "npm start" trước.`);
  }
  const pid = health.data?.pid;
  if (!pid || !fs.existsSync(leasePath)) {
    throw new Error(`Không xác minh được lease của GenBot tại ${leasePath}.`);
  }
  const lease = JSON.parse(fs.readFileSync(leasePath, 'utf8'));
  if (lease.pid !== pid) {
    throw new Error(`${GENBOT_UI} (pid ${pid}) không thuộc ${GENBOT_DATA_DIR} (pid ${lease.pid}). Dừng để tránh ghi nhầm.`);
  }
}

function resolveVendorPaths(text) {
  return text
    .replaceAll('vendor/higgsfield-skills', HF_VENDOR_DIR)
    .replaceAll('data/cast', path.join(DATA_DIR, 'cast'));
}

/** Chuẩn hoá frontmatter để GenBot 1.0.6 đọc đúng description trên 1 dòng (tránh `description: |`). */
function normalizeSkillMarkdown(raw, fallbackName) {
  const resolved = resolveVendorPaths(raw.replace(/\r\n/g, '\n').trim());
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(resolved);
  if (!header) throw new Error(`Thiếu YAML frontmatter cho skill ${fallbackName}`);
  const parsed = YAML.parse(header[1]) || {};
  const name = String(parsed.name || fallbackName).trim();
  let description = String(parsed.description || name).replace(/\s+/g, ' ').trim();
  if (description.length > 1024) {
    description = description.slice(0, 1020).replace(/\s+\S*$/, '') + '…';
  }
  const frontLines = ['---'];
  if (parsed.version !== undefined) frontLines.push(`version: ${parsed.version}`);
  frontLines.push(`name: ${name}`);
  frontLines.push(`description: ${JSON.stringify(description)}`);
  for (const [k, v] of Object.entries(parsed)) {
    if (k === 'version' || k === 'name' || k === 'description') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      frontLines.push(`${k}: ${JSON.stringify(v)}`);
    }
  }
  frontLines.push('---');
  const body = resolved.slice(header[0].length);
  const text = `${frontLines.join('\n')}\n${body}`;
  return { name, description, text };
}

function loadVendorSkills() {
  const dirs = [];
  if (fs.existsSync(HF_VENDOR_DIR)) {
    for (const entry of fs.readdirSync(HF_VENDOR_DIR, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isDirectory() && entry.name.startsWith('higgsfield-')) {
        const dir = path.join(HF_VENDOR_DIR, entry.name);
        if (fs.existsSync(path.join(dir, 'SKILL.md'))) dirs.push(dir);
      }
    }
  }
  const reaSkillDir = path.join(REA_VENDOR_DIR, 'skills', 'rea-video');
  if (fs.existsSync(path.join(reaSkillDir, 'SKILL.md'))) {
    dirs.push(reaSkillDir);
  }
  if (dirs.length === 0) {
    throw new Error('Không tìm thấy skill nào trong vendor/higgsfield-skills hoặc vendor/rea-video.');
  }

  return dirs.map((srcDir) => {
    const raw = fs.readFileSync(path.join(srcDir, 'SKILL.md'), 'utf8');
    const { name, description, text } = normalizeSkillMarkdown(raw, path.basename(srcDir));
    return { name, description, srcDir, text };
  });
}

function collectKnownMarketingNames() {
  const names = new Set(TEMPLATE_MARKETING_IDS);

  const mktManifestPath = path.join(ROOT, 'template', 'brain-os', 'marketing-bots.json');
  if (fs.existsSync(mktManifestPath)) {
    try {
      const mkt = JSON.parse(fs.readFileSync(mktManifestPath, 'utf8'));
      for (const b of mkt.bots || []) {
        if (b.name) names.add(String(b.name).toLowerCase());
      }
    } catch {
      /* bỏ qua nếu marketing-bots.json không hợp lệ */
    }
  }

  const rosterPath = path.join(DATA_DIR, 'marketing-import', 'roster.json');
  if (fs.existsSync(rosterPath)) {
    try {
      const roster = JSON.parse(fs.readFileSync(rosterPath, 'utf8'));
      for (const group of Object.values(roster)) {
        if (Array.isArray(group)) {
          for (const n of group) names.add(String(n).toLowerCase());
        }
      }
    } catch {
      /* bỏ qua nếu roster không hợp lệ */
    }
  }

  const teamPath = path.join(ROOT, 'template', 'brain-os', 'team.json');
  if (fs.existsSync(teamPath)) {
    try {
      const team = JSON.parse(fs.readFileSync(teamPath, 'utf8'));
      for (const member of team) {
        if (member.department === 'growth' && member.name) {
          names.add(String(member.name).toLowerCase());
        }
      }
    } catch {
      /* bỏ qua nếu team.json không hợp lệ */
    }
  }

  return names;
}

function isMarketingBot(bot, knownNames) {
  const sec = String(bot.section || '').trim().toLowerCase();
  if (sec === 'marketing' || sec.startsWith('marketing ·') || sec.startsWith('marketing -') || sec.startsWith('marketing/')) {
    return true;
  }
  return knownNames.has(String(bot.name || '').trim().toLowerCase());
}

function copySkillAssets(srcDir, destDir, isRoot = true) {
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (SKIP_NAMES.has(entry.name) || entry.name.endsWith('.pyc')) continue;
    const from = path.join(srcDir, entry.name);
    const to = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copySkillAssets(from, to, false);
    } else if (entry.isFile()) {
      if (isRoot && entry.name === 'SKILL.md') continue;
      if (entry.name.endsWith('.md')) {
        const content = resolveVendorPaths(fs.readFileSync(from, 'utf8'));
        fs.writeFileSync(to, content, 'utf8');
      } else {
        fs.copyFileSync(from, to);
      }
      count++;
    }
  }
  return count;
}

async function syncSkillToBot(bot, skill) {
  const base = `${GENBOT_UI}/api/bots/${encodeURIComponent(bot.id)}`;
  const destDir = path.join(GENBOT_DATA_DIR, 'workspaces', bot.id, 'skills', skill.name);
  const skillFile = path.join(destDir, 'SKILL.md');
  const listRes = await jsonFetch(`${base}/skills`);
  if (!listRes.ok) throw new Error(`${bot.name}: đọc skills thất bại (HTTP ${listRes.status})`);
  const existing = (listRes.data?.skills || []).find((s) => s.name === skill.name && s.origin !== 'native');

  const diskText = fs.existsSync(skillFile) ? fs.readFileSync(skillFile, 'utf8').trim() : '';
  const hasTamperWarning = Array.isArray(existing?.warnings)
    && existing.warnings.some((w) => String(w).includes('changed after review'));
  const needsReinstall = !existing || existing.sourceGone || hasTamperWarning || existing.description === '|' || diskText !== skill.text.trim();

  if (needsReinstall) {
    if (existing) {
      const delRes = await jsonFetch(`${base}/skills/${encodeURIComponent(skill.name)}`, { method: 'DELETE' });
      if (!delRes.ok) {
        throw new Error(`${bot.name}/${skill.name}: DELETE HTTP ${delRes.status} ${JSON.stringify(delRes.data)}`);
      }
    }
    const addRes = await jsonFetch(`${base}/skill-template`, {
      method: 'POST',
      body: JSON.stringify({
        name: skill.name,
        description: skill.description,
        source: destDir,
        text: skill.text,
        enabled: true,
      }),
    });
    if (!addRes.ok) {
      throw new Error(`${bot.name}/${skill.name}: POST skill-template HTTP ${addRes.status} ${JSON.stringify(addRes.data)}`);
    }
  } else if (!existing.enabled) {
    const patchRes = await jsonFetch(`${base}/skills/${encodeURIComponent(skill.name)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: true }),
    });
    if (!patchRes.ok) {
      throw new Error(`${bot.name}/${skill.name}: PATCH enable HTTP ${patchRes.status}`);
    }
  }

  copySkillAssets(skill.srcDir, destDir);
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const filterNames = new Set(args.filter((a) => !a.startsWith('--')).map((a) => a.toLowerCase()));

  const skills = loadVendorSkills();
  console.log(`[marketing:skills] Tìm thấy ${skills.length} skill: ${skills.map((s) => s.name).join(', ')}`);

  await verifyProjectGenbot();

  const botsRes = await jsonFetch(`${GENBOT_UI}/api/bots`);
  if (!botsRes.ok) throw new Error(`Không lấy được danh sách bot (HTTP ${botsRes.status}).`);
  const allBots = Array.isArray(botsRes.data) ? botsRes.data : (botsRes.data?.bots || []);
  const knownNames = collectKnownMarketingNames();

  const targets = allBots.filter((b) => {
    if (filterNames.size > 0) return filterNames.has(String(b.name || '').toLowerCase());
    return isMarketingBot(b, knownNames);
  });

  console.log(`[marketing:skills] Chọn ${targets.length}/${allBots.length} bot thuộc Marketing.`);
  if (dryRun) {
    for (const b of targets) {
      console.log(`  - ${b.name} (${b.id.slice(0, 8)}) · section="${b.section || ''}"`);
    }
    return;
  }

  let installedTotal = 0;
  for (const bot of targets) {
    for (const skill of skills) {
      await syncSkillToBot(bot, skill);
      installedTotal++;
    }
    // Xác minh lại qua GenBot API
    const verifyRes = await jsonFetch(`${GENBOT_UI}/api/bots/${encodeURIComponent(bot.id)}/skills`);
    const owned = (verifyRes.data?.skills || []).filter((s) => s.origin !== 'native');
    const missing = skills.filter((sk) => {
      const found = owned.find((o) => o.name === sk.name);
      return !found || !found.enabled || found.sourceGone || found.description === '|';
    });
    if (missing.length > 0) {
      throw new Error(`${bot.name} thiếu hoặc lỗi skill sau khi cài: ${missing.map((m) => m.name).join(', ')}`);
    }
    console.log(`  ✓ ${bot.name.padEnd(28)} (${bot.section || 'marketing'}) · ${skills.length}/${skills.length} skill đã bật`);
  }

  console.log(`[marketing:skills] Hoàn tất: ${targets.length} bot × ${skills.length} skill = ${installedTotal} lượt cài, tất cả đã xác minh bật.`);
}

main().catch((err) => {
  console.error('[marketing:skills]', err instanceof Error ? err.message : err);
  process.exit(1);
});

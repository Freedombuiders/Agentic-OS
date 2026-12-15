#!/usr/bin/env node
// Đội MyAgenticOS dùng chung vault Brain OS đã cài khi khởi động AIOS.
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

const GENBOT_UI = (process.env.AIOS_GENBOT_UI_URL || 'http://127.0.0.1:9799').replace(/\/+$/, '');
const GENBOT_DATA_DIR = path.resolve(ROOT, process.env.AIOS_GENBOT_DATA_DIR || 'data/genbot');
const AIOS_URL = `http://127.0.0.1:${Number(process.env.AIOS_PORT) || 4580}`;
const TEMPLATE_DIR = path.join(ROOT, 'template');
const MANIFEST_PATH = path.join(TEMPLATE_DIR, 'bots', 'manifest.json');
const HF_VENDOR_DIR = path.join(ROOT, 'vendor', 'higgsfield-skills');
const SKIP_ASSET_NAMES = new Set(['.git', '.gitkeep', '.DS_Store', '.env', 'node_modules', '__pycache__']);

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(8000),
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

async function waitGenbot(timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`${GENBOT_UI}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (r.ok) return true;
    } catch {
      /* chờ GenBot khởi động */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

function resolveVendorPaths(text) {
  return text
    .replaceAll('vendor/higgsfield-skills', HF_VENDOR_DIR)
    .replaceAll('data/cast', path.join(ROOT, 'data', 'cast'));
}

function parseSkill(skillDir) {
  const abs = path.resolve(ROOT, skillDir);
  const file = path.join(abs, 'SKILL.md');
  if (!fs.existsSync(file)) return null;
  const raw = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim();
  const resolved = resolveVendorPaths(raw);
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(resolved);
  let name = path.basename(abs);
  let description = name;
  let text = resolved;
  if (header) {
    try {
      const parsed = YAML.parse(header[1]) || {};
      name = String(parsed.name || name).trim();
      description = String(parsed.description || name).replace(/\s+/g, ' ').trim();
      if (description.length > 1024) description = description.slice(0, 1020).replace(/\s+\S*$/, '') + '…';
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
      text = `${frontLines.join('\n')}\n${resolved.slice(header[0].length)}`;
    } catch {
      name = /^name:\s*"?(.*?)"?\s*$/m.exec(header[1])?.[1]?.trim() || name;
      description = /^description:\s*"?(.*?)"?\s*$/m.exec(header[1])?.[1]?.trim() || name;
    }
  }
  if (description.length > 1024) description = description.slice(0, 1020).replace(/\s+\S*$/, '') + '…';
  return { name, description, source: abs, text: text.slice(0, 250_000) };
}

function copySkillAssets(srcDir, destDir, isRoot = true) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (SKIP_ASSET_NAMES.has(entry.name) || entry.name.endsWith('.pyc')) continue;
    const from = path.join(srcDir, entry.name);
    const to = path.join(destDir, entry.name);
    if (entry.isDirectory()) copySkillAssets(from, to, false);
    else if (entry.isFile()) {
      if (isRoot && entry.name === 'SKILL.md') continue;
      if (entry.name.endsWith('.md')) fs.writeFileSync(to, resolveVendorPaths(fs.readFileSync(from, 'utf8')), 'utf8');
      else fs.copyFileSync(from, to);
    }
  }
}

async function installSkill(botId, skillDir) {
  const skill = parseSkill(skillDir);
  if (!skill) {
    console.warn(`  ! Không tìm thấy SKILL.md trong ${skillDir}`);
    return false;
  }
  const destDir = path.join(GENBOT_DATA_DIR, 'workspaces', botId, 'skills', skill.name);
  const list = await jsonFetch(`${GENBOT_UI}/api/bots/${encodeURIComponent(botId)}/skills`);
  const existing = Array.isArray(list.data?.skills)
    ? list.data.skills.find((s) => s.name === skill.name && s.origin !== 'native')
    : null;
  if (existing) {
    if (!existing.enabled) {
      await jsonFetch(`${GENBOT_UI}/api/bots/${encodeURIComponent(botId)}/skills/${encodeURIComponent(skill.name)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: true }),
      });
    }
    copySkillAssets(skill.source, destDir);
    return true;
  }
  const add = await jsonFetch(`${GENBOT_UI}/api/bots/${encodeURIComponent(botId)}/skill-template`, {
    method: 'POST',
    body: JSON.stringify({ ...skill, source: destDir, enabled: true }),
  });
  if (add.ok) copySkillAssets(skill.source, destDir);
  return add.ok;
}

async function main() {
  console.log('[1/3] Dùng chung Brain OS với AIOS.');

  // 2. Chờ GenBot server riêng sẵn sàng
  if (!(await waitGenbot())) {
    console.error(`Không kết nối được GenBot server tại ${GENBOT_UI}. Hãy chạy "npm run dev" trước rồi chạy lại lệnh này.`);
    process.exit(1);
  }
  console.log(`[2/3] Đã kết nối GenBot server riêng tại ${GENBOT_UI}`);

  // 3. Đồng bộ bots + SOUL + skills
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const curRes = await jsonFetch(`${GENBOT_UI}/api/bots`);
  const currentBots = Array.isArray(curRes.data) ? curRes.data : Array.isArray(curRes.data?.bots) ? curRes.data.bots : [];

  let created = 0;
  let updated = 0;
  let linked = 0;

  for (const spec of manifest.bots) {
    const soulPath = path.join(TEMPLATE_DIR, 'bots', spec.soulFile);
    const soul = fs.existsSync(soulPath) ? fs.readFileSync(soulPath, 'utf8') : '';
    let existing = currentBots.find((b) => b.name === spec.name);
    let botId = existing?.id;

    if (!botId) {
      let res = await jsonFetch(`${GENBOT_UI}/api/bots`, {
        method: 'POST',
        body: JSON.stringify({
          name: spec.name,
          title: spec.title,
          description: spec.description,
          color: spec.color,
          section: spec.section,
          useDefaults: false,
        }),
      });
      if (!res.ok) {
        res = await jsonFetch(`${GENBOT_UI}/api/bots`, {
          method: 'POST',
          body: JSON.stringify({ name: spec.name, description: spec.description, useDefaults: false }),
        });
      }
      botId = res.data?.bot?.id || res.data?.id;
      if (!botId) {
        console.error(`  ✗ Không tạo được bot ${spec.name} (HTTP ${res.status}):`, res.data);
        continue;
      }
      created++;
    } else {
      updated++;
    }

    await jsonFetch(`${GENBOT_UI}/api/bots/${encodeURIComponent(botId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: spec.title,
        description: spec.description,
        color: spec.color,
        section: spec.section,
        soul,
      }),
    });

    let skillOk = 0;
    for (const s of spec.skills || []) {
      if (await installSkill(botId, s)) skillOk++;
    }

    // Tự liên kết với MyAgenticOS nếu AIOS đang chạy
    try {
      const linkRes = await jsonFetch(`${AIOS_URL}/api/genbot/bots/${encodeURIComponent(botId)}/link`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (linkRes.ok) linked++;
    } catch {
      /* AIOS có thể chưa bật */
    }

    console.log(`  ✓ ${spec.name} (${botId.slice(0, 8)}) — ${existing ? 'cập nhật' : 'tạo mới'}${skillOk ? ` · ${skillOk} skill` : ''}`);
  }

  console.log(`[3/3] Hoàn tất: ${created} bot tạo mới, ${updated} bot cập nhật, ${linked} bot đã liên kết MyAgenticOS.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

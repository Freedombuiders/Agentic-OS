#!/usr/bin/env node
// Đồng bộ đội 14 bot Marketing & Video từ template/brain-os/marketing-bots.json
// (SOUL nằm trong Brain OS vault, skill tự giải từ Brain OS + vendor/) vào GenBot riêng của dự án và liên kết AIOS.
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
const AIOS_URL = `http://127.0.0.1:${Number(process.env.AIOS_PORT) || 4580}`;
const VAULT_SRC = path.join(ROOT, 'template', 'brain-os', 'vault');
const MANIFEST_PATH = path.join(ROOT, 'template', 'brain-os', 'marketing-bots.json');
const HF_VENDOR_DIR = path.join(ROOT, 'vendor', 'higgsfield-skills');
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
    throw new Error(`Không kết nối được GenBot tại ${GENBOT_UI}. Hãy chạy "npm start" hoặc "npm run dev" trước.`);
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

function resolvePlaceholders(text, botWorkspace = '') {
  let out = text
    .replaceAll('{{REPO_ROOT}}', ROOT)
    .replaceAll('vendor/higgsfield-skills', HF_VENDOR_DIR)
    .replaceAll('data/cast', path.join(DATA_DIR, 'cast'));
  if (botWorkspace) out = out.replaceAll('{{BOT_WORKSPACE}}', botWorkspace);
  return out;
}

/** Lập chỉ mục toàn bộ thư mục skill chuẩn trong repo (Brain OS vault + vendor + docs/skills). */
function indexCanonicalSkills() {
  const map = new Map();
  const addIfSkill = (name, dir) => {
    if (!map.has(name) && fs.existsSync(path.join(dir, 'SKILL.md'))) map.set(name, dir);
  };

  // 1. vendor/higgsfield-skills (9 skill)
  if (fs.existsSync(HF_VENDOR_DIR)) {
    for (const e of fs.readdirSync(HF_VENDOR_DIR, { withFileTypes: true })) {
      if (e.isDirectory() && e.name.startsWith('higgsfield-')) addIfSkill(e.name, path.join(HF_VENDOR_DIR, e.name));
    }
  }
  // 2. vendor/rea-video & vendor/ghost-editor
  addIfSkill('rea-video', path.join(ROOT, 'vendor', 'rea-video', 'skills', 'rea-video'));
  addIfSkill('ghost-editor', path.join(ROOT, 'vendor', 'ghost-editor'));

  // 3. Brain OS vault: Skill Marketing + Skill Tạo Video (A/B/C/D)
  const skillsBase = path.join(VAULT_SRC, '5 EQUIP (Hộp Công Cụ)', 'Agent Skills (Kỹ Năng Agent)');
  const mktSkillsDir = path.join(skillsBase, 'Skill Marketing');
  if (fs.existsSync(mktSkillsDir)) {
    for (const e of fs.readdirSync(mktSkillsDir, { withFileTypes: true })) {
      if (e.isDirectory() && !e.name.startsWith('.')) addIfSkill(e.name, path.join(mktSkillsDir, e.name));
    }
  }
  const videoSkillsDir = path.join(skillsBase, 'Skill Tạo Video');
  if (fs.existsSync(videoSkillsDir)) {
    for (const g of fs.readdirSync(videoSkillsDir, { withFileTypes: true })) {
      if (!g.isDirectory() || g.name.startsWith('.')) continue;
      const gp = path.join(videoSkillsDir, g.name);
      for (const e of fs.readdirSync(gp, { withFileTypes: true })) {
        if (e.isDirectory() && !e.name.startsWith('.')) addIfSkill(e.name, path.join(gp, e.name));
      }
    }
  }

  // 4. docs/skills
  const docsSkillsDir = path.join(ROOT, 'docs', 'skills');
  if (fs.existsSync(docsSkillsDir)) {
    for (const e of fs.readdirSync(docsSkillsDir, { withFileTypes: true })) {
      if (e.isDirectory() && !e.name.startsWith('.')) addIfSkill(e.name, path.join(docsSkillsDir, e.name));
    }
  }

  return map;
}

function normalizeSkillMarkdown(raw, fallbackName, botWorkspace) {
  const resolved = resolvePlaceholders(raw.replace(/\r\n/g, '\n').trim(), botWorkspace);
  const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(resolved);
  let name = fallbackName;
  let description = fallbackName;
  let text = resolved;
  if (header) {
    let parsed = {};
    try {
      parsed = YAML.parse(header[1]) || {};
    } catch {
      parsed = {
        name: /^name:\s*"?(.*?)"?\s*$/m.exec(header[1])?.[1],
        description: /^description:\s*"?(.*?)"?\s*$/m.exec(header[1])?.[1],
      };
    }
    name = String(parsed.name || fallbackName).trim();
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
  }
  return { name, description, text: text.slice(0, 250_000) };
}

function copySkillAssets(srcDir, destDir, botWorkspace, isRoot = true) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (SKIP_NAMES.has(entry.name) || entry.name.endsWith('.pyc')) continue;
    const from = path.join(srcDir, entry.name);
    const to = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copySkillAssets(from, to, botWorkspace, false);
    } else if (entry.isFile()) {
      if (isRoot && entry.name === 'SKILL.md') continue;
      if (fs.existsSync(to)) continue;
      if (entry.name.endsWith('.md')) {
        fs.writeFileSync(to, resolvePlaceholders(fs.readFileSync(from, 'utf8'), botWorkspace), 'utf8');
      } else {
        fs.copyFileSync(from, to);
      }
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const filterNames = new Set(args.filter((a) => !a.startsWith('--')).map((a) => a.toLowerCase()));

  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`Không tìm thấy ${MANIFEST_PATH}.`);
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const skillIndex = indexCanonicalSkills();

  const targets = manifest.bots.filter((b) => filterNames.size === 0 || filterNames.has(b.name.toLowerCase()));
  console.log(`[marketing:bots] Đọc ${targets.length} bot từ template/brain-os/marketing-bots.json (kho skill sẵn có: ${skillIndex.size}).`);

  // Kiểm tra trước không thiếu nguồn skill nào
  const missingSources = new Set();
  for (const spec of targets) {
    const soulAbs = path.join(VAULT_SRC, spec.soulFile);
    if (!fs.existsSync(soulAbs)) throw new Error(`Thiếu file SOUL: ${soulAbs}`);
    for (const sk of spec.skills || []) {
      if (!skillIndex.has(sk.name)) missingSources.add(sk.name);
    }
  }
  if (missingSources.size > 0) {
    throw new Error(`Thiếu nguồn skill trong repo: ${[...missingSources].join(', ')}`);
  }

  if (dryRun) {
    for (const spec of targets) {
      console.log(`  - ${spec.name.padEnd(28)} · section="${spec.section}" · ${(spec.skills || []).length} skill`);
    }
    return;
  }

  await verifyProjectGenbot();

  const curRes = await jsonFetch(`${GENBOT_UI}/api/bots`);
  if (!curRes.ok) throw new Error(`Không đọc được danh sách bot (HTTP ${curRes.status}).`);
  const currentBots = Array.isArray(curRes.data) ? curRes.data : (curRes.data?.bots || []);

  let created = 0;
  let existingCount = 0;
  let linkedCount = 0;

  for (const spec of targets) {
    const existing = currentBots.find((b) => String(b.name || '').toLowerCase() === spec.name.toLowerCase());
    let botId = existing?.id;

    if (!botId) {
      const createRes = await jsonFetch(`${GENBOT_UI}/api/bots`, {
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
      botId = createRes.data?.bot?.id || createRes.data?.id;
      if (!createRes.ok || !botId) {
        throw new Error(`Không tạo được bot ${spec.name} (HTTP ${createRes.status}): ${JSON.stringify(createRes.data)}`);
      }
      created++;
    } else {
      existingCount++;
    }

    const base = `${GENBOT_UI}/api/bots/${encodeURIComponent(botId)}`;
    const botWorkspace = path.join(GENBOT_DATA_DIR, 'workspaces', botId);

    // Chỉ ghi SOUL nếu bot chưa có SOUL (không ghi đè tuỳ chỉnh của chủ)
    const soulRes = await jsonFetch(`${base}/soul`);
    const curSoul = String(soulRes.data?.soul || '').trim();
    if (!curSoul) {
      const rawSoul = fs.readFileSync(path.join(VAULT_SRC, spec.soulFile), 'utf8');
      const soul = resolvePlaceholders(rawSoul, botWorkspace).trim();
      const patchRes = await jsonFetch(base, {
        method: 'PATCH',
        body: JSON.stringify({
          title: spec.title,
          description: spec.description,
          color: spec.color,
          section: spec.section,
          soul,
        }),
      });
      if (!patchRes.ok) throw new Error(`Lưu SOUL thất bại cho ${spec.name} (HTTP ${patchRes.status})`);
    }

    // Đồng bộ skills
    const listRes = await jsonFetch(`${base}/skills`);
    if (!listRes.ok) throw new Error(`Đọc skills thất bại cho ${spec.name} (HTTP ${listRes.status})`);
    const owned = (listRes.data?.skills || []).filter((s) => s.origin !== 'native');

    let addedSkills = 0;
    for (const skSpec of spec.skills || []) {
      const srcDir = skillIndex.get(skSpec.name);
      const destDir = path.join(botWorkspace, 'skills', skSpec.name);
      const cur = owned.find((s) => s.name === skSpec.name);
      const hasTamper = Array.isArray(cur?.warnings) && cur.warnings.some((w) => String(w).includes('changed after review'));
      const needsInstall = !cur || cur.sourceGone || hasTamper;

      if (needsInstall) {
        if (cur) {
          await jsonFetch(`${base}/skills/${encodeURIComponent(skSpec.name)}`, { method: 'DELETE' });
        }
        const rawMd = fs.readFileSync(path.join(srcDir, 'SKILL.md'), 'utf8');
        const skill = normalizeSkillMarkdown(rawMd, skSpec.name, botWorkspace);
        const addRes = await jsonFetch(`${base}/skill-template`, {
          method: 'POST',
          body: JSON.stringify({
            name: skill.name,
            description: skill.description,
            source: destDir,
            text: skill.text,
            enabled: skSpec.enabled !== false,
          }),
        });
        if (!addRes.ok) {
          throw new Error(`${spec.name}/${skSpec.name}: POST skill-template HTTP ${addRes.status} ${JSON.stringify(addRes.data)}`);
        }
        addedSkills++;
      }
      copySkillAssets(srcDir, destDir, botWorkspace);
    }

    // Liên kết Bot API với AIOS nếu AIOS đang chạy
    try {
      const linkRes = await jsonFetch(`${AIOS_URL}/api/genbot/bots/${encodeURIComponent(botId)}/link`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (linkRes.ok) linkedCount++;
    } catch {
      /* AIOS chưa bật thì bỏ qua bước liên kết */
    }

    console.log(`  ✓ ${spec.name.padEnd(28)} (${existing ? 'đã có' : 'tạo mới'}) · ${(spec.skills || []).length} skill${addedSkills ? ` (+${addedSkills} mới)` : ''}`);
  }

  console.log(`[marketing:bots] Hoàn tất: ${created} bot tạo mới, ${existingCount} bot đã có, ${linkedCount}/${targets.length} bot đã liên kết AIOS.`);
}

main().catch((err) => {
  console.error('[marketing:bots]', err instanceof Error ? err.message : err);
  process.exit(1);
});

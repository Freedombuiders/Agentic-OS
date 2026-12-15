import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import { call, linkGenbotBot, type GenbotDeps } from '../genbot/bots.js';
import { JARVIS_BOT_SETTING, JARVIS_CEO_SETTING } from '../jarvis/genbot.js';
import { getSetting, setSetting } from '../mcp/settings.js';
import { setAccess } from '../brain/access.js';
import { ACCESS, BUSINESS, copyMissing, SOURCE, VIDEO, type Team } from './vault.js';

const botRef = z.object({ id: z.string().regex(/^[\w-]+$/), name: z.string() });
const skillList = z.object({ skills: z.array(z.object({
  name: z.string(), enabled: z.boolean(), sourceGone: z.boolean().optional(), origin: z.string().optional(),
})) });

// GenBot 1.0.6 chỉ cài SKILL.md. Chép thêm tài nguyên mẫu, không lấy .env hoặc file riêng từ vault đang dùng.
export function copySkillAssets(dataDir: string, id: string, skill: Team[number]['skills'][number]) {
  let dir = path.join(dataDir, 'genbot');
  for (const part of ['workspaces', id, 'skills', skill.name]) {
    dir = path.join(dir, part);
    if (!fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`Không tìm thấy thư mục skill GenBot 1.0.6: ${dir}`);
    }
  }
  const group = path.basename(path.dirname(skill.source));
  return copyMissing(path.join(SOURCE, VIDEO, group, skill.name), dir);
}

const keyOf = (name: string) => `brain-os.bot.${name}`;

/** Chỉ quản lý bot có id do trình cài đặt này lưu. Không nhận nhầm bot cùng tên hoặc tự thay khoá. */
export async function syncTeam(ctx: ServerContext, team: Team, deps: GenbotDeps & { ui: string }) {
  async function request(route: string, method = 'GET', body?: unknown) {
    const { status, data } = await call(deps, deps.ui + '/api/bots' + route, { method, body: JSON.stringify(body) });
    if (status < 200 || status >= 300) throw new Error(`GenBot ${method} /api/bots${route} trả HTTP ${status}.`);
    return data;
  }
  const list = await request('');
  const current = z.array(botRef).parse(Array.isArray(list) ? list : (list as { bots?: unknown })?.bots);
  const ids = new Map<string, string>();
  for (const spec of team) {
    const saved = getSetting(ctx, keyOf(spec.name));
    const matches = current.filter((b) => b.name.trim().toLowerCase() === spec.name.toLowerCase());
    if (matches.some((b) => b.id !== saved) || (saved && current.some((b) => b.id === saved && b.name !== spec.name))) {
      throw new Error(`Bot ${spec.name} trùng tên hoặc đã đổi tên. Kiểm tra GenBot trước khi đồng bộ, không sửa bot cũ.`);
    }
    if (matches.length) ids.set(spec.name, saved);
  }
  let created = 0;
  let enabled = 0;
  const warnings: string[] = [];
  for (const spec of team) {
    const { name, title, color, description, soul, skills } = spec;
    let id = ids.get(name);
    if (!id) {
      const data = await request('', 'POST', { name, title, description, section: 'Brain OS', useDefaults: false });
      const bot = botRef.parse((data as { bot?: unknown })?.bot ?? data);
      if (bot.name !== name) throw new Error(`GenBot trả tên khác khi tạo ${name}.`);
      id = bot.id;
      setSetting(ctx, keyOf(name), id);
      ids.set(name, id);
      created++;
    }
    const base = '/' + encodeURIComponent(id);
    const readSoul = async () => z.object({ soul: z.string() }).parse(await request(base + '/soul')).soul;
    const previous = (await readSoul()).trim();
    if (!previous) {
      await request(base, 'PATCH', { soul, color });
      if ((await readSoul()).trim() !== soul.trim()) throw new Error(`GenBot chưa lưu đúng chỉ dẫn của ${name}.`);
    }
    // Upgrade only the two generated instructions and the JD link. Never replace custom text.
    else if (previous.includes('brain-os-drafts') && previous.includes('Tài liệu tham khảo trong brain-os — ')) {
      const rules = soul.split('\n').filter((line) => line.includes('`folderId`'));
      const upgraded = previous.split('\n').map((line) => {
        if (line.startsWith('- Khi cần tra cứu, dùng MCP aios,') && line.includes('`brain-os`')) return rules[0] ?? line;
        if (line.startsWith('- Khi chủ yêu cầu lưu, chỉ ghi bản nháp') && line.includes('`brain-os-drafts`')) return rules[1] ?? line;
        return line.replace('Tài liệu tham khảo trong brain-os — ', `Tài liệu tham khảo trong chinh — ${BUSINESS}/`);
      }).join('\n');
      if (upgraded === soul.trim()) {
        await request(base, 'PATCH', { soul });
        if ((await readSoul()).trim() !== upgraded) throw new Error(`Kiểm tra chỉ dẫn kho của ${name}.`);
      }
    }
    if (skills.length) {
      // GenBot cũng trả các skill toàn máy. Chúng không có thư mục tài nguyên riêng trong workspace của bot.
      const getSkills = async () => skillList.parse(await request(base + '/skills')).skills.filter((s) => s.origin !== 'native');
      const old = await getSkills();
      for (const { group: _group, ...skill } of skills) {
        if (old.some((s) => s.name === skill.name)) continue;
        try {
          await request(base + '/skill-template', 'POST', { ...skill, enabled: true });
        } catch (err) {
          throw new Error(`${name}/${skill.name} — ${(err as Error).message}`);
        }
      }
      const installed = await getSkills();
      for (const skill of skills) {
        const item = installed.find((s) => s.name === skill.name);
        if (!item || item.sourceGone) throw new Error(`${name} thiếu nguồn skill ${skill.name}.`);
        if (item.enabled) {
          copySkillAssets(ctx.dataDir, id, skill);
          enabled++;
        } else warnings.push(`Giữ nguyên skill đang tắt: ${name}/${item.name}`);
      }
    }
    const link = await linkGenbotBot(ctx, id, {}, deps);
    if (link.created) {
      ctx.db.prepare('UPDATE bots SET role = ? WHERE id = ?').run(spec.role, link.id);
      setAccess(ctx, link.id, ACCESS);
    }
    ctx.log(`✓ ${name} · ${title} · đã liên kết${skills.length ? ' · ' + skills.length + ' skill' : ''}`);
  }
  // Không đổi lựa chọn ở thanh Jarvis nếu người dùng đã cấu hình.
  for (const [key, name] of [[JARVIS_BOT_SETTING, 'Jarvis'], [JARVIS_CEO_SETTING, 'Elon']] as const) {
    const chosen = getSetting(ctx, key);
    if (!chosen || !current.some((b) => b.id === chosen)) setSetting(ctx, key, ids.get(name)!);
  }
  for (const message of warnings) ctx.log(message);
  ctx.log(`Đã liên kết ${ids.size} bot (${created} mới). ${enabled} lượt gắn skill đang bật.`);
  return { created, linked: ids.size, enabled };
}

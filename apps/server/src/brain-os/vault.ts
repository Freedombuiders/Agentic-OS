import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { z } from 'zod';
import { BotRoleSchema, BUSINESS_BRAIN } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { unifyVault } from './merge.js';
import { reindex } from '../brain/index.js';
import { applyJarvisBlock } from '../jarvis/soul.js';

const TEMPLATE = path.join(ROOT, 'template', 'brain-os');
export const SOURCE = path.join(TEMPLATE, 'vault');
export const BUSINESS = BUSINESS_BRAIN;
export const TEAM = '09 Bộ Não AI/Đội Ngũ Bot (Agentic OS)';
export const VIDEO = '5 EQUIP (Hộp Công Cụ)/Agent Skills (Kỹ Năng Agent)/Skill Tạo Video';
const GROUPS = {
  'D-Nen-tang-dung-hinh': 8,
  'B-Kich-ban-va-ke-hoach': 9,
  'C-Dung-va-hau-ky': 12,
  'A-Lam-video-tron-goi': 21,
};
export const ACCESS = { read: ['chinh'], write: ['chinh'] };

const read = (...parts: string[]) => fs.readFileSync(path.join(...parts), 'utf8').replace(/\r\n/g, '\n').trim();
const spec = z.object({
  name: z.string().regex(/^[A-Za-z]+$/), title: z.string().min(1), manager: z.string().min(1),
  color: z.enum(['green', 'blue', 'red', 'orange', 'purple', 'cyan', 'pink', 'yellow', 'teal', 'coral', 'silver', 'chrome']),
  role: BotRoleSchema.default('tro-ly'), job: z.string().regex(/^[^/\\]+\.md$/),
  videoGroups: z.array(z.enum(['A', 'B', 'C', 'D'])).default([]),
  skills: z.array(z.string()).default([]),
});

export function videoSkills(root: string) {
  return Object.entries(GROUPS).flatMap(([group, expected]) => {
    const dir = path.join(root, VIDEO, group);
    const entries = fs.readdirSync(path.join(SOURCE, VIDEO, group), { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'));
    if (entries.length !== expected) throw new Error(`Cần ${expected} skill trong ${group}.`);
    return entries.map(({ name }) => {
      const source = path.join(dir, name);
      const text = read(source, 'SKILL.md');
      const header = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text)?.[1];
      const meta = z.object({ name: z.literal(name), description: z.string().trim().min(1).max(1024) })
        .safeParse(header && YAML.parse(header));
      if (!meta.success || text.length > 250_000) throw new Error(`SKILL.md không hợp lệ ở ${source}`);
      return { name, group: group[0]!, source, description: meta.data.description, text };
    });
  });
}

/** Kiểm tra trước khi tạo bot. JD gốc vẫn nằm trong kho, chỉ lấy phần sứ mệnh cho chỉ dẫn chạy thật. */
export function loadTeam(root: string) {
  for (const layer of ['0 COMPASS', '1 INBOX', '2 REFINE', '3 CORE', '4 LAUNCH', '5 EQUIP', '6 BUSINESS BRAIN']) {
    if (!fs.readdirSync(root).some((n) => n.startsWith(layer + ' ('))) throw new Error(`Thiếu tầng ${layer}`);
  }
  read(root, 'START HERE - Brain OS Guide (Hướng Dẫn Brain OS).md');
  read(root, 'Brain OS Architecture & Rules (Cấu Trúc & Quy Tắc Tổng Thể).md');
  read(root, '_agent/routing-rules.md');
  for (const name of ['thiet-lap-compass', 'xay-doi-ngu-bot-doanh-nghiep']) {
    read(root, path.dirname(VIDEO), name, 'SKILL.md');
  }
  const plugins = z.array(z.string()).length(14).parse(JSON.parse(read(SOURCE, '.obsidian/community-plugins.json')));
  for (const plugin of plugins) {
    const dir = plugin === 'kisato-who10x-engine' ? 'who10x-engine' : plugin;
    if (JSON.parse(read(root, '.obsidian/plugins', dir, 'manifest.json')).id !== plugin ||
        !fs.existsSync(path.join(root, '.obsidian/plugins', dir, 'main.js'))) throw new Error(`Thiếu plugin ${plugin}`);
  }
  const specs = z.array(spec).length(16).parse(JSON.parse(read(TEMPLATE, 'team.json')));
  const names = new Set(specs.map((b) => b.name));
  if (names.size !== 16 || !names.has('Jarvis') || !names.has('Elon')) throw new Error('Kiểm tra tên bot trong team.json');
  const skills = videoSkills(root);
  const rules = read(TEMPLATE, 'operating-rules.md');
  const roster = specs.map((b) => `${b.name} (${b.title})`).join(', ');
  const team = specs.map((bot) => {
    const jarvis = bot.name === 'Jarvis';
    const job = TEAM + '/' + (jarvis ? '' : 'Mô Tả Công Việc (JD)/') + bot.job;
    const jd = read(root, BUSINESS, job);
    const mission = jarvis ? read(TEMPLATE, 'jarvis.md') : jd.split('\n## Sứ mệnh\n')[1]?.split('\n## ')[0]?.trim();
    if (!mission || (!jarvis && !bot.job.includes(`-${bot.name}-`))) throw new Error(`Kiểm tra JD của ${bot.name}`);
    const description = mission.replace(/anh Tony(?: Triệu)?/gi, 'chủ doanh nghiệp').replace(/Tony Triệu/g, 'chủ doanh nghiệp')
      .replaceAll('Freedom Builders', 'doanh nghiệp').replaceAll('Freedom OS', 'Agentic OS');
    const assigned = skills.filter((s) => bot.videoGroups.some((g) => s.group === g) || bot.skills.includes(s.name));
    if (bot.skills.some((name) => !assigned.some((s) => s.name === name))) throw new Error(`Thiếu skill của ${bot.name}`);
    const soul = [
      `# ${bot.name} · ${bot.title}\nBáo cáo cho ${bot.manager}.\n\n${description}`,
      rules, `Tài liệu tham khảo trong chinh — ${BUSINESS}/${job}`, `Đội ngũ — ${roster}`,
    ].join('\n\n');
    return { name: bot.name, title: bot.title, role: bot.role, color: bot.color, description: description.slice(0, 400),
      soul: jarvis ? applyJarvisBlock(soul).replace(/anh Hoàng/gi, 'chủ doanh nghiệp') : soul, skills: assigned };
  });
  if (skills.length !== 50 || new Set(team.flatMap((b) => b.skills.map((s) => s.name))).size !== 50) {
    throw new Error('Cần đủ 50 skill video có tên riêng và được phân công trong team.json.');
  }
  return team;
}

export type Team = ReturnType<typeof loadTeam>;

/** Giữ file chủ đã chỉnh và các thư mục trống từ Git. Không chép qua symlink. */
export function copyMissing(src: string, dest: string): number {
  const stat = fs.lstatSync(dest, { throwIfNoEntry: false });
  if (stat && !stat.isDirectory()) throw new Error(`Không phải thư mục thường: ${dest}`);
  if (!stat) fs.mkdirSync(dest, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (['.gitkeep', '.DS_Store', '.env', 'node_modules', '.git'].includes(entry.name)) continue;
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name.normalize('NFC'));
    if (entry.isDirectory()) count += copyMissing(from, to);
    else if (entry.isFile()) {
      const existing = fs.lstatSync(to, { throwIfNoEntry: false });
      if (existing?.isFile()) continue;
      if (existing) throw new Error(`Không phải file thường: ${to}`);
      fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
      count++;
    } else throw new Error(`File mẫu không hợp lệ: ${from}`);
  }
  return count;
}

/** Claude Code dùng thư mục phẳng. Chỉ cài khi chủ gọi lệnh riêng, bỏ qua mọi skill trùng tên. */
export function installClaudeSkills(dest: string) {
  let added = 0;
  for (const skill of videoSkills(SOURCE)) {
    const dir = path.join(dest, skill.name);
    if (fs.lstatSync(dir, { throwIfNoEntry: false })) continue;
    copyMissing(skill.source, dir);
    added++;
  }
  return added;
}

export function installVault(ctx: ServerContext) {
  const root = path.join(ctx.dataDir, 'brain-os');
  loadTeam(SOURCE);
  if (fs.lstatSync(root, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error('Kho Brain OS phải là thư mục thường.');
  unifyVault(ctx, root);
  const count = copyMissing(SOURCE, root);
  const team = loadTeam(root);
  reindex(ctx);
  ctx.log(`Brain OS · thêm ${count} file vào ${root}. Một vault, 7 tầng, nháp ở ${BUSINESS}/00 Nháp.`);
  return team;
}

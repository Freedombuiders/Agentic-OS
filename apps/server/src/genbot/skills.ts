// Cài skill (SKILL.md trong một thư mục) cho bot GenBot qua UI API của GenBot.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/** GenBot không cho nạp lại skill trùng tên: chép SKILL.md mới đè bản đã cài trong workspace của bot (máy này). */
function syncInstalledSkill(genbotId: string, skillName: string, text: string): void {
  if (!/^[\w-]+$/.test(genbotId)) return;
  const f = path.join(homedir(), '.genbot', 'workspaces', genbotId, 'skills', skillName, 'SKILL.md');
  try {
    if (existsSync(f) && readFileSync(f, 'utf8') !== text) writeFileSync(f, text);
  } catch {
    /* GenBot ở máy khác hoặc không ghi được: giữ bản cũ */
  }
}

/** Cài (hoặc bật lại, hoặc làm mới) skill cho bot GenBot. true = đã có và bật, false = GenBot từ chối, null = không làm được. */
export async function installSkillForBot(genbotId: string, skillName: string, dir: string, ui: string, deps: { fetch?: typeof fetch } = {}): Promise<boolean | null> {
  const file = path.join(dir, 'SKILL.md');
  if (!existsSync(file)) return null;
  const f = deps.fetch ?? fetch;
  const base = `${ui}/api/bots/${encodeURIComponent(genbotId)}/skills`;
  try {
    const res = await f(base, { redirect: 'manual', signal: AbortSignal.timeout(4000) });
    const body = res.ok ? ((await res.json()) as { skills?: Array<{ name?: string; enabled?: boolean }> }) : {};
    const cur = body.skills?.find((s) => s.name === skillName);
    const text = readFileSync(file, 'utf8');
    if (cur) {
      syncInstalledSkill(genbotId, skillName, text);
      if (cur.enabled) return true;
      const on = await f(`${base}/${encodeURIComponent(skillName)}`, {
        method: 'PATCH', redirect: 'manual', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ enabled: true }), signal: AbortSignal.timeout(4000),
      });
      return on.ok;
    }
    const desc = /^description:\s*"?(.*?)"?\s*$/m.exec(text)?.[1] ?? skillName;
    const add = await f(`${ui}/api/bots/${encodeURIComponent(genbotId)}/skill-template`, {
      method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ name: skillName, description: desc.slice(0, 1024), source: dir, text: text.slice(0, 250_000), enabled: true }),
    });
    return add.ok;
  } catch {
    return null;
  }
}

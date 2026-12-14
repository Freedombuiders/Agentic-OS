// Tạo (hoặc dùng lại) bot "ugc-clone-video" trong GenBot cho Xưởng UGC: SOUL lấy từ docs/bots/ugc-clone-video.SOUL.md,
// bật skill codex-flow-video, liên kết vào AIOS (Bot API + "Acts as me") và chọn làm bot Xưởng UGC.
// GenBot chỉ cho tạo bot/sửa SOUL từ app desktop hoặc thiết bị đã ghép đôi: AIOS phải ghép đôi trước (genbot/device.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ServerContext } from '../context.js';
import { ROOT } from '../env.js';
import { call, fetchBots, linkGenbotBot, resolveUi, GenbotLinkError, type GenbotDeps } from '../genbot/bots.js';
import { genbotDeviceStatus } from '../genbot/device.js';
import { setUgcBot, ugcSettings, UgcError } from './service.js';
import type { UgcSettings } from '@aios/shared';

export const UGC_BOT_NAME = 'ugc-clone-video';
const SOUL_FILE = path.join(ROOT, 'docs', 'bots', 'ugc-clone-video.SOUL.md');
const SKILL = 'codex-flow-video';
const skillFile = () => path.join(os.homedir(), '.claude', 'skills', SKILL, 'SKILL.md');
const ok = (s: number) => s >= 200 && s < 300;
const errOf = (d: unknown) => (d && typeof d === 'object' && typeof (d as { error?: unknown }).error === 'string' ? (d as { error: string }).error : null);

export interface UgcBotResult extends UgcSettings { genbotBotId: string; created: boolean; soulUpdated: boolean; skill: boolean | null }

export async function ensureUgcBot(ctx: ServerContext, deps: GenbotDeps = {}): Promise<UgcBotResult> {
  if (!genbotDeviceStatus(ctx).paired) throw new UgcError('AIOS chưa ghép đôi với GenBot. Tạo mã ở GenBot › Settings › Devices rồi nhập ở Xưởng UGC.', 409);
  const soul = fs.readFileSync(SOUL_FILE, 'utf8').trim();
  const ui = await resolveUi(deps);
  let bot = (await fetchBots(deps, ui)).find((b) => b.name === UGC_BOT_NAME);
  let created = false;
  if (!bot) {
    const base = {
      name: UGC_BOT_NAME,
      title: 'Chuyên viên clone & sản xuất video UGC bán hàng',
      description: 'Clone video TikTok bán hàng và làm video UGC TikTok Shop với nhân vật, bối cảnh, sản phẩm gọi bằng @ từ AIOS. Theo QUY-TRINH-CLONE-SAN-XUAT-VIDEO-UGC.md + skill codex-flow-video. Nhận việc từ Xưởng UGC.',
    };
    let r = await call(deps, `${ui}/api/bots`, { method: 'POST', body: JSON.stringify({ ...base, modelSelection: { instanceId: 'claude', model: 'claude-sonnet-5-5' }, requireAvailableModel: true, useDefaults: false }) });
    if (!ok(r.status)) r = await call(deps, `${ui}/api/bots`, { method: 'POST', body: JSON.stringify({ ...base, useDefaults: false }) });
    const id = r.data && typeof r.data === 'object' ? (r.data as { bot?: { id?: unknown } }).bot?.id : null;
    if (!ok(r.status) || typeof id !== 'string') throw new GenbotLinkError('GENBOT_ERROR', errOf(r.data) ?? `GenBot không tạo được bot (lỗi ${r.status}).`, 502);
    bot = { id, name: UGC_BOT_NAME, description: '', avatarUrl: null, color: null, section: null };
    created = true;
  }
  // SOUL: ghi khi khác bản trong docs (chủ sửa file docs rồi bấm lại là cập nhật)
  const cur = await call(deps, `${ui}/api/bots/${encodeURIComponent(bot.id)}/soul`);
  const curSoul = cur.data && typeof cur.data === 'object' ? (cur.data as { soul?: unknown }).soul : null;
  let soulUpdated = false;
  if (typeof curSoul !== 'string' || curSoul.trim() !== soul) {
    const r = await call(deps, `${ui}/api/bots/${encodeURIComponent(bot.id)}`, { method: 'PATCH', body: JSON.stringify({ soul }) });
    if (!ok(r.status)) throw new GenbotLinkError('GENBOT_ERROR', errOf(r.data) ?? `GenBot không ghi được SOUL (lỗi ${r.status}).`, 502);
    soulUpdated = true;
  }
  const skill = await ensureSkill(deps, ui, bot.id);
  const link = await linkGenbotBot(ctx, bot.id, {}, deps);
  await setUgcBot(ctx, link.id, { fetch: deps.fetch, ui });
  return { ...ugcSettings(ctx), genbotBotId: bot.id, created, soulUpdated, skill };
}

/** Bật skill codex-flow-video trên bot (cài từ ~/.claude/skills nếu bot chưa có). null = không làm được. */
async function ensureSkill(deps: GenbotDeps, ui: string, genbotId: string): Promise<boolean | null> {
  const base = `${ui}/api/bots/${encodeURIComponent(genbotId)}/skills`;
  try {
    const list = await call(deps, base);
    const skills = list.data && typeof list.data === 'object' ? ((list.data as { skills?: { name?: string; enabled?: boolean }[] }).skills ?? []) : [];
    const cur = skills.find((s) => s.name === SKILL);
    if (cur?.enabled) return true;
    if (cur) return ok((await call(deps, `${base}/${SKILL}`, { method: 'PATCH', body: JSON.stringify({ enabled: true }) })).status) || null;
    const file = skillFile();
    if (!fs.existsSync(file)) return null;
    const text = fs.readFileSync(file, 'utf8');
    const desc = /^description:\s*"?(.*?)"?\s*$/m.exec(text)?.[1] ?? 'Sản xuất video UGC bằng Codex Image + Google Flow';
    const add = await call(deps, `${ui}/api/bots/${encodeURIComponent(genbotId)}/skill-template`, {
      method: 'POST', body: JSON.stringify({ name: SKILL, description: desc.slice(0, 1024), source: path.dirname(file), text, enabled: true }),
    });
    return ok(add.status) || null;
  } catch {
    return null;
  }
}

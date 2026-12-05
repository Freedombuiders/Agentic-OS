import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { BW_BOT_NAME, BW_ROLES, BW_SECTION, type BwRole, type BwTeamStatus } from '@aios/shared';
import { openDb } from '../db.js';
import { createCipher } from '../crypto.js';
import { resetGate } from '../genbot/client.js';
import type { ServerContext } from '../context.js';
import { ensureBluewindTeam } from './department.js';
import { BW_ROSTER, bluewindSectionContext, bluewindSkillDir } from './roster.js';
import { askRole, getTeamStatus } from './team.js';
import { bluewindTeamRoutes } from './team-routes.js';

const cipher = createCipher('test-secret');
const UI = 'http://127.0.0.1:8799';
const BOT_BASE = 'http://127.0.0.1:8800';

let ctx: ServerContext;
let logs: string[];
beforeEach(() => {
  resetGate();
  logs = [];
  ctx = { db: openDb(':memory:'), dataDir: '', log: (m) => logs.push(m) };
});

interface FakeBot { id: string; name: string; description: string; section: string | null; soul: string; enabled: boolean; acts: boolean; skills: { name: string; enabled: boolean }[] }

/** GenBot giả: nhớ trạng thái, đếm lệnh. Không bao giờ chạm GenBot thật. */
function genbot(opts: { failCreate?: string[]; seed?: string[] } = {}) {
  const bots: FakeBot[] = [];
  const sections: string[] = [];
  const contexts: Record<string, string> = {};
  const calls: string[] = [];
  const sent: { botId: string; message: string }[] = [];
  let n = 0;
  const add = (name: string) => {
    const b: FakeBot = { id: `g${++n}`, name, description: '', section: null, soul: '', enabled: false, acts: false, skills: [] };
    bots.push(b);
    return b;
  };
  for (const s of opts.seed ?? []) add(s);
  const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
  const fn = (async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (input.startsWith(BOT_BASE)) {
      const m = /\/bots\/([^/]+)\/messages$/.exec(input);
      sent.push({ botId: m?.[1] ?? '', message: String(body.message ?? '') });
      return j({ thread: 'th1', status: 'working' }, 202);
    }
    const path = input.replace(UI, '');
    calls.push(`${method} ${path.replace(/g\d+/g, 'G')}`);
    let m: RegExpExecArray | null;
    if (path === '/api/bots' && method === 'GET') return j({ bots: bots.map((b) => ({ id: b.id, name: b.name, description: b.description, section: b.section, soul: b.soul })) });
    if (path === '/api/bots' && method === 'POST') {
      const name = String(body.name);
      if (opts.failCreate?.includes(name)) return j({ error: 'hết chỗ' }, 500);
      const b = add(name);
      b.description = String(body.description ?? '');
      return j({ bot: { id: b.id, name: b.name } });
    }
    if ((m = /^\/api\/bots\/([^/]+)$/.exec(path)) && method === 'PATCH') {
      const b = bots.find((x) => x.id === m![1]);
      if (!b) return j({}, 404);
      if (typeof body.soul === 'string') b.soul = body.soul;
      return j({ bot: { id: b.id } });
    }
    if ((m = /^\/api\/bots\/([^/]+)\/bot-api$/.exec(path))) {
      const b = bots.find((x) => x.id === m![1]);
      if (!b) return j({}, 404);
      if (method === 'GET') return j({ enabled: b.enabled, actsAsOwner: b.acts, url: `${BOT_BASE}/hooks/api/bots/${b.id}/messages` });
      b.enabled = true;
      return j({ key: `key-secret-${b.id}` });
    }
    if ((m = /^\/api\/bots\/([^/]+)\/bot-api\/new-key$/.exec(path))) return j({ key: `key-new-${m[1]}` });
    if ((m = /^\/api\/bots\/([^/]+)\/bot-api\/acts-as-owner$/.exec(path))) {
      const b = bots.find((x) => x.id === m![1]);
      if (b) b.acts = body.enabled === true;
      return j({ ok: true });
    }
    if ((m = /^\/api\/bots\/([^/]+)\/skills$/.exec(path))) return j({ skills: bots.find((x) => x.id === m![1])?.skills ?? [] });
    if ((m = /^\/api\/bots\/([^/]+)\/skills\/([^/]+)$/.exec(path)) && method === 'PATCH') {
      const s = bots.find((x) => x.id === m![1])?.skills.find((x) => x.name === m![2]);
      if (s) s.enabled = true;
      return j({ ok: true });
    }
    if ((m = /^\/api\/bots\/([^/]+)\/skill-template$/.exec(path)) && method === 'POST') {
      bots.find((x) => x.id === m![1])?.skills.push({ name: String(body.name), enabled: true });
      return j({ ok: true });
    }
    if (path === '/api/sidebar-sections' && method === 'GET') return j({ sections });
    if (path === '/api/sidebar-sections' && method === 'POST') {
      const name = String(body.name);
      if (!sections.includes(name)) sections.push(name);
      for (const id of (body.botIds as string[]) ?? []) {
        const b = bots.find((x) => x.id === id);
        if (b) b.section = name;
      }
      return j({ section: name, sections });
    }
    if ((m = /^\/api\/section-context\?section=(.+)$/.exec(path))) {
      const s = decodeURIComponent(m[1]!);
      if (!sections.includes(s)) return j({ error: 'no such department' }, 404);
      if (method === 'PUT') {
        contexts[s] = String(body.text);
        return j({ ok: true });
      }
      return j({ section: s, text: contexts[s] ?? '' });
    }
    return j({}, 404);
  }) as unknown as typeof fetch;
  return { fn, bots, sections, contexts, calls, sent, count: (re: RegExp) => calls.filter((c) => re.test(c)).length };
}

const deps = (g: { fn: typeof fetch }) => ({ fetch: g.fn, cipher, ui: UI });
const dbBots = () => ctx.db.prepare('SELECT * FROM bots').all() as { name: string; key_cipher: string | null }[];
const member = (s: BwTeamStatus, r: BwRole) => s.members.find((m) => m.role === r)!;

describe('ensureBluewindTeam', () => {
  it('tạo đủ 8 bot, department, bối cảnh, skill; khoá không lọt ra log', async () => {
    const g = genbot();
    const st = await ensureBluewindTeam(ctx, deps(g));
    expect(g.bots.map((b) => b.name).sort()).toEqual(BW_ROLES.map((r) => BW_BOT_NAME[r]).sort());
    expect(g.sections).toEqual([BW_SECTION]);
    expect(g.bots.every((b) => b.section === BW_SECTION)).toBe(true);
    expect(g.contexts[BW_SECTION]).toBe(bluewindSectionContext());
    expect(st.genbotUp && st.sectionExists && st.contextSet).toBe(true);
    expect(st.members).toHaveLength(8);
    for (const r of BW_ROLES) {
      const m = member(st, r);
      expect(m).toMatchObject({ botName: BW_BOT_NAME[r], inSection: true, actsAsOwner: true, problem: null });
      expect(m.genbotBotId).toBeTruthy();
      expect(m.botId).toBeTruthy();
      const bot = g.bots.find((b) => b.name === BW_BOT_NAME[r])!;
      expect(bot.soul).toBe(BW_ROSTER[r].soul());
      expect(bot.description.length).toBeLessThanOrEqual(200);
      expect(bot.skills.map((s) => s.name)).toEqual(BW_ROSTER[r].skillNames);
    }
    expect(st.ready).toBe(true);
    expect(st.error).toBeNull();
    expect(g.bots.filter((b) => b.skills.length).map((b) => b.name).sort()).toEqual(['bluewind-dung-qc', 'bluewind-truong-phong', 'bluewind-video-flow']);
    const rows = dbBots();
    expect(rows).toHaveLength(8);
    expect(rows.every((r) => r.key_cipher && !r.key_cipher.includes('key-secret'))).toBe(true);
    expect(JSON.stringify(st)).not.toContain('key-');
    expect(logs.join('\n')).not.toContain('key-');
  });

  it('chạy lần hai: không tạo trùng, vẫn ghi lại SOUL mới', async () => {
    const g = genbot();
    await ensureBluewindTeam(ctx, deps(g));
    g.bots[0]!.soul = 'cũ';
    const created = g.count(/^POST \/api\/bots$/);
    const patched = g.count(/^PATCH \/api\/bots\/G$/);
    const st = await ensureBluewindTeam(ctx, deps(g));
    expect(g.bots).toHaveLength(8);
    expect(g.count(/^POST \/api\/bots$/)).toBe(created);
    expect(g.count(/^PATCH \/api\/bots\/G$/)).toBe(patched + 8);
    expect(g.bots[0]!.soul).not.toBe('cũ');
    expect(dbBots()).toHaveLength(8);
    expect(g.bots.flatMap((b) => b.skills)).toHaveLength(3);
    expect(st.ready).toBe(true);
  });

  it('dùng lại bot đã có tên giống (không phân biệt hoa thường), kể cả bot đã bật Bot API cho app khác', async () => {
    const g = genbot({ seed: ['Bluewind-CSKH'] });
    g.bots[0]!.enabled = true;
    const st = await ensureBluewindTeam(ctx, deps(g));
    expect(g.bots).toHaveLength(8);
    expect(member(st, 'cskh').genbotBotId).toBe('g1');
    expect(member(st, 'cskh').botId).toBeTruthy();
    expect(g.count(/new-key$/)).toBe(1);
    expect(st.ready).toBe(true);
  });

  it('một bot lỗi không làm hỏng bot khác', async () => {
    const g = genbot({ failCreate: [BW_BOT_NAME.cskh] });
    const st = await ensureBluewindTeam(ctx, deps(g));
    expect(member(st, 'cskh').problem).toMatch(/hết chỗ/);
    expect(member(st, 'cskh').botId).toBeNull();
    for (const r of BW_ROLES.filter((x) => x !== 'cskh')) expect(member(st, r)).toMatchObject({ problem: null, inSection: true });
    expect(g.bots).toHaveLength(7);
    expect(g.sections).toEqual([BW_SECTION]);
    expect(st.ready).toBe(false);
  });

  it('GenBot tắt: setup ném GENBOT_DOWN, status trả genbotUp:false không ném', async () => {
    await expect(ensureBluewindTeam(ctx, { ui: null, cipher })).rejects.toMatchObject({ code: 'GENBOT_DOWN' });
    const down = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;
    const st = await getTeamStatus(ctx, { fetch: down, ui: UI, cipher });
    expect(st).toMatchObject({ genbotUp: false, sectionExists: false, contextSet: false, ready: false, section: BW_SECTION });
    expect(st.error).toBeTruthy();
    expect(st.members).toHaveLength(8);
    expect(st.members.every((m) => m.genbotBotId === null && m.problem)).toBe(true);
    const none = await getTeamStatus(ctx, { ui: null, cipher });
    expect(none.genbotUp).toBe(false);
  });

  it('status trước khi dựng đội: báo chưa có bot, department, bối cảnh', async () => {
    const g = genbot();
    const st = await getTeamStatus(ctx, deps(g));
    expect(st).toMatchObject({ genbotUp: true, sectionExists: false, contextSet: false, ready: false });
    expect(st.members.every((m) => m.genbotBotId === null && m.problem?.includes('Tạo đội bot'))).toBe(true);
  });
});

describe('askRole', () => {
  it('409 khi bot vai đó chưa liên kết', async () => {
    const g = genbot();
    await expect(askRole(ctx, { role: 'kich-ban', note: '' }, deps(g))).rejects.toMatchObject({ status: 409 });
    expect(g.sent).toHaveLength(0);
  });

  it('giao việc: kind bluewind, subjectId theo vai/video, dặn gọi bluewind_guide, hiện ở lastTask', async () => {
    const g = genbot();
    await ensureBluewindTeam(ctx, deps(g));
    const t = await askRole(ctx, { role: 'kich-ban', note: '' }, deps(g));
    expect(t).toMatchObject({ kind: 'bluewind', subjectId: 'bw:kich-ban' });
    expect(g.sent).toHaveLength(1);
    expect(g.sent[0]!.message).toContain('bluewind_guide');
    expect(g.sent[0]!.message).toContain('VIỆC CẦN LÀM: Viết kịch bản 5 cảnh');
    const t2 = await askRole(ctx, { role: 'ads', note: 'Soi quảng cáo tuần này' }, deps(g));
    expect(g.sent[1]!.message).toContain('VIỆC CẦN LÀM: Soi quảng cáo tuần này');
    expect(t2.note).toBe('Soi quảng cáo tuần này');
    const st = await getTeamStatus(ctx, deps(g));
    expect(member(st, 'kich-ban').lastTask).toMatchObject({ id: t.id });
    expect(member(st, 'ads').lastTask?.id).toBe(t2.id);
    expect(member(st, 'cskh').lastTask).toBeNull();
  });

  it('video hay sản phẩm không có thì 404', async () => {
    const g = genbot();
    await ensureBluewindTeam(ctx, deps(g));
    await expect(askRole(ctx, { role: 'video-flow', note: '', videoId: 'bwv_000000000000' }, deps(g))).rejects.toMatchObject({ status: 404 });
    await expect(askRole(ctx, { role: 'shopee', note: '', productId: 'bwp_000000000000' }, deps(g))).rejects.toMatchObject({ status: 404 });
    expect(g.sent).toHaveLength(0);
  });
});

describe('routes', () => {
  it('GET /, POST /setup, POST /ask', async () => {
    const g = genbot();
    const app = bluewindTeamRoutes(ctx, deps(g));
    const post = (p: string, body?: unknown) => app.request(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const s0 = (await (await app.request('/')).json()) as BwTeamStatus;
    expect(s0.ready).toBe(false);
    const ask409 = await post('/ask', { role: 'cskh' });
    expect(ask409.status).toBe(409);
    expect(((await ask409.json()) as { error: string }).error).toContain('bluewind-cskh');
    const setup = await post('/setup');
    expect(setup.status).toBe(200);
    expect(((await setup.json()) as BwTeamStatus).ready).toBe(true);
    const ok = await post('/ask', { role: 'truong-phong', note: 'Lập kế hoạch tuần' });
    expect(ok.status).toBe(201);
    const { task } = (await ok.json()) as { task: { kind: string; subjectId: string } };
    expect(task).toMatchObject({ kind: 'bluewind', subjectId: 'bw:truong-phong' });
    expect((await post('/ask', { role: 'khong-co' })).status).toBe(400);
    expect((await post('/ask', 'sai')).status).toBe(400);
  });

  it('setup khi GenBot tắt trả 503 kèm lỗi, không rò khoá', async () => {
    const app = bluewindTeamRoutes(ctx, { ui: null, cipher });
    const r = await app.request('/setup', { method: 'POST' });
    expect(r.status).toBe(503);
    expect(((await r.json()) as { error: string }).error).toMatch(/GenBot/);
  });
});

describe('nội dung SOUL, bối cảnh, skill', () => {
  const FORBIDDEN = ['giày độn đế', 'độn đế', 'công nghệ độc quyền', 'êm nhất', 'không đau chân', 'fit mọi bàn chân', 'freeship'];
  const CUE = /không|cấm|tránh|đừng|bao giờ|kỵ/i;
  /** Mỗi chuỗi cấm chỉ được xuất hiện khi đứng sau một chữ cấm/phủ định trong vòng 90 ký tự. */
  const offenders = (text: string): string[] => {
    const out: string[] = [];
    const low = text.toLowerCase();
    for (const p of FORBIDDEN) {
      let i = low.indexOf(p);
      while (i !== -1) {
        if (!CUE.test(low.slice(Math.max(0, i - 90), i))) out.push(`${p} @${i}: ${text.slice(Math.max(0, i - 40), i + p.length + 10).replace(/\n/g, ' ')}`);
        i = low.indexOf(p, i + p.length);
      }
    }
    return out;
  };

  it('bộ bắt chuỗi cấm hoạt động', () => {
    expect(offenders('Bluewind là giày độn đế tốt nhất')).not.toEqual([]);
    expect(offenders('Không bao giờ gọi là "giày độn đế"')).toEqual([]);
  });

  it.each(BW_ROLES)('SOUL %s: nhắc bluewind_guide, có khối hệ thống, ngắn gọn, không chuỗi cấm ngoài ngữ cảnh cấm', (role) => {
    const soul = BW_ROSTER[role].soul();
    expect(soul).toContain('bluewind_guide');
    expect(soul).toContain(`# ${BW_BOT_NAME[role]}`);
    expect(soul).toContain('<!-- aios:begin he-thong -->');
    expect(soul).toContain('<!-- aios:end he-thong -->');
    expect(soul.indexOf('aios:begin')).toBeLessThan(soul.indexOf('aios:end'));
    expect(soul.length).toBeLessThan(12_000);
    expect(soul).toContain('anh Hoàng');
    expect(offenders(soul)).toEqual([]);
    const r = BW_ROSTER[role];
    expect(r.description.length).toBeLessThanOrEqual(200);
    expect(r.description.length).toBeGreaterThan(20);
    expect(r.duty.length).toBeGreaterThan(10);
    expect(r.title.length).toBeGreaterThan(2);
  });

  it('SOUL không chứa dữ liệu riêng của Tony/BĐS (khối hệ thống chung đã gọt)', () => {
    for (const role of BW_ROLES) expect(BW_ROSTER[role].soul()).not.toMatch(/Vinhomes|bất động sản|Housing|tony-hoang/i);
  });

  it('video-flow và dung-qc nêu quy trình 8 bước và bảng lỗi', () => {
    const vf = BW_ROSTER['video-flow'].soul();
    for (const k of ['Bước 3', 'Bước 5', 'ảnh thật', 'giây 7 đến 9', 'Clip ra ngang', 'Đứng hình', 'Nhân vật trôi', 'dẫn truyện', 'blurred-background', 'Tối đa 6 clip', 'bluewind_prompt_build', 'flow_generate', 'flow_wait', 'bluewind_clip_report']) expect(vf).toContain(k);
    const qc = BW_ROSTER['dung-qc'].soul();
    for (const k of ['9,5', 'concat', 'bluewind_assemble', 'bluewind_qc', '-17 dB', '0,8', 'bluewind-<mã>-<màu>-<concept>-final.mp4', 'flow_captions', 'ghost-editor']) expect(qc).toContain(k);
    for (const s of [vf, qc]) for (let i = 1; i <= 8; i++) expect(s).toMatch(new RegExp(`${i}\\. `));
  });

  it('vai Shopee nói rõ chưa có API; CSKH không gửi hàng loạt; ads chỉ đề xuất', () => {
    expect(BW_ROSTER.shopee.soul()).toMatch(/CHƯA có kết nối API/);
    expect(BW_ROSTER.cskh.soul()).toMatch(/KHÔNG gửi tin hàng loạt/);
    expect(BW_ROSTER.ads.soul()).toContain('ads_propose');
    expect(BW_ROSTER.facebook.soul()).toContain('content_update');
    expect(BW_ROSTER.facebook.soul()).toContain('externalPostId');
  });

  it('bối cảnh department: dưới 6 000 ký tự và dưới 24 000 byte, có luật cứng và bản đồ vai', () => {
    const c = bluewindSectionContext();
    expect(c.length).toBeLessThan(6000);
    expect(Buffer.byteLength(c, 'utf8')).toBeLessThan(24_000);
    for (const k of ['bluewind_guide', 'Shopee', 'bluewind.vn', 'Khoá kịch bản bằng chữ', 'Ảnh thật là chuẩn duy nhất', 'bản final ghép hoàn chỉnh']) expect(c.toLowerCase()).toContain(k.toLowerCase());
    for (const r of BW_ROLES) expect(c).toContain(BW_BOT_NAME[r]);
    expect(offenders(c)).toEqual([]);
  });

  it('skill bluewind-video: frontmatter, 8 bước, 10 concept, 5 trụ, K1, K11', () => {
    const dir = bluewindSkillDir();
    const text = fs.readFileSync(`${dir}/SKILL.md`, 'utf8');
    expect(text).toMatch(/^---\nname: bluewind-video\ndescription: .+\n---\n/);
    for (let i = 1; i <= 8; i++) expect(text).toMatch(new RegExp(`## Bước ${i}\\.`));
    for (let i = 1; i <= 10; i++) expect(text).toContain(`| K${i} |`);
    for (const p of ['Tôn dáng', 'Phối đồ', 'Êm cả ngày', 'Fit & Size', 'Transformation']) expect(text).toContain(p);
    expect(text).toContain('1m55 mang đôi này đi làm cả ngày');
    expect(text).toContain('sáu trăm chín mươi chín nghìn');
    expect(text).toContain('OLD-SUBS');
    expect(offenders(text)).toEqual([]);
  });
});

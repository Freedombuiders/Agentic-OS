import { beforeEach, describe, expect, it } from 'vitest';
import { SPA_BOT_ROLES, SPA_BOT_SECTION, spaBotName, type SpaBotTeam } from '@aios/shared';
import { openDb } from '../../../db.js';
import { spaStoresFor } from '../stores.js';
import { createCipher } from '../../../crypto.js';
import { resetGate } from '../../../genbot/client.js';
import type { ServerContext } from '../../../context.js';
import { TOOLS } from '../../../mcp/tools.js';
import { ROLE_TOOLS, skillsOf } from './roles.js';
import { spaBotGuide } from './tools.js';
import { askSpaBot, disableRoutine, enableRoutine, getSpaTeam, setupSpaTeam } from './team.js';
import { vnToday } from '../agent-tools-ops.js';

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

interface FakeBot { id: string; name: string; section: string | null; soul: string; enabled: boolean; acts: boolean; skills: { name: string; enabled: boolean }[] }

/** GenBot giả: bot, department, bối cảnh, skill, routine. Không chạm GenBot thật. */
function genbot() {
  const bots: FakeBot[] = [];
  const sections: string[] = [];
  const contexts: Record<string, string> = {};
  const routines: { id: string; botId: string; name: string; prompt: string; schedule: unknown }[] = [];
  const sent: { message: string }[] = [];
  let n = 0;
  const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s });
  const fn = (async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    if (input.startsWith(BOT_BASE)) {
      sent.push({ message: String(body.message ?? '') });
      return j({ thread: 'th1', status: 'working' }, 202);
    }
    const path = input.replace(UI, '');
    let m: RegExpExecArray | null;
    if (path === '/api/bots' && method === 'GET') return j({ bots: bots.map((b) => ({ id: b.id, name: b.name, section: b.section })) });
    if (path === '/api/bots' && method === 'POST') {
      const b: FakeBot = { id: `g${++n}`, name: String(body.name), section: null, soul: '', enabled: false, acts: false, skills: [] };
      bots.push(b);
      return j({ bot: { id: b.id, name: b.name } });
    }
    if ((m = /^\/api\/bots\/([^/]+)$/.exec(path)) && method === 'PATCH') {
      const b = bots.find((x) => x.id === m![1]);
      if (b && typeof body.soul === 'string') b.soul = body.soul;
      return j({ bot: { id: m[1] } });
    }
    if ((m = /^\/api\/bots\/([^/]+)\/bot-api$/.exec(path))) {
      const b = bots.find((x) => x.id === m![1])!;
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
      return j({ sections });
    }
    if ((m = /^\/api\/section-context\?section=(.+)$/.exec(path))) {
      const s = decodeURIComponent(m[1]!);
      if (method === 'PUT') {
        contexts[s] = String(body.text);
        return j({ ok: true });
      }
      return j({ text: contexts[s] ?? '' });
    }
    if (path === '/api/routines' && method === 'POST') {
      const r = { id: `r${routines.length + 1}`, botId: String(body.botId), name: String(body.name), prompt: String(body.prompt), schedule: body.schedule };
      routines.push(r);
      return j({ routine: r }, 201);
    }
    if ((m = /^\/api\/routines\/([^/]+)$/.exec(path)) && method === 'DELETE') {
      const i = routines.findIndex((r) => r.id === m![1]);
      if (i < 0) return j({ error: 'not found' }, 404);
      routines.splice(i, 1);
      return j({ ok: true });
    }
    return j({}, 404);
  }) as unknown as typeof fetch;
  return { fn, bots, sections, contexts, routines, sent };
}

const deps = (g: { fn: typeof fetch }) => ({ fetch: g.fn, cipher, ui: UI });
const member = (s: SpaBotTeam, r: (typeof SPA_BOT_ROLES)[number]) => s.members.find((m) => m.role === r)!;

describe('Đội bot Lenxy Spa bên GenBot', () => {
  it('tạo 14 bot lenxy-spa-*, gom vào department, ghi SOUL, bối cảnh, cài skill; khoá không lọt ra ngoài', async () => {
    const g = genbot();
    const st = await setupSpaTeam(ctx, deps(g));
    expect(g.bots.map((b) => b.name).sort()).toEqual(SPA_BOT_ROLES.map(spaBotName).sort());
    expect(g.sections).toEqual([SPA_BOT_SECTION]);
    expect(g.bots.every((b) => b.section === SPA_BOT_SECTION)).toBe(true);
    expect(g.contexts[SPA_BOT_SECTION]).toContain('Department Lenxy Spa');
    for (const r of SPA_BOT_ROLES) {
      const bot = g.bots.find((b) => b.name === spaBotName(r))!;
      expect(bot.soul).toContain('spa_bot_huong_dan');
      expect(bot.skills.map((s) => s.name)).toEqual(skillsOf(r));
      expect(member(st, r)).toMatchObject({ inSection: true, actsAsOwner: true, problem: null });
      expect(member(st, r).botId).toBeTruthy();
    }
    expect(st.ready).toBe(true);
    expect(JSON.stringify(st)).not.toContain('key-');
    expect(logs.join('\n')).not.toContain('key-');
  });

  it('chạy lại không tạo trùng bot', async () => {
    const g = genbot();
    await setupSpaTeam(ctx, deps(g));
    const st = await setupSpaTeam(ctx, deps(g));
    expect(g.bots).toHaveLength(14);
    expect(g.bots.every((b) => b.skills.length === skillsOf('kho').length)).toBe(true);
    expect(st.ready).toBe(true);
  });

  it('GenBot tắt: tình trạng báo chưa chạy, không ném lỗi', async () => {
    const down = (async () => { throw new Error('ECONNREFUSED'); }) as unknown as typeof fetch;
    const st = await getSpaTeam(ctx, { fetch: down, ui: UI, cipher });
    expect(st).toMatchObject({ genbotUp: false, ready: false, section: SPA_BOT_SECTION });
    expect(st.members).toHaveLength(14);
    expect(st.members.every((m) => m.problem)).toBe(true);
  });

  it('giao việc: chưa dựng đội thì 409; dựng rồi thì gửi lời giao việc có hướng dẫn và tool đúng vai', async () => {
    const g = genbot();
    await expect(askSpaBot(ctx, { role: 'bao-cao-sang', note: '' }, deps(g))).rejects.toMatchObject({ status: 409 });
    await setupSpaTeam(ctx, deps(g));
    const task = await askSpaBot(ctx, { role: 'bao-cao-sang', note: '' }, deps(g));
    expect(task.kind).toBe('spa-bot');
    expect(task.subjectId).toBe('spa:bao-cao-sang');
    const msg = g.sent.at(-1)!.message;
    expect(msg).toContain('spa_bot_huong_dan');
    for (const tool of ROLE_TOOLS['bao-cao-sang']) expect(msg).toContain(tool);
    const st = await getSpaTeam(ctx, deps(g));
    expect(member(st, 'bao-cao-sang').lastTask?.id).toBe(task.id);
  });

  it('bật lịch chạy tạo routine GenBot theo giờ gợi ý, không tạo trùng; tắt thì xoá; vai không có lịch thì từ chối', async () => {
    const g = genbot();
    await setupSpaTeam(ctx, deps(g));
    const id = await enableRoutine(ctx, 'dieu-phoi', deps(g));
    expect(await enableRoutine(ctx, 'dieu-phoi', deps(g))).toBe(id);
    expect(g.routines).toHaveLength(1);
    expect(g.routines[0]!.schedule).toEqual({ type: 'daily', time: '07:00', weekdays: [0, 1, 2, 3, 4, 5, 6] });
    expect(g.routines[0]!.botId).toBe(g.bots.find((b) => b.name === spaBotName('dieu-phoi'))!.id);
    expect((await spaStoresFor(ctx).bots.getBotSettings()).routines['dieu-phoi']).toBe(id);
    await disableRoutine(ctx, 'dieu-phoi', deps(g));
    expect(g.routines).toHaveLength(0);
    expect((await spaStoresFor(ctx).bots.getBotSettings()).routines['dieu-phoi']).toBeUndefined();
    await expect(enableRoutine(ctx, 'tu-van', deps(g))).rejects.toMatchObject({ status: 400 });
  });

  it('cài đặt kênh và người nhận chuyển tiếp đi vào hướng dẫn cho bot', async () => {
    await spaStoresFor(ctx).bots.saveBotSettings({ channel: 'zalo-oa', handoff: 'Lễ tân Lan' });
    const gd = await spaBotGuide(ctx, 'cong-no');
    expect(gd).toMatchObject({ department: SPA_BOT_SECTION, handoff: 'Lễ tân Lan', channel: 'Zalo OA / ZNS' });
    expect(gd.roles).toHaveLength(1);
    expect((await spaBotGuide(ctx)).roles).toHaveLength(14);
  });

  it('mọi tool vai được dùng đều có thật trong MCP aios', () => {
    const names = new Set(TOOLS.map((t) => t.name));
    expect(names.has('spa_bot_huong_dan')).toBe(true);
    for (const r of SPA_BOT_ROLES) for (const tool of ROLE_TOOLS[r]) expect(names.has(tool), `${r} → ${tool}`).toBe(true);
  });
});

describe('tool đọc cho đội bot', () => {
  const day = vnToday();
  const seedStaff = async (id: string, name: string) =>
    await ctx.db.prepare("INSERT INTO spa_staff (id, code, full_name, phone, email, joined_at) VALUES (?, ?, ?, '0900000000', ?, '2026-01-01')").run(id, `NV-${id}`, name, `${id}@x.vn`);
  const seedAppt = async (id: string, code: string, start: string, end: string, status = 'xac_nhan', staff?: string) => {
    await ctx.db.prepare('INSERT INTO spa_appointment (id, code, kind, start_at, end_at, status, walkin_name) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, code, 'lieu_trinh', `${day}T${start}:00+07:00`, `${day}T${end}:00+07:00`, status, 'Khách lẻ');
    if (staff) await ctx.db.prepare('INSERT INTO spa_appointment_staff (appointment_id, staff_id) VALUES (?, ?)').run(id, staff);
  };

  it('chạy trên CSDL trống không ném lỗi', async () => {
    const ops = spaStoresFor(ctx).ops;
    for (const fn of ['spa_appointments_day', 'spa_free_slots', 'spa_aftercare_due', 'spa_low_stock', 'spa_data_quality_issues', 'spa_customer_sources', 'spa_staff_kpi', 'spa_service_catalog'] as const) {
      const r = (await (ops[fn] as (a: object) => Promise<unknown>)({})) as { note: string };
      expect(r.note).toBeTruthy();
    }
  });

  it('lịch trong ngày đếm theo trạng thái và phút bận của KTV; giờ trống trừ đúng khoảng bận', async () => {
    await seedStaff('s1', 'Hà');
    await seedAppt('a1', 'AB12', '10:00', '12:00', 'xac_nhan', 's1');
    await seedAppt('a2', 'CD34', '14:00', '15:00', 'dat_online', 's1');
    const r = (await spaStoresFor(ctx).ops.spa_appointments_day({ date: day }));
    expect(r.count).toBe(2);
    expect(r.by_status).toEqual({ xac_nhan: 1, dat_online: 1 });
    expect(r.by_staff.find((s) => s.staff === 'Hà')).toMatchObject({ appointments: 2, minutes: 180 });

    const tomorrow = new Date(Date.parse(`${day}T00:00:00Z`) + 864e5).toISOString().slice(0, 10);
    await ctx.db.prepare("UPDATE spa_appointment SET start_at = start_at + interval '1 day', end_at = end_at + interval '1 day'").run();
    const f = (await spaStoresFor(ctx).ops.spa_free_slots({ date: tomorrow, open: '09:00', close: '18:00', min_minutes: 60 }));
    const ha = f.items.find((s) => s.staff_id === 's1')!;
    expect(ha.slots).toEqual([
      { from: '09:00', to: '10:00', minutes: 60 },
      { from: '12:00', to: '14:00', minutes: 120 },
      { from: '15:00', to: '18:00', minutes: 180 },
    ]);
  });

  it('soát dữ liệu bắt lịch online chưa ai nhận', async () => {
    await seedAppt('a3', 'EF56', '09:00', '10:00', 'dat_online');
    const r = (await spaStoresFor(ctx).ops.spa_data_quality_issues({ days: 7 }));
    const online = r.items.find((i) => i.kind === 'online-unhandled');
    expect(online).toMatchObject({ count: 1, samples: ['EF56'] });
  });

  it('soát dữ liệu: mặc định 7 ngày, đủ mã, tỉ lệ phiếu thu có phương thức cụ thể', async () => {
    await seedStaff('s9', 'Thu ngân');
    const pay = async (id: string, method: string, daysAgo: number, reverses: string | null = null) => {
      const d = new Date(Date.parse(`${day}T00:00:00Z`) - daysAgo * 864e5).toISOString().slice(0, 10);
      await ctx.db.prepare('INSERT INTO spa_payment (id, code, method, amount, paid_at, created_by, reverses_payment_id) VALUES (?, ?, ?, 100000, ?, ?, ?)').run(id, `#${id}`, method, `${d}T10:00:00+07:00`, 's9', reverses);
    };
    await pay('p1', 'tien_mat', 1);
    await pay('p2', 'chuyen_khoan', 2);
    await pay('p3', 'khac', 3);
    await pay('p4', 'khac', 20); // ngoài 7 ngày
    await pay('p5', 'tien_mat', 1);
    await pay('p6', 'tien_mat', 1, 'p5'); // cặp đối ứng: không tính
    for (let i = 0; i < 15; i++) await seedAppt(`o${i}`, `ON${i}`, '09:00', '10:00', 'dat_online');

    const r = (await spaStoresFor(ctx).ops.spa_data_quality_issues());
    expect(r.days).toBe(7);
    expect(r.items.find((i) => i.kind === 'payment-khac')).toMatchObject({ count: 1, samples: ['#p3'] });
    expect(r.payment_method_rate).toEqual({ total: 3, specific: 2, rate: 66.7, meets_target: false });
    const online = r.items.find((i) => i.kind === 'online-unhandled')!;
    expect(online.samples).toHaveLength(15);
    expect(online.truncated).toBe(false);
    const cut = (await spaStoresFor(ctx).ops.spa_data_quality_issues({ max_refs: 5 })).items.find((i) => i.kind === 'online-unhandled')!;
    expect(cut).toMatchObject({ count: 15, truncated: true });
    expect(cut.samples).toHaveLength(5);
    expect((await spaStoresFor(ctx).ops.spa_data_quality_issues({ days: 30 })).payment_method_rate).toMatchObject({ total: 4, specific: 2 });
  });
});

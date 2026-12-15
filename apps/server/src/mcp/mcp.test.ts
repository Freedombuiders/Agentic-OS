// MCP "aios": giao thức, Kho nội dung (ghi chú bản thảo, ghép bài, chép ý đồ sang ghi chú bai-dang), tự đăng ký vào GenBot.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { BRAIN_PATHS } from '@aios/shared';
import { makeKit, type Kit } from '../brain/testkit.js';
import { writeNote } from '../brain/notes.js';
import { buildNote, parseNote } from '../learn/fm.js';
import { LearnService } from '../learn/service.js';
import { createContent, linkPending, updateContent } from './content.js';
import { ensureRegistered, resetLinkState } from './genbot-link.js';
import { contentLearnings } from './learnings.js';
import { contentRoutes, mcpRoutes } from './routes.js';
import { K_REG_HASH, mcpToken, setSetting } from './settings.js';
import { TOOLS } from './tools.js';

let kit: Kit;
const OWNER = { kind: 'owner' } as const;

beforeEach(() => {
  kit = makeKit();
  setSetting(kit.ctx, 'learn.folder', 'chinh');
  kit.ctx.db.prepare("INSERT INTO mkt_channels (id, platform, name, external_id, inbox_id, can_publish) VALUES ('facebook:1','facebook','Page','1','9',1)").run();
});
afterEach(() => kit.cleanup());

const read = (rel: string) => fs.readFileSync(path.join(kit.dir, ...rel.split('/')), 'utf8');

function rpc(body: unknown, headers: Record<string, string> = {}) {
  const app = mcpRoutes(kit.ctx);
  return app.request('/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${mcpToken(kit.ctx)}`, ...headers },
    body: JSON.stringify(body),
  });
}
async function callTool(name: string, args: unknown) {
  const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const j = (await res.json()) as { result: { isError: boolean; content: Array<{ text: string }>; structuredContent?: Record<string, unknown> } };
  return j.result;
}

function addPost(id: string, ext: string, text: string, at = new Date().toISOString()) {
  kit.ctx.db.prepare(
    "INSERT INTO mkt_posts (id, channel_id, channel_name, platform, source, status, text, permalink, published_at, external_post_id, sort_at) VALUES (?, 'facebook:1','Page','facebook','page','published',?,?,?,?,?)",
  ).run(id, text, `https://fb.com/${ext}`, at, ext, at);
}

const INPUT = {
  title: '3 lỗi khiến chủ shop đốt tiền quảng cáo',
  body: 'Bạn đang đốt tiền quảng cáo mà không biết vì sao? Đây là 3 lỗi phổ biến nhất của chủ shop online hiện nay.',
  intent: { hook: 'Bạn đang đốt tiền quảng cáo mà không biết vì sao?', hookType: 'cau-hoi', formula: 'goi-dung-doi-tuong', scriptType: 'danh-sach', pillar: 2, format4a: 'actionable', format: 'video-ngan' },
  source: { kind: 'dream-idea' as const, ref: '12' },
  channels: ['facebook:1'],
  status: 'ready' as const,
  assets: [],
  tags: [],
};

describe('giao thức MCP', () => {
  it('initialize, tools/list, ping', async () => {
    const init = await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } })).json() as { result: { protocolVersion: string; serverInfo: { name: string }; instructions: string } };
    expect(init.result.protocolVersion).toBe('2025-03-26');
    expect(init.result.serverInfo.name).toBe('aios');
    expect(init.result.instructions).toContain('content_create');
    const list = await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json() as { result: { tools: Array<{ name: string; inputSchema: { type: string } }> } };
    const names = list.result.tools.map((t) => t.name);
    expect(names).toEqual(TOOLS.map((t) => t.name));
    expect(names).toEqual(expect.arrayContaining(['system_map', 'content_create', 'content_update', 'content_learnings', 'marketing_taxonomy']));
    for (const t of list.result.tools) expect(t.inputSchema.type).toBe('object');
    const ping = await (await rpc({ jsonrpc: '2.0', id: 3, method: 'ping' })).json() as { result: object };
    expect(ping.result).toEqual({});
  });

  it('thông báo → 202, method lạ → -32601, lô nhiều thông điệp', async () => {
    expect((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    const bad = await (await rpc({ jsonrpc: '2.0', id: 9, method: 'nope' })).json() as { error: { code: number } };
    expect(bad.error.code).toBe(-32601);
    const batch = await (await rpc([{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/x' }])).json() as unknown[];
    expect(batch).toHaveLength(1);
  });

  it('thiếu/sai khoá → 401; Origin lạ → 403', async () => {
    expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { authorization: 'Bearer sai' })).status).toBe(401);
    expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'http://127.0.0.1:5273' })).status).toBe(200);
  });

  it('tham số sai → isError có chữ dễ hiểu, không phải lỗi JSON-RPC', async () => {
    const r = await callTool('content_create', { body: 'x' });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain('title');
  });

  it('system_map có quy trình và trạng thái thư mục', async () => {
    const r = await callTool('system_map', { area: 'marketing' });
    expect(r.content[0]!.text).toContain('content_create');
    expect(r.content[0]!.text).toContain('**Brain chính**');
    expect(r.content[0]!.text).toContain('folderId `chinh`');
  });
});

describe('Kho nội dung', () => {
  it('content_create lưu dòng + ghi chú bản thảo với frontmatter ý đồ', async () => {
    const r = await callTool('content_create', { ...INPUT, bot: 'linh-kich-ban' });
    expect(r.isError).toBe(false);
    const item = (r.structuredContent as { item: { id: string; notePath: string; createdBy: string; unknownCodes: string[] } }).item;
    expect(item.createdBy).toBe('bot:linh-kich-ban');
    expect(item.unknownCodes).toEqual([]);
    expect(item.notePath.startsWith(`${BRAIN_PATHS.drafts}/`)).toBe(true);
    expect(item.notePath.slice(BRAIN_PATHS.drafts.length + 1)).toMatch(/^\d{4}-\d{2}-\d{2}-3-loi-khien-chu-shop/);
    const note = parseNote(read(item.notePath));
    expect(note.data).toMatchObject({
      loai: 'ban-thao', noi_dung_id: item.id, trang_thai: 'ready', kieu_hook: 'cau-hoi', mo_dau: 'cau-hoi', cong_thuc: 'goi-dung-doi-tuong',
      loai_kich_ban: 'danh-sach', tru_cot: 'Ông chủ vẫn đang làm nhân viên', dinh_dang_4a: 'actionable', dinh_dang: 'video-ngan',
      nguon: { kind: 'dream-idea', ref: '12' }, kenh: ['facebook:1'], tao_boi: 'bot:linh-kich-ban',
    });
    expect(note.body).toContain('<!-- aios:begin noi-dung -->');
    expect(note.body).toContain('3 lỗi phổ biến');
  });

  it('mã lạ vẫn lưu nhưng bị đánh dấu; mo_dau chỉ ghi khi là mã của Học', () => {
    const { item } = createContent(kit.ctx, { ...INPUT, intent: { hookType: 'nguoc-so-dong', scriptType: 'vlog-la' } }, 'bot');
    expect(item.unknownCodes).toEqual(['scriptType:vlog-la']);
    const d = parseNote(read(item.notePath!)).data;
    expect(d.kieu_hook).toBe('nguoc-so-dong');
    expect(d.mo_dau).toBeUndefined();
  });

  it('cập nhật chỉ thay khối máy quản lý, giữ chữ chủ viết', () => {
    const { item } = createContent(kit.ctx, INPUT, 'bot');
    const p = path.join(kit.dir, ...item.notePath!.split('/'));
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('## Ghi chú\n', '## Ghi chú\nChủ: quay lại cảnh mở đầu.\n'));
    updateContent(kit.ctx, item.id, { body: 'Bản mới hoàn toàn.', status: 'scheduled' });
    const text = read(item.notePath!);
    expect(text).toContain('Bản mới hoàn toàn.');
    expect(text).not.toContain('3 lỗi phổ biến');
    expect(text).toContain('Chủ: quay lại cảnh mở đầu.');
    expect(parseNote(text).data.trang_thai).toBe('scheduled');
  });

  it('chưa chọn thư mục: vẫn lưu, báo rõ cho bot', () => {
    setSetting(kit.ctx, 'learn.folder', null);
    const r = createContent(kit.ctx, INPUT, 'bot');
    expect(r.item.notePath).toBeNull();
    expect(r.note).toContain('Chưa chọn thư mục');
  });

  it('ghép bài theo externalPostId (dạng pageid_postid) và điền ý đồ vào ghi chú bai-dang đã có, giữ khoá chủ gõ', () => {
    const { item } = createContent(kit.ctx, INPUT, 'bot');
    addPost('facebook:1#999', '1_999', INPUT.body);
    writeNote(kit.ctx, 'chinh', `${BRAIN_PATHS.posts}/2026-12-01-bai.md`, buildNote({ loai: 'bai-dang', id: 'facebook:1#999', nen_tang: 'facebook', tru_cot: 'Chủ tự gắn' }, '# Bài\n'), {}, OWNER);
    kit.ctx.db.prepare("INSERT INTO learn_post_index (folder_id, post_id, rel_path, created_at) VALUES ('chinh','facebook:1#999',?,0)").run(`${BRAIN_PATHS.posts}/2026-12-01-bai.md`);
    const r = updateContent(kit.ctx, item.id, { status: 'published', externalPostId: '999' });
    expect(r.item.postId).toBe('facebook:1#999');
    expect(r.item.permalink).toBe('https://fb.com/1_999');
    const d = parseNote(read(`${BRAIN_PATHS.posts}/2026-12-01-bai.md`)).data;
    expect(d).toMatchObject({ kieu_hook: 'cau-hoi', loai_kich_ban: 'danh-sach', noi_dung_id: item.id, tru_cot: 'Chủ tự gắn' });
    expect(String(d.ban_thao).startsWith(`[[${BRAIN_PATHS.drafts}/`)).toBe(true);
    expect(parseNote(read(item.notePath!)).data.ma_bai).toBe('999');
  });

  it('ghép theo chữ khi bot quên mã bài; Học tạo ghi chú bai-dang đã có ý đồ', async () => {
    const { item } = createContent(kit.ctx, { ...INPUT, status: 'published' }, 'bot');
    addPost('facebook:1#777', '1_777', `${INPUT.body}\n#hashtag`);
    expect(linkPending(kit.ctx)).toBe(1);
    const svc = new LearnService(kit.ctx, { now: () => Math.floor(Date.now() / 1000), runBot: (async () => ({ ok: false, error: 'x' })) as never, metrics: async () => new Map() });
    const res = await svc.sync();
    expect(res.created).toBe(1);
    const rel = (kit.ctx.db.prepare("SELECT rel_path FROM learn_post_index WHERE post_id = 'facebook:1#777'").get() as { rel_path: string }).rel_path;
    expect(parseNote(read(rel)).data).toMatchObject({ loai: 'bai-dang', loai_kich_ban: 'danh-sach', kieu_hook: 'cau-hoi', noi_dung_id: item.id });
  });

  it('content_learnings nhóm theo loại kịch bản từ ghi chú bai-dang', () => {
    const now = new Date();
    const at = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString().replace('Z', '+00:00');
    const mk = (slug: string, loai: string, er: number) =>
      writeNote(kit.ctx, 'chinh', `${BRAIN_PATHS.posts}/${slug}.md`, buildNote({ loai: 'bai-dang', nen_tang: 'facebook', tieu_de: slug, dang_luc: at(48), loai_kich_ban: loai, kieu_hook: 'con-so', so_do: [{ moc: '24h', er, reach: 1000 }] }, '#\n'), {}, OWNER);
    mk('a', 'danh-sach', 5); mk('b', 'danh-sach', 3); mk('c', 'ke-chuyen', 1);
    const l = contentLearnings(kit.ctx, { moc: '24h' });
    expect(l.byScriptType[0]).toMatchObject({ key: 'danh-sach', label: 'Danh sách / top N', n: 2, medianEr: 4 });
    expect(l.byHookType[0]).toMatchObject({ key: 'con-so', n: 3 });
    expect(l.topContents[0]!.title).toBe('a');
  });

  it('REST /api/content: danh sách, lọc, sửa', async () => {
    const app = contentRoutes(kit.ctx);
    const { item } = createContent(kit.ctx, INPUT, 'bot');
    createContent(kit.ctx, { ...INPUT, title: 'Khác', intent: { scriptType: 'ke-chuyen' } }, 'bot');
    const list = await (await app.request('/?scriptType=danh-sach')).json() as { items: Array<{ id: string }> };
    expect(list.items.map((i) => i.id)).toEqual([item.id]);
    const patched = await (await app.request(`/${item.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ intent: { hookType: 'con-so' } }) })).json() as { item: { intent: { hookType: string; scriptType: string } } };
    expect(patched.item.intent).toEqual({ hookType: 'con-so' }); // chủ gửi đủ ý đồ: thay nguyên
    expect(updateContent(kit.ctx, item.id, { intent: { scriptType: 'ke-chuyen' } }).item.intent).toEqual({ hookType: 'con-so', scriptType: 'ke-chuyen' }); // bot: gộp
    expect((await app.request('/c_khongco')).status).toBe(404);
    const tax = await (await app.request('/taxonomy')).json() as { taxonomy: { scriptTypes: Record<string, string> } };
    expect(tax.taxonomy.scriptTypes['re-short']).toBeTruthy();
  });
});

describe('tự đăng ký vào GenBot', () => {
  beforeEach(() => resetLinkState());
  const UI = 'http://127.0.0.1:8799';
  function fakeGenbot(servers: Array<Record<string, unknown>>) {
    const calls: Array<{ method: string; url: string; body: unknown }> = [];
    const f = (async (url: string | URL, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (method === 'GET') return new Response(JSON.stringify({ servers }), { status: 200 });
      return new Response('{}', { status: 200 });
    }) as typeof fetch;
    return { f, calls };
  }

  it('chưa có → POST rồi bật', async () => {
    const g = fakeGenbot([]);
    const s = await ensureRegistered(kit.ctx, { fetch: g.f, ui: UI, url: 'http://127.0.0.1:4480/api/mcp' });
    expect(s.registered).toBe(true);
    expect(s.enabled).toBe(true);
    expect(g.calls.map((c) => c.method)).toEqual(['GET', 'POST', 'PATCH']);
    expect(g.calls[1]!.body).toEqual({ name: 'aios', type: 'http', url: 'http://127.0.0.1:4480/api/mcp', headers: { Authorization: `Bearer ${mcpToken(kit.ctx)}` } });
    expect(g.calls[2]!.body).toEqual({ enabled: true });
  });

  it('đã có đúng URL và khoá → không làm gì; khác URL → PUT; chủ tắt thì giữ tắt', async () => {
    mcpToken(kit.ctx);
    await ensureRegistered(kit.ctx, { fetch: fakeGenbot([]).f, ui: UI, url: 'http://127.0.0.1:4480/api/mcp' });
    const same = fakeGenbot([{ name: 'aios', url: 'http://127.0.0.1:4480/api/mcp', headerKeys: ['Authorization'], enabled: true }]);
    await ensureRegistered(kit.ctx, { fetch: same.f, ui: UI, url: 'http://127.0.0.1:4480/api/mcp' });
    expect(same.calls.map((c) => c.method)).toEqual(['GET']);
    const moved = fakeGenbot([{ name: 'aios', url: 'http://127.0.0.1:9999/api/mcp', headerKeys: ['Authorization'], enabled: false }]);
    const s = await ensureRegistered(kit.ctx, { fetch: moved.f, ui: UI, url: 'http://127.0.0.1:4480/api/mcp' });
    expect(moved.calls.map((c) => c.method)).toEqual(['GET', 'PUT']);
    expect(s.enabled).toBe(false);
    expect(s.error).toContain('tắt');
  });

  it('khoá đổi → gửi lại; GenBot không chạy → báo rõ', async () => {
    setSetting(kit.ctx, K_REG_HASH, 'cu');
    const g = fakeGenbot([{ name: 'aios', url: 'http://127.0.0.1:4480/api/mcp', headerKeys: ['Authorization'], enabled: true }]);
    await ensureRegistered(kit.ctx, { fetch: g.f, ui: UI, url: 'http://127.0.0.1:4480/api/mcp' });
    expect(g.calls.map((c) => c.method)).toEqual(['GET', 'PUT']);
    const off = await ensureRegistered(kit.ctx, { ui: null });
    expect(off.registered).toBe(false);
    expect(off.error).toContain('GenBot');
  });
});

describe('công cụ đọc toàn hệ thống (SYSTEM_TOOLS)', () => {
  it('tools/list có đủ nhóm công cụ hệ thống và gọi không lỗi', async () => {
    const listRes = (await (await rpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).json()) as { result: { tools: Array<{ name: string }> } };
    const names = new Set(listRes.result.tools.map((t) => t.name));
    const required = [
      'mission_control_overview', 'agent_tasks_list', 'agent_task_get',
      'crm_overview', 'crm_contacts_list', 'crm_contact_get', 'crm_companies_list', 'crm_company_get', 'crm_deals_list', 'crm_contracts_list', 'crm_tasks_list',
      'products_list', 'product_get', 'subscriptions_list',
      'commerce_summary', 'commerce_orders_list', 'commerce_order_get', 'commerce_inventory',
      'care_conversations_list', 'care_agents_list',
      'marketing_posts_list', 'dream_channels_list', 'dream_videos_list', 'dream_scripts_list', 'thumbnail_jobs_list',
      'kien_thuc_muc_luc',
    ];
    for (const n of required) expect(names.has(n), `thiếu tool ${n}`).toBe(true);

    // Gọi thử một loạt tool chỉ đọc trên DB sạch: không được trả isError
    for (const [name, args] of [
      ['mission_control_overview', { days: 7 }],
      ['agent_tasks_list', {}],
      ['crm_overview', {}],
      ['crm_contacts_list', {}],
      ['crm_companies_list', {}],
      ['crm_deals_list', {}],
      ['crm_contracts_list', {}],
      ['crm_tasks_list', {}],
      ['products_list', {}],
      ['subscriptions_list', {}],
      ['commerce_summary', {}],
      ['commerce_orders_list', {}],
      ['commerce_inventory', {}],
      ['care_conversations_list', {}],
      ['care_agents_list', {}],
      ['marketing_posts_list', {}],
      ['dream_channels_list', {}],
      ['dream_videos_list', {}],
      ['dream_scripts_list', {}],
      ['thumbnail_jobs_list', {}],
      ['kien_thuc_muc_luc', {}],
    ] as const) {
      const r = await callTool(name, args);
      expect(r.isError, `tool ${name} trả lỗi: ${r.content[0]?.text ?? ''}`).toBe(false);
    }
  });
});

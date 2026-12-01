// The owner's routes: people, posts, the hand-off to Dream 100, reports, and what agents with experts.read see.
import { Hono } from 'hono';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import experts, { _idle, _setSourcesForTests, scanTick } from './index.js';
import { fakeSource, H, makeExpertsKit, post, type ExpertsKit } from './test-kit.js';

let kit: ExpertsKit;
let app: Hono;

beforeEach(() => {
  kit = makeExpertsKit();
  app = new Hono();
  experts.routes!(app, kit.ctx);
});
afterEach(async () => {
  _setSourcesForTests(null);
  await _idle(kit.ctx);
  kit.cleanup();
});

const json = (method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });

describe('routes', () => {
  it('people: add, list with accounts, refuse a bad handle with a Vietnamese message', async () => {
    const r = await json('POST', '/people', { name: 'Sam', x: 'https://x.com/sama', github: 'sama' });
    expect(r.status).toBe(201);
    const list = (await (await app.request('/people')).json()) as { items: { name: string; accounts: { platform: string; url: string }[] }[] };
    expect(list.items[0]!.accounts.map((a) => a.url)).toEqual(['https://github.com/sama', 'https://x.com/sama']);
    const bad = await json('POST', '/people', { name: 'B', reddit: 'r/LocalLLaMA' });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: { message: string } }).error.message).toContain('Reddit');
  });

  it('a manual scan runs the scan then the report; posts can be sent to Dream 100', async () => {
    await json('POST', '/people', { name: 'Sam', x: 'sama' });
    const hist = [30, 40, 50, 60, 70].map((h, i) => post(`s${i}`, { postedAt: Date.now() - h * H, engagement: 100 }));
    _setSourcesForTests(() => ({ x: fakeSource('x', { sama: [...hist, post('hot', { url: 'https://x.com/sama/status/9', postedAt: Date.now() - 22 * H, engagement: 1000 })] }) }));
    kit.lean.answer = () => JSON.stringify({ tieu_de: 'Sam nói về GPT', tom_tat: '', chu_de: [{ ten: 'GPT', nguon: ['S1'], dinh_dang: 'tin-nong' }] });
    expect((await json('POST', '/scan/run')).status).toBe(202);
    expect((await json('POST', '/scan/run')).status).toBe(409); // one at a time
    await _idle(kit.ctx);

    const reports = (await (await app.request('/reports')).json()) as { items: { day: string; title: string }[] };
    expect(reports.items[0]!.title).toBe('Sam nói về GPT');
    const one = (await (await app.request(`/reports/${reports.items[0]!.day}`)).json()) as { data: { signals: { postId: string }[] } };
    const postId = one.data.signals[0]!.postId;

    // Dream 100 off: a clear refusal
    expect((await json('POST', `/posts/${postId}/dream`)).status).toBe(400);
    const sent: string[][] = [];
    kit.provides.set('dream', { analyzeLinks: (urls: string[]) => { sent.push(urls); return { queued: 1, skipped: [] }; } });
    const r = await json('POST', `/posts/${postId}/dream`);
    expect(await r.json()).toEqual({ queued: 1, reason: null });
    expect(sent).toEqual([['https://x.com/sama/status/9']]);
    const outliers = (await (await app.request('/posts')).json()) as { items: { sent_to_dream: number }[] };
    expect(outliers.items[0]!.sent_to_dream).toBe(1);
  });

  it('the schedule does nothing until the owner turns it on', () => {
    expect(scanTick(kit.ctx)).toBe(false);
  });

  it('agents with experts.read get the latest report in their context, others nothing', async () => {
    kit.ctx.db.prepare("INSERT INTO experts_reports (day, status, title, data_json, created_at) VALUES ('2026-11-29', 'done', 'Tiêu đề', ?, 0)")
      .run(JSON.stringify({ answer: { chu_de: [{ ten: 'Agent', y_tuong_video: 'quay màn hình' }] }, signals: [] }));
    const ctxText = await experts.agentContext!({ agent: {} as never, task: {} as never, scopes: ['experts.read'] }, kit.ctx);
    expect(ctxText).toContain('- Agent: quay màn hình');
    expect(await experts.agentContext!({ agent: {} as never, task: {} as never, scopes: [] }, kit.ctx)).toBeUndefined();
  });
});

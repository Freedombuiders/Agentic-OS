import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BRAIN_PATHS, marketingBrandSchema, marketingPersonaSchema, videoBriefInputSchema } from '@aios/shared';
import { makeKit, type Kit } from '../../brain/testkit.js';
import { readNote, writeNote } from '../../brain/notes.js';
import { buildNote, parseNote } from '../../learn/fm.js';
import { TOOLS } from '../../mcp/tools.js';
import { CATALOG_PATH, saveBrand, saveCatalog, savePersona, workspace, resolveAsset } from './store.js';
import { createVideoBrief, getVideoBrief, videoContext } from './video.js';
import { marketingWorkspaceRoutes } from './routes.js';
import { listWorkspaceVoices } from './voices.js';

let kit: Kit;
beforeEach(async () => {
  kit = makeKit();
  await kit.ctx.db.prepare("INSERT INTO mkt_channels(id,platform,name,external_id) VALUES ('youtube:1','youtube','Kênh Tony','1'),('facebook:2','facebook','Page Rocket','2')").run();
});
afterEach(async () => await kit.cleanup());

async function setup() {
  const tony = marketingBrandSchema.parse({ id: 'tony', name: 'Tony', status: 'active', audience: 'Chủ doanh nghiệp', voice: 'Tony / anh chị', sources: [{ folderId: 'chinh', path: 'nguon/tony.md', label: 'Giọng Tony' }], channelIds: ['youtube:1'], personaIds: ['hoang'], defaultPersonaId: 'hoang' });
  const rocket = marketingBrandSchema.parse({ id: 'rocket', name: 'Rocket', status: 'active', voice: 'Giọng công ty', channelIds: ['facebook:2'] });
  const persona = marketingPersonaSchema.parse({ id: 'hoang', name: 'Hoàng', looks: [{ id: 'comic', name: 'Truyện tranh', kind: 'comic', aspect: '16:9', description: 'Giữ mặt' }], voices: [{ id: 'voice', name: 'Giọng Hoàng', provider: 'elevenlabs', voiceId: 'voice-123' }] });
  await writeNote(kit.ctx, 'chinh', 'nguon/tony.md', '# Nguồn chuẩn Tony\nGiữ câu ngắn.');
  return await saveCatalog(kit.ctx, 'chinh', null, { version: 1, brands: [tony, rocket], personas: [persona] });
}
const selection = { folderId: 'chinh', brandId: 'tony', channelId: 'youtube:1', personaId: 'hoang', lookId: 'comic', voiceId: 'voice', aspect: '16:9' as const };

describe('hồ sơ Marketing trong Brain', () => {
  it('đọc trực tiếp file và giữ ghi chú chủ; stale hash không ghi đè', async () => {
    const w = await setup();
    const file = path.join(kit.dir, CATALOG_PATH);
    fs.appendFileSync(file, '\nGhi chú riêng: chọn cảnh mở đầu ngoài trời.\n');
    const changed = await workspace(kit.ctx);
    expect(changed.hash).not.toBe(w.hash);
    await expect((async () => await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[0]!, name: 'Mất thay đổi' }, false))()).rejects.toThrow('Hồ sơ đã đổi');
    await saveBrand(kit.ctx, 'chinh', changed.hash, { ...changed.catalog.brands[0]!, name: 'Tony mới' }, false);
    expect(fs.readFileSync(file, 'utf8')).toContain('Ghi chú riêng: chọn cảnh mở đầu ngoài trời.');
    expect((await workspace(kit.ctx)).catalog.brands[0]!.name).toBe('Tony mới');
    const f = await readNote(kit.ctx, 'chinh', CATALOG_PATH);
    const d = parseNote(f.content).data;
    const catalog = d.ho_so as typeof w.catalog;
    catalog.brands[0]!.voice = 'Sửa từ Obsidian';
    fs.writeFileSync(file, buildNote({ ...d, ho_so: catalog }, parseNote(f.content).body));
    expect((await workspace(kit.ctx)).catalog.brands[0]!.voice).toBe('Sửa từ Obsidian');
  });

  it('không ghi đè hồ sơ hỏng trong Brain', async () => {
    kit.write(CATALOG_PATH, '---\nho_so: [khong-dung]\n---\nNội dung chủ.');
    await expect((async () => await workspace(kit.ctx))()).rejects.toThrow('không hợp lệ');
    expect(fs.readFileSync(path.join(kit.dir, CATALOG_PATH), 'utf8')).toContain('Nội dung chủ.');
  });

  it('một kênh không bị gán sang hai brand; mã mới phải có trong danh sách kênh thật', async () => {
    const w = await setup();
    await expect((async () => await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[1]!, channelIds: ['youtube:1'] }, false))()).rejects.toThrow('đã thuộc');
    await expect((async () => await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[1]!, channelIds: ['facebook:khongco'] }, false))()).rejects.toThrow('Không tìm thấy kênh');
    expect((await workspace(kit.ctx)).hash).toBe(w.hash);
  });

  it('không trùng mã diện mạo; không lưu brand với nhân vật không tồn tại', async () => {
    const w = await setup();
    const p = w.catalog.personas[0]!;
    await expect((async () => await savePersona(kit.ctx, 'chinh', w.hash, { ...p, looks: [p.looks[0]!, p.looks[0]!] }, false))()).rejects.toThrow('mã trùng');
    await expect((async () => await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[0]!, personaIds: ['khongco'] }, false))()).rejects.toThrow('không còn');
  });

  it('xoá brand khỏi hồ sơ nhưng giữ kênh, nhân vật dùng chung, tài liệu và bản video đã lưu', async () => {
    const w = await setup();
    const brief = await createVideoBrief(kit.ctx, videoBriefInputSchema.parse({ ...selection, title: 'Video trước khi xoá', goal: 'Giữ bản nguồn', script: 'Kịch bản.' }));
    const app = marketingWorkspaceRoutes(kit.ctx);
    const res = await app.request('/brands/tony', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ folderId: 'chinh', expectHash: w.hash }) });
    expect(res.status).toBe(200);
    const saved = await workspace(kit.ctx);
    expect(saved.catalog.brands.map((b) => b.id)).toEqual(['rocket']);
    expect(saved.catalog.personas).toEqual(w.catalog.personas);
    expect(await kit.ctx.db.prepare("SELECT id FROM mkt_channels WHERE id = 'youtube:1'").get()).toBeTruthy();
    expect((await readNote(kit.ctx, 'chinh', 'nguon/tony.md')).content).toContain('Giữ câu ngắn');
    expect((await getVideoBrief(kit.ctx, 'chinh', brief.id)).context.brand.name).toBe('Tony');
    await expect((async () => await videoContext(kit.ctx, selection))()).rejects.toThrow('Không tìm thấy thương hiệu');
  });

  it('xoá brand kiểm tra phiên bản và trả lỗi khi không tồn tại', async () => {
    const w = await setup();
    const changed = await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[0]!, name: 'Tony mới' }, false);
    const app = marketingWorkspaceRoutes(kit.ctx);
    const remove = (id: string, hash: string | null) => app.request(`/brands/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ folderId: 'chinh', expectHash: hash }) });
    expect((await remove('tony', w.hash)).status).toBe(409);
    expect((await workspace(kit.ctx)).hash).toBe(changed.hash);
    expect((await remove('missing', changed.hash)).status).toBe(404);
    expect((await app.request('/brands/tony', { method: 'DELETE', headers: { origin: 'https://example.com' } })).status).toBe(403);
    expect((await workspace(kit.ctx)).catalog.brands).toHaveLength(2);
  });

  it('chặn tài sản thoát Brain và symlink, kể cả đích upload chưa tồn tại', () => {
    fs.mkdirSync(path.join(kit.dataDir, 'outside'), { recursive: true });
    fs.symlinkSync(path.join(kit.dataDir, 'outside'), path.join(kit.dir, 'link'));
    expect(() => resolveAsset(kit.ctx, 'chinh', '../outside/a.png', true)).toThrow('không hợp lệ');
    expect(() => resolveAsset(kit.ctx, 'chinh', 'link/a.png', true)).toThrow('symlink');
    expect(() => resolveAsset(kit.ctx, 'chinh', '/tmp/a.png', true)).toThrow('không hợp lệ');
  });
  it('tải tài sản vào đúng Brain và đọc lại bằng URL nội bộ', async () => {
    const app = marketingWorkspaceRoutes(kit.ctx);
    const form = new FormData();
    form.set('folderId', 'chinh');
    const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4mQAAAAASUVORK5CYII=', 'base64');
    form.set('file', new File([bytes], 'chan-dung.png', { type: 'image/png' }));
    const saved = await app.request('/asset', { method: 'POST', body: form });
    expect(saved.status).toBe(201);
    const { ref } = await saved.json() as { ref: { folderId: string; path: string } };
    expect(ref.path).toMatch(new RegExp(`^${BRAIN_PATHS.brandAssets}/[^/]+\\.png$`));
    expect(fs.readFileSync(path.join(kit.dir, ref.path))).toEqual(bytes);
    const image = await app.request(`/asset?folderId=chinh&path=${encodeURIComponent(ref.path)}`);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await image.arrayBuffer())).toEqual(bytes);
  });
});

describe('nguồn video và bản chụp phiên bản', () => {
  it('tách brand, nhân vật, kênh và giọng; có thể chủ động không dùng người dẫn mặc định', async () => {
    await setup();
    const c = await videoContext(kit.ctx, selection);
    expect(c.markdown).toContain('Giữ câu ngắn.');
    expect(c.voice?.voiceId).toBe('voice-123');
    expect(c.channel?.name).toBe('Kênh Tony');
    await expect((async () => await videoContext(kit.ctx, { ...selection, channelId: 'facebook:2' }))()).rejects.toThrow('không thuộc');
    await expect((async () => await videoContext(kit.ctx, { ...selection, brandId: 'rocket', channelId: undefined }))()).rejects.toThrow('Nhân vật chưa được gán');
    const silent = await videoContext(kit.ctx, { folderId: 'chinh', brandId: 'tony', personaId: null, aspect: '16:9' });
    expect(silent.persona).toBeNull();
    const rocket = await videoContext(kit.ctx, { folderId: 'chinh', brandId: 'rocket', aspect: '9:16' });
    expect(rocket.markdown).not.toContain('Giữ câu ngắn.');
    expect(rocket.persona).toBeNull();
  });
  it('cùng một nhân vật được nhiều brand dùng nhưng giọng văn và nguồn theo brand của video', async () => {
    const w = await setup();
    await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[1]!, personaIds: ['hoang'], defaultPersonaId: 'hoang' }, false);
    const c = await videoContext(kit.ctx, { folderId: 'chinh', brandId: 'rocket', channelId: 'facebook:2', aspect: '16:9' });
    expect(c.persona?.id).toBe('hoang');
    expect(c.brand.voice).toBe('Giọng công ty');
    expect(c.sources).toHaveLength(0);
    expect(c.markdown).not.toContain('Giữ câu ngắn.');
  });

  it('bản đã lưu giữ nguyên nguồn và voice ID khi hồ sơ hoặc nguồn đổi', async () => {
    const w = await setup();
    const b = await createVideoBrief(kit.ctx, videoBriefInputSchema.parse({ ...selection, title: 'Video thử', goal: 'Giải thích hệ thống', script: 'Kịch bản đầu tiên.' }));
    expect(fs.existsSync(path.join(kit.dir, b.path))).toBe(true);
    expect(parseNote(fs.readFileSync(path.join(kit.dir, b.path), 'utf8')).data.review).toBe('pending');
    const old = await readNote(kit.ctx, 'chinh', 'nguon/tony.md');
    await writeNote(kit.ctx, 'chinh', old.path, 'Nguồn đã thay đổi.', { expectHash: old.hash });
    await saveBrand(kit.ctx, 'chinh', w.hash, { ...w.catalog.brands[0]!, voice: 'Giọng mới' }, false);
    const saved = await getVideoBrief(kit.ctx, 'chinh', b.id);
    expect(saved.context.brand.voice).toBe('Tony / anh chị');
    expect(saved.context.voice?.voiceId).toBe('voice-123');
    expect(saved.context.markdown).toContain('Giữ câu ngắn.');
    expect((await videoContext(kit.ctx, selection)).markdown).toContain('Nguồn đã thay đổi.');
    expect(saved.hash).toBe(b.hash);
    const file = path.join(kit.dir, b.path);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('Kịch bản đầu tiên.', 'Kịch bản sửa trực tiếp trong Brain.'));
    expect((await getVideoBrief(kit.ctx, 'chinh', b.id)).script).toBe('Kịch bản sửa trực tiếp trong Brain.');
  });

  it('REST chuyển kịch bản vào Kho nội dung có liên kết Brain và không nhân đôi khi gửi lại', async () => {
    await setup();
    const app = marketingWorkspaceRoutes(kit.ctx);
    const b = await createVideoBrief(kit.ctx, videoBriefInputSchema.parse({ ...selection, title: 'Video đăng', goal: 'Dùng nguồn đúng', script: 'Kịch bản chuyển nội dung.' }));
    const req = () => app.request(`/video/briefs/${b.id}/content`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ folderId: 'chinh', expectHash: b.hash }) });
    const first = await req();
    expect(first.status).toBe(201);
    const item = await first.json() as { item: { id: string; source: { ref: string } } };
    expect(item.item.source.ref).toBe(`brain://chinh/${b.path}`);
    const again = await req();
    expect(again.status).toBe(200);
    expect((await again.json() as typeof item).item.id).toBe(item.item.id);
    expect(((await kit.ctx.db.prepare('SELECT COUNT(*) AS n FROM mkt_content').get()) as { n: number }).n).toBe(1);
    expect((await app.request('/brands', { method: 'POST', headers: { origin: 'https://example.com' } })).status).toBe(403);
  });

  it('GenBot lấy được hồ sơ và nguồn qua công cụ MCP, không cần giao diện đang chọn brand', async () => {
    await setup();
    const tool = TOOLS.find((t) => t.name === 'video_context')!;
    const c = await tool.run(kit.ctx, tool.schema.parse(selection) as never) as Awaited<ReturnType<typeof videoContext>>;
    expect(c.brand.id).toBe('tony');
    expect(c.sources[0]!.path).toBe('nguon/tony.md');
    expect(TOOLS.some((t) => t.name === 'video_brief_create')).toBe(true);
  });

  it('lưu nhiều ảnh gốc nhân vật, nhiều ảnh diện mạo và chọn giọng VieNeu API / VieNeu Local mặc định', async () => {
    const w = await setup();
    const p = w.catalog.personas[0]!;
    await expect((async () => await savePersona(kit.ctx, 'chinh', w.hash, { ...p, defaultVoiceId: 'khong-ton-tai' }, false))()).rejects.toThrow('mặc định');
    const updated = await savePersona(kit.ctx, 'chinh', w.hash, {
          ...p,
          portrait: { folderId: 'chinh', path: 'anh/chuan.jpg', label: 'Ảnh chuẩn' },
          photos: [
            { folderId: 'chinh', path: 'anh/chuan.jpg', label: 'Ảnh chuẩn' },
            { folderId: 'chinh', path: 'anh/doi-thuong.jpg', label: 'Ảnh đời thường' },
          ],
          looks: [{
            ...p.looks[0]!,
            reference: { folderId: 'chinh', path: 'anh/tu-the-1.png', label: 'Giới thiệu' },
            references: [
              { folderId: 'chinh', path: 'anh/tu-the-1.png', label: 'Giới thiệu' },
              { folderId: 'chinh', path: 'anh/tu-the-2.png', label: 'Chỉ lên' },
            ],
          }],
          voices: [
            { id: 'v-api', name: 'Hoàng', provider: 'vieneu', voiceId: 'Hoàng', language: 'vi', pronunciation: '', apiBaseUrl: 'http://127.0.0.1:8000/v1', model: 'vieneu-v3-turbo' },
            { id: 'v-local', name: 'Hoàng', provider: 'vieneu-local', voiceId: 'Hoàng', language: 'vi', pronunciation: '', model: 'vieneu-v3-turbo' },
          ],
          defaultVoiceId: 'v-local',
        }, false);
    expect(updated.catalog.personas[0]!.photos).toHaveLength(2);
    expect(updated.catalog.personas[0]!.looks[0]!.references).toHaveLength(2);
    const c = await videoContext(kit.ctx, { folderId: 'chinh', brandId: 'tony', personaId: 'hoang', lookId: 'comic', aspect: '16:9' });
    expect(c.voice?.provider).toBe('vieneu-local');
    expect(c.markdown).toContain('VieNeu Local');
    expect(c.markdown).toContain('anh/doi-thuong.jpg');
    expect(c.markdown).toContain('anh/tu-the-2.png');

    const mocked = await listWorkspaceVoices('http://127.0.0.1:8000/v1', async () =>
      new Response(JSON.stringify({ data: [{ id: 'Hoàng', name: 'Hoàng', gender: 'male' }, { id: 'Mai Anh', name: 'Mai Anh', gender: 'female' }] }), { status: 200 }),
    );
    expect(mocked.vieneuApi.online).toBe(true);
    expect(mocked.vieneuApi.voices[0]!.id).toBe('Hoàng');
    expect(mocked.vieneuLocal.voices.length).toBeGreaterThan(0);
  });

  it('chọn giọng theo ngôn ngữ video: tiếng Anh dùng ElevenLabs, tiếng Việt dùng VieNeu', async () => {
    const w = await setup();
    const p = w.catalog.personas[0]!;
    const voices = [
      { id: 'v-vi', name: 'Hoàng', provider: 'vieneu-local' as const, voiceId: 'Hoàng', language: 'vi', pronunciation: '' },
      { id: 'v-en', name: 'Tony EN', provider: 'elevenlabs' as const, voiceId: 'PzuBz8h2SxBvQ7lnUC44', language: 'en', pronunciation: '' },
    ];
    await expect((async () => await savePersona(kit.ctx, 'chinh', w.hash, { ...p, voices, defaultVoiceId: 'v-vi', voiceByLang: { vi: null, en: 'khong-co' } }, false))()).rejects.toThrow('tiếng Anh');
    await savePersona(kit.ctx, 'chinh', w.hash, { ...p, voices, defaultVoiceId: 'v-vi', voiceByLang: { vi: 'v-vi', en: 'v-en' } }, false);
    const sel = { folderId: 'chinh', brandId: 'tony', personaId: 'hoang', aspect: '9:16' as const };
    const en = await videoContext(kit.ctx, { ...sel, language: 'en' });
    expect(en.voice?.voiceId).toBe('PzuBz8h2SxBvQ7lnUC44');
    expect(en.markdown).toContain('elevenlabs__text_to_speech');
    expect(en.markdown).toContain('language="en"');
    expect((await videoContext(kit.ctx, { ...sel, language: 'vi' })).voice?.id).toBe('v-vi');
    expect((await videoContext(kit.ctx, sel)).voice?.id).toBe('v-vi');
    // Chọn tay vẫn thắng ngôn ngữ, nhưng cảnh báo lệch ngôn ngữ.
    const manual = await videoContext(kit.ctx, { ...sel, language: 'en', voiceId: 'v-vi' });
    expect(manual.voice?.id).toBe('v-vi');
    expect(manual.warnings.join(' ')).toContain('tiếng anh');
  });
});

describe('Thử giọng và AI điền giúp', () => {
  const post = (app: Awaited<ReturnType<typeof marketingWorkspaceRoutes>>, p: string, body: unknown) => app.request(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  it('voice-sample trả đoạn mẫu và tỉ lệ; lỗi bot hiện tiếng Việt', async () => {
    const seen: string[] = [];
    const ok = marketingWorkspaceRoutes(kit.ctx, { runBot: async (i) => { seen.push(i.prompt); return { ok: true, text: '```json\n{"text":"Đoạn mẫu","mix":{"feelings":31,"facts":27,"fun":18}}\n```' }; } });
    const brand = marketingBrandSchema.parse({ id: 'tony', name: 'Tony', style: { energy: 9, keepEnglish: ['Workflow'] } });
    const r = await post(ok, '/brands/tony/voice-sample', { brand });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: 'Đoạn mẫu', mix: { feelings: 31, facts: 27, fun: 18 } });
    expect(seen[0]).toContain('Workflow');
    const bad = marketingWorkspaceRoutes(kit.ctx, { runBot: async () => ({ ok: false, error: 'Chưa có bot GenBot nào cho vai trò này' }) });
    const e = await post(bad, '/brands/tony/voice-sample', { brand });
    expect(e.status).toBe(503);
    expect((await e.json() as { error: string }).error).toContain('Chưa có bot');
  });
  it('suggest chỉ đề xuất trường còn trống, đọc nguồn Brain, không ghi file', async () => {
    const w = await setup();
    const before = (await workspace(kit.ctx)).hash;
    const seen: string[] = [];
    const app = marketingWorkspaceRoutes(kit.ctx, { runBot: async (i) => { seen.push(i.prompt); return { ok: true, text: '{"positioning":"Kiến trúc sư hệ thống","audience":"đã có","pillars":["Hệ thống","AI"],"lastDabs":["Tái cấu trúc trước."],"bogus":1}' }; } });
    const brand = { ...w.catalog.brands[0]!, audience: 'Chủ doanh nghiệp' };
    const r = await post(app, '/brands/tony/suggest', { folderId: 'chinh', brand });
    expect(r.status).toBe(200);
    const body = await r.json() as { suggestion: Record<string, unknown>; fields: string[] };
    expect(body.suggestion).toEqual({ positioning: 'Kiến trúc sư hệ thống', pillars: ['Hệ thống', 'AI'], lastDabs: ['Tái cấu trúc trước.'] });
    expect(seen[0]).toContain('Giữ câu ngắn');
    expect(seen[0]).not.toContain('audience (');
    expect((await workspace(kit.ctx)).hash).toBe(before);
    const none = await post(marketingWorkspaceRoutes(kit.ctx, { runBot: async () => ({ ok: true, text: 'xin chào' }) }), '/brands/tony/suggest', { brand });
    expect(none.status).toBe(422);
  });
});

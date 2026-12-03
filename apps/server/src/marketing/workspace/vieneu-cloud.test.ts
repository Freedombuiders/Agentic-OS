import { describe, expect, it } from 'vitest';
import { isVieneuCloud, listWorkspaceVoices, previewVoice, VoiceError } from './voices.js';

const CLOUD = 'https://api.vieneu.io/api/v1';

describe('VieNeu Cloud', () => {
  it('nhận ra địa chỉ cloud', () => {
    expect(isVieneuCloud(CLOUD)).toBe(true);
    expect(isVieneuCloud('http://127.0.0.1:8000/v1')).toBe(false);
  });

  it('đọc danh sách giọng dạng {voices} của cloud, gửi khoá và lấy engine v4', async () => {
    let called = '';
    let auth = '';
    const cat = await listWorkspaceVoices(CLOUD, async (url, init) => {
      called = String(url);
      auth = String((init?.headers as Record<string, string>)?.authorization ?? '');
      return new Response(JSON.stringify({ voices: [
        { id: 'Đăng Quân', name: 'Đăng Quân', gender: 'male', engine: 'v4', kind: 'catalog', description: 'Nam · Nam' },
        { id: 'clone_abc', name: 'Hoàng', engine: 'v4', kind: 'cloned' },
      ], count: 2 }), { status: 200 });
    }, 'vn_sk_testkey123');
    expect(called).toBe('https://api.vieneu.io/api/v1/voices?engine=v4');
    expect(auth).toBe('Bearer vn_sk_testkey123');
    expect(cat.vieneuApi).toMatchObject({ online: true, cloud: true, hasKey: true, model: 'vieneu-v4' });
    expect(cat.vieneuApi.voices[0]).toMatchObject({ id: 'clone_abc', name: 'Hoàng', custom: true });
    expect(cat.vieneuApi.voices.map((v) => v.id)).toContain('Đăng Quân');
  });

  it('cloud lỗi thì không đưa danh sách giọng v3 trên máy vào', async () => {
    const cat = await listWorkspaceVoices(CLOUD, async () => new Response('{}', { status: 401 }), 'vn_sk_testkey123');
    expect(cat.vieneuApi.online).toBe(false);
    expect(cat.vieneuApi.voices).toEqual([]);
    expect(cat.vieneuApi.error).toMatch(/Khoá VieNeu/);
  });

  it('nghe thử cloud: chưa có khoá thì báo rõ, có khoá thì gọi /audio/speech với model v4', async () => {
    await expect(previewVoice({ provider: 'vieneu', voiceId: 'Đăng Quân', apiBaseUrl: CLOUD }, null)).rejects.toBeInstanceOf(VoiceError);
    let body: Record<string, unknown> = {};
    let url = '';
    const out = await previewVoice({ provider: 'vieneu', voiceId: 'clone_abc', apiBaseUrl: CLOUD, model: 'vieneu-v3-turbo' }, 'vn_sk_testkey123', async (u, init) => {
      url = String(u);
      body = JSON.parse(String(init?.body));
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
    });
    expect(url).toBe('https://api.vieneu.io/api/v1/audio/speech');
    expect(body).toMatchObject({ model: 'vieneu-v4', voice: 'clone_abc', response_format: 'mp3' });
    expect(out.contentType).toBe('audio/mpeg');
    expect(out.audio.byteLength).toBe(3);
  });

  it('nghe thử: khoá sai trả lỗi 401 dễ hiểu', async () => {
    await expect(previewVoice({ provider: 'vieneu', voiceId: 'x', apiBaseUrl: CLOUD }, 'vn_sk_bad12345678', async () => new Response('{}', { status: 401 })))
      .rejects.toMatchObject({ status: 401 });
  });
});

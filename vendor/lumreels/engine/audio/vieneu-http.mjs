// [AIOS] VieNeu-TTS chạy sẵn trên máy dạng server HTTP kiểu OpenAI (vd http://127.0.0.1:8000, giọng "Hoàng").
// Bật bằng LUMREELS_VIENEU_URL. Khi bật: coi như máy có VieNeu (không cần `pip install vieneu`), đọc từng câu qua
// POST {url}/v1/audio/speech, danh sách giọng lấy từ GET {url}/v1/voices (đọc nền, có sẵn bản cố định khi chưa đọc xong).
// Giọng nhân bản của LumReels (vc-…) vẫn đi đường Python như cũ.
import fs from 'node:fs';

export const VIENEU_URL = String(process.env.LUMREELS_VIENEU_URL || '').trim().replace(/\/+$/, '');
const MODEL = process.env.LUMREELS_VIENEU_MODEL || 'vieneu-v3-turbo';

export const vieneuHttpOn = () => !!VIENEU_URL;

let remote = null;
/** Giọng của server (đã đọc xong) hoặc null. */
export const remoteVoices = () => remote;

export async function refreshRemoteVoices() {
  if (!VIENEU_URL) return null;
  try {
    const res = await fetch(`${VIENEU_URL}/v1/voices`, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return remote;
    const body = await res.json();
    const list = Array.isArray(body?.data) ? body.data : [];
    remote = list
      .filter((v) => v && typeof v.id === 'string')
      .map((v) => ({
        id: v.id, name: v.name || v.id, gender: v.gender === 'female' ? 'nữ' : v.gender === 'male' ? 'nam' : '',
        region: '', style: v.description || 'VieNeu trên máy', engine: 'vieneu', lang: 'vi',
      }));
  } catch {
    /* server chưa bật: giữ danh sách cũ */
  }
  return remote;
}
if (VIENEU_URL) void refreshRemoteVoices();

/** Tên giọng hợp lệ để gửi server (chữ, khoảng trắng; server tự báo lỗi nếu không có). */
export const looksLikeVoiceName = (v) => /^[\p{L}\p{M} .'-]{1,40}$/u.test(String(v));

/** Đọc 1 câu → file WAV. Ném lỗi kèm mã HTTP khi server từ chối. */
export async function speakHttp(text, voice, outFile) {
  const res = await fetch(`${VIENEU_URL}/v1/audio/speech`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, voice, input: text, response_format: 'wav' }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!res.ok) throw new Error(`VieNeu HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  fs.writeFileSync(outFile, Buffer.from(await res.arrayBuffer()));
}

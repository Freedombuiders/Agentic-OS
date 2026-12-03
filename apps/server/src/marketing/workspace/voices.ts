import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VIENEU_CLOUD_MODEL, type VoiceCatalogItem, type WorkspaceVoiceCatalog } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { createCipher, type Cipher } from '../../crypto.js';
import { BrainError } from '../../brain/errors.js';
import { lumreelsHome, vieneuUrl } from '../../studio/engine.js';
import { tonyVault } from './import-tony.js';

const BUILTIN_PRESETS: Array<[string, string, string]> = [
  ['Hải Đăng', 'nam', 'Nam · Bắc · Phong cách tự nhiên (mặc định)'],
  ['Thiện Minh', 'nam', 'Nam · Bắc · Phong cách kể chuyện, trầm'],
  ['Xuân Vĩnh', 'nam', 'Nam · Bắc · Phong cách tự nhiên'],
  ['Quốc Tuấn', 'nam', 'Nam · Bắc · Phong cách tự nhiên'],
  ['Phạm Tuyên', 'nam', 'Nam · Bắc · Phong cách tự nhiên'],
  ['Adam bựa', 'nam', 'Nam · Bắc · Phong cách tự nhiên'],
  ['Minh Đức', 'nam', 'Nam · Bắc · Phong cách tin tức'],
  ['Thanh Bình', 'nam', 'Nam · Bắc · Phong cách kể chuyện'],
  ['Thiền Tâm Đức', 'nam', 'Nam · Bắc · Phong cách kể chuyện'],
  ['Quang Sơn', 'nam', 'Nam · Trung · Phong cách tự nhiên'],
  ['Thái Sơn', 'nam', 'Nam · Nam · Phong cách kể chuyện'],
  ['Đức Trí', 'nam', 'Nam · Nam · Phong cách đọc truyện'],
  ['Minh Triết', 'nam', 'Nam · Nam · Phong cách tin tức'],
  ['Adam', 'nam', 'Nam · Nam · Giọng đọc tự nhiên'],
  ['Trúc Ly', 'nữ', 'Nữ · Bắc · Phong cách tự nhiên'],
  ['Ngọc Huyền', 'nữ', 'Nữ · Bắc · Giọng đọc tự nhiên'],
  ['Đoan Trang', 'nữ', 'Nữ · Bắc · Phong cách tự nhiên'],
  ['Mai Anh', 'nữ', 'Nữ · Bắc · Phong cách tin tức'],
  ['Ngọc Linh', 'nữ', 'Nữ · Bắc · Phong cách kể chuyện'],
  ['Quỳnh Anh', 'nữ', 'Nữ · Bắc · Phong cách đọc truyện'],
  ['Ngọc Trân', 'nữ', 'Nữ · Trung · Phong cách tự nhiên'],
  ['Thùy Dung', 'nữ', 'Nữ · Nam · Phong cách tin tức'],
  ['Mỹ Duyên', 'nữ', 'Nữ · Nam · Phong cách đọc truyện'],
  ['Thục Đoan', 'nữ', 'Nữ · Nam · Phong cách kể chuyện'],
  ['Kim Thanh', 'nữ', 'Nữ · Nam · Phong cách đọc truyện'],
];
const BUILTIN_NAMES = new Set(BUILTIN_PRESETS.map(([name]) => name));

function mapGender(g: unknown): string {
  const s = String(g ?? '').trim().toLowerCase();
  if (s === 'male' || s === 'nam') return 'nam';
  if (s === 'female' || s === 'nữ' || s === 'nu') return 'nữ';
  return '';
}

function readJsonFile(file: string): Record<string, unknown> | null {
  try {
    if (!fs.statSync(file).isFile()) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function sortVoices(items: VoiceCatalogItem[]): VoiceCatalogItem[] {
  return [...items].sort((a, b) => {
    if (!!a.custom !== !!b.custom) return a.custom ? -1 : 1;
    if (a.id === 'Hoàng') return -1;
    if (b.id === 'Hoàng') return 1;
    return a.name.localeCompare(b.name, 'vi');
  });
}

function readLocalVieneuPresets(): { available: boolean; source: string | null; voices: VoiceCatalogItem[] } {
  const home = os.homedir();
  const repo = process.env.VIENEU_REPO ? path.resolve(process.env.VIENEU_REPO) : path.join(home, 'Developer/GitHub/VieNeu-TTS');
  const turboJson = path.join(repo, 'src/vieneu/assets/voices_v3_turbo.json');
  const venvPy = path.join(repo, '.venv/bin/python');
  const byId = new Map<string, VoiceCatalogItem>();

  const repoData = readJsonFile(turboJson);
  const presets = repoData?.presets && typeof repoData.presets === 'object' ? (repoData.presets as Record<string, Record<string, unknown>>) : null;
  if (presets) {
    for (const [id, v] of Object.entries(presets)) {
      if (!id || !v || typeof v !== 'object') continue;
      const custom = !BUILTIN_NAMES.has(id);
      const gender = mapGender(v.gender) || (id === 'Hoàng' ? 'nam' : '');
      const desc = typeof v.description === 'string' && v.description.trim()
        ? v.description.trim()
        : custom ? 'Giọng nhân bản đã lưu trong VieNeu' : '';
      byId.set(id, { id, name: id, ...(gender ? { gender } : {}), ...(desc ? { description: desc } : {}), ...(custom ? { custom: true } : {}) });
    }
  } else {
    for (const [name, gender, description] of BUILTIN_PRESETS) {
      byId.set(name, { id: name, name, gender, description });
    }
  }

  const userHome = process.env.VIENEU_HOME ? path.resolve(process.env.VIENEU_HOME) : path.join(home, '.vieneu');
  for (const file of ['user_voices_v3_turbo.json', 'user_voices_v3_nano.json']) {
    const data = readJsonFile(path.join(userHome, file));
    const userPresets = data?.presets && typeof data.presets === 'object' ? (data.presets as Record<string, Record<string, unknown>>) : null;
    if (!userPresets) continue;
    for (const [id, v] of Object.entries(userPresets)) {
      if (!id || !v || typeof v !== 'object') continue;
      const gender = mapGender(v.gender);
      const desc = typeof v.description === 'string' && v.description.trim() ? v.description.trim() : 'Giọng nhân bản người dùng (~/.vieneu)';
      byId.set(id, { id, name: id, ...(gender ? { gender } : {}), description: desc, custom: true });
    }
  }

  const hoangRef = path.join(tonyVault(), '.claude/skills/reel-motion-video/assets/giong/hoang-ref.wav');
  if (!byId.has('Hoàng') && fs.existsSync(hoangRef)) {
    byId.set('Hoàng', { id: 'Hoàng', name: 'Hoàng', gender: 'nam', description: 'Giọng nhân bản Tony Hoang', custom: true });
  }

  const hasRepo = fs.existsSync(venvPy) || !!presets;
  const source = hasRepo ? (repo.startsWith(home) ? `~${repo.slice(home.length)}` : repo) : null;
  return { available: hasRepo, source, voices: sortVoices([...byId.values()]) };
}

function readLumreelsClones(): VoiceCatalogItem[] {
  const dir = path.join(lumreelsHome(), 'voices');
  let entries: string[];
  try { entries = fs.readdirSync(dir); } catch { return []; }
  const out: VoiceCatalogItem[] = [];
  for (const id of entries) {
    if (!/^vc-[a-z0-9]+$/i.test(id)) continue;
    const meta = readJsonFile(path.join(dir, id, 'meta.json'));
    if (meta?.status !== 'ready') continue;
    const name = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : id;
    out.push({ id, name, description: 'Giọng nhân bản LumReels', custom: true });
  }
  return out;
}

export function normalizeVieneuUrls(raw?: string | null): { root: string; apiBaseUrl: string } {
  const candidate = (raw?.trim() || vieneuUrl() || 'http://127.0.0.1:8000').replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new BrainError('Địa chỉ VieNeu API không hợp lệ (ví dụ http://127.0.0.1:8000/v1).');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BrainError('Địa chỉ VieNeu API chỉ hỗ trợ http hoặc https.');
  }
  if (parsed.hostname.startsWith('169.254.')) {
    throw new BrainError('Địa chỉ VieNeu API không hợp lệ.');
  }
  const cleanPath = parsed.pathname.replace(/\/+$/, '').replace(/\/v1$/i, '');
  const root = `${parsed.origin}${cleanPath}`;
  return { root, apiBaseUrl: `${root}/v1` };
}

/** Lỗi khi đọc thử/lưu khoá VieNeu, mang mã HTTP để trả về giao diện. */
export class VoiceError extends Error {
  constructor(message: string, readonly status: 400 | 401 | 402 | 429 | 502 | 503 = 400) {
    super(message);
  }
}

const KEY_SETTING = 'vieneu.apiKey';

/** VieNeu Cloud (api.vieneu.io): engine v4, cần khoá vn_sk_… ; còn lại là server VieNeu tự chạy (127.0.0.1:8000). */
export function isVieneuCloud(apiBaseUrl: string): boolean {
  try { return new URL(apiBaseUrl).hostname.endsWith('vieneu.io'); } catch { return false; }
}

/** Khoá VieNeu Cloud: lưu mã hoá trong bảng settings (không ghi vào Brain), dự phòng VIENEU_API_KEY trong .env. */
export function getVieneuKey(ctx: ServerContext, cipher?: Cipher): string | null {
  const row = ctx.db.prepare('SELECT value FROM settings WHERE key = ?').get(KEY_SETTING) as { value: string } | undefined;
  if (row?.value) {
    try { return (cipher ?? createCipher()).decrypt(row.value); } catch { /* khoá hỏng → thử env */ }
  }
  return process.env.VIENEU_API_KEY?.trim() || null;
}

export function setVieneuKey(ctx: ServerContext, key: string | null, cipher?: Cipher): void {
  if (!key) { ctx.db.prepare('DELETE FROM settings WHERE key = ?').run(KEY_SETTING); return; }
  if (!/^vn_(sk|test)_[A-Za-z0-9_-]{8,}$/.test(key)) throw new VoiceError('Khoá VieNeu phải có dạng vn_sk_… hoặc vn_test_… (tạo ở vieneu.io › Developer).');
  let enc: string;
  try { enc = (cipher ?? createCipher()).encrypt(key); } catch (e) { throw new VoiceError((e as Error).message); }
  ctx.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KEY_SETTING, enc);
}

function toCatalogItem(v: Record<string, unknown>, cloud: boolean): VoiceCatalogItem {
  const id = String(v.id).trim();
  const name = typeof v.name === 'string' && v.name.trim() ? v.name.trim() : id;
  const gender = mapGender(v.gender);
  const cloned = v.kind === 'cloned' || id.startsWith('clone_');
  const custom = cloud ? cloned : !BUILTIN_NAMES.has(id);
  const desc = typeof v.description === 'string' && v.description.trim()
    ? v.description.trim()
    : custom ? (cloud ? 'Giọng nhân bản của anh trên VieNeu Cloud' : 'Giọng nhân bản trên VieNeu API') : '';
  return { id, name, ...(gender ? { gender } : {}), ...(desc ? { description: desc } : {}), ...(custom ? { custom: true } : {}) };
}

export async function listWorkspaceVoices(rawApiBaseUrl?: string, fetchImpl: typeof fetch = fetch, apiKey: string | null = process.env.VIENEU_API_KEY?.trim() || null): Promise<WorkspaceVoiceCatalog> {
  const model = process.env.LUMREELS_VIENEU_MODEL?.trim() || 'vieneu-v3-turbo';
  const localBase = readLocalVieneuPresets();
  const clones = readLumreelsClones();
  const localVoices = sortVoices([
    ...clones,
    ...localBase.voices.filter((v) => !clones.some((c) => c.id === v.id)),
  ]);
  const vieneuLocal = { available: localBase.available || clones.length > 0, source: localBase.source, model, voices: localVoices };

  const { root, apiBaseUrl } = normalizeVieneuUrls(rawApiBaseUrl);
  const cloud = isVieneuCloud(apiBaseUrl);
  const apiModel = cloud ? VIENEU_CLOUD_MODEL : model;
  const hasKey = !!apiKey;
  const headers: Record<string, string> = {};
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  // Cloud không có giọng local; khi lỗi thì để trống thay vì đưa danh sách v3 không dùng được trên v4.
  const fallback = cloud ? [] : localBase.voices;

  try {
    const res = await fetchImpl(`${root}/v1/voices${cloud ? '?engine=v4' : ''}`, { headers, redirect: 'manual', signal: AbortSignal.timeout(cloud ? 8000 : 2000) });
    if (res.ok) {
      const body = (await res.json()) as { data?: Array<Record<string, unknown>>; voices?: Array<Record<string, unknown>>; error?: string };
      const list = Array.isArray(body?.voices) ? body.voices : Array.isArray(body?.data) ? body.data : [];
      const apiVoices = list.filter((v) => v && typeof v.id === 'string' && v.id.trim()).map((v) => toCatalogItem(v, cloud));
      return {
        vieneuApi: { online: true, apiBaseUrl, model: apiModel, voices: apiVoices.length ? sortVoices(apiVoices) : fallback, cloud, hasKey, ...(body?.error ? { error: body.error } : {}) },
        vieneuLocal,
      };
    }
    const error = res.status === 401 || res.status === 403 ? 'Khoá VieNeu không hợp lệ hoặc hết gói.' : `HTTP ${res.status}`;
    return { vieneuApi: { online: false, apiBaseUrl, model: apiModel, voices: fallback, error, cloud, hasKey }, vieneuLocal };
  } catch {
    return { vieneuApi: { online: false, apiBaseUrl, model: apiModel, voices: fallback, cloud, hasKey }, vieneuLocal };
  }
}

const SAMPLE_TEXT = 'Xin chào anh chị, đây là giọng đọc mẫu để nghe thử trước khi dùng cho video.';

/** Đọc thử một câu ngắn. VieNeu API/Cloud gọi POST /v1/audio/speech; VieNeu Local cần server trên máy đang chạy. Cloud tính phí theo ký tự (tối thiểu 50). */
export async function previewVoice(
  input: { provider: 'vieneu' | 'vieneu-local'; voiceId: string; apiBaseUrl?: string; model?: string; text?: string },
  apiKey: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<{ audio: ArrayBuffer; contentType: string }> {
  const local = input.provider === 'vieneu-local';
  const { root, apiBaseUrl } = normalizeVieneuUrls(local ? vieneuUrl() : input.apiBaseUrl);
  const cloud = !local && isVieneuCloud(apiBaseUrl);
  if (cloud && !apiKey) throw new VoiceError('Chưa có khoá VieNeu Cloud. Dán khoá vn_sk_… ở ô "Khoá API" rồi lưu.');
  let model = input.model?.trim() || (cloud ? VIENEU_CLOUD_MODEL : 'vieneu-v3-turbo');
  if (cloud && !model.startsWith('vieneu-v4')) model = VIENEU_CLOUD_MODEL;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (apiKey && !local) headers.authorization = `Bearer ${apiKey}`;
  let res: Response;
  try {
    res = await fetchImpl(`${root}/v1/audio/speech`, {
      method: 'POST', headers, redirect: 'manual', signal: AbortSignal.timeout(60_000),
      body: JSON.stringify({ model, input: input.text?.trim() || SAMPLE_TEXT, voice: input.voiceId, response_format: cloud ? 'mp3' : 'wav' }),
    });
  } catch {
    throw new VoiceError(cloud
      ? 'Không kết nối được VieNeu Cloud. Kiểm tra mạng rồi thử lại.'
      : 'Server VieNeu trên máy đang tắt. Bật bằng: cd ~/Developer/GitHub/VieNeu-TTS && uv run python -m apps.openai_speech', 503);
  }
  if (!res.ok) {
    let detail = '';
    try { const b = (await res.json()) as { error?: unknown; message?: unknown }; detail = String(b.message ?? b.error ?? ''); } catch { /* bỏ qua */ }
    if (res.status === 401 || res.status === 403) throw new VoiceError('Khoá VieNeu không hợp lệ hoặc gói đã hết. Kiểm tra ở vieneu.io › Developer.', 401);
    if (res.status === 402) throw new VoiceError('Tài khoản VieNeu đã hết token. Nạp thêm ở vieneu.io.', 402);
    if (res.status === 429) throw new VoiceError('VieNeu đang giới hạn lượt gọi. Đợi vài giây rồi nghe lại.', 429);
    throw new VoiceError(`VieNeu báo lỗi ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}.`, 502);
  }
  return { audio: await res.arrayBuffer(), contentType: res.headers.get('content-type') || (cloud ? 'audio/mpeg' : 'audio/wav') };
}

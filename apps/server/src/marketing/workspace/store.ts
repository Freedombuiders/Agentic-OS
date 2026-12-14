import fs from 'node:fs';
import path from 'node:path';
import { marketingCatalogSchema, type MarketingBrand, type MarketingCatalog, type MarketingPersona, type MarketingWorkspace } from '@aios/shared';
import type { ServerContext } from '../../context.js';
import { BrainError } from '../../brain/errors.js';
import { getFolder, loadFolders, folderExists } from '../../brain/folders.js';
import { readNote, writeNote } from '../../brain/notes.js';
import { buildNote, parseNote, setBlock, setKeys } from '../../learn/fm.js';
import { BRAIN_PATHS } from '@aios/shared';
import { settingsOf } from '../../pg/settings.js';

export const CATALOG_PATH: string = BRAIN_PATHS.brandProfile;
const KEY = 'marketing.brain_folder';
export const storageFolder = (ctx: ServerContext): string =>
  settingsOf(ctx.db).get(KEY) || 'chinh';

export async function workspace(ctx: ServerContext, folderId = storageFolder(ctx)): Promise<MarketingWorkspace> {
  const folder = getFolder(ctx, folderId);
  let hash: string | null = null;
  let catalog = marketingCatalogSchema.parse({});
  try {
    const f = await readNote(ctx, folderId, CATALOG_PATH);
    const parsed = marketingCatalogSchema.safeParse(parseNote(f.content).data.ho_so);
    if (!parsed.success) throw new BrainError(`Hồ sơ Marketing trong Brain không hợp lệ: ${parsed.error.issues[0]?.message}. Mở ghi chú để sửa trước khi lưu tiếp.`, 409);
    catalog = parsed.data;
    validateCatalog(ctx, catalog);
    hash = f.hash;
  } catch (e) {
    if (!(e instanceof BrainError && e.status === 404 && folderExists(folder))) throw e;
  }
  return {
    folderId, folderName: folder.name, path: CATALOG_PATH, hash, catalog,
    folders: loadFolders(ctx).map((f) => ({ id: f.id, name: f.name, path: f.path, exists: folderExists(f) })),
  };
}

export async function chooseStorage(ctx: ServerContext, folderId: string): Promise<MarketingWorkspace> {
  const value = await workspace(ctx, folderId);
  if (!folderExists(getFolder(ctx, folderId))) throw new BrainError('Thư mục Brain chưa tồn tại trên máy.');
  void settingsOf(ctx.db).set(KEY, folderId);
  return value;
}

function unique(ids: string[], label: string) {
  if (new Set(ids).size !== ids.length) throw new BrainError(`${label} có mã trùng nhau.`);
}
export function validateCatalog(_ctx: ServerContext, catalog: MarketingCatalog): void {
  unique(catalog.brands.map((b) => b.id), 'Thương hiệu');
  unique(catalog.personas.map((p) => p.id), 'Nhân vật');
  const personas = new Set(catalog.personas.map((p) => p.id));
  const channels = new Set<string>();
  for (const b of catalog.brands) {
    unique(b.channelIds, `Kênh của ${b.name}`);
    unique(b.nicheIds, `Ngách của ${b.name}`);
    unique(b.personaIds, `Nhân vật của ${b.name}`);
    unique(b.kolIds, `KOL AI của ${b.name}`);
    if (b.defaultKolId && !b.kolIds.includes(b.defaultKolId)) throw new BrainError('KOL chính phải thuộc danh sách KOL AI của brand.');
    for (const id of b.personaIds) if (!personas.has(id)) throw new BrainError(`${b.name}: nhân vật ${id} không còn trong thư viện.`);
    if (b.defaultPersonaId && !b.personaIds.includes(b.defaultPersonaId)) throw new BrainError('Nhân vật mặc định phải thuộc danh sách nhân vật của brand.');
    for (const id of b.channelIds) {
      if (channels.has(id)) throw new BrainError(`Kênh ${id} đã thuộc một thương hiệu khác. Gỡ gán cũ trước khi chuyển.`);
      channels.add(id);
    }
  }
  for (const p of catalog.personas) {
    unique(p.looks.map((l) => l.id), `Diện mạo của ${p.name}`);
    unique(p.voices.map((v) => v.id), `Giọng đọc của ${p.name}`);
    if (p.defaultVoiceId && !p.voices.some((v) => v.id === p.defaultVoiceId)) {
      throw new BrainError(`${p.name}: giọng đọc mặc định không thuộc danh sách giọng của nhân vật.`);
    }
    for (const [lang, id] of Object.entries(p.voiceByLang ?? {})) {
      if (id && !p.voices.some((v) => v.id === id)) throw new BrainError(`${p.name}: giọng ${lang === 'en' ? 'tiếng Anh' : 'tiếng Việt'} không thuộc danh sách giọng của nhân vật.`);
    }
  }
}

export async function saveCatalog(ctx: ServerContext, folderId: string, expectHash: string | null, catalog: MarketingCatalog): Promise<MarketingWorkspace> {
  const current = await workspace(ctx, folderId);
  if (current.hash !== expectHash) throw new BrainError('Hồ sơ đã đổi trong Brain hoặc một cửa sổ khác. Tải lại trước khi lưu để giữ thay đổi của anh.', 409);
  catalog = marketingCatalogSchema.parse(catalog);
  validateCatalog(ctx, catalog);
  const body = [
    '# Hồ sơ Marketing', '',
    'Nguồn dữ liệu cho thương hiệu, kênh đăng và nhân vật khi tạo video. Sửa trong app hoặc sửa các thuộc tính `ho_so` ở đầu ghi chú.', '',
    ...catalog.brands.map((b) => `- **${b.name}** (${b.id}): ${b.channelIds.length} kênh, ${b.personaIds.length} nhân vật, ${b.kolIds.length} KOL AI.`), '',
    `Thư viện nhân vật: ${catalog.personas.map((p) => p.name).join(', ') || 'chưa có'}.`,
  ].join('\n').replace(/<!--\s*aios:(begin|end)/g, '<!-- aios-$1');
  const keys = { type: 'marketing-workspace', ho_so: catalog };
  const old = current.hash ? await readNote(ctx, folderId, CATALOG_PATH) : null;
  const text = old ? setBlock(setKeys(old.content, keys), 'marketing', body) : buildNote(keys, `<!-- aios:begin marketing -->\n${body}\n<!-- aios:end marketing -->\n\n## Ghi chú của tôi\n\n`);
  await writeNote(ctx, folderId, CATALOG_PATH, text, { ...(expectHash ? { expectHash } : {}), message: 'Marketing: cập nhật hồ sơ thương hiệu và nhân vật' });
  return await workspace(ctx, folderId);
}

export async function saveBrand(ctx: ServerContext, folderId: string, hash: string | null, brand: MarketingBrand, create: boolean): Promise<MarketingWorkspace> {
  const w = await workspace(ctx, folderId);
  const previous = w.catalog.brands.find((b) => b.id === brand.id);
  if (create && previous) throw new BrainError('Mã thương hiệu đã tồn tại.', 409);
  if (!create && !previous) throw new BrainError('Không tìm thấy thương hiệu.', 404);
  const before = new Set(previous?.channelIds ?? []);
  for (const id of brand.channelIds) {
    // Kênh cũ có thể đang mất kết nối. Chỉ kiểm tra kênh mới được gán.
    if (!before.has(id) && !await ctx.db.prepare('SELECT id FROM mkt_channels WHERE id = ?').get(id)) throw new BrainError(`Không tìm thấy kênh ${id}. Đồng bộ kênh trước khi gán.`);
  }
  const beforeNiches = new Set(previous?.nicheIds ?? []);
  for (const id of brand.nicheIds) {
    if (!beforeNiches.has(id) && !await ctx.db.prepare('SELECT id FROM niches WHERE id = ?').get(id)) throw new BrainError(`Không có ngách ${id}. Tạo ngách ở Nghiên cứu › Ngách trước khi gán.`);
  }
  w.catalog.brands = create ? [...w.catalog.brands, brand] : w.catalog.brands.map((b) => b.id === brand.id ? brand : b);
  return await saveCatalog(ctx, folderId, hash, w.catalog);
}

export async function deleteBrand(ctx: ServerContext, folderId: string, hash: string | null, id: string): Promise<MarketingWorkspace> {
  const w = await workspace(ctx, folderId);
  if (!w.catalog.brands.some((b) => b.id === id)) throw new BrainError('Không tìm thấy thương hiệu.', 404);
  // Only remove the catalog entry. Channels, shared personas, source files and saved video snapshots remain intact.
  w.catalog.brands = w.catalog.brands.filter((b) => b.id !== id);
  return await saveCatalog(ctx, folderId, hash, w.catalog);
}

export async function savePersona(ctx: ServerContext, folderId: string, hash: string | null, persona: MarketingPersona, create: boolean): Promise<MarketingWorkspace> {
  const w = await workspace(ctx, folderId);
  const exists = w.catalog.personas.some((p) => p.id === persona.id);
  if (create && exists) throw new BrainError('Mã nhân vật đã tồn tại.', 409);
  if (!create && !exists) throw new BrainError('Không tìm thấy nhân vật.', 404);
  w.catalog.personas = create ? [...w.catalog.personas, persona] : w.catalog.personas.map((p) => p.id === persona.id ? persona : p);
  return await saveCatalog(ctx, folderId, hash, w.catalog);
}

/** Không theo symlink; chỉ truy cập tệp thuộc một kho Brain đã khai báo. */
export function resolveAsset(ctx: ServerContext, folderId: string, rel: string, allowMissing = false): string {
  if (!rel || rel.includes('\\') || rel.includes('\0') || path.isAbsolute(rel) || rel.split('/').some((s) => !s || s === '.' || s === '..' || s.startsWith('.') || s === 'node_modules')) throw new BrainError('Đường dẫn tài sản không hợp lệ.');
  const folder = getFolder(ctx, folderId);
  const root = fs.realpathSync(folder.absPath);
  let target = root;
  for (const part of rel.split('/')) {
    target = path.join(target, part);
    try { if (fs.lstatSync(target).isSymbolicLink()) throw new BrainError('Không đọc tài sản qua symlink.'); }
    catch (e) { if (e instanceof BrainError) throw e; if (allowMissing && (e as NodeJS.ErrnoException).code === 'ENOENT') continue; throw new BrainError('Tài sản không tồn tại trong Brain.', 404); }
  }
  if (!allowMissing && !fs.statSync(target).isFile()) throw new BrainError('Tài sản phải là một tệp.');
  return target;
}

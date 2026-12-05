// Kho tài sản của brand: ảnh và clip B-roll tải lên Brain + các thư mục trên máy brand khai báo.
// Bot dựng video gọi MCP brand_assets để lấy đường dẫn tuyệt đối, không tự lục ổ đĩa.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BRAND_ASSET_KINDS, type BrandAsset, type BrandAssetKind, type BrandAssetsResponse, type MarketingBrand } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { resolveAsset } from '../marketing/workspace/store.js';

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.gif']);
const VIDEO = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);
const AUDIO = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac']);
/** Giới hạn khi quét một thư mục: đủ cho kho B-roll lớn, không treo máy chủ. */
const MAX_PER_FOLDER = 2000;
const MAX_DEPTH = 4;

export function mediaOf(file: string): BrandAsset['media'] | null {
  const ext = path.extname(file).toLowerCase();
  return IMAGE.has(ext) ? 'image' : VIDEO.has(ext) ? 'video' : AUDIO.has(ext) ? 'audio' : null;
}

export function expandHome(p: string): string {
  return p.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
}

/** Liệt kê tệp media trong thư mục (không theo symlink, bỏ tệp/thư mục ẩn). */
export function scanFolder(dir: string, limit = MAX_PER_FOLDER): Array<{ path: string; size: number }> {
  const out: Array<{ path: string; size: number }> = [];
  const walk = (d: string, depth: number) => {
    if (out.length >= limit || depth > MAX_DEPTH) return;
    let entries: fs.Dirent[];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (out.length >= limit) return;
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.isFile() && mediaOf(e.name)) {
        try { out.push({ path: full, size: fs.statSync(full).size }); } catch { /* tệp vừa bị xoá */ }
      }
    }
  };
  walk(dir, 0);
  return out;
}

export function brandAssets(ctx: ServerContext, brand: MarketingBrand, o: { kind?: BrandAssetKind; q?: string; limit?: number } = {}): BrandAssetsResponse {
  const assets: BrandAsset[] = [];
  const warnings: string[] = [];
  const lib = brand.library ?? { photos: [], broll: [], folders: [] };
  const fromBrain = (kind: BrandAssetKind, refs: typeof lib.photos) => {
    for (const r of refs) {
      try {
        const abs = resolveAsset(ctx, r.folderId, r.path);
        const media = mediaOf(abs);
        if (!media) continue;
        assets.push({ kind, media, name: r.label || path.basename(r.path), path: abs, size: fs.statSync(abs).size, source: 'brain', folderId: r.folderId, rel: r.path });
      } catch (e) {
        warnings.push(`Không đọc được ${r.label || r.path}: ${(e as Error).message}`);
      }
    }
  };
  fromBrain('photo', lib.photos);
  fromBrain('broll', lib.broll);
  for (const f of lib.folders) {
    const dir = expandHome(f.path);
    let st: fs.Stats;
    try { st = fs.statSync(dir); } catch { warnings.push(`Thư mục ${f.label || f.path} không có trên máy.`); continue; }
    if (!st.isDirectory()) { warnings.push(`${f.path} không phải thư mục.`); continue; }
    const files = scanFolder(dir);
    if (files.length >= MAX_PER_FOLDER) warnings.push(`Thư mục ${f.label || f.path} có hơn ${MAX_PER_FOLDER} tệp; chỉ liệt kê ${MAX_PER_FOLDER} tệp đầu.`);
    for (const x of files) {
      assets.push({ kind: f.kind, media: mediaOf(x.path)!, name: path.relative(dir, x.path), path: x.path, size: x.size, source: 'folder', folderId: null, rel: null });
    }
  }
  const counts = Object.fromEntries(BRAND_ASSET_KINDS.map((k) => [k, assets.filter((a) => a.kind === k).length])) as Record<BrandAssetKind, number>;
  const q = o.q?.trim().toLowerCase();
  const filtered = assets.filter((a) => (!o.kind || a.kind === o.kind) && (!q || a.name.toLowerCase().includes(q)));
  return { brandId: brand.id, assets: filtered.slice(0, o.limit ?? filtered.length), warnings, counts };
}

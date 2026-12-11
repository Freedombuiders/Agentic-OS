// Chỉ mục Kho kiến thức: quét tăng dần theo mtime, FTS5, [[liên kết]], backlink, cây, đồ thị.
// File .md trên đĩa là nguồn thật; bảng brain_docs chỉ là chỉ mục dựng lại được.
import fs from 'node:fs';
import path from 'node:path';
import type { BrainFolder, BrainGraph, BrainHit, BrainTreeNode } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { folderExists, getFolder, loadFolders } from './folders.js';
import {
  extractLinks,
  ftsQuery,
  snippetOf,
  GRAPH_MAX_NODES,
  hasSkippedSegment,
  isSkippedSegment,
  linkResolver,
  linkSlug,
  loaiOf,
  MAX_FILE_BYTES,
  normalizeRel,
  titleOf,
} from './text.js';

const nowIso = () => new Date().toISOString();

/** Các file .md dưới root (đường dẫn dạng posix). Bỏ file/thư mục bắt đầu bằng "." và node_modules; bỏ symlink. */
function walk(root: string): { rel: string; abs: string; st: fs.Stats }[] {
  const out: { rel: string; abs: string; st: fs.Stats }[] = [];
  const visit = (dir: string, prefix: string): void => {
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of ents) {
      if (e.isSymbolicLink() || isSkippedSegment(e.name)) continue;
      const abs = path.join(dir, e.name);
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) visit(abs, rel);
      else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) {
        const st = fs.statSync(abs);
        if (st.size <= MAX_FILE_BYTES) out.push({ rel, abs, st });
      }
    }
  };
  visit(root, '');
  return out;
}

async function indexFile(ctx: ServerContext, folderId: string, rel: string, st: fs.Stats, text: string): Promise<void> {
  const { db } = ctx;
  await db.transaction(async () => {
        await db.prepare(`INSERT INTO brain_docs (folder_id, path, title, content, mtime_ms, size, indexed_at)
      VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(folder_id, path) DO UPDATE SET title=excluded.title, content=excluded.content,
        mtime_ms=excluded.mtime_ms, size=excluded.size, indexed_at=excluded.indexed_at`).run(folderId, rel, titleOf(text, rel), text, Math.floor(st.mtimeMs), st.size, nowIso());
        await db.prepare('DELETE FROM brain_links WHERE folder_id = ? AND src_path = ?').run(folderId, rel);
        const add = db.prepare('INSERT OR IGNORE INTO brain_links (folder_id, src_path, dst_slug) VALUES (?,?,?)');
        for (const slug of extractLinks(text, rel)) await add.run(folderId, rel, slug);
      })();
}

async function dropFile(ctx: ServerContext, folderId: string, rel: string): Promise<boolean> {
  await ctx.db.prepare('DELETE FROM brain_links WHERE folder_id = ? AND src_path = ?').run(folderId, rel);
  return (await ctx.db.prepare('DELETE FROM brain_docs WHERE folder_id = ? AND path = ?').run(folderId, rel)).changes > 0;
}

/** Quét tăng dần theo mtime (full = đọc lại hết). Không cho folderId thì quét mọi thư mục và dọn thư mục đã gỡ khỏi cấu hình. */
export async function reindex(ctx: ServerContext, o: { folderId?: string; full?: boolean } = {}): Promise<{ indexed: number; removed: number }> {
  let indexed = 0;
  let removed = 0;
  const folders = loadFolders(ctx);
  const targets = o.folderId ? [getFolder(ctx, o.folderId)] : folders;
  for (const f of targets) {
    const have = new Map(
      ((await ctx.db.prepare('SELECT path, mtime_ms FROM brain_docs WHERE folder_id = ?').all(f.id)) as { path: string; mtime_ms: number }[]).map((r) => [r.path, r.mtime_ms]),
    );
    const files = folderExists(f) ? walk(f.absPath) : [];
    const seen = new Set<string>();
    await ctx.db.transaction(async () => {
            for (const file of files) {
              seen.add(file.rel);
              if (!o.full && have.get(file.rel) === Math.floor(file.st.mtimeMs)) continue;
              try {
                await indexFile(ctx, f.id, file.rel, file.st, fs.readFileSync(file.abs, 'utf8'));
                indexed++;
              } catch (e) {
                ctx.log(`brain: không đọc được ghi chú ${file.rel} (${e instanceof Error ? e.message : e})`);
              }
            }
            for (const p of have.keys()) if (!seen.has(p) && await dropFile(ctx, f.id, p)) removed++;
          })();
  }
  if (!o.folderId) {
    const ids = new Set(folders.map((f) => f.id));
    const stale = ((await ctx.db.prepare('SELECT DISTINCT folder_id FROM brain_docs').all()) as { folder_id: string }[]).map((r) => r.folder_id).filter((id) => !ids.has(id));
    for (const id of stale) {
      removed += (await ctx.db.prepare('DELETE FROM brain_docs WHERE folder_id = ?').run(id)).changes;
      await ctx.db.prepare('DELETE FROM brain_links WHERE folder_id = ?').run(id);
    }
  }
  return { indexed, removed };
}

/** Lập chỉ mục riêng các file này (đọc từ đĩa); file không còn thì gỡ khỏi chỉ mục. */
export async function indexPaths(ctx: ServerContext, folder: BrainFolder, relPaths: string[]): Promise<{ indexed: number; removed: number }> {
  let indexed = 0;
  let removed = 0;
  for (const relPath of new Set(relPaths)) {
    const rel = normalizeRel(relPath);
    if (!rel || !rel.toLowerCase().endsWith('.md') || hasSkippedSegment(rel)) continue;
    try {
      const abs = path.join(folder.absPath, ...rel.split('/'));
      const st = fs.lstatSync(abs, { throwIfNoEntry: false });
      if (st && st.isFile() && st.size <= MAX_FILE_BYTES) {
        await indexFile(ctx, folder.id, rel, st, fs.readFileSync(abs, 'utf8'));
        indexed++;
      } else if (await dropFile(ctx, folder.id, rel)) removed++;
    } catch (e) {
      ctx.log(`brain: không đọc được ghi chú ${rel} (${e instanceof Error ? e.message : e})`);
    }
  }
  return { indexed, removed };
}

export interface SearchOpts {
  folders?: string[];
  limit?: number;
  /** số từ trong đoạn trích (tối đa 64) */
  snippetTokens?: number;
  /** bỏ kết quả (lọc sau khi tìm) */
  exclude?: (folderId: string, path: string) => boolean;
}

export async function search(ctx: ServerContext, query: string, o: SearchOpts = {}): Promise<BrainHit[]> {
  const limit = o.limit ?? 10;
  if (o.folders && o.folders.length === 0) return [];
  const tokens = Math.max(8, Math.min(64, o.snippetTokens ?? 24));
  const fetchN = o.exclude ? limit * 6 + 20 : limit;
  const run = async (mode: 'and' | 'or'): Promise<BrainHit[]> => {
    const q = ftsQuery(query, mode, 24);
    if (!q) return [];
    const params: unknown[] = [q, q];
    let where = "d.fts @@ to_tsquery('simple', ?)";
    if (o.folders) {
      where += ` AND d.folder_id IN (${o.folders.map(() => '?').join(',')})`;
      params.push(...o.folders);
    }
    params.push(fetchN);
    const rows = (await ctx.db
          .prepare(
            `SELECT d.folder_id, d.path, d.title, d.content, ts_rank_cd(d.fts, to_tsquery('simple', ?)) AS rank
           FROM brain_docs d
          WHERE ${where} ORDER BY rank DESC, d.path LIMIT ?`,
          )
          .all(...params)) as { folder_id: string; path: string; title: string; content: string; rank: number }[];
    const terms = q.split(/[&|]/).map((t) => t.replace(/:\*$/, '').trim()).filter(Boolean);
    return rows
      .filter((r) => !o.exclude?.(r.folder_id, r.path))
      .slice(0, limit)
      .map((r) => ({ folderId: r.folder_id, path: r.path, title: r.title, snippet: snippetOf(r.content, terms, tokens).replace(/\s+/g, ' ').trim(), score: r.rank }));
  };
  try {
    const and = await run('and');
    return and.length ? and : await run('or');
  } catch (e) {
    ctx.log(`brain: tìm kiếm lỗi (${e instanceof Error ? e.message : e})`);
    return [];
  }
}

/** Ghi chú trong cùng thư mục có [[liên kết]] tới ghi chú này. */
export async function backlinks(ctx: ServerContext, folderId: string, relPath: string): Promise<string[]> {
  const rel = normalizeRel(relPath);
  if (!rel) return [];
  const noExt = linkSlug(rel);
  const base = noExt.split('/').pop()!;
  return (
    (await ctx.db
            .prepare('SELECT DISTINCT src_path FROM brain_links WHERE folder_id = ? AND dst_slug IN (?, ?) AND src_path != ? ORDER BY src_path')
            .all(folderId, noExt, base, rel)) as { src_path: string }[]
  ).map((r) => r.src_path);
}

export function tree(ctx: ServerContext, folderId: string, maxDepth = 8): BrainTreeNode[] {
  const f = getFolder(ctx, folderId);
  if (!folderExists(f)) return [];
  const realRoot = fs.realpathSync(f.absPath);
  const visit = (dir: string, prefix: string, depth: number): BrainTreeNode[] => {
    let ents: fs.Dirent[];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return [];
    }
    const nodes: BrainTreeNode[] = [];
    for (const e of ents.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name, 'vi'))) {
      if (e.isSymbolicLink() || isSkippedSegment(e.name)) continue;
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) {
        const node: BrainTreeNode = { name: e.name, path: rel, type: 'dir' };
        if (depth < maxDepth) node.children = visit(path.join(dir, e.name), rel, depth + 1);
        nodes.push(node);
      } else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) nodes.push({ name: e.name, path: rel, type: 'file' });
    }
    return nodes;
  };
  return visit(realRoot, '', 1);
}

export async function graph(ctx: ServerContext, folderId: string): Promise<BrainGraph> {
  getFolder(ctx, folderId);
  const allPaths = ((await ctx.db.prepare('SELECT path FROM brain_docs WHERE folder_id = ? ORDER BY path').all(folderId)) as { path: string }[]).map((r) => r.path);
  const resolve = linkResolver(allPaths);
  const links = (await ctx.db.prepare('SELECT src_path, dst_slug FROM brain_links WHERE folder_id = ? ORDER BY src_path, dst_slug').all(folderId)) as { src_path: string; dst_slug: string }[];
  const seen = new Set<string>();
  const allEdges: BrainGraph['edges'] = [];
  const degree = new Map<string, number>();
  for (const l of links) {
    const to = resolve(l.dst_slug, l.src_path);
    if (!to || to === l.src_path) continue;
    const key = `${l.src_path}\0${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    allEdges.push({ from: l.src_path, to });
    degree.set(l.src_path, (degree.get(l.src_path) ?? 0) + 1);
    degree.set(to, (degree.get(to) ?? 0) + 1);
  }
  const truncated = allPaths.length > GRAPH_MAX_NODES;
  // quá cỡ thì giữ ghi chú có liên kết trước (nhiều liên kết nhất), cắt ghi chú mồ côi trước
  const keep = truncated ? [...allPaths].sort((a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b)).slice(0, GRAPH_MAX_NODES) : allPaths;
  const keepSet = new Set(keep);
  // đầu file là đủ để đọc `loai` trong frontmatter
  const docs = (await ctx.db.prepare('SELECT path, title, substr(content, 1, 4000) AS head FROM brain_docs WHERE folder_id = ? ORDER BY path').all(folderId)) as {
    path: string;
    title: string;
    head: string;
  }[];
  const nodes = docs.filter((d) => keepSet.has(d.path)).map((d) => ({ path: d.path, title: d.title, dir: d.path.includes('/') ? d.path.slice(0, d.path.indexOf('/')) : '', loai: loaiOf(d.head) }));
  const edges = truncated ? allEdges.filter((e) => keepSet.has(e.from) && keepSet.has(e.to)) : allEdges;
  return { nodes, edges, truncated };
}

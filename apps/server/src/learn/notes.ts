// Đọc ghi chú của Kho kiến thức cho module Học. Danh sách đọc từ chỉ mục brain_docs (nhanh); ghi luôn qua writeNote.
import type { ServerContext } from '../context.js';
import { readNote } from '../brain/notes.js';
import { parseNote } from './fm.js';

export interface NoteFile {
  relPath: string;
  data: Record<string, unknown>;
  body: string;
}

/** Các ghi chú dưới `dir/` có `loai` đúng. */
export async function listNotes(ctx: ServerContext, folderId: string, dir: string, loai: string): Promise<NoteFile[]> {
  const rows = (await ctx.db.prepare("SELECT path, content FROM brain_docs WHERE folder_id = ? AND path LIKE ? ESCAPE '\\' ORDER BY path").all(folderId, `${dir.replace(/[\\%_]/g, '\\$&')}/%`)) as { path: string; content: string }[];
  const out: NoteFile[] = [];
  for (const r of rows) {
    const p = parseNote(r.content);
    if (p.data.loai === loai) out.push({ relPath: r.path, data: p.data, body: p.body });
  }
  return out;
}

export interface NoteWithHash extends NoteFile {
  text: string;
  hash: string;
}

/** Đọc thẳng từ đĩa (có hash để ghi); null khi không có. */
export async function readNoteFile(ctx: ServerContext, folderId: string, relPath: string): Promise<NoteWithHash | null> {
  try {
    const f = await readNote(ctx, folderId, relPath, { kind: 'system', id: 'learn' });
    const p = parseNote(f.content);
    return { relPath, data: p.data, body: p.body, text: f.content, hash: f.hash };
  } catch {
    return null;
  }
}

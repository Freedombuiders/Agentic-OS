// Mọi thứ module cần từ bên ngoài, gom một chỗ để test thay được (giờ, bot, nguồn số đo).
import type { ServerContext } from '../context.js';
import { folderExists, getFolder } from '../brain/folders.js';
import { BrainError } from '../brain/errors.js';
import { listNotes, readNoteFile, type NoteFile } from './notes.js';
import { DEFAULT_TZ, NOTE_DIR } from './format.js';
import type { RunBot } from './lean.js';
import type { NoteInput } from './stats.js';

export interface Env {
  ctx: ServerContext;
  /** id thư mục Kho kiến thức ('' = chưa chọn: module không làm gì) */
  folder(): string;
  moc(): string;
  trialPosts(): number;
  tz(): string;
  /** epoch giây */
  now(): number;
  runBot: RunBot;
}

export type FolderState = 'ok' | 'no-folder' | 'folder-missing';

export function folderState(env: Env): FolderState {
  const id = env.folder().trim();
  if (!id) return 'no-folder';
  try {
    return folderExists(getFolder(env.ctx, id)) ? 'ok' : 'folder-missing';
  } catch (e) {
    if (e instanceof BrainError) return 'folder-missing';
    throw e;
  }
}

/** Các ghi chú bai-dang dưới dạng đầu vào của stats; rỗng khi chưa có thư mục. */
export async function postNotes(env: Env): Promise<NoteInput[]> {
  if (folderState(env) !== 'ok') return [];
  return (await listNotes(env.ctx, env.folder(), NOTE_DIR, 'bai-dang')).map((n: NoteFile) => ({ relPath: n.relPath, data: n.data }));
}

export { DEFAULT_TZ, readNoteFile };

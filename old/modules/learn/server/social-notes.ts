// Keeps one `bai-dang` note per YouTube video and Instagram post of the shop's own channels, the same way
// post-notes.ts does for Facebook: the social module's durable socialFeed is read with a cursor kept in
// learn_state (never ctx.events), every pass is idempotent (the note is rebuilt from socialFeed.get), and the
// machine owns only its frontmatter keys and the `so-do` block. A first pass for a folder back-fills 90 days.
//
// learn_note_events (read by dream to compare Facebook posts with formulas) stays Facebook-only: social notes are
// compared inside their own platform by learn's statistics, which already filter on `nen_tang`.
import type { SocialFeed, SocialPost } from '../../_lib/social-feed.js';
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { BLOCK_NAME, NOTE_DIR, measuredMilestones } from './note-format.js';
import { mergeSocialSoDo, socialBlockMarkdown, socialInitialBody, socialInitialData, socialNotePath } from './social-note-format.js';

type Notes = ModuleContext['brain']['notes'];
type NotesLike = Pick<Notes, 'read' | 'list' | 'create' | 'patch' | 'setBlock' | 'batch'>;
type Db = ModuleContext['db'];
type Log = Pick<ModuleContext['log'], 'info' | 'warn' | 'error'>;

export const SOCIAL_BACKFILL_DAYS = 90;
const PAGE = 100;
const DAY = 86400;
const PLATFORMS = new Set(['youtube', 'instagram']);

export type SocialSyncState = 'ok' | 'no-folder' | 'folder-missing' | 'no-social';

export interface SocialSyncResult {
  state: SocialSyncState;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  backfilled: boolean;
}

export interface SocialNoteSyncDeps {
  db: Db;
  notes: NotesLike;
  /** the social module's socialFeed, undefined when the module is not enabled */
  feed(): SocialFeed | undefined;
  folder(): string;
  timezone(): string;
  log: Log;
  now?(): number;
}

export interface SocialNoteSync {
  run(): Promise<SocialSyncResult>;
  status(): { state: SocialSyncState; cursor: number; notes: number; lastRunAt: number | null; lastError: string | null };
}

const isConflict = (e: unknown) => (e as { code?: unknown })?.code === 'conflict';

export function createSocialNoteSync(deps: SocialNoteSyncDeps): SocialNoteSync {
  const { db, log } = deps;
  const now = () => deps.now?.() ?? Math.floor(Date.now() / 1000);
  let lastRunAt: number | null = null;
  let lastError: string | null = null;
  let lastState: SocialSyncState = 'no-folder';
  let running: Promise<SocialSyncResult> | null = null;

  const getState = (key: string): string | null =>
    (db.prepare('SELECT value FROM learn_state WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;
  const setState = (key: string, value: string) =>
    db.prepare(`INSERT INTO learn_state (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run(key, value, now());
  const cursor = () => Number(getState('social_feed_cursor') ?? 0) || 0;

  const indexed = (folder: string, p: SocialPost) =>
    (db.prepare('SELECT rel_path FROM learn_post_index WHERE folder_id = ? AND source = ? AND source_id = ?').get(folder, p.platform, p.externalId) as { rel_path: string } | undefined)?.rel_path;
  const remember = (folder: string, p: SocialPost, relPath: string) =>
    db.prepare(`INSERT INTO learn_post_index (folder_id, source, source_id, rel_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(folder_id, source, source_id) DO UPDATE SET rel_path = excluded.rel_path, updated_at = excluded.updated_at`).run(folder, p.platform, p.externalId, relPath, now(), now());

  const isOurs = (data: Record<string, unknown> | undefined, p: SocialPost) =>
    !!data && data.loai === 'bai-dang' && data.nen_tang === p.platform && String(data.id) === p.externalId;

  type Found = { relPath: string; data: Record<string, unknown>; hash: string };
  type Scan = { byKey?: Map<string, Found> };

  function locate(n: NotesLike, folder: string, p: SocialPost, scan: Scan): Found | undefined {
    const known = indexed(folder, p);
    if (known) {
      const note = n.read({ folderId: folder, relPath: known });
      if (note && isOurs(note.data, p)) return { relPath: note.relPath, data: note.data, hash: note.hash };
    }
    if (!scan.byKey) {
      scan.byKey = new Map();
      for (const x of n.list(folder, NOTE_DIR, { loai: 'bai-dang' })) {
        if (PLATFORMS.has(String(x.data.nen_tang))) scan.byKey.set(`${x.data.nen_tang}:${String(x.data.id)}`, { relPath: x.relPath, data: x.data, hash: x.hash });
      }
    }
    const found = scan.byKey.get(`${p.platform}:${p.externalId}`);
    if (!found) return undefined;
    const note = n.read({ folderId: folder, relPath: found.relPath });
    if (!note || !isOurs(note.data, p)) return undefined;
    remember(folder, p, note.relPath);
    return { relPath: note.relPath, data: note.data, hash: note.hash };
  }

  function update(n: NotesLike, folder: string, p: SocialPost, tz: string, note: Found): boolean {
    const ref = { folderId: folder, relPath: note.relPath };
    const soDo = mergeSocialSoDo(p.platform, note.data.so_do, p.snapshots, tz);
    const patch: Record<string, unknown> = { so_do: soDo, moc_da_do: measuredMilestones(soDo) };
    const missing = (k: string) => note.data[k] === undefined || note.data[k] === null || note.data[k] === '';
    if (missing('link') && p.permalink) patch.link = p.permalink;
    if (missing('do_dai') && p.durationS) patch.do_dai = p.durationS;
    const before = note.hash;
    const after = n.patch(ref, patch, { message: `Học: số đo ${p.platform} ${p.externalId}`, expectHash: note.hash });
    let final = after;
    try {
      final = n.setBlock(ref, BLOCK_NAME, socialBlockMarkdown(p.platform, soDo), { message: `Học: số đo ${p.platform} ${p.externalId}`, expectHash: after.hash });
    } catch (e) {
      if (isConflict(e)) throw e;
      log.warn({ file: note.relPath, err: (e as Error).message }, 'learn: không cập nhật được bảng số đo trong ghi chú');
    }
    return final.hash !== before;
  }

  function create(n: NotesLike, folder: string, p: SocialPost, tz: string): void {
    const soDo = mergeSocialSoDo(p.platform, [], p.snapshots, tz);
    const data = socialInitialData(p, tz, soDo, measuredMilestones(soDo));
    const body = socialInitialBody(p, soDo);
    for (const withId of [false, true]) {
      const relPath = socialNotePath(p, tz, withId);
      try {
        n.create({ folderId: folder, relPath }, data, body, { message: `Học: ghi chú ${p.platform} ${p.externalId}` });
        remember(folder, p, relPath);
        return;
      } catch (e) {
        if (!isConflict(e)) throw e;
        const there = n.read({ folderId: folder, relPath });
        if (there && isOurs(there.data, p)) {
          remember(folder, p, relPath);
          update(n, folder, p, tz, { relPath, data: there.data, hash: there.hash });
          return;
        }
      }
    }
    throw new Error(`Không đặt được tên ghi chú cho ${p.platform} ${p.externalId}.`);
  }

  function upsert(n: NotesLike, feed: SocialFeed, folder: string, id: number, scan: Scan): 'created' | 'updated' | 'skipped' {
    const p = feed.get(id);
    if (!p || !PLATFORMS.has(p.platform)) return 'skipped';
    const tz = deps.timezone();
    for (let attempt = 0; ; attempt++) {
      try {
        const note = locate(n, folder, p, scan);
        if (!note) {
          create(n, folder, p, tz);
          return 'created';
        }
        return update(n, folder, p, tz, note) ? 'updated' : 'skipped';
      } catch (e) {
        if (isConflict(e) && attempt === 0) continue;
        throw e;
      }
    }
  }

  async function processIds(folder: string, feed: SocialFeed, ids: number[], message: string, out: SocialSyncResult): Promise<void> {
    if (!ids.length) return;
    const scan: Scan = {};
    await deps.notes.batch(message, (n) => {
      for (const id of ids) {
        try {
          out[upsert(n, feed, folder, id, scan)]++;
        } catch (e) {
          out.failed++;
          lastError = `Bài mạng xã hội #${id}: ${(e as Error).message}`;
          log.warn({ postId: id, err: (e as Error).message }, 'learn: không ghi được ghi chú bài mạng xã hội');
        }
      }
    });
  }

  function folderExists(folder: string): boolean {
    try {
      deps.notes.read({ folderId: folder, relPath: `${NOTE_DIR}/.kiem-tra.md` });
      return true;
    } catch (e) {
      if ((e as { code?: unknown }).code === 'bad_request') return false;
      throw e;
    }
  }

  async function runOnce(): Promise<SocialSyncResult> {
    const out: SocialSyncResult = { state: 'ok', created: 0, updated: 0, skipped: 0, failed: 0, backfilled: false };
    const done = (state: SocialSyncState) => {
      lastState = state;
      lastRunAt = now();
      return { ...out, state };
    };
    const folder = deps.folder().trim();
    if (!folder) return done('no-folder');
    const feed = deps.feed();
    if (!feed) return done('no-social');
    if (!folderExists(folder)) return done('folder-missing');
    if (lastState !== 'ok') lastError = null;

    if (getState('social_backfilled_folder') !== folder) {
      const since = now() - SOCIAL_BACKFILL_DAYS * DAY;
      let after = 0;
      for (;;) {
        const ids = feed.publishedSince(since, after, PAGE);
        await processIds(folder, feed, ids, `Học: ghi chú các bài mạng xã hội trong ${SOCIAL_BACKFILL_DAYS} ngày`, out);
        if (ids.length < PAGE) break;
        after = ids[ids.length - 1]!;
      }
      setState('social_backfilled_folder', folder);
      out.backfilled = true;
    }

    let at = cursor();
    for (;;) {
      const page = feed.since(at, PAGE);
      const ids = [...new Set(page.events.map((e) => e.postId))];
      await processIds(folder, feed, ids, 'Học: cập nhật bài mạng xã hội và số đo', out);
      if (page.cursor !== at) setState('social_feed_cursor', String(page.cursor));
      at = page.cursor;
      if (page.events.length < PAGE) break;
    }
    if (out.created || out.updated) log.info({ created: out.created, updated: out.updated }, 'learn: đã cập nhật ghi chú bài mạng xã hội');
    return done('ok');
  }

  return {
    run() {
      running ??= runOnce().finally(() => {
        running = null;
      });
      return running;
    },
    status() {
      const folder = deps.folder().trim();
      const notes = folder
        ? (db.prepare(`SELECT COUNT(*) AS n FROM learn_post_index WHERE folder_id = ? AND source IN ('youtube', 'instagram')`).get(folder) as { n: number }).n
        : 0;
      return { state: folder ? lastState : 'no-folder', cursor: cursor(), notes, lastRunAt, lastError };
    },
  };
}

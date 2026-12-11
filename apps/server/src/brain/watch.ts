// Theo dõi các thư mục kiến thức để sửa ngoài app (Obsidian, trình soạn thảo, git pull) vào chỉ mục trong ~1 giây,
// và báo bằng sự kiện `changed` (by: 'external').
//
// Sự kiện gom theo thư mục `debounceMs` (500 ms) sau sự kiện cuối (tối đa `maxWaitMs`), rồi: file .md đổi được lập
// chỉ mục từng file; thêm/xoá thư mục thì quét tăng dần cả thư mục. File app vừa ghi nhận ra bằng hash nên bị bỏ qua
// (dịch vụ ghi chú đã lập chỉ mục, đã báo và không commit hai lần).
import fs from 'node:fs';
import path from 'node:path';
import { watch, type FSWatcher } from 'chokidar';
import type { ServerContext } from '../context.js';
import { configFile, loadFolders } from './folders.js';
import { indexPaths, reindex } from './index.js';
import { hashOf } from './notes.js';
import { emitChanged, isOwnWrite } from './state.js';
import { hasSkippedSegment, MAX_FILE_BYTES } from './text.js';

export interface BrainWatch {
  /** xong khi mọi watcher sẵn sàng */
  start(): Promise<void>;
  stop(): Promise<void>;
  /** đọc lại brain.yaml và dựng lại watcher (cũng tự chạy khi file đổi) */
  refresh(): Promise<void>;
  /** id các thư mục đang theo dõi */
  watching(): string[];
}

export interface WatchOptions {
  debounceMs?: number;
  maxWaitMs?: number;
  /** cho test: dò định kỳ thay vì sự kiện hệ điều hành */
  usePolling?: boolean;
}

interface FolderWatch {
  id: string;
  path: string;
  watcher: { close(): void | Promise<void> };
  paths: Set<string>;
  rescan: boolean;
  timer?: NodeJS.Timeout;
  firstAt?: number;
  running: Promise<void>;
}

/** chokidar `ignored`: mọi thứ dưới thư mục/file bắt đầu bằng "." hoặc node_modules (gồm .git, .obsidian, file tạm của ta) */
function ignoredUnder(root: string) {
  return (p: string): boolean => {
    const rel = path.relative(root, p);
    if (!rel || rel.startsWith('..')) return false;
    return hasSkippedSegment(rel.split(path.sep).join('/'));
  };
}

export function createBrainWatch(ctx: ServerContext, opts: WatchOptions = {}): BrainWatch {
  const debounceMs = opts.debounceMs ?? 500;
  const maxWaitMs = opts.maxWaitMs ?? 2000;
  const poll = opts.usePolling ? { usePolling: true, interval: 50 } : {};
  const folders = new Map<string, FolderWatch>();
  let configWatcher: FSWatcher | undefined;
  let stopped = false;

  function schedule(f: FolderWatch): void {
    if (stopped) return;
    const now = Date.now();
    f.firstAt ??= now;
    if (f.timer) clearTimeout(f.timer);
    const wait = Math.max(0, Math.min(debounceMs, f.firstAt + maxWaitMs - now));
    f.timer = setTimeout(() => {
      f.running = f.running.then(() => flush(f));
    }, wait);
    f.timer.unref?.();
  }

  /** file .md đang chứa đúng thứ dịch vụ ghi chú vừa ghi */
  function ownWrite(f: FolderWatch, rel: string): boolean {
    try {
      const abs = path.join(f.path, ...rel.split('/'));
      const st = fs.lstatSync(abs);
      if (!st.isFile() || st.size > MAX_FILE_BYTES) return false;
      return isOwnWrite(ctx, f.id, rel, hashOf(fs.readFileSync(abs, 'utf8')));
    } catch {
      return false; // đã xoá: không phải của ta
    }
  }

  async function flush(f: FolderWatch): Promise<void> {
    f.timer = undefined;
    f.firstAt = undefined;
    const rescan = f.rescan;
    const paths = [...f.paths].filter((rel) => !ownWrite(f, rel)).sort();
    f.paths.clear();
    f.rescan = false;
    if (!rescan && !paths.length) return;
    try {
      if (rescan) await reindex(ctx, { folderId: f.id });
      else {
        const folder = loadFolders(ctx).find((x) => x.id === f.id);
        if (folder) await indexPaths(ctx, folder, paths);
      }
    } catch (e) {
      ctx.log(`brain: lập chỉ mục sau thay đổi file lỗi (${e instanceof Error ? e.message : e})`);
      return;
    }
    emitChanged(ctx, { folderId: f.id, paths, by: 'external' });
  }

  /**
   * Theo dõi cả cây bằng fs.watch đệ quy (macOS: FSEvents, Windows: ReadDirectoryChangesW): một handle cho cả thư mục.
   * chokidar v4 trên macOS mở một file descriptor cho MỖI file (vault có hơn 15.000 file, gồm ảnh/video trong _ASSETS),
   * làm tiến trình cạn fd và mọi lệnh spawn (yt-dlp, GenBot) lỗi EBADF. chokidar chỉ còn dùng khi dò định kỳ (test)
   * hoặc khi hệ điều hành không hỗ trợ fs.watch đệ quy.
   */
  function watchNative(f: FolderWatch, dir: string): boolean {
    let w: fs.FSWatcher;
    try {
      w = fs.watch(dir, { recursive: true, persistent: true });
    } catch {
      return false;
    }
    w.on('change', (_event, name) => {
      if (name === null || name === undefined) {
        f.rescan = true;
        schedule(f);
        return;
      }
      const rel = String(name).split(path.sep).join('/');
      if (!rel || hasSkippedSegment(rel)) return;
      if (rel.toLowerCase().endsWith('.md')) {
        f.paths.add(rel);
        schedule(f);
        return;
      }
      // Thư mục thêm/xoá/đổi tên thì quét lại cả thư mục; file khác (.png, .mp4…) không vào chỉ mục nên bỏ qua.
      let isDir: boolean;
      try {
        isDir = fs.statSync(path.join(dir, String(name))).isDirectory();
      } catch {
        isDir = !path.extname(rel); // đã xoá: đoán là thư mục khi không có đuôi
      }
      if (isDir) {
        f.rescan = true;
        schedule(f);
      }
    });
    w.on('error', (err) => ctx.log(`brain: theo dõi thư mục ${f.id} lỗi (${err instanceof Error ? err.message : err})`));
    f.watcher = w;
    return true;
  }

  async function watchFolder(id: string, dir: string): Promise<void> {
    const f: FolderWatch = { id, path: dir, watcher: { close() {} }, paths: new Set(), rescan: false, running: Promise.resolve() };
    folders.set(id, f);
    if (!opts.usePolling && watchNative(f, dir)) return;
    const w = watch(dir, { ignoreInitial: true, followSymlinks: false, ignored: ignoredUnder(dir), ...poll });
    f.watcher = w;
    const relOf = (abs: string) => {
      const rel = path.relative(dir, abs);
      return !rel || rel.startsWith('..') || path.isAbsolute(rel) ? null : rel.split(path.sep).join('/');
    };
    const onFile = (abs: string) => {
      const rel = relOf(abs);
      if (!rel || !rel.toLowerCase().endsWith('.md')) return;
      f.paths.add(rel);
      schedule(f);
    };
    const onDir = (abs: string) => {
      if (!relOf(abs)) return;
      f.rescan = true;
      schedule(f);
    };
    w.on('add', onFile).on('change', onFile).on('unlink', onFile).on('addDir', onDir).on('unlinkDir', onDir);
    w.on('error', (err) => ctx.log(`brain: theo dõi thư mục ${id} lỗi (${err instanceof Error ? err.message : err})`));
    await new Promise<void>((resolve) => w.once('ready', () => resolve()));
  }

  async function unwatch(f: FolderWatch): Promise<void> {
    if (f.timer) clearTimeout(f.timer);
    folders.delete(f.id);
    await f.watcher.close();
  }

  async function rebuild(): Promise<void> {
    const want = new Map(
      loadFolders(ctx)
        .filter((x) => fs.existsSync(x.absPath))
        .map((x) => [x.id, x.absPath] as const),
    );
    for (const f of [...folders.values()]) if (want.get(f.id) !== f.path) await unwatch(f);
    for (const [id, dir] of want) {
      if (folders.has(id) || stopped) continue;
      await watchFolder(id, dir);
    }
  }

  let refreshing: Promise<void> = Promise.resolve();
  /** cấu hình đổi: dựng lại watcher; thư mục mới vào cấu hình được lập chỉ mục ngay */
  function refresh(): Promise<void> {
    refreshing = refreshing.then(async () => {
      const before = new Set([...folders.keys()]);
      await rebuild();
      for (const id of folders.keys()) {
        if (before.has(id)) continue;
        try {
          await reindex(ctx, { folderId: id });
        } catch (e) {
          ctx.log(`brain: lập chỉ mục thư mục mới lỗi (${e instanceof Error ? e.message : e})`);
        }
      }
    });
    return refreshing;
  }

  return {
    async start() {
      stopped = false;
      await rebuild();
      if (ctx.dataDir && !configWatcher) {
        // theo dõi cả thư mục chứa, không phải file: trình soạn thảo lưu bằng rename sẽ thay inode
        const cfg = path.resolve(configFile(ctx));
        fs.mkdirSync(path.dirname(cfg), { recursive: true });
        const cw = watch(path.dirname(cfg), { ignoreInitial: true, depth: 0, ...poll });
        configWatcher = cw;
        let t: NodeJS.Timeout | undefined;
        const onConfig = (p: string) => {
          if (path.resolve(p) !== cfg) return;
          if (t) clearTimeout(t);
          t = setTimeout(() => void refresh().catch((e) => ctx.log(`brain: nạp lại brain.yaml lỗi (${e instanceof Error ? e.message : e})`)), debounceMs);
          t.unref?.();
        };
        cw.on('add', onConfig).on('change', onConfig).on('unlink', onConfig);
        await new Promise<void>((resolve) => cw.once('ready', () => resolve()));
      }
    },
    async stop() {
      stopped = true;
      await configWatcher?.close();
      configWatcher = undefined;
      for (const f of [...folders.values()]) await unwatch(f);
    },
    refresh,
    watching: () => [...folders.keys()],
  };
}

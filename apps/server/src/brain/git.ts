// Lịch sử git cho thư mục kiến thức, để hoàn tác được những gì máy ghi.
//
// - git chạy bằng execFile với mảng tham số, không qua shell.
// - Thư mục chỉ tính là repo khi chính nó là gốc một work tree: không bao giờ `git init`, không commit vào repo cha.
// - Chỉ stage đúng các file app vừa ghi; không bao giờ `git add -A`.
// - Mỗi thư mục chạy tuần tự (tránh .git/index.lock) và gộp các lần ghi trong cửa sổ ngắn thành một commit.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { BrainCommit } from '@aios/shared';

export type CommitResult =
  | { status: 'committed'; hash: string }
  | { status: 'nothing' }
  | { status: 'not-repo' }
  | { status: 'failed'; error: string };

export interface BrainGit {
  /** true khi `dir` là gốc một git work tree */
  isRepo(dir: string): Promise<boolean>;
  isRepoSync(dir: string): boolean;
  /** Stage đúng `paths` (tương đối với dir; mới, đổi hoặc xoá) và commit riêng chúng. */
  commit(dir: string, paths: string[], message: string, author: string): Promise<CommitResult>;
  /** Mới nhất trước; `[]` khi dir không phải repo. */
  history(dir: string, relPath: string, limit?: number): BrainCommit[];
  /** Nội dung file ngay trước commit `hash`, hoặc undefined nếu lúc đó chưa có. Ném lỗi nếu hash sai. */
  contentBefore(dir: string, relPath: string, hash: string): string | undefined;
}

const GIT_TIMEOUT_MS = 30_000;
const HASH_RE = /^[0-9a-f]{4,64}$/i;
/** không hỏi gì, không pager, không editor */
const SAFE_ENV = { GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat', GIT_EDITOR: 'true' };
/** không ký commit; in tên file tiếng Việt nguyên dạng */
const SAFE_CONFIG = ['-c', 'commit.gpgsign=false', '-c', 'core.quotepath=false'];

/** `bot:abc` → `bot:abc <bot-abc@aios.local>`; bỏ ký tự làm hỏng định dạng. */
export function authorIdent(actor: string): string {
  const name = actor.replace(/[<>\r\n\0]/g, '').trim() || 'aios';
  const local = name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'aios';
  return `${name} <${local}@aios.local>`;
}

interface Out {
  code: number;
  stdout: string;
  stderr: string;
}

function run(dir: string, args: string[], env: Record<string, string> = {}): Promise<Out> {
  return new Promise((resolve) => {
    try { execFile(
      'git',
      [...SAFE_CONFIG, ...args],
      { cwd: dir, timeout: GIT_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, ...SAFE_ENV, ...env }, windowsHide: true },
      (err, stdout, stderr) => {
        const code = !err ? 0 : typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : -1;
        resolve({ code, stdout: String(stdout), stderr: code === -1 && err ? `${err.message}\n${String(stderr)}` : String(stderr) });
      },
    ); } catch (e) {
      // spawn có thể ném đồng bộ (vd EBADF trên terminal). Lịch sử Git là bước nền,
      // không để lỗi tiến trình biến thành unhandled rejection và tắt server sau khi file đã lưu.
      resolve({ code: -1, stdout: '', stderr: e instanceof Error ? e.message : String(e) });
    }
  });
}

function runSync(dir: string, args: string[]): string | undefined {
  try {
    return execFileSync('git', [...SAFE_CONFIG, ...args], {
      cwd: dir,
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, ...SAFE_ENV },
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    }).toString('utf8');
  } catch {
    return undefined;
  }
}

function realOf(dir: string): string {
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
}

function isTopLevel(dir: string, top: string | undefined): boolean {
  return !!top && realOf(top.trim()) === realOf(dir);
}

export function createBrainGit(): BrainGit {
  const lanes = new Map<string, Promise<unknown>>();

  /** mỗi repo một chuỗi lệnh git tại một thời điểm */
  function serial<T>(dir: string, job: () => Promise<T>): Promise<T> {
    const key = realOf(dir);
    const next = (lanes.get(key) ?? Promise.resolve()).then(job, job);
    const tail = next.then(
      () => undefined,
      () => undefined,
    );
    lanes.set(key, tail);
    void tail.then(() => {
      if (lanes.get(key) === tail) lanes.delete(key);
    });
    return next;
  }

  async function isRepo(dir: string): Promise<boolean> {
    if (!fs.existsSync(path.join(dir, '.git'))) return false;
    const r = await run(dir, ['rev-parse', '--show-toplevel']);
    return r.code === 0 && isTopLevel(dir, r.stdout);
  }

  /** git không commit được khi thiếu danh tính: chỉ cấp cho committer khi repo chưa có */
  async function committerEnv(dir: string): Promise<Record<string, string>> {
    const [email, name] = await Promise.all([run(dir, ['config', 'user.email']), run(dir, ['config', 'user.name'])]);
    const env: Record<string, string> = {};
    if (email.code !== 0 || !email.stdout.trim()) env.GIT_COMMITTER_EMAIL = 'aios@aios.local';
    if (name.code !== 0 || !name.stdout.trim()) env.GIT_COMMITTER_NAME = 'AIOS';
    return env;
  }

  return {
    isRepo,
    isRepoSync: (dir) => isTopLevel(dir, runSync(dir, ['rev-parse', '--show-toplevel'])),

    commit(dir, paths, message, author) {
      return serial(dir, async (): Promise<CommitResult> => {
        if (!(await isRepo(dir))) return { status: 'not-repo' };
        const files = [...new Set(paths)].filter(Boolean);
        if (!files.length) return { status: 'nothing' };
        const present = files.filter((p) => fs.existsSync(path.join(dir, p)));
        const gone = files.filter((p) => !present.includes(p));
        if (present.length) {
          const add = await run(dir, ['add', '--', ...present]);
          if (add.code !== 0) return { status: 'failed', error: add.stderr.trim() };
        }
        if (gone.length) {
          const rm = await run(dir, ['rm', '--cached', '--ignore-unmatch', '-q', '--', ...gone]);
          if (rm.code !== 0) return { status: 'failed', error: rm.stderr.trim() };
        }
        const changed = await run(dir, ['diff', '--cached', '--name-only', '-z', '--', ...files]);
        if (changed.code !== 0) return { status: 'failed', error: changed.stderr.trim() };
        const toCommit = changed.stdout.split('\0').filter(Boolean);
        if (!toCommit.length) return { status: 'nothing' };
        const env = await committerEnv(dir);
        // `commit -- <paths>` chỉ commit đúng các đường dẫn này, dù người dùng đang stage thứ khác
        const c = await run(dir, ['commit', '--no-verify', '-q', '-m', message.trim() || 'AIOS ghi ghi chú', `--author=${authorIdent(author)}`, '--', ...toCommit], env);
        if (c.code !== 0) return { status: 'failed', error: (c.stderr || c.stdout).trim().slice(0, 500) };
        const head = await run(dir, ['rev-parse', 'HEAD']);
        return head.code === 0 ? { status: 'committed', hash: head.stdout.trim() } : { status: 'failed', error: head.stderr.trim() };
      });
    },

    history(dir, relPath, limit = 20) {
      if (!isTopLevel(dir, runSync(dir, ['rev-parse', '--show-toplevel']))) return [];
      const n = Math.max(1, Math.min(200, Math.floor(limit)));
      const out = runSync(dir, ['log', `-n${n}`, '--format=%H%x1f%aI%x1f%an%x1f%s%x1e', '--', relPath]);
      if (!out) return [];
      return out
        .split('\x1e')
        .map((r) => r.trim())
        .filter(Boolean)
        .map((r) => {
          const [hash = '', at = '', a = '', msg = ''] = r.split('\x1f');
          return { hash, at, author: a, message: msg };
        });
    },

    contentBefore(dir, relPath, hash) {
      if (!HASH_RE.test(hash)) throw new Error('Mã commit không hợp lệ.');
      if (!isTopLevel(dir, runSync(dir, ['rev-parse', '--show-toplevel']))) throw new Error('Thư mục này chưa là kho git.');
      if (runSync(dir, ['cat-file', '-e', `${hash}^{commit}`]) === undefined) throw new Error(`Không có commit ${hash}.`);
      return runSync(dir, ['show', `${hash}^:${relPath}`]);
    },
  };
}

// ---------------------------------------------------------------- hàng đợi gộp commit

export interface CommitQueue {
  /** Xếp các đường dẫn vừa ghi ở `dir`; commit chung với mọi thứ ghi trong cửa sổ. */
  add(dir: string, paths: string[], message: string, author: string): void;
  /** Commit mọi thứ đang chờ, ngay (tắt máy, test). */
  flush(): Promise<void>;
  /** flush rồi thôi lên lịch */
  stop(): Promise<void>;
}

/** Một thông điệp cho nhiều lần ghi: giữ nguyên khi giống nhau, không thì tóm tắt mỗi dòng một thay đổi. */
export function combineMessages(messages: string[], count: number): string {
  const uniq = [...new Set(messages.map((m) => m.trim()).filter(Boolean))];
  if (uniq.length === 1) return uniq[0]!;
  const lines = uniq.slice(0, 50).map((m) => `- ${m.split('\n')[0]}`);
  if (uniq.length > 50) lines.push(`- … và ${uniq.length - 50} thay đổi khác`);
  return `AIOS ghi ${count} ghi chú\n\n${lines.join('\n')}`;
}

interface Pending {
  paths: Set<string>;
  messages: string[];
  authors: Set<string>;
  timer?: NodeJS.Timeout;
}

export function createCommitQueue(opts: { git: BrainGit; log: (msg: string) => void; windowMs?: number }): CommitQueue {
  const { git, log } = opts;
  const windowMs = opts.windowMs ?? 2000;
  const pending = new Map<string, Pending>();
  const inflight = new Set<Promise<unknown>>();
  let stopped = false;

  function track<T>(p: Promise<T>): Promise<T> {
    inflight.add(p);
    void p.then(() => inflight.delete(p), () => inflight.delete(p));
    return p;
  }

  async function commitPending(dir: string): Promise<void> {
    const p = pending.get(dir);
    if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    pending.delete(dir);
    if (!p.paths.size) return;
    const authors = [...p.authors];
    const r = await git.commit(dir, [...p.paths], combineMessages(p.messages, p.paths.size), authors.length === 1 ? authors[0]! : 'aios')
      .catch((e: unknown): CommitResult => ({ status: 'failed', error: e instanceof Error ? e.message : String(e) }));
    if (r.status === 'failed') {
      log(`brain: git commit lỗi (${r.error}); file đã ghi vẫn giữ, sẽ thử lại ở lần commit sau`);
      // giữ đường dẫn cho lần commit sau trong thư mục này
      const again = pending.get(dir) ?? { paths: new Set<string>(), messages: [], authors: new Set<string>() };
      for (const x of p.paths) again.paths.add(x);
      again.messages.push(...p.messages);
      for (const a of p.authors) again.authors.add(a);
      pending.set(dir, again);
    }
  }

  async function flush(): Promise<void> {
    await Promise.all([...pending.keys()].map((d) => track(commitPending(d))));
    while (inflight.size) await Promise.all([...inflight]);
  }

  return {
    add(dir, paths, message, author) {
      const p = pending.get(dir) ?? { paths: new Set<string>(), messages: [], authors: new Set<string>() };
      for (const x of paths) p.paths.add(x);
      p.messages.push(message);
      p.authors.add(author);
      pending.set(dir, p);
      if (!p.timer && !stopped) {
        p.timer = setTimeout(() => void track(commitPending(dir)), windowMs);
        p.timer.unref?.();
      }
    },
    flush,
    async stop() {
      stopped = true;
      await flush();
    },
  };
}

// Bảng settings (khoá → chuỗi) trên Postgres, đọc ĐỒNG BỘ từ bộ nhớ.
//
// Vì sao có bộ nhớ đệm: ~35 module đọc settings ở giữa mã đồng bộ (vd chọn bot, đọc token). Đổi hết sang async
// là kéo theo cả chuỗi gọi của từng module. Bảng nhỏ (vài trăm dòng) và AIOS chạy MỘT tiến trình trên máy, nên:
//   - khởi động: nạp cả bảng vào Map (loadSettings)
//   - đọc: lấy từ Map, không chạm DB
//   - ghi: đổi Map ngay (lần đọc sau thấy liền), rồi ghi xuống Postgres theo đúng thứ tự gọi (hàng đợi một luồng).
//     Lệnh ghi trả Promise: nơi gọi async nên `await` để biết lỗi; nơi đồng bộ bỏ qua thì lỗi vẫn được ghi log.
// Nếu sau này chạy nhiều tiến trình cùng lúc thì phải bỏ bộ nhớ đệm (mỗi tiến trình sẽ thấy bản cũ của nhau).
import type Database from 'better-sqlite3';
import { sql } from 'kysely';
import type { CorePg } from './core.js';

export interface Settings {
  /** Giá trị của khoá; không có thì null. */
  get(key: string): string | null;
  /** Mọi khoá bắt đầu bằng prefix, xếp theo khoá. */
  entries(prefix: string): { key: string; value: string }[];
  /** Ghi (value = null thì xoá). */
  set(key: string, value: string | null): Promise<void>;
  /** Xoá mọi khoá bắt đầu bằng prefix. */
  deletePrefix(prefix: string): Promise<void>;
  /** Chờ mọi lệnh ghi đang xếp hàng xong (tắt server, test). */
  flush(): Promise<void>;
}

type Writer = { put(key: string, value: string): Promise<void>; del(key: string): Promise<void>; delPrefix(prefix: string): Promise<void> };

function cached(map: Map<string, string>, writer: Writer | null, log: (m: string) => void): Settings {
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (what: string, op: () => Promise<void>): Promise<void> => {
    const run = queue.then(op);
    // Hàng đợi không dừng vì một lần ghi hỏng; lỗi trả cho nơi gọi và ghi log (nơi gọi đồng bộ không await).
    queue = run.catch((e) => {
      log(`[settings] ghi "${what}" xuống Postgres hỏng: ${e instanceof Error ? e.message : String(e)}`);
    });
    return run;
  };
  return {
    get: (key) => map.get(key) ?? null,
    entries: (prefix) =>
      [...map.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, value]) => ({ key, value })),
    set(key, value) {
      if (value === null) map.delete(key);
      else map.set(key, value);
      if (!writer) return Promise.resolve();
      return enqueue(key, () => (value === null ? writer.del(key) : writer.put(key, value)));
    },
    deletePrefix(prefix) {
      for (const k of [...map.keys()]) if (k.startsWith(prefix)) map.delete(k);
      if (!writer) return Promise.resolve();
      return enqueue(`${prefix}*`, () => writer.delPrefix(prefix));
    },
    flush: () => queue,
  };
}

/** Bản chỉ trong bộ nhớ (test). */
export function memorySettings(initial: Record<string, string> = {}): Settings {
  return cached(new Map(Object.entries(initial)), null, () => {});
}

/** Nạp cả bảng settings từ Postgres; ghi về sau đi xuống đúng bảng đó. */
export async function loadSettings(pg: CorePg, log: (m: string) => void = console.error): Promise<Settings> {
  const rows = await pg.selectFrom('settings').select(['key', 'value']).execute();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return cached(
    map,
    {
      put: async (key, value) => {
        await pg.insertInto('settings').values({ key, value }).onConflict((oc) => oc.column('key').doUpdateSet({ value })).execute();
      },
      del: async (key) => {
        await pg.deleteFrom('settings').where('key', '=', key).execute();
      },
      // LIKE với ký tự thoát để "_" và "%" trong prefix không thành ký tự đại diện.
      delPrefix: async (prefix) => {
        const pat = prefix.replace(/[\\%_]/g, (m) => `\\${m}`) + '%';
        await pg.deleteFrom('settings').where(sql<boolean>`key LIKE ${pat} ESCAPE '\\'`).execute();
      },
    },
    log,
  );
}

// ---------- tra theo db (như corePgOf) ----------

const byDb = new WeakMap<Database.Database, Settings>();

export function attachSettings(db: Database.Database, s: Settings): void {
  byDb.set(db, s);
}

/**
 * Settings gắn với db này (main.ts gắn bản Postgres). Đang chạy test mà chưa gắn thì dùng bản trong bộ nhớ riêng
 * cho db đó. Ngoài test mà chưa gắn → ném lỗi, không âm thầm ghi vào bộ nhớ rồi mất khi tắt máy.
 */
export function settingsOf(db: Database.Database): Settings {
  let s = byDb.get(db);
  if (s) return s;
  if (!process.env.VITEST) throw new Error('Chưa nạp settings từ Postgres (main.ts › openCoreRuntime).');
  s = memorySettings();
  byDb.set(db, s);
  return s;
}

/** Như `SELECT value FROM settings WHERE key = ?` cũ: có thì { value }, không thì undefined. */
export function settingRow(db: Database.Database, key: string): { value: string } | undefined {
  const v = settingsOf(db).get(key);
  return v === null ? undefined : { value: v };
}

// Idempotency-Key cho các lệnh ghi tiền/buổi/kho (docs/lenxy-smp/11-backend-postgres-s3.md mục 5).
//
// Hợp đồng chung cho cả hai backend:
//   - scope = operation chuẩn hoá do route đặt (vd "order.pay:<orderId>"), KHÔNG phải URL — alias /api/spa và
//     /api/v1/spa cùng một lệnh thì cùng scope.
//   - Lần đầu: giữ chỗ khoá TRƯỚC khi chạy nghiệp vụ, chạy xong lưu kết quả.
//   - Gọi lại cùng khoá, cùng người, cùng payload trong 24h → trả lại nguyên kết quả cũ (replay), không chạy lại.
//   - Cùng khoá nhưng khác payload → 422; khác người gọi → 409; lần trước còn đang chạy → 409.
// Postgres: giữ chỗ + nghiệp vụ + lưu kết quả nằm trong ĐÚNG MỘT transaction (nghiệp vụ hỏng thì chỗ giữ cũng huỷ).
// SQLite: một tiến trình, giữ chỗ trước bằng hàng status = 0; nghiệp vụ hỏng thì xoá chỗ giữ.
import type Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { inSpaTx, type SpaPg } from './pg.js';

export const IDEMPOTENCY_TTL_HOURS = 24;

export class SpaIdempotencyError extends Error {
  constructor(
    public code: 'idempotency_mismatch' | 'idempotency_conflict' | 'idempotency_in_progress',
    message: string,
    public status: 409 | 422,
  ) {
    super(message);
  }
}

export interface IdemRequest {
  scope: string;
  key: string;
  actorId: string;
  /** Thân request đã chuẩn hoá; băm để phát hiện dùng lại khoá cho payload khác. */
  payload: unknown;
}

export interface IdemResult<T> {
  body: T;
  replay: boolean;
}

export interface SpaIdempotency {
  /** Không có key → chạy thẳng run(). */
  run<T>(req: IdemRequest | null, run: () => Promise<T>): Promise<IdemResult<T>>;
}

/** JSON ổn định (khoá sắp xếp) để cùng payload luôn cùng hash. */
function stable(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(o[k])}`).join(',')}}`;
}
export const requestHash = (payload: unknown): string => createHash('sha256').update(stable(payload)).digest('hex');

function checkExisting(row: { actor_id: string | null; request_hash: string | null; status: number }, req: IdemRequest, hash: string): void {
  if (row.actor_id && row.actor_id !== req.actorId) {
    throw new SpaIdempotencyError('idempotency_conflict', 'Idempotency-Key này đã được người khác dùng.', 409);
  }
  if (row.request_hash && row.request_hash !== hash) {
    throw new SpaIdempotencyError('idempotency_mismatch', 'Idempotency-Key đã dùng cho một yêu cầu khác nội dung.', 422);
  }
  if (row.status === 0) throw new SpaIdempotencyError('idempotency_in_progress', 'Yêu cầu với khoá này đang được xử lý.', 409);
}

// ---------------------------------------------------------------- SQLite (legacy)

export function legacyIdempotency(db: Database.Database): SpaIdempotency {
  return {
    async run(req, run) {
      if (!req) return { body: await run(), replay: false };
      const hash = requestHash(req.payload);
      db.prepare(`DELETE FROM spa_idempotency WHERE key = ? AND scope = ? AND created_at < datetime('now', ?)`).run(
        req.key, req.scope, `-${IDEMPOTENCY_TTL_HOURS} hours`,
      );
      const claimed = db
        .prepare(`INSERT OR IGNORE INTO spa_idempotency (key, scope, status, response_json, actor_id, request_hash) VALUES (?, ?, 0, 'null', ?, ?)`)
        .run(req.key, req.scope, req.actorId, hash).changes === 1;
      if (!claimed) {
        const row = db
          .prepare('SELECT status, response_json, actor_id, request_hash FROM spa_idempotency WHERE key = ? AND scope = ?')
          .get(req.key, req.scope) as { status: number; response_json: string; actor_id: string | null; request_hash: string | null };
        checkExisting(row, req, hash);
        return { body: JSON.parse(row.response_json) as never, replay: true };
      }
      try {
        const body = await run();
        db.prepare('UPDATE spa_idempotency SET status = 200, response_json = ? WHERE key = ? AND scope = ?').run(
          JSON.stringify(body ?? null), req.key, req.scope,
        );
        return { body, replay: false };
      } catch (err) {
        db.prepare('DELETE FROM spa_idempotency WHERE key = ? AND scope = ? AND status = 0').run(req.key, req.scope);
        throw err;
      }
    },
  };
}

// ---------------------------------------------------------------- Postgres

export function pgIdempotency(db: SpaPg): SpaIdempotency {
  return {
    async run(req, run) {
      if (!req) return { body: await inSpaTx(db, () => run()), replay: false };
      const hash = requestHash(req.payload);
      return inSpaTx(db, async (trx) => {
        await sql`DELETE FROM spa_idempotency WHERE scope = ${req.scope} AND key = ${req.key}
                  AND created_at < now() - make_interval(hours => ${IDEMPOTENCY_TTL_HOURS})`.execute(trx);
        // Hai request cùng khoá: request đến sau CHỜ ở unique index đến khi request đầu commit/rollback.
        const ins = await sql<{ key: string }>`
          INSERT INTO spa_idempotency (scope, key, actor_id, request_hash, status, response_json)
          VALUES (${req.scope}, ${req.key}, ${req.actorId}, ${hash}, 0, 'null'::jsonb)
          ON CONFLICT (scope, key) DO NOTHING RETURNING key`.execute(trx);
        if (ins.rows.length === 0) {
          const row = await trx
            .selectFrom('spa_idempotency')
            .select(['status', 'response_json', 'actor_id', 'request_hash'])
            .where('scope', '=', req.scope)
            .where('key', '=', req.key)
            .executeTakeFirstOrThrow();
          checkExisting(row, req, hash);
          return { body: row.response_json as never, replay: true };
        }
        const body = await run();
        await trx
          .updateTable('spa_idempotency')
          .set({ status: 200, response_json: JSON.stringify(body ?? null) })
          .where('scope', '=', req.scope)
          .where('key', '=', req.key)
          .execute();
        return { body, replay: false };
      });
    },
  };
}

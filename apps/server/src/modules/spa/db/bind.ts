// Ghép bản Postgres của một lát cắt thành "store" async mà route dùng — một khuôn cho mọi lát cắt spa.
//
// Mỗi lát cắt có pg.ts: hàm f(x: SpaExec, ...args) → Promise<R>, gom vào một object <slice>PgImpl.
// Route chỉ thấy store: (...args) → Promise<R>; mỗi lệnh chạy trong inSpaTx.
import { inSpaTx, type SpaExec, type SpaPg } from './pg.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PgFn = (x: SpaExec, ...a: any[]) => Promise<any>;

/** Chữ ký store sinh từ bản Postgres: bỏ tham số SpaExec đầu tiên. */
export type StoreOf<M extends Record<string, PgFn>> = {
  [K in keyof M]: M[K] extends (x: SpaExec, ...a: infer A) => Promise<infer R> ? (...a: A) => Promise<R> : never;
};

/**
 * Bọc bản Postgres thành store. Mỗi lệnh gọi chạy trong inSpaTx: nếu đang ở trong một transaction (idempotency,
 * service gọi nhiều store) thì dùng lại transaction đó, không thì mở mới và tự retry khi gặp 40001/40P01.
 */
export function bindPg<M extends Record<string, PgFn>>(impl: M, db: SpaPg): StoreOf<M> {
  const out: Record<string, (...a: unknown[]) => Promise<unknown>> = {};
  for (const [k, f] of Object.entries(impl)) out[k] = (...a: unknown[]) => inSpaTx(db, (trx) => f(trx, ...a));
  return out as StoreOf<M>;
}

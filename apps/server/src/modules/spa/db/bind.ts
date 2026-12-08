// Ghép repo thành "store" async mà route dùng — một khuôn cho mọi lát cắt spa.
//
// Mỗi lát cắt có:
//   - repo.ts     bản SQLite đồng bộ hiện có: hàm f(db, ...args) → R
//   - pg.ts       bản Postgres:             hàm f(x: SpaExec, ...args) → Promise<R>   (CÙNG tên, CÙNG args, CÙNG R)
// Route chỉ thấy store: (...args) → Promise<R>. Đổi backend = đổi store, route không đổi.
//
// Kiểu PgImpl<M> buộc bản Postgres khớp chữ ký bản SQLite ở lúc biên dịch: thiếu hàm, sai tham số hay sai kiểu trả
// về đều là lỗi tsc, không phải lỗi lúc chạy.
import type Database from 'better-sqlite3';
import { inSpaTx, type SpaExec, type SpaPg } from './pg.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyFn = (...a: any[]) => any;
type LegacyFns = Record<string, AnyFn>;

/** Chữ ký store sinh từ chữ ký repo SQLite: bỏ tham số db đầu tiên, trả Promise. */
export type StoreOf<M extends LegacyFns> = {
  [K in keyof M]: M[K] extends (db: Database.Database, ...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never;
};

/** Chữ ký bản Postgres phải có: như repo SQLite, nhưng tham số đầu là SpaExec và trả Promise. */
export type PgImpl<M extends LegacyFns> = {
  [K in keyof M]: M[K] extends (db: Database.Database, ...a: infer A) => infer R ? (x: SpaExec, ...a: A) => Promise<Awaited<R>> : never;
};

/** Chọn đúng các hàm thuộc store từ module repo (module còn export hằng, class lỗi, helper…). */
export function pickFns<M extends Record<string, unknown>, K extends keyof M>(mod: M, keys: readonly K[]): Pick<M, K> {
  const out = {} as Pick<M, K>;
  for (const k of keys) {
    if (typeof mod[k] !== 'function') throw new Error(`Repo thiếu hàm ${String(k)}`);
    out[k] = mod[k];
  }
  return out;
}

/** Bọc repo SQLite đồng bộ thành store async. Hàm chạy đồng bộ ngay khi gọi, nên thứ tự lệnh giữ nguyên như cũ. */
export function bindLegacy<M extends LegacyFns>(fns: M, db: Database.Database): StoreOf<M> {
  const out: Record<string, AnyFn> = {};
  for (const [k, f] of Object.entries(fns)) out[k] = (...a: unknown[]) => Promise.resolve().then(() => f(db, ...a));
  return out as StoreOf<M>;
}

/**
 * Bọc bản Postgres thành store. Mỗi lệnh gọi chạy trong inSpaTx: nếu đang ở trong một transaction (idempotency,
 * service gọi nhiều store) thì dùng lại transaction đó, không thì mở mới và tự retry khi gặp 40001/40P01.
 */
export function bindPg<M extends LegacyFns>(impl: PgImpl<M>, db: SpaPg): StoreOf<M> {
  const out: Record<string, AnyFn> = {};
  for (const [k, f] of Object.entries(impl as Record<string, AnyFn>)) {
    out[k] = (...a: unknown[]) => inSpaTx(db, (trx) => f(trx, ...a));
  }
  return out as StoreOf<M>;
}

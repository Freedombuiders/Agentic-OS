import type { AiosDb } from './db.js';
import type { SpaStores } from './modules/spa/stores.js';

/** Thứ mọi tính năng dùng chung. main.ts tạo một lần và truyền vào route + vòng đời của từng tính năng. */
export interface ServerContext {
  db: AiosDb;
  /** Thư mục dữ liệu runtime (data/ ở gốc repo). Mỗi tính năng dùng thư mục con riêng: data/zalo, data/dream… */
  dataDir: string;
  log: (msg: string) => void;
  /** Nguồn dữ liệu module spa (Postgres, main.ts mở); lấy qua spaStoresFor(ctx). */
  spa?: SpaStores;
  /** Chỗ lưu đăng nhập Google (ba_*) + store đội ngũ cho Better Auth. */
  spaLogin?: import('./auth/better-auth.js').SpaLoginPg;
}

/** Một tính năng có tiến trình nền (Zalo daemon, lịch quét Dream 100…). */
export interface Feature {
  name: string;
  start(ctx: ServerContext): Promise<void> | void;
  stop(): Promise<void> | void;
}

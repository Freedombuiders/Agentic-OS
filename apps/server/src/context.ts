import type Database from 'better-sqlite3';

/** Thứ mọi tính năng dùng chung. main.ts tạo một lần và truyền vào route + vòng đời của từng tính năng. */
export interface ServerContext {
  db: Database.Database;
  /** Thư mục dữ liệu runtime (data/ ở gốc repo). Mỗi tính năng dùng thư mục con riêng: data/zalo, data/dream… */
  dataDir: string;
  log: (msg: string) => void;
}

/** Một tính năng có tiến trình nền (Zalo daemon, lịch quét Dream 100…). */
export interface Feature {
  name: string;
  start(ctx: ServerContext): Promise<void> | void;
  stop(): Promise<void> | void;
}

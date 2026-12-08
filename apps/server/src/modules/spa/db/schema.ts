// Kiểu bảng Postgres của spa cho Kysely.
// schema.gen.ts SINH TỰ ĐỘNG từ migration bằng `npm run spa:db -- types <postgres-url>`; đừng sửa tay.
// CI chạy `npm run spa:db -- verify <postgres-url>` để chặn trường hợp sửa migration mà quên sinh lại kiểu.
export type { DB as SpaPgDatabase } from './schema.gen.js';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Test spa dựng PGlite / schema Postgres riêng và chạy đủ migration cho mỗi file; chạy cả bộ song song có lúc
    // vượt 5 s / 10 s mặc định dù không có lỗi gì. Nâng trần để lỗi thật (sai số liệu) mới làm test đỏ.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});

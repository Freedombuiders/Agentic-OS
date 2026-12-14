// npm run seed:demo -w @aios/server            → nạp dữ liệu demo (chạy lại = làm mới)
// npm run seed:demo -w @aios/server -- --clear → gỡ sạch dữ liệu demo
import { openCliRuntime } from '../pg/open-cli.js';
import { clearDemo, seedDemo } from './seed.js';

const rt = await openCliRuntime();
try {
  if (process.argv.includes('--clear')) console.log('Đã gỡ dữ liệu demo:', (await clearDemo(rt.db)).removed);
  else console.log('Đã nạp dữ liệu demo:', await seedDemo(rt.db));
} finally {
  await rt.close();
}

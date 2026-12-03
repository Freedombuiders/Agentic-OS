// npm run seed:demo -w @aios/server            → nạp dữ liệu demo (chạy lại = làm mới)
// npm run seed:demo -w @aios/server -- --clear → gỡ sạch dữ liệu demo
import { openDb } from '../db.js';
import { clearDemo, seedDemo } from './seed.js';

const db = openDb();
if (process.argv.includes('--clear')) console.log('Đã gỡ dữ liệu demo:', clearDemo(db).removed);
else console.log('Đã nạp dữ liệu demo:', seedDemo(db));
db.close();

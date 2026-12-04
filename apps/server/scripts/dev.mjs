// `npm run dev` của server: tsx watch src/main.ts.
// Windows: tsx watch luôn đọc stdin (Enter = chạy lại). Dưới `concurrently` stdin là một pipe dùng chung, và khi tiến trình
// tsx cha đang chờ đọc pipe đó thì tiến trình server con kẹt ngay lúc nạp module: không in gì, không bao giờ mở cổng 4480.
// Nên trên Windows tsx chạy với stdin bỏ trống. macOS/Linux giữ stdin như cũ.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const cli = createRequire(import.meta.url).resolve('tsx/cli');
const child = spawn(process.execPath, [cli, 'watch', ...process.argv.slice(2)], {
  stdio: [process.platform === 'win32' ? 'ignore' : 'inherit', 'inherit', 'inherit'],
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));

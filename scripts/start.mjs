// Keep the inbox and GenBot available even if the optional SDK process exits.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function launch(workspace, args) {
  const cwd = fileURLToPath(new URL('../apps/' + workspace + '/', import.meta.url));
  return spawn(process.execPath, args, { cwd, stdio: 'inherit' });
}
const server = launch('server', ['dist/main.js']);
const agent = launch('care-agent', ['--env-file-if-exists=../../.env', 'dist/main.js']);
let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  server.kill(signal);
  agent.kill(signal);
}
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => stop(signal));
server.on('close', (code) => {
  process.exitCode = code ?? (stopping ? 0 : 1);
  stop('SIGTERM');
});
agent.on('close', (code) => {
  if (!stopping) console.error('[care-agent] Runner đã dừng (%s). Kiểm tra cấu hình trước khi dùng agent SDK.', code);
});

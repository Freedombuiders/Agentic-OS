// Chạy script Python trong venv của scrapers: stdin JSON vào, một JSON ra stdout, hết giờ thì giết cả cây tiến trình.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../env.js';
import { ScraperError } from './types.js';

export const VENV_DIR = path.join(ROOT, 'data/scrapers/venv');
// [BW] Windows: venv đặt python ở Scripts\python.exe thay vì bin/python.
export const VENV_PYTHON = path.join(VENV_DIR, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
export const SETUP_HINT = 'Chạy `npm run scrapers:setup` để cài môi trường cào.';

export function runPyScript<T>(script: string, input: object, timeoutMs: number, label: string, env: Record<string, string> = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const child = spawn(VENV_PYTHON, [script], {
      env: { ...process.env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', ...env }, // [BW] Windows: stdout cp1252 làm vỡ chữ Việt
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: true,
    });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const killTree = () => {
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
    }, timeoutMs);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr = (stderr + d).slice(-4000)));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(new ScraperError(`Không chạy được Python (${e.message}). ${SETUP_HINT}`, 'NOT_INSTALLED'));
    });
    child.on('close', () => {
      clearTimeout(timer);
      killTree();
      if (timedOut) return reject(new ScraperError(`Cào ${label} quá ${Math.round(timeoutMs / 1000)} giây, đã dừng.`, 'TIMEOUT'));
      try {
        resolve(JSON.parse(stdout) as T);
      } catch {
        const missing = /No module named|ModuleNotFoundError/.test(stderr);
        const tail = stderr.split('\n').slice(-3).join(' ').trim();
        reject(new ScraperError(`Cào ${label} thất bại, không đọc được kết quả.${missing ? ` ${SETUP_HINT}` : ''} ${tail}`.trim(), missing ? 'NOT_INSTALLED' : 'FAILED'));
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

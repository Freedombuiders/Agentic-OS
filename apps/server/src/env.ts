import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repo root (apps/server/src or apps/server/dist -> up three). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export function loadEnv(file: string = path.join(ROOT, '.env'), log: (m: string) => void = console.log): void {
  const example = path.join(path.dirname(file), '.env.example');
  if (!fs.existsSync(file) && fs.existsSync(example)) {
    try {
      fs.writeFileSync(file, fs.readFileSync(example), { flag: 'wx', mode: 0o600 });
      log(`Đã khởi tạo ${file} từ .env.example (cấu hình GenBot server riêng).`);
    } catch {
      /* ignore */
    }
  }
  try {
    process.loadEnvFile(file);
  } catch {
    /* no .env: defaults apply */
  }
  ensureEncryptionKey(file, log);
}

/**
 * Máy mới chưa có AIOS_ENCRYPTION_KEY thì tạo một khoá ngẫu nhiên và ghi thêm vào .env: thiếu khoá thì liên kết bot,
 * Zalo, key Composio, đăng nhập bằng mã đều lỗi. Dữ liệu đã mã hoá bằng khoá khác vốn không đọc được khi thiếu khoá đó,
 * nên tạo khoá mới không làm mất gì; muốn dùng lại dữ liệu cũ thì thay dòng này bằng khoá cũ.
 */
export function ensureEncryptionKey(file: string, log: (m: string) => void = console.log): void {
  if (process.env.AIOS_ENCRYPTION_KEY?.trim()) return;
  const key = crypto.randomBytes(32).toString('hex');
  try {
    const prev = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const sep = prev && !prev.endsWith('\n') ? '\n' : '';
    fs.writeFileSync(file, `${prev}${sep}# Tạo tự động lần chạy đầu. Giữ bí mật; mất khoá này thì các khoá đã lưu phải nhập lại.\nAIOS_ENCRYPTION_KEY=${key}\n`, { mode: 0o600 });
    process.env.AIOS_ENCRYPTION_KEY = key;
    log(`Chưa có AIOS_ENCRYPTION_KEY: đã tạo khoá mới và ghi vào ${file}.`);
  } catch (e) {
    log(`Chưa có AIOS_ENCRYPTION_KEY và không ghi được ${file} (${(e as Error).message}): các khoá bot/Zalo/Composio sẽ chưa lưu được.`);
  }
}

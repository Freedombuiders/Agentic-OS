import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cache = new Map<string, Promise<string | null>>();

// Only local images selected by the reference providers. Never fetch a URL from the caller.
async function resize(file: string): Promise<string | null> {
  const { stdout } = await run('magick', [
    '-limit', 'thread', '1', file + '[0]', '-auto-orient', '-thumbnail', '64x64^',
    '-gravity', 'center', '-extent', '64x64', '-strip', '-quality', '80', 'jpeg:-',
  ], { encoding: 'buffer', timeout: 1500, maxBuffer: 32768 });
  return 'data:image/jpeg;base64,' + stdout.toString('base64');
}

export async function thumbnail(file: string): Promise<string | null> {
  if (!/\.(png|jpe?g|webp|avif|gif)$/i.test(file)) return null;
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return null;
  const key = JSON.stringify([file, info.mtimeMs, info.size]);
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size >= 300) cache.delete(cache.keys().next().value!);
  const result = resize(file).catch(() => { cache.delete(key); return null; });
  cache.set(key, result);
  return result;
}

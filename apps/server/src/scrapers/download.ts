// Tải video (và phụ đề .vtt) bằng yt-dlp vào một thư mục. Dùng cho phân tích video của Dream 100.
import fs from 'node:fs';
import path from 'node:path';
import { ScraperError } from './types.js';

export type RunFn = (cmd: string, args: string[], opts?: { timeoutMs?: number; cwd?: string }) => Promise<{ code: number; stdout: string; stderr: string }>;

export interface DownloadOpts {
  /** Chiều cao tối đa (mặc định 480). */
  maxHeight?: number;
  /** Tải kèm phụ đề vi/en (mặc định true). */
  subs?: boolean;
  timeoutMs?: number;
  run: RunFn;
  which: (cmd: string) => Promise<boolean>;
}

export interface Downloaded {
  /** Đường dẫn file video. */
  file: string;
  /** Các file phụ đề .vtt (tiếng Việt xếp trước). */
  subtitles: string[];
}

/** Đối số yt-dlp cho một lần tải; hàm thuần để test. */
export function downloadArgs(dir: string, o: { maxHeight?: number; subs?: boolean }): string[] {
  const h = o.maxHeight ?? 480;
  const base = ['--ignore-config', '--no-cookies', '-f', `bv*[height<=${h}]+ba/b[height<=${h}]/worst`, '--merge-output-format', 'mp4', '-o', path.join(dir, 'v.%(ext)s')];
  return o.subs === false ? base : [...base, '--write-subs', '--write-auto-subs', '--sub-langs', 'vi.*,en.*,-live_chat', '--sub-format', 'vtt'];
}

export async function downloadVideo(url: string, dir: string, o: DownloadOpts): Promise<Downloaded> {
  if (!(await o.which('yt-dlp'))) throw new ScraperError('Máy chưa cài yt-dlp (brew install yt-dlp).', 'NOT_INSTALLED');
  const timeoutMs = o.timeoutMs ?? 5 * 60_000;
  const findVideo = () => fs.readdirSync(dir).find((f) => /^v\.(mp4|mkv|webm|mov)$/.test(f));
  let dl = await o.run('yt-dlp', [...downloadArgs(dir, o), url], { timeoutMs });
  // lần đầu kèm phụ đề có thể hỏng vì phụ đề; thử lại không phụ đề
  if ((dl.code !== 0 || !findVideo()) && o.subs !== false) dl = await o.run('yt-dlp', [...downloadArgs(dir, { ...o, subs: false }), url], { timeoutMs });
  const name = findVideo();
  if (dl.code !== 0 || !name) throw new ScraperError(`Không tải được video. ${dl.stderr.split('\n').filter(Boolean).pop() ?? ''}`.trim(), 'FAILED');
  const subtitles = fs.readdirSync(dir).filter((f) => f.endsWith('.vtt')).sort((a, b) => Number(/\.vi/.test(b)) - Number(/\.vi/.test(a))).map((f) => path.join(dir, f));
  return { file: path.join(dir, name), subtitles };
}

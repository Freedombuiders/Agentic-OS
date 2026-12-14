// Cổng chấm độ giống khuôn mặt: ChatGPT (qua Codex) xem ảnh chuẩn + ảnh cần chấm, trả điểm 0–10 và lỗi cụ thể.
// Dùng cho ảnh trong bộ ảnh nhân vật, ảnh khung đầu và khung hình trích từ clip. Ngưỡng ở settings `cast.judge_threshold`.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CAST_JUDGE_DEFAULT_THRESHOLD } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { runCodexText } from '../codex/image.js';
import { settingsOf } from '../pg/settings.js';

export interface FaceVerdict {
  score: number;
  samePerson: boolean;
  issues: string[];
}

export type TextRunner = (ctx: ServerContext, prompt: string, images: string[]) => Promise<string>;
export const defaultTextRunner: TextRunner = (ctx, prompt, images) => runCodexText(ctx, prompt, { images });

export const JUDGE_THRESHOLD_KEY = 'cast.judge_threshold';

export function judgeThreshold(ctx: ServerContext): number {
  const v = Number(settingsOf(ctx.db).get(JUDGE_THRESHOLD_KEY));
  return Number.isFinite(v) && v > 0 && v <= 10 ? v : CAST_JUDGE_DEFAULT_THRESHOLD;
}

export function judgePrompt(refCount: number, name: string): string {
  const refs = refCount === 1 ? 'Image 1 is' : `Images 1-${refCount} are`;
  return [
    `${refs} approved reference photos of one person (${name}). The LAST image is a new picture to check.`,
    'Judge only identity: is the person in the last image the same person as in the reference photos?',
    'Compare face shape, eyes, nose, mouth, eyebrows, skin tone, hairline and hair, age, build.',
    'Ignore clothing, pose, expression, lighting, background and camera angle unless they hide the face.',
    'Be strict about face proportions: image models tend to slim the face, sharpen the jaw, enlarge the eyes or smooth away fullness in the cheeks. A face that is noticeably slimmer, rounder, longer or more "beautified" than the references is a real difference: name it in issues and score at most 7.',
    'Use 9-10 only when you would bet the face proportions are identical, not merely similar.',
    'If there are several people in the last image, judge the one who best matches; if nobody matches, score low.',
    'Answer with ONLY one JSON object, no markdown: {"score": <0-10, 10 = certainly the same person>, "same_person": <true|false>, "issues": [<short English notes on what differs, empty if none>]}',
  ].join('\n');
}

/** Lấy JSON đầu tiên trong câu trả lời. Ném lỗi nếu không đọc được. */
export function parseVerdict(text: string): FaceVerdict {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('ChatGPT không trả điểm.');
  const j = JSON.parse(m[0]) as { score?: unknown; same_person?: unknown; issues?: unknown };
  const score = Math.max(0, Math.min(10, Number(j.score)));
  if (!Number.isFinite(score)) throw new Error('ChatGPT trả điểm không hợp lệ.');
  const issues = Array.isArray(j.issues) ? j.issues.filter((x): x is string => typeof x === 'string').map((s) => s.slice(0, 200)).slice(0, 6) : [];
  return { score, samePerson: j.same_person === true || (j.same_person === undefined && score >= CAST_JUDGE_DEFAULT_THRESHOLD), issues };
}

/** Chấm một ảnh so với 1–3 ảnh chuẩn. */
export async function judgeFace(ctx: ServerContext, refs: string[], candidate: string, name: string, run: TextRunner = defaultTextRunner): Promise<FaceVerdict> {
  const use = refs.filter((f) => fs.existsSync(f)).slice(0, 3);
  if (!use.length) throw new Error('Chưa có ảnh chuẩn để so.');
  if (!fs.existsSync(candidate)) throw new Error('Không thấy ảnh cần chấm.');
  return parseVerdict(await run(ctx, judgePrompt(use.length, name), [...use, candidate]));
}

/** Trích khung hình tại các tỉ lệ thời lượng (0.1, 0.5, 0.9) bằng ffmpeg. Trả các file png tạm. */
export function extractFrames(video: string, at: number[] = [0.1, 0.5, 0.9]): { files: string[]; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aios-judge-'));
  const cleanup = () => fs.rmSync(dir, { recursive: true, force: true });
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], { encoding: 'utf8' });
  const dur = Number(probe.stdout?.trim());
  if (!Number.isFinite(dur) || dur <= 0) {
    cleanup();
    throw new Error('Không đọc được thời lượng clip (cần ffmpeg/ffprobe).');
  }
  const files: string[] = [];
  at.forEach((p, i) => {
    const out = path.join(dir, `f${i}.png`);
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', (dur * p).toFixed(2), '-i', video, '-frames:v', '1', out]);
    if (fs.existsSync(out)) files.push(out);
  });
  return { files, cleanup };
}

/** Chấm một clip: điểm thấp nhất trong các khung trích ra. */
export async function judgeClip(ctx: ServerContext, refs: string[], video: string, name: string, run: TextRunner = defaultTextRunner): Promise<FaceVerdict & { frames: number[] }> {
  const { files, cleanup } = extractFrames(video);
  try {
    if (!files.length) throw new Error('Không trích được khung hình nào từ clip.');
    const verdicts: FaceVerdict[] = [];
    for (const f of files) verdicts.push(await judgeFace(ctx, refs, f, name, run));
    const worst = verdicts.reduce((a, b) => (b.score < a.score ? b : a));
    return { ...worst, frames: verdicts.map((v) => v.score) };
  } finally {
    cleanup();
  }
}

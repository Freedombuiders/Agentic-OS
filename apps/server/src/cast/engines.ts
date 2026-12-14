// Hai model tạo ảnh của bộ ảnh nhân vật và thư viện bối cảnh (anh Hoàng chốt 14/12/2026):
// - chatgpt: Codex CLI, tool image_gen của gói ChatGPT (model mới nhất gói cấp). Nhận nhiều ảnh tham chiếu.
// - nano-banana-3: Google Flow qua flow-mcp, bỏ trống model để Flow dùng Nano Banana mới nhất. 0 credit, tối đa 3 tham chiếu.
import fs from 'node:fs';
import { FLOW_MAX_REFERENCES, type CastImageEngine } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { runCodexImage } from '../codex/image.js';
import { flowCall } from '../flow/engine.js';
import { settingsOf } from '../pg/settings.js';

export type ImageAspect = '3:4' | '9:16' | '16:9' | '1:1';
export type ImageEngineRunner = (ctx: ServerContext, engine: CastImageEngine, prompt: string, refs: string[], aspect: ImageAspect) => Promise<{ file: string; cleanup: () => void }>;

export const ENGINE_KEY = 'cast.image_engine';

/** Model mặc định cho bộ ảnh nhân vật (settings `cast.image_engine`), mặc định chatgpt. */
export function defaultEngine(ctx: ServerContext): CastImageEngine {
  return settingsOf(ctx.db).get(ENGINE_KEY) === 'nano-banana-3' ? 'nano-banana-3' : 'chatgpt';
}

interface FlowJob { id: string; status: string; files?: string[]; error?: string | null; note?: string | null }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Một ảnh Nano Banana 3 qua flow-mcp: xếp việc rồi chờ (Flow nghỉ 25–70 giây giữa các lần tạo). */
export async function flowImage(prompt: string, refs: string[], aspect: ImageAspect, timeoutMs = 15 * 60_000): Promise<string> {
  const q = await flowCall<{ jobs: FlowJob[] }>('generate', {
    project: 'aios-cast',
    scenes: [{ type: 'image', prompt, aspect_ratio: aspect, ...(refs.length ? { reference_images: refs.slice(0, FLOW_MAX_REFERENCES) } : {}) }],
  });
  const id = q.jobs[0]?.id;
  if (!id) throw new Error('Flow không nhận việc tạo ảnh.');
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const w = await flowCall<{ finished: boolean; jobs: FlowJob[] }>('wait', { job_ids: [id], timeout_seconds: 60 }, 90_000);
    const j = w.jobs[0];
    if (w.finished && j) {
      const file = j.files?.find((f) => /\.(png|jpe?g|webp)$/i.test(f) && fs.existsSync(f));
      if (j.status === 'done' && file) return file;
      throw new Error(`Flow không tạo được ảnh: ${j.error ?? j.note ?? j.status}`);
    }
    await sleep(1000);
  }
  throw new Error('Flow tạo ảnh quá lâu (15 phút). Việc có thể vẫn chạy, xem ở Flow Studio.');
}

export const defaultImageRunner: ImageEngineRunner = async (ctx, engine, prompt, refs, aspect) => {
  if (engine === 'nano-banana-3') return { file: await flowImage(prompt, refs, aspect), cleanup: () => {} };
  const shape = aspect === '16:9' ? 'Horizontal 16:9 frame (1536x1024).' : aspect === '9:16' ? 'Vertical 9:16 frame (1024x1536).' : aspect === '1:1' ? 'Square frame (1024x1024).' : 'Vertical 3:4 frame (1024x1536).';
  return await runCodexImage(ctx, `Use the image generation tool to make ONE image. ${prompt} ${shape} Do not ask questions; just generate the image.`, { images: refs });
};

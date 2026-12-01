// Đồ dùng cho test của "Theo dõi chuyên gia": ctx SQLite bộ nhớ + Kho kiến thức tạm, nguồn giả, fetch giả. Không dùng ở code chạy thật.
import { createCipher } from '../crypto.js';
import { makeKit, type Kit } from '../brain/testkit.js';
import type { BotRunResult } from '../bots/service.js';
import type { AccountRow, Platform } from './people.js';
import { getExpertsService, type ExpertsDeps, type ExpertsService } from './service.js';
import type { ExpertPostIn, ExpertSource, FetchResult } from './sources.js';

export const H = 3_600_000;
export const D = 24 * H;
export const NOW = Date.UTC(2026, 10, 29, 0, 30); // 07:30 ở Hà Nội
export const DAY = '2026-11-29';

export interface ExpertsKit extends Kit {
  svc: ExpertsService;
  bot: { calls: { system: string; prompt: string }[]; answer: () => BotRunResult };
}

export function makeExpertsKit(deps: ExpertsDeps = {}): ExpertsKit {
  const kit = makeKit();
  const bot: ExpertsKit['bot'] = { calls: [], answer: () => ({ ok: true, text: '{}', botName: 'Bot thử' }) };
  // đăng ký làm dịch vụ của ctx này để routes (getExpertsService) dùng đúng bản giả
  const svc = getExpertsService(kit.ctx, {
    cipher: createCipher('khoa-thu'),
    now: () => NOW,
    runBot: async (input) => { bot.calls.push(input); return bot.answer(); },
    ...deps,
  });
  return { ...kit, svc, bot };
}

/** Một bài như nguồn trả về. */
export function post(nativeId: string, over: Partial<ExpertPostIn> = {}): ExpertPostIn {
  return {
    nativeId, kind: 'post', url: `https://x.com/a/status/${nativeId}`, title: null, text: `bài ${nativeId}`, ref: null,
    postedAt: null, engagement: 100, metrics: { likes: 100 }, ...over,
  };
}

/** Nguồn trả lời từ bảng handle → bài (hoặc lỗi). Ghi lại các handle đã hỏi. */
export function fakeSource(platform: Platform, answers: Record<string, ExpertPostIn[] | Error>, extra: Partial<FetchResult> = {}): ExpertSource & { asked: string[] } {
  const asked: string[] = [];
  return {
    platform,
    asked,
    async fetch(a: Pick<AccountRow, 'platform' | 'handle'>) {
      asked.push(a.handle);
      const r = answers[a.handle];
      if (r instanceof Error) throw r;
      return { posts: r ?? [], source: platform === 'github' ? 'api' : 'treg', costUsd: 0, costUnknown: false, ...extra };
    },
  };
}

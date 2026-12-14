// Chọn mô hình: Anthropic và OpenRouter, key lấy từ env (theo cách packages/ai/src/core/factory.ts của Rocket chat).
// CARE_AGENT_MODELS là danh sách thử lần lượt, dạng "anthropic:claude-sonnet-5-5,openrouter:anthropic/claude-sonnet-5.5".
// Mô hình đầu lỗi trước khi kịp chạy (thiếu key, lỗi mạng, 5xx…) thì thử mô hình sau; đã chạy công cụ thì không thử lại
// (agent.ts lo phần đó). Bỏ trống: có ANTHROPIC_API_KEY thì Anthropic trước, có OPENROUTER_API_KEY thì OpenRouter sau.
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import type { LanguageModel } from 'ai';

export type Provider = 'anthropic' | 'openrouter';
export interface ModelSpec { provider: Provider; model: string }

export const DEFAULT_MODELS: Record<Provider, string> = {
  anthropic: 'claude-sonnet-5-5',
  openrouter: 'anthropic/claude-sonnet-5.5',
};
const KEY_ENV: Record<Provider, string> = { anthropic: 'ANTHROPIC_API_KEY', openrouter: 'OPENROUTER_API_KEY' };

export function parseModels(raw: string | undefined, env: NodeJS.ProcessEnv = process.env): ModelSpec[] {
  const list = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s): ModelSpec => {
    const i = s.indexOf(':');
    const provider = (i < 0 ? s : s.slice(0, i)).trim() as Provider;
    if (provider !== 'anthropic' && provider !== 'openrouter') throw new Error(`CARE_AGENT_MODELS: nhà cung cấp lạ "${provider}" (chỉ anthropic, openrouter).`);
    return { provider, model: (i < 0 ? '' : s.slice(i + 1).trim()) || DEFAULT_MODELS[provider] };
  });
  if (list.length) return list;
  const auto: ModelSpec[] = [];
  if (env.ANTHROPIC_API_KEY?.trim()) auto.push({ provider: 'anthropic', model: DEFAULT_MODELS.anthropic });
  if (env.OPENROUTER_API_KEY?.trim()) auto.push({ provider: 'openrouter', model: DEFAULT_MODELS.openrouter });
  return auto;
}

export const hasKey = (p: Provider, env: NodeJS.ProcessEnv = process.env) => !!env[KEY_ENV[p]]?.trim();
export const missingKeyMessage = (p: Provider) => `Thiếu ${KEY_ENV[p]} trong .env.`;

export function createModel(spec: ModelSpec, env: NodeJS.ProcessEnv = process.env): LanguageModel {
  const apiKey = env[KEY_ENV[spec.provider]]?.trim();
  if (!apiKey) throw new Error(missingKeyMessage(spec.provider));
  // Không để gói tự đọc ANTHROPIC_BASE_URL: Claude Code trên máy đặt biến này không kèm /v1, gói sẽ gọi sai đường.
  if (spec.provider === 'anthropic') return createAnthropic({ apiKey, baseURL: env.CARE_AGENT_ANTHROPIC_BASE_URL?.trim() || 'https://api.anthropic.com/v1' })(spec.model);
  return createOpenRouter({ apiKey, headers: { 'X-Title': 'AIOS care agent' } })(spec.model);
}

export const label = (s: ModelSpec) => `${s.provider}:${s.model}`;

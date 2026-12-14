import { z } from 'zod';

export const GenbotHealthSchema = z.object({
  baseUrl: z.string(),
  reachable: z.boolean(),
  error: z.string().optional(),
});

export const HealthResponseSchema = z.object({
  ok: z.boolean(),
  version: z.string(),
  genbot: GenbotHealthSchema,
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const GenbotFrameInfoSchema = z.object({
  running: z.boolean(),
  frameUrl: z.string().nullable(),
  reason: z.string().optional(),
});
export type GenbotFrameInfo = z.infer<typeof GenbotFrameInfoSchema>;

export const BotRoleSchema = z.enum(['cskh', 'noi-dung', 'tro-ly']);
export type BotRole = z.infer<typeof BotRoleSchema>;

export const BotSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: BotRoleSchema,
  botId: z.string(),
  baseUrl: z.string(),
  hasKey: z.boolean(),
  keyLast4: z.string().nullable(),
  maxRunsDay: z.number().int(),
  paused: z.boolean().default(false),
  runsToday: z.number().int().default(0),
});
export type Bot = z.infer<typeof BotSchema>;

const BotIdField = z.string().trim().regex(/^[\w-]{1,128}$/, 'bot_id chỉ gồm chữ, số, "_" và "-"');
export const BotCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên bot').max(80),
  role: BotRoleSchema,
  botId: BotIdField,
  baseUrl: z.string().trim().max(300).default(''),
  maxRunsDay: z.number().int().min(1).max(5000).default(50),
  key: z.string().trim().min(1).max(500).optional(),
});
export type BotCreateInput = z.infer<typeof BotCreateSchema>;
export const BotUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  role: BotRoleSchema,
  botId: BotIdField,
  baseUrl: z.string().trim().max(300),
  maxRunsDay: z.number().int().min(1).max(5000),
  paused: z.boolean(),
}).partial();
export type BotUpdateInput = z.infer<typeof BotUpdateSchema>;
export const BotKeySchema = z.object({ key: z.string().trim().min(1, 'Dán khoá Bot API').max(500) });
export const BotSettingsSchema = z.object({ baseUrl: z.string().trim().min(1).max(300) });
export type BotSettings = z.infer<typeof BotSettingsSchema>;
export const BotTestResultSchema = z.object({ ok: z.boolean(), message: z.string() });
export type BotTestResult = z.infer<typeof BotTestResultSchema>;

export * from './zalo.js';
export * from './care.js';
export * from './dream.js';
export * from './agent-tasks.js';
export * from './marketing.js';
export * from './products.js';
export * from './brain.js';
export * from './learn.js';
export * from './crm.js';
export * from './composio.js';
export * from './mkt-insights.js';
export * from './mkt-analysis.js';
export * from './mkt-channel.js';
export * from './content-audit.js';
export * from './content.js';
export * from './marketing-workspace.js';
export * from './zalo-outreach.js';
export * from './studio.js';
export * from './flow.js';
export * from './kane.js';
export * from './channels.js';
export * from './jarvis.js';
export * from './connections.js';
export * from './ke-toan.js';
export * from './memory.js';
export * from './brain-layout.js';
export * from './cast.js';
export * from './kol-growth.js';
export * from './brain-records.js';
export * from './storyboard.js';
export * from './publish.js';
export * from './niches.js';

// Lenxy SMP (module spa)
export * from './spa/index.js';

// Tên hiển thị của app
export * from './branding.js';
export * from './cast-refs.js';
export * from './refs.js';
export * from './ugc.js';
export * from './video-templates.js';
export * from './video-library.js';

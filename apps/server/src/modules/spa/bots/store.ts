// Đội bot Spa — store cho phần dữ liệu spa (cài đặt, khách nhắc trong lời giao việc, nhật ký).
// Bảng AIOS `bots`, `agent_tasks` đọc ctx.db ở team.ts.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { botPgImpl } from './pg.js';

export const BOT_OPS = ['getBotSettings', 'saveBotSettings', 'updateBotSettings', 'botCustomer', 'auditBot'] as const;

export type BotOps = typeof botPgImpl;
export type SpaBotStore = StoreOf<BotOps>;

export const pgBotStore = (pg: SpaPg): SpaBotStore => bindPg(botPgImpl, pg);

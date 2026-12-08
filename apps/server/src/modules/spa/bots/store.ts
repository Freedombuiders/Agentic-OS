// Đội bot Spa — store cho phần dữ liệu spa (cài đặt, khách nhắc trong lời giao việc, nhật ký).
// Bảng AIOS `bots`, `agent_tasks` vẫn đọc SQLite ctx.db ở team.ts (adapter hai nguồn, chỉ đọc).
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './repo.js';
import { botPgImpl } from './pg.js';

export const BOT_OPS = ['getBotSettings', 'saveBotSettings', 'updateBotSettings', 'botCustomer', 'auditBot'] as const;

export type BotOps = Pick<typeof repo, (typeof BOT_OPS)[number]>;
export type SpaBotStore = StoreOf<BotOps>;

export const legacyBotStore = (db: Database.Database): SpaBotStore => bindLegacy(pickFns(repo, BOT_OPS), db);
export const pgBotStore = (pg: SpaPg): SpaBotStore => bindPg<BotOps>(botPgImpl, pg);

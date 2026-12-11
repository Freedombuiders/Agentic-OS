// Dùng chung cho test của Kho kiến thức: ctx với Postgres bộ nhớ (PGlite), dataDir và thư mục kiến thức tạm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';
import { addBotRow, patchAllBots } from '../bots/testkit.js';

export interface Kit {
  ctx: ServerContext;
  dataDir: string;
  /** thư mục kiến thức "chinh" */
  dir: string;
  write(rel: string, content: string): void;
  cleanup(): Promise<void>;
}

export function makeKit(): Kit {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-brain-')));
  const dataDir = path.join(base, 'data');
  const dir = path.join(base, 'kho');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'brain.yaml'), YAML.stringify({ folders: [{ id: 'chinh', name: 'Kho chính', path: dir }] }));
  const ctx: ServerContext = { db: openDb(':memory:'), dataDir, log: () => {} };
  return {
    ctx,
    dataDir,
    dir,
    write(rel, content) {
      const abs = path.join(dir, ...rel.split('/'));
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content);
    },
    async cleanup() {
      await ctx.db.close();
      fs.rmSync(base, { recursive: true, force: true });
    },
  };
}

export function addBot(ctx: ServerContext, id: string, name = id): void {
  addBotRow(ctx.db, { id: id, name: name, role: 'cskh', bot_id: `b-${id}`, base_url: 'http://127.0.0.1:8800', key_cipher: null, key_last4: null, max_runs_day: 50, paused: 0 });
}

export async function until(fn: () => boolean | Promise<boolean>, ms = 8000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return await fn();
}

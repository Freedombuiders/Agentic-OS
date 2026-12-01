// Dùng chung cho test của Kho kiến thức: ctx với SQLite bộ nhớ, dataDir và thư mục kiến thức tạm.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import type { ServerContext } from '../context.js';
import { openDb } from '../db.js';

export interface Kit {
  ctx: ServerContext;
  dataDir: string;
  /** thư mục kiến thức "chinh" */
  dir: string;
  write(rel: string, content: string): void;
  cleanup(): void;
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
    cleanup() {
      ctx.db.close();
      fs.rmSync(base, { recursive: true, force: true });
    },
  };
}

export function addBot(ctx: ServerContext, id: string, name = id): void {
  ctx.db.prepare('INSERT INTO bots (id,name,role,bot_id,base_url,key_cipher,key_last4,max_runs_day,paused) VALUES (?,?,?,?,?,?,?,?,0)').run(id, name, 'cskh', `b-${id}`, 'http://127.0.0.1:8800', null, null, 50);
}

export async function until(fn: () => boolean, ms = 8000): Promise<boolean> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return fn();
}

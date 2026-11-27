import { bindTestContext } from './context.js';
import type { ModuleContext } from '../../../src/modules/sdk.js';
import { readdirSync, readFileSync } from 'node:fs';
import { _initTestDatabase as init, getDb } from '../../../src/modules/compat/db.js';
export function _initTestDatabase(path = ':memory:'): void {
 init(path);
 const settings = new Map<string, unknown>();
 bindTestContext({ db: getDb(), settings: { get: (k: string, fallback: unknown) => settings.get(k) ?? fallback, set: (k: string, v: unknown) => { settings.set(k, v); } } } as unknown as ModuleContext);
 const dir = new URL('../migrations/', import.meta.url);
 for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) getDb().exec(readFileSync(new URL(f, dir), 'utf8'));
}

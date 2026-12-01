// Test helpers for the experts server: a module context on the sample brain, the module's migrations, fake agent
// turns, a record of attention items, and fake sources. Not imported by production code.
import fs from 'node:fs';
import path from 'node:path';
import type { AppDeps } from '../../../src/core/deps.js';
import { createModuleContext } from '../../../src/modules/context.js';
import type { LeanRunInput, LeanRunResult, ModuleContext, ModuleManifest } from '../../../src/modules/sdk.js';
import { createTestHarness, type TestHarness } from '../../../src/modules/test-deps.js';
import { createNotes } from '../../../src/shared/notes.js';
import { REPO_ROOT, sampleBrain, testLog } from '../../../src/shared/test-kit.js';
import type { AccountRow, Platform } from './people.js';
import type { ExpertPost, ExpertSource, FetchResult } from './sources.js';

export const FOLDER = 'cong-ty-b';

export interface ExpertsKit {
  h: TestHarness;
  ctx: ModuleContext;
  brainRoot: string;
  settings: Map<string, unknown>;
  lean: { calls: LeanRunInput[]; answer: (input: LeanRunInput) => string; ok: boolean };
  attention: { raised: Array<{ key: string; title: string; link?: string }>; resolved: string[] };
  provides: Map<string, unknown>;
  read(rel: string): string | null;
  cleanup(): void;
}

export function makeExpertsKit(): ExpertsKit {
  const h = createTestHarness();
  const sb = sampleBrain(h.deps.db);
  const brainRoot = path.join(sb.root, 'brain');
  const deps = h.deps as AppDeps & { brain: AppDeps['brain']; notes: AppDeps['notes'] };
  deps.brain = sb.brain;
  deps.notes = createNotes({ brain: sb.brain, canRead: () => true, canWrite: () => true, log: testLog, bus: deps.bus });
  const dir = path.join(REPO_ROOT, 'modules', 'experts');
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'module.json'), 'utf8')) as ModuleManifest;
  const settings = new Map<string, unknown>();
  const provides = new Map<string, unknown>();
  const base = createModuleContext(deps, manifest, dir, { stops: new Set() }, {
    settings: { all: () => ({}), patch() {} } as never,
    provides: (id: string) => provides.get(id) as never,
    isEnabled: () => true,
  });
  const lean: ExpertsKit['lean'] = { calls: [], answer: () => '{}', ok: true };
  const attention: ExpertsKit['attention'] = { raised: [], resolved: [] };
  const ctx = {
    ...base,
    settings: { get: (k: string, fb?: unknown) => (settings.has(k) ? settings.get(k) : fb), set: (k: string, v: unknown) => void settings.set(k, v), all: () => Object.fromEntries(settings) },
    attention: { raise: (i: { key: string; title: string; link?: string }) => void attention.raised.push(i), resolve: (k: string) => void attention.resolved.push(k) },
    modules: { get: (id: string) => provides.get(id) as never, isEnabled: (id: string) => provides.has(id) },
    agents: {
      list: () => [{ id: 'main', name: 'Main', enabled: true }] as never,
      get: (id: string) => (id === 'main' ? ({ id: 'main', name: 'Main' } as never) : undefined),
      attachments: () => ({ images: false, documents: false }),
      runLean: async (input: LeanRunInput): Promise<LeanRunResult> => {
        lean.calls.push(input);
        return lean.ok
          ? { ok: true, output: lean.answer(input), taskId: lean.calls.length, runId: 1 }
          : { ok: false, output: '', taskId: lean.calls.length, runId: 1, error: 'hết hạn mức' };
      },
    },
  } as unknown as ModuleContext;
  for (const f of fs.readdirSync(path.join(dir, 'migrations')).sort()) h.deps.db.exec(fs.readFileSync(path.join(dir, 'migrations', f), 'utf8'));
  return {
    h, ctx, brainRoot, settings, lean, attention, provides,
    read: (rel) => {
      const p = path.join(brainRoot, FOLDER, rel);
      return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    },
    cleanup: () => h.cleanup(),
  };
}

export const H = 3_600_000;
export const D = 24 * H;

/** A post as a source returns it. */
export function post(nativeId: string, over: Partial<ExpertPost> = {}): ExpertPost {
  return {
    nativeId, kind: 'post', url: `https://x.com/a/status/${nativeId}`, title: null, text: `bài ${nativeId}`, ref: null,
    postedAt: null, engagement: 100, metrics: { likes: 100 }, ...over,
  };
}

/** A source that answers from a map handle → posts (or an error). Records the handles asked. */
export function fakeSource(platform: Platform, answers: Record<string, ExpertPost[] | Error>, extra: Partial<FetchResult> = {}): ExpertSource & { asked: string[] } {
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

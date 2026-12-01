// Architecture guards that keep module boundaries true for licensing and security:
//  1. Nothing outside modules/zalo imports modules/zalo (AGPL-3.0-only). Other code reaches Zalo only through the
//     care-kit contract (modules/_lib/care-kit) that zalo implements and registers with care at runtime.
//  2. Every integration a module reads through ctx.integrations is declared in its module.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKIP = new Set(['node_modules', 'dist', 'data', 'workspaces', '.git', 'test-results', 'playwright-report']);
const CODE = /\.(ts|tsx|mts|cts|js|mjs|cjs|jsx)$/;

function* walk(dir: string): Generator<string> {
  let ents: fs.Dirent[];
  try {
    ents = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of ents) {
    if (SKIP.has(e.name)) continue;
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(abs);
    else if (e.isFile() && CODE.test(e.name)) yield abs;
  }
}

/** Every module specifier in a file: static imports/exports, import(), require(), import.meta.glob(), vi.mock(). */
export function specifiers(text: string): string[] {
  const out: string[] = [];
  const res = [
    /\b(?:import|export)\s[^'"`;]*?\sfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]/g,
    /\bimport\.meta\.glob(?:<[^>]*>)?\s*\(\s*['"]([^'"]+)['"]/g,
    /\bvi\.(?:mock|importActual)\s*(?:<[^>]*>)?\(\s*['"]([^'"]+)['"]/g,
  ];
  for (const re of res) for (const m of text.matchAll(re)) out.push(m[1]!);
  return out;
}

function resolveSpec(fromFile: string, spec: string): string | null {
  if (spec.startsWith('@modules/')) return path.join(ROOT, 'modules', spec.slice('@modules/'.length));
  if (spec.startsWith('.')) return path.resolve(path.dirname(fromFile), spec);
  if (spec.startsWith('/')) return path.join(ROOT, spec);
  return null;
}

const ZALO = path.join(ROOT, 'modules', 'zalo');
const inside = (p: string, dir: string) => p === dir || p.startsWith(dir + path.sep);

describe('module boundaries', () => {
  it('reads import specifiers of every form', () => {
    const src = `import a from '../x';\nexport { b } from "./y";\nimport './side';\nconst c = await import('./z');\nrequire('./r');\nimport.meta.glob<{ d: 1 }>('@modules/*/web/index.tsx');\nvi.mock('../../zalo/server/a.js');`;
    expect(specifiers(src)).toEqual(expect.arrayContaining(['../x', './y', './side', './z', './r', '@modules/*/web/index.tsx', '../../zalo/server/a.js']));
  });

  it('no file outside modules/zalo imports from modules/zalo', () => {
    const offenders: string[] = [];
    for (const top of ['src', 'web', 'modules', 'scripts', 'e2e', 'cloud', 'mobile', 'packages', 'test-fixtures']) {
      for (const file of walk(path.join(ROOT, top))) {
        if (inside(file, ZALO)) continue;
        const text = fs.readFileSync(file, 'utf8');
        if (!/zalo/i.test(text)) continue;
        for (const spec of specifiers(text)) {
          const target = resolveSpec(file, spec);
          if (target && inside(target, ZALO)) offenders.push(`${path.relative(ROOT, file)} -> ${spec}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('every integration a module reads is declared in its module.json', () => {
    const missing: string[] = [];
    const modulesDir = path.join(ROOT, 'modules');
    for (const id of fs.readdirSync(modulesDir)) {
      const manifestFile = path.join(modulesDir, id, 'module.json');
      if (!fs.existsSync(manifestFile)) continue;
      const declared = new Set((JSON.parse(fs.readFileSync(manifestFile, 'utf8')) as { integrations?: string[] }).integrations ?? []);
      for (const file of walk(path.join(modulesDir, id))) {
        if (/\.test\.tsx?$|test-kit|test-util/.test(file)) continue;
        const text = fs.readFileSync(file, 'utf8');
        const re = /\b(?:loadIntegrationValues|integrations\.(?:values|read))\(\s*['"]([a-z0-9-]+)['"]/g;
        for (const m of text.matchAll(re)) if (!declared.has(m[1]!)) missing.push(`${id}: ${m[1]} (${path.relative(ROOT, file)})`);
        if (/\bintegrations\.treg\(\)/.test(text) && !declared.has('treg')) missing.push(`${id}: treg (${path.relative(ROOT, file)})`);
      }
    }
    expect(missing).toEqual([]);
  });
});

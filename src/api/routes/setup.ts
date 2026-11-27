// First-run wizard and the slim edition's default modules (src/setup/wizard.ts, src/setup/default-modules.ts).
import fs from 'node:fs';
import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppDeps } from '../../core/deps.js';
import { adminServices } from '../../shared/admin-services.js';
import { readDefaultModulesState, seedDefaultModules } from '../../setup/default-modules.js';
import { realDoctorEnv, runDoctor, type Check } from '../../setup/doctor.js';
import { COMPANY_QUESTIONS, companyFolder, companyNotes, readWizard, setStep, WIZARD_STEPS, writeWizard } from '../../setup/wizard.js';
import { badRequest } from '../errors.js';
import { body } from '../util.js';

export interface SetupRouteOptions {
  /** `aios doctor` without --probe; tests pass a fake */
  doctor?: () => Promise<Check[]>;
}

const text = (max: number) => z.string().trim().min(1, 'Cần trả lời câu này.').max(max);
const companyBody = z.object({
  name: z.string().trim().min(1, 'Cần tên công ty.').max(120),
  offer: text(2000),
  customers: text(2000),
  difference: text(2000),
  voice: text(2000),
  goal: text(2000),
});

export function setupRoutes(app: Hono, deps: AppDeps, opts: SetupRouteOptions = {}): void {
  const view = () => {
    const wizard = readWizard(deps.db);
    const enabled = new Set(deps.modules.list().filter((m) => m.state.enabled).map((m) => m.manifest.id));
    return {
      wizard,
      steps: WIZARD_STEPS,
      questions: COMPANY_QUESTIONS,
      defaultModules: readDefaultModulesState(deps.db),
      enabledModules: [...enabled].sort(),
      zaloAvailable: deps.modules.list().some((m) => m.manifest.id === 'zalo'),
    };
  };

  app.get('/api/setup', (c) => c.json(view()));

  app.put('/api/setup', async (c) => {
    const { dismissed } = await body(c, z.object({ dismissed: z.boolean() }));
    writeWizard(deps.db, { ...readWizard(deps.db), dismissed });
    return c.json(view());
  });

  app.put('/api/setup/steps/:step', async (c) => {
    const step = c.req.param('step');
    if (!(WIZARD_STEPS as readonly string[]).includes(step)) throw badRequest(`Không có bước "${step}".`);
    const { status, note } = await body(c, z.object({ status: z.enum(['todo', 'done', 'skipped']), note: z.string().max(200).optional() }));
    setStep(deps.db, step as (typeof WIZARD_STEPS)[number], status, note);
    deps.audit.log({ actor: 'user', action: 'setup.step', target: step, detail: { status } });
    return c.json(view());
  });

  // step 1: a brain folder for the first company, filled from the five answers
  app.post('/api/setup/company', async (c) => {
    const a = await body(c, companyBody);
    const folder = companyFolder(deps.config.rootDir, a.name);
    fs.mkdirSync(folder.abs, { recursive: true });
    let created;
    try {
      created = await adminServices(deps).brainAdmin.create({ id: folder.slug, name: a.name, path: folder.rel, description: a.offer.slice(0, 200) });
    } catch (err) {
      fs.rmSync(folder.abs, { recursive: true, force: true });
      throw err;
    }
    const today = new Date().toISOString().slice(0, 10);
    const writer = deps.notes.owner();
    const written: string[] = [];
    for (const n of companyNotes(a, today)) {
      written.push(writer.write({ folderId: created.id, relPath: n.path }, n.content, { message: 'Trình thiết lập: tạo brain công ty' }).relPath);
    }
    await deps.brain.reindex({ folderId: created.id });
    const w = readWizard(deps.db);
    writeWizard(deps.db, { ...w, company: { folderId: created.id, name: a.name } });
    setStep(deps.db, 'company', 'done');
    deps.audit.log({ actor: 'user', action: 'setup.company', target: created.id, detail: { notes: written } });
    return c.json({ folder: { id: created.id, name: created.name, path: folder.rel }, notes: written, setup: view() }, 201);
  });

  // step 2: the same checks as `aios doctor` (read only, no ping to the bots)
  app.get('/api/setup/doctor', async (c) => {
    const run = opts.doctor ?? (() => runDoctor(realDoctorEnv(deps.config.rootDir, { apiPort: deps.config.port, token: deps.config.token, probe: false })));
    return c.json({ checks: await run() });
  });

  // after the Composio step (or any time): add the default modules still waiting for a requirement
  app.post('/api/setup/default-modules', async (c) => {
    const state = await seedDefaultModules({ db: deps.db, modules: deps.modules, log: deps.log, env: process.env.AIOS_DEFAULT_MODULES });
    return c.json({ defaultModules: state, setup: view() });
  });
}

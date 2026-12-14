import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDb } from '../db.js';
import type { ServerContext } from '../context.js';
import { videoTemplatesRoutes } from './routes.js';
import { addTemplateSample, createVideoTemplate, getVideoTemplate, listVideoTemplates, updateVideoTemplate } from './service.js';

const tmpDirs: string[] = [];

function makeCtx(): ServerContext {
  const dataDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aios-vt-')));
  tmpDirs.push(dataDir);
  return {
    db: openDb(':memory:'),
    dataDir,
    log: () => {},
  };
}

afterEach(() => {
  while (tmpDirs.length) {
    const d = tmpDirs.pop()!;
    fs.rmSync(d, { recursive: true, force: true });
  }
});

describe('video-templates', () => {
  it('creates, persists VIDEO.md on disk, updates, filters, attaches samples, and serves via HTTP', async () => {
    const ctx = makeCtx();
    const created = await createVideoTemplate(ctx, {
      slug: 'roadtrip-pants',
      title: 'Road-Trip Wide-Leg Pants',
      category: 'ugc-fashion',
      tags: ['tiktok-shop', 'roadtrip', 'pants'],
      sourceUrl: 'https://www.tiktok.com/@emmalorrae/video/7714025982272752909',
      durationSec: 8.3,
      formulaSummary: 'Hook -> Proof -> CTA beside open SUV trunk',
      visualDescription: 'Sunny asphalt parking lot with yellow stripes, open black SUV trunk.',
      audioDescription: 'Solo female creator voice (Chloe Aoede), upbeat conversational.',
      narrative: [
        { time: '0-8s', shots: '#1', job: 'grab attention', whatItSays: 'Stop scrolling — new go-to travel pants!' },
      ],
      shots: [
        {
          index: 1,
          time: '0.0s-8.0s',
          durationSec: 8,
          job: 'grab attention',
          picture: 'Full-body standing beside open black SUV trunk',
          camera: 'handheld iPhone 9:16',
          lighting: 'golden afternoon sun',
          overlays: 'white bold caption bottom 14%',
          madeWith: 'live-action / Codex+Flow remake',
          material: 'product photos + Chloe front ref',
          audio: 'solo voice + faint outdoor breeze',
          remakePrompt: 'Handheld iPhone sunlit lifestyle UGC video...',
        },
      ],
    });

    expect(created.slug).toBe('roadtrip-pants');
    expect(created.analysisStatus).toBe('ready');
    expect(fs.existsSync(path.join(created.templateDir, 'VIDEO.md'))).toBe(true);
    expect(fs.existsSync(path.join(created.templateDir, 'report.md'))).toBe(true);
    expect(fs.existsSync(path.join(created.templateDir, 'template.json'))).toBe(true);
    expect(fs.readFileSync(path.join(created.templateDir, 'VIDEO.md'), 'utf8')).toContain('Visual Description');

    const updated = await updateVideoTemplate(ctx, created.slug, {
      formulaSummary: 'Updated 3x8s Hook -> Proof -> CTA formula',
    });
    expect(updated.formulaSummary).toContain('Updated 3x8s');

    const withSample = await addTemplateSample(ctx, created.id, {
      id: 'sm-1',
      title: 'Chloe Roadtrip Clone EN',
      character: 'Chloe',
      product: 'Wide-leg road-trip pants',
      lang: 'en',
    });
    expect(withSample.samples).toHaveLength(1);

    const listed = await listVideoTemplates(ctx, { q: 'roadtrip', category: 'ugc-fashion' });
    expect(listed).toHaveLength(1);

    const loaded = await getVideoTemplate(ctx, 'roadtrip-pants');
    expect(loaded.id).toBe(created.id);

    const app = videoTemplatesRoutes(ctx);
    const res = await app.request('/');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { templates: Array<{ slug: string }> };
    expect(body.templates.map((t) => t.slug)).toContain('roadtrip-pants');
  });
});

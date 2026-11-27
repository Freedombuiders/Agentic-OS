// One mock run with the real context builder and brain: the notes put into the prompt (and only those) get a hit.
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppDeps } from '../core/deps.js';
import { localDay } from '../shared/brain-usage.js';
import { createContextBuilder } from '../shared/context.js';
import { sampleBrain, writeFile } from '../shared/test-kit.js';
import { agent, makeKit, type Kit } from './test-kit.js';

let kit: Kit;
afterEach(async () => {
  await kit?.deps.dispatcher.stop();
});

describe('brain usage from a run', () => {
  it('a mock run counts a hit for exactly the brain notes inserted into its prompt', async () => {
    const k = (kit = makeKit([agent('bot-cskh', { access: { brain: { 'cong-ty-b': { read: ['**'], write: [] } }, memory: { team: false, private: false }, skills: [], connections: {}, modules: {} } })]));
    const { brain, root } = sampleBrain(k.db);
    // a note the query cannot match: it must not be counted
    writeFile(path.join(root, 'brain', 'cong-ty-b', 'nho', 'lich-hop.md'), '# Lịch họp nội bộ\nThứ hai họp giao ban lúc 8 giờ.\n');
    await brain.reindex();
    k.deps.context = createContextBuilder({
      agents: k.deps.agents,
      brain,
      memory: { recall: () => [] },
      skills: { read: () => '' },
      board: { recent: () => [] },
      recordBrainUse: (agentId, hits) => brain.usage.recordHits(agentId, hits),
    }) as AppDeps['context'];
    const base = k.deps.access.resolve;
    k.deps.access.resolve = ((a: Parameters<typeof base>[0]) => ({
      ...base(a),
      readDirs: [{ folderId: 'cong-ty-b', root: '', globs: ['**'] }],
    })) as typeof base;

    k.deps.dispatcher.start();
    k.deps.tasks.create({ agentId: 'bot-cskh', title: 'Báo giá', prompt: 'Khách hỏi giá trà sen Tây Hồ cho đại lý' });
    await k.settle();
    brain.usage.flush();

    const sys = k.requests[0]!.systemPrompt ?? '';
    const inserted = [...sys.matchAll(/nguồn: cong-ty-b\/(\S+)/g)].map((m) => m[1]!).sort();
    expect(inserted.length).toBeGreaterThan(0);
    const counted = brain.usage.byNote({ day: localDay(), folderId: 'cong-ty-b' });
    expect(counted.map((r) => r.path).sort()).toEqual(inserted);
    expect(counted.map((r) => r.path)).not.toContain('nho/lich-hop.md');
    expect(counted.every((r) => r.hits === 1 && r.agents.length === 1 && r.agents[0]!.agentId === 'bot-cskh')).toBe(true);
    // nothing outside the run's folder was counted
    expect(brain.usage.byNote({ day: localDay() }).length).toBe(inserted.length);
  });
});

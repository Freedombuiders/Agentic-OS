import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBots, loadExpectedBots } from './verify-setup.mjs';

test('loadExpectedBots reads all 38 bots across 3 manifests without missing files', () => {
  const groups = loadExpectedBots();
  assert.equal(groups.length, 3);
  assert.deepEqual(
    groups.map((g) => ({ key: g.key, count: g.expected.length })),
    [
      { key: 'brain-os', count: 16 },
      { key: 'marketing', count: 14 },
      { key: 'myagenticos', count: 8 },
    ],
  );
  const all = groups.flatMap((g) => g.expected);
  assert.equal(all.length, 38);
  assert.equal(new Set(all.map((s) => s.toLowerCase())).size, 38);
});

test('evaluateBots passes when all 38 bots exist, are linked, and have botApi on', () => {
  const groups = loadExpectedBots();
  const liveBots = groups.flatMap((g) =>
    g.expected.map((name, i) => ({
      id: `${g.key}-${i}`,
      name,
      linked: true,
      botApi: 'on',
    })),
  );
  const res = evaluateBots(groups, liveBots);
  assert.equal(res.ok, true);
  assert.equal(res.expectedTotal, 38);
  assert.equal(res.foundTotal, 38);
  assert.equal(res.linkedTotal, 38);
});

test('evaluateBots fails and identifies exact missing, unlinked, and botApi-off bots', () => {
  const groups = loadExpectedBots();
  const liveBots = groups.flatMap((g) =>
    g.expected
      .filter((name) => name !== 'Jarvis')
      .map((name) => ({
        id: name,
        name,
        linked: name !== 'web-builder',
        botApi: name === 'aios-cskh' ? 'off' : 'on',
      })),
  );
  const res = evaluateBots(groups, liveBots);
  assert.equal(res.ok, false);
  assert.equal(res.foundTotal, 37);
  assert.equal(res.linkedTotal, 35);
  assert.deepEqual(res.groups[0].missing, ['Jarvis']);
  assert.deepEqual(res.groups[1].unlinked, ['web-builder']);
  assert.deepEqual(res.groups[2].apiOff, ['aios-cskh']);
});

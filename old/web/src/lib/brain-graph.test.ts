import { describe, expect, it } from 'vitest';
import { degrees, folderStats, layoutInput, litPaths, readersText, usageByPath, type GraphData } from './brain-graph';
import { ForceLayout } from './graph-layout';

const g: GraphData = {
  nodes: [
    { path: 'ho-so.md', title: 'Hồ sơ', dir: '', loai: null },
    { path: 'san-pham/a.md', title: 'A', dir: 'san-pham', loai: 'san-pham' },
    { path: 'san-pham/b.md', title: 'B', dir: 'san-pham', loai: 'san-pham' },
    { path: 'chinh-sach/c.md', title: 'C', dir: 'chinh-sach', loai: null },
    { path: 'nho/le-loi.md', title: 'Lẻ loi', dir: 'nho', loai: null },
  ],
  edges: [
    { from: 'ho-so.md', to: 'san-pham/a.md' },
    { from: 'san-pham/a.md', to: 'san-pham/b.md' },
    { from: 'san-pham/b.md', to: 'san-pham/a.md' },
    { from: 'chinh-sach/c.md', to: 'san-pham/a.md' },
  ],
  truncated: false,
};
const usage = usageByPath({
  day: '2026-11-27',
  items: [
    { folderId: 'f', path: 'san-pham/a.md', hits: 3, misses: 0, agents: [{ agentId: 'cskh', hits: 2, misses: 0 }, { agentId: 'noi-dung', hits: 1, misses: 0 }] },
    { folderId: 'f', path: 'chinh-sach/c.md', hits: 0, misses: 2, agents: [{ agentId: 'cskh', hits: 0, misses: 2 }] },
    { folderId: 'f', path: '', hits: 0, misses: 4, agents: [] },
  ],
});

describe('brain graph data', () => {
  it('lights every note, the ones used today, or the ones lacking', () => {
    expect(litPaths(g.nodes, usage, 'all').size).toBe(5);
    expect([...litPaths(g.nodes, usage, 'used')]).toEqual(['san-pham/a.md']);
    expect([...litPaths(g.nodes, usage, 'gap')]).toEqual(['chinh-sach/c.md']);
  });

  it('counts distinct neighbours and folder sizes (root first, then biggest)', () => {
    const d = degrees(g);
    expect(d.get('san-pham/a.md')).toBe(3);
    expect(d.get('san-pham/b.md')).toBe(1);
    expect(d.get('nho/le-loi.md')).toBe(0);
    expect(folderStats(g).map((s) => [s.dir, s.count, s.color === null])).toEqual([['', 1, true], ['san-pham', 2, false], ['chinh-sach', 1, false], ['nho', 1, false]]);
  });

  it('says which bots read the note today', () => {
    const name = (id: string) => ({ cskh: 'Bot CSKH', 'noi-dung': 'Bot Nội dung' })[id] ?? id;
    expect(readersText(usage.get('san-pham/a.md'), name)).toBe('Hôm nay Bot CSKH đọc 2 lần, Bot Nội dung đọc 1 lần.');
    expect(readersText(usage.get('chinh-sach/c.md'), name)).toBe('Hôm nay chưa bot nào đọc.');
  });

  it('builds index pairs and cluster ids for the layout', () => {
    const input = layoutInput(g, folderStats(g).map((s) => s.dir));
    expect([...input.edges]).toEqual([0, 1, 1, 2, 2, 1, 3, 1]);
    expect([...input.groups]).toEqual([0, 1, 1, 2, 3]);
    expect(input.centerGroup).toBe(0);
  });
});

/** a brain of `n` notes in `k` folders, each note linked to an earlier one of its folder, plus a few cross links */
function synthetic(n: number, k: number, orphans = 0): GraphData {
  const nodes = Array.from({ length: n }, (_, i) => ({ path: `d${i % k}/n${i}.md`, title: `n${i}`, dir: `d${i % k}`, loai: null }));
  const edges: GraphData['edges'] = [];
  for (let i = k; i < n - orphans; i++) edges.push({ from: nodes[i]!.path, to: nodes[i - k * (1 + (i % 3))]?.path ?? nodes[i % k]!.path });
  for (let i = 0; i < n / 20; i++) edges.push({ from: nodes[(i * 37) % (n - orphans)]!.path, to: nodes[(i * 53 + 1) % (n - orphans)]!.path });
  return { nodes, edges: edges.filter((e) => e.from !== e.to), truncated: false };
}

describe('force layout', () => {
  it('settles with finite positions, folders apart and unlinked notes on the outer ring', () => {
    const data = synthetic(300, 3, 12);
    const dirs = folderStats(data).map((s) => s.dir);
    const input = layoutInput(data, dirs);
    const l = new ForceLayout(input);
    let ticks = 0;
    while (!l.done && ticks < 1000) {
      l.tick();
      ticks++;
    }
    expect(l.done).toBe(true);
    expect([...l.x, ...l.y].every(Number.isFinite)).toBe(true);
    // centroid of each folder: they do not collapse into one blob
    const cent = dirs.map((d) => {
      const idx = data.nodes.map((nd, i) => (nd.dir === d && i < 288 ? i : -1)).filter((i) => i >= 0);
      return { x: idx.reduce((t, i) => t + l.x[i]!, 0) / idx.length, y: idx.reduce((t, i) => t + l.y[i]!, 0) / idx.length };
    });
    expect(Math.hypot(cent[0]!.x - cent[1]!.x, cent[0]!.y - cent[1]!.y)).toBeGreaterThan(100);
    const linkedR = Math.max(...Array.from({ length: 288 }, (_, i) => Math.hypot(l.x[i]!, l.y[i]! / 0.78)));
    const orphanR = Math.min(...Array.from({ length: 12 }, (_, j) => Math.hypot(l.x[288 + j]!, l.y[288 + j]! / 0.78)));
    expect(orphanR).toBeGreaterThan(linkedR * 0.8);
  });

  it('holds a dragged dot where it is put', () => {
    const data = synthetic(60, 2);
    const l = new ForceLayout(layoutInput(data, folderStats(data).map((s) => s.dir)));
    l.pin(5, { x: 999, y: -999 });
    l.reheat();
    for (let i = 0; i < 20; i++) l.tick();
    expect([l.x[5], l.y[5]]).toEqual([999, -999]);
    l.pin(5, null);
    l.cool();
    l.tick();
    expect(l.x[5]).not.toBe(999);
  });

  it('a 2,000-note tick stays cheap (Barnes–Hut)', () => {
    const data = synthetic(2000, 6, 40);
    const l = new ForceLayout(layoutInput(data, folderStats(data).map((s) => s.dir)));
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) l.tick();
    const perTick = (performance.now() - t0) / 20;
    // generous bound for slow CI machines; typically a few ms
    expect(perTick).toBeLessThan(60);
  });
});

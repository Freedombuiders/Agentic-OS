// Mock of GET /api/brain/graph, /usage, /note-info and POST /api/brain/revert, built from the mock brain tree and files.
import type { BrainTreeNode } from '../api-types';

type Handler = (params: string[], q: URLSearchParams, body: any) => unknown;

interface Brain {
  brainTree: Record<string, BrainTreeNode[]>;
  brainFiles: Record<string, string>;
  agents: { id: string; name: string; enabled: boolean; access: { brain: Record<string, { read: string[]; write: string[] }> } }[];
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function paths(nodes: BrainTreeNode[]): string[] {
  return nodes.flatMap((n) => (n.type === 'dir' ? paths(n.children ?? []) : [n.path]));
}

const slug = (p: string) => p.replace(/\.md$/i, '').toLowerCase();

function graphOf(d: Brain, folder: string) {
  const all = paths(d.brainTree[folder] ?? []);
  const nodes = all.map((p) => ({ path: p, title: p.split('/').pop()!.replace(/\.md$/i, ''), dir: p.includes('/') ? p.split('/')[0]! : '', loai: null }));
  const edges: { from: string; to: string }[] = [];
  for (const from of all) {
    const text = d.brainFiles[`${folder}:${from}`] ?? '';
    for (const m of text.matchAll(/\[\[([^\]|#]+)/g)) {
      const s = slug(m[1]!.trim());
      const to = all.find((p) => slug(p) === s) ?? all.find((p) => slug(p).endsWith(`/${s}`));
      if (to && to !== from && !edges.some((e) => e.from === from && e.to === to)) edges.push({ from, to });
    }
  }
  return { nodes, edges, truncated: false };
}

// what the bots did today, in the mock
const usage: Record<string, { path: string; agentId: string; hits: number; misses: number }[]> = {
  'tri-thuc': [
    { path: 'Thuong-hieu/giong-van.md', agentId: 'content', hits: 4, misses: 0 },
    { path: 'Thuong-hieu/giong-van.md', agentId: 'main', hits: 1, misses: 0 },
    { path: 'Nghien-cuu/doi-thu.md', agentId: 'research', hits: 2, misses: 1 },
  ],
  'ban-hang': [
    { path: 'bang-gia.md', agentId: 'sales-a', hits: 7, misses: 0 },
    { path: 'hoi-dap.md', agentId: 'sales-a', hits: 3, misses: 2 },
  ],
};

const glob = (g: string) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
const can = (globs: string[] | undefined, p: string) => (globs ?? []).some((g) => glob(g).test(p));

export function brainGraphMockRoutes(d: Brain): Array<[string, string, Handler]> {
  const history: Record<string, { hash: string; at: string; author: string; message: string; before: string }[]> = {};
  return [
    ['GET', '/brain/graph', (_p, q) => graphOf(d, q.get('folder') ?? '')],
    ['GET', '/brain/usage', (_p, q) => {
      const folder = q.get('folder') ?? '';
      const rows = new Map<string, { folderId: string; path: string; hits: number; misses: number; agents: { agentId: string; hits: number; misses: number }[] }>();
      for (const r of usage[folder] ?? []) {
        const row = rows.get(r.path) ?? { folderId: folder, path: r.path, hits: 0, misses: 0, agents: [] };
        row.hits += r.hits;
        row.misses += r.misses;
        row.agents.push({ agentId: r.agentId, hits: r.hits, misses: r.misses });
        rows.set(r.path, row);
      }
      return { day: q.get('day') ?? today(), items: [...rows.values()] };
    }],
    ['GET', '/brain/note-info', (_p, q) => {
      const folder = q.get('folder') ?? '';
      const path = q.get('path') ?? '';
      const g = graphOf(d, folder);
      const bots = d.agents
        .map((a) => {
          const grant = a.access.brain[folder];
          const u = (usage[folder] ?? []).find((r) => r.path === path && r.agentId === a.id);
          return { id: a.id, name: a.name, enabled: a.enabled, read: can(grant?.read, path), write: can(grant?.write, path), hitsToday: u?.hits ?? 0, missesToday: u?.misses ?? 0 };
        })
        .filter((b) => b.read || b.write || b.hitsToday);
      const key = `${folder}:${path}`;
      const changes = (history[key] ?? []).map(({ before: _b, ...h }) => h);
      return {
        folder, path,
        backlinks: g.edges.filter((e) => e.to === path).map((e) => e.from),
        history: [...changes, { hash: 'c0ffee1', at: new Date(Date.now() - 86400_000 * 9).toISOString(), author: 'owner', message: `Tạo ${path}` }],
        bots,
        questions: (usage[folder] ?? []).some((r) => r.path === path && r.misses) ? [{ question: 'Có gói dùng thử cho nhóm 3 người không?', count: 2, lastAt: new Date().toISOString() }] : [],
      };
    }],
    ['PUT', '/brain/file', (_p, _q, b) => {
      // keep a history entry so the undo button has something to undo in the preview
      const key = `${b.folder ?? b.vault}:${b.path}`;
      const before = d.brainFiles[key] ?? '';
      (history[key] ??= []).unshift({ hash: Math.random().toString(16).slice(2, 9).padEnd(7, '0'), at: new Date().toISOString(), author: 'owner', message: `Sửa ${b.path} trên web`, before });
      d.brainFiles[key] = b.content;
      return { folder: b.folder ?? b.vault, path: b.path, mtimeMs: Date.now(), hash: '0'.repeat(64), content: b.content, revision: String(Date.now()) };
    }],
    ['POST', '/brain/revert', (_p, _q, b) => {
      const key = `${b.folder}:${b.path}`;
      const list = history[key] ?? [];
      const i = list.findIndex((h) => h.hash === b.hash);
      if (i < 0) throw new Error('Không có bản để khôi phục.');
      d.brainFiles[key] = list[i]!.before;
      list.unshift({ hash: Math.random().toString(16).slice(2, 9).padEnd(7, '0'), at: new Date().toISOString(), author: 'owner', message: `Hoàn tác ${b.path}`, before: '' });
      return { folder: b.folder, path: b.path, mtimeMs: Date.now(), hash: '0'.repeat(64), revision: String(Date.now()) };
    }],
  ];
}

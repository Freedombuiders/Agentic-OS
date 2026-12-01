// Brain graph data for the Đồ thị page and the Files screen: API shapes, colours per top folder, highlight modes.
import type { LayoutInput } from './graph-layout';

export interface GraphNode {
  path: string;
  title: string;
  /** top-level folder, '' for notes at the root */
  dir: string;
  loai: string | null;
}
export interface GraphData {
  nodes: GraphNode[];
  edges: { from: string; to: string }[];
  truncated: boolean;
}
export interface UsageAgent {
  agentId: string;
  hits: number;
  misses: number;
}
export interface UsageRow {
  folderId: string;
  path: string;
  hits: number;
  misses: number;
  agents: UsageAgent[];
}
export interface UsageData {
  day: string;
  items: UsageRow[];
}

export type HighlightMode = 'all' | 'used' | 'gap';

export const MODES: { id: HighlightMode; label: string; title: string; hint: string }[] = [
  { id: 'all', label: 'Tất cả', title: 'Mỗi chấm là một ghi chú', hint: 'Màu theo thư mục cấp một. Vòng chấm xám bên ngoài là ghi chú chưa nối với ghi chú nào.' },
  { id: 'used', label: 'AI dùng hôm nay', title: 'Kiến thức AI đang dùng', hint: 'Chấm sáng là ghi chú các bot đã đưa vào câu trả lời hôm nay.' },
  { id: 'gap', label: 'Còn thiếu', title: 'Chỗ brain còn thiếu', hint: 'Chấm đỏ là ghi chú bot tìm tới nhưng không đủ ý để trả lời hôm nay.' },
];

/** Folder colours from the design (Graph.dc.html), then a few more for larger brains. */
export const FOLDER_COLORS = ['#6d8dff', '#46c28a', '#f0b24a', '#c79bff', '#5fd3e0', '#ff8f6b', '#e57ab8', '#a3c95a', '#8fb3c9', '#d9a066'];
export const ORPHAN_COLOR = '#9aa3b2';
export const GAP_COLOR = '#f0647a';

/** Top folders, biggest first; root notes ('') are listed but have no folder colour (they use the text colour). */
export function folderStats(g: GraphData): { dir: string; count: number; color: string | null }[] {
  const counts = new Map<string, number>();
  for (const n of g.nodes) counts.set(n.dir, (counts.get(n.dir) ?? 0) + 1);
  const dirs = [...counts.keys()].filter((d) => d !== '').sort((a, b) => counts.get(b)! - counts.get(a)! || a.localeCompare(b));
  const out = dirs.map((dir, i) => ({ dir, count: counts.get(dir)!, color: FOLDER_COLORS[i % FOLDER_COLORS.length]! as string | null }));
  if (counts.has('')) out.unshift({ dir: '', count: counts.get('')!, color: null });
  return out;
}

/** Number of distinct notes each note is linked with (both directions). */
export function degrees(g: GraphData): Map<string, number> {
  const nb = new Map<string, Set<string>>();
  for (const e of g.edges) {
    (nb.get(e.from) ?? nb.set(e.from, new Set()).get(e.from)!).add(e.to);
    (nb.get(e.to) ?? nb.set(e.to, new Set()).get(e.to)!).add(e.from);
  }
  return new Map(g.nodes.map((n) => [n.path, nb.get(n.path)?.size ?? 0]));
}

export function usageByPath(u: UsageData | null | undefined): Map<string, UsageRow> {
  return new Map((u?.items ?? []).filter((r) => r.path).map((r) => [r.path, r]));
}

/** The notes lit in a mode: every note, the ones bots used today, or the ones bots found lacking today. */
export function litPaths(nodes: GraphNode[], usage: Map<string, UsageRow>, mode: HighlightMode): Set<string> {
  if (mode === 'all') return new Set(nodes.map((n) => n.path));
  return new Set(nodes.filter((n) => {
    const u = usage.get(n.path);
    return mode === 'used' ? (u?.hits ?? 0) > 0 : (u?.misses ?? 0) > 0;
  }).map((n) => n.path));
}

/** Typed arrays for the force layout: edges as index pairs, cluster per node (root notes in the middle). */
export function layoutInput(g: GraphData, dirs: string[]): LayoutInput {
  const index = new Map(g.nodes.map((n, i) => [n.path, i]));
  const pairs: number[] = [];
  for (const e of g.edges) {
    const a = index.get(e.from);
    const b = index.get(e.to);
    if (a !== undefined && b !== undefined && a !== b) pairs.push(a, b);
  }
  const groupOf = new Map(dirs.map((d, i) => [d, i]));
  const groups = new Uint16Array(g.nodes.length);
  g.nodes.forEach((n, i) => (groups[i] = groupOf.get(n.dir) ?? 0));
  const center = groupOf.get('');
  return { n: g.nodes.length, edges: new Uint32Array(pairs), groups, groupCount: Math.max(dirs.length, 1), ...(center !== undefined ? { centerGroup: center } : {}), seed: g.nodes.length };
}

/** "Bot CSKH đọc 7 lần, Bot Nội dung đọc 1 lần" */
export function readersText(row: UsageRow | undefined, nameOf: (id: string) => string): string {
  const readers = (row?.agents ?? []).filter((a) => a.hits > 0);
  if (!readers.length) return 'Hôm nay chưa bot nào đọc.';
  return `Hôm nay ${readers.map((a) => `${nameOf(a.agentId)} đọc ${a.hits} lần`).join(', ')}.`;
}

/** Link to the note in the Files screen (/brain). */
export const fileHref = (folder: string, path: string) => `/brain?vault=${encodeURIComponent(folder)}&note=${encodeURIComponent(path)}`;

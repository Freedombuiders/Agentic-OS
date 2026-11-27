// Đồ thị: the brain as a network of notes, drawn from the real [[links]] (GET /api/brain/graph), with three highlight
// modes from brain_usage (GET /api/brain/usage): every note, the notes bots used today, the notes bots found lacking.
// The owner sees every note of the folder. A table under the graph lists the same notes for screen readers.
import { useMemo, useState } from 'preact/hooks';
import { Link, useLocation, useSearch } from 'wouter-preact';
import { Brain, FileText, Search, X } from 'lucide-preact';
import { GraphCanvas } from '@/components/brain/GraphCanvas';
import { useFetch } from '@/lib/useFetch';
import type { BrainFolderView } from '@/lib/api-types';
import { degrees, fileHref, folderStats, litPaths, MODES, readersText, usageByPath, type GraphData, type HighlightMode, type UsageData } from '@/lib/brain-graph';
import { fold } from '@/lib/format';
import '@/styles/brain-graph.css';

const ROOT_LABEL = 'Ghi chú gốc';

export default function GraphPage() {
  const [, navigate] = useLocation();
  const params = new URLSearchParams(useSearch());
  const folders = useFetch<{ items: BrainFolderView[] }>('/brain/folders');
  const existing = (folders.data?.items ?? []).filter((f) => f.exists);
  const folder = existing.find((f) => f.id === params.get('folder')) ?? existing[0];
  const graphQ = useFetch<GraphData>(folder ? `/brain/graph?folder=${encodeURIComponent(folder.id)}` : null);
  const usageQ = useFetch<UsageData>(folder ? `/brain/usage?folder=${encodeURIComponent(folder.id)}` : null, 60_000);
  const agentsQ = useFetch<{ items: { id: string; name: string }[] }>('/agents');

  const [mode, setMode] = useState<HighlightMode>('all');
  const [query, setQuery] = useState('');
  const [onlyDir, setOnlyDir] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [tableOpen, setTableOpen] = useState(false);

  const graph = graphQ.data;
  const stats = useMemo(() => (graph ? folderStats(graph) : []), [graph]);
  const degree = useMemo(() => (graph ? degrees(graph) : new Map<string, number>()), [graph]);
  const usage = useMemo(() => usageByPath(usageQ.data), [usageQ.data]);
  const nameOf = useMemo(() => {
    const m = new Map((agentsQ.data?.items ?? []).map((a) => [a.id, a.name]));
    return (id: string) => m.get(id) ?? id;
  }, [agentsQ.data]);
  const modeLit = useMemo(() => (graph ? litPaths(graph.nodes, usage, mode) : new Set<string>()), [graph, usage, mode]);
  const matches = useMemo(() => {
    const q = fold(query.trim().toLowerCase());
    if (!graph || !q) return null;
    return new Set(graph.nodes.filter((n) => fold(`${n.title} ${n.path}`.toLowerCase()).includes(q)).map((n) => n.path));
  }, [graph, query]);
  /** what the canvas draws bright: the mode, narrowed by the search and the folder filter */
  const lit = useMemo(() => {
    if (!graph) return null;
    if (mode === 'all' && !matches && onlyDir === null) return null;
    return new Set(graph.nodes.filter((n) => modeLit.has(n.path) && (!matches || matches.has(n.path)) && (onlyDir === null || n.dir === onlyDir)).map((n) => n.path));
  }, [graph, modeLit, matches, onlyDir, mode]);
  const litCount = lit ? lit.size : (graph?.nodes.length ?? 0);
  const orphans = useMemo(() => [...degree.values()].filter((d) => d === 0).length, [degree]);
  const nowhere = (usageQ.data?.items ?? []).filter((r) => r.path === '').reduce((t, r) => t + r.misses, 0);
  const sel = graph?.nodes.find((n) => n.path === selected);
  const modeInfo = MODES.find((m) => m.id === mode)!;
  const colorOf = (dir: string) => stats.find((s) => s.dir === dir)?.color ?? 'var(--color-text)';

  function pickFolder(id: string) {
    const next = new URLSearchParams(params);
    next.set('folder', id);
    setSelected(null);
    setOnlyDir(null);
    navigate(`/brain/graph?${next}`);
  }
  function focus(path: string) {
    setSelected(path);
    setFocusKey((k) => k + 1);
  }

  const countLine =
    mode === 'all'
      ? `${graph?.nodes.length ?? 0} ghi chú, ${orphans} chưa liên kết.`
      : mode === 'used'
        ? `${modeLit.size} ghi chú được bot đọc hôm nay.`
        : `${modeLit.size} ghi chú còn thiếu ý hôm nay${nowhere ? ` · ${nowhere} câu hỏi không tìm thấy ghi chú nào` : ''}.`;

  return (
    <div class="bg-page">
      <header class="bg-header">
        <h1>Đồ thị</h1>
        {graph && folder && <span class="bg-sub">{graph.nodes.length} ghi chú · {graph.edges.length} liên kết · {folder.name}</span>}
        {existing.length > 1 && (
          <select class="bg-select" aria-label="Chọn brain" value={folder?.id} onChange={(e) => pickFolder(e.currentTarget.value)}>
            {existing.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        )}
        <div class="bg-modes" role="group" aria-label="Tô sáng trên đồ thị">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>
      </header>

      {(folders.error || graphQ.error) && <p class="bg-message" role="alert">{folders.error || graphQ.error}</p>}
      {folders.data && !folder && (
        <div class="bg-empty">
          <Brain size={40} aria-hidden="true" />
          <h2>Chưa có brain nào</h2>
          <p>Thêm một thư mục ghi chú để xem đồ thị.</p>
          <Link href="/brain/all" class="control-button no-underline">Thêm brain</Link>
        </div>
      )}
      {folder && !graph && !graphQ.error && <p class="bg-message" role="status">Đang đọc brain…</p>}

      {graph && folder && (
        <>
          <div class="bg-body">
            <aside class="bg-side" aria-label="Thư mục brain">
              <label class="bg-search">
                <span>Tìm ghi chú</span>
                <span class="bg-search-box">
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    placeholder="Tên hoặc đường dẫn"
                    value={query}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && matches?.size) focus([...matches][0]!);
                    }}
                  />
                </span>
              </label>
              {matches && <p class="bg-hint" role="status">{matches.size} ghi chú khớp. Enter để tới ghi chú đầu tiên.</p>}
              <ul class="bg-dirs">
                {stats.map((s) => (
                  <li key={s.dir}>
                    <button type="button" aria-pressed={onlyDir === s.dir} onClick={() => setOnlyDir(onlyDir === s.dir ? null : s.dir)}>
                      <span class="bg-dot" style={{ background: s.color ?? 'var(--color-text)' }} aria-hidden="true" />
                      <span class="bg-dir-name">{s.dir ? `${s.dir}/` : ROOT_LABEL}</span>
                      <span class="bg-dir-count">{s.count}</span>
                    </button>
                  </li>
                ))}
                {orphans > 0 && (
                  <li>
                    <span class="bg-dir-static">
                      <span class="bg-dot" style={{ background: '#9aa3b2' }} aria-hidden="true" />
                      <span class="bg-dir-name">Chưa liên kết</span>
                      <span class="bg-dir-count">{orphans}</span>
                    </span>
                  </li>
                )}
              </ul>
              <div class="bg-card bg-local">
                <strong>Thư mục thật trên máy</strong>
                <span>Toàn bộ là file markdown. Mở bằng Obsidian hay trình soạn thảo nào cũng được.</span>
                <code>{folder.path}</code>
              </div>
            </aside>

            <section class="bg-stage" aria-label="Đồ thị ghi chú">
              {graph.nodes.length ? (
                <GraphCanvas graph={graph} dirs={stats} degree={degree} lit={lit} gap={mode === 'gap'} selected={selected} onSelect={setSelected} focusKey={focusKey} />
              ) : (
                <div class="bg-empty">
                  <Brain size={40} aria-hidden="true" />
                  <h2>Brain này chưa có ghi chú</h2>
                  <p>Thêm file Markdown (.md) vào thư mục, đồ thị sẽ tự hiện.</p>
                </div>
              )}
              <div class="bg-card bg-mode-card">
                <strong>{modeInfo.title}</strong>
                <span>{modeInfo.hint}</span>
                <span class="bg-count" role="status" data-testid="lit-count">{countLine} {lit ? `${litCount} chấm sáng.` : ''}</span>
              </div>
              {graph.truncated && <p class="bg-card bg-trunc">Brain lớn: đồ thị chỉ vẽ {graph.nodes.length.toLocaleString('vi-VN')} ghi chú đầu tiên.</p>}
              {sel && (
                <div class="bg-card bg-sel-card" aria-live="polite">
                  <div class="bg-sel-head">
                    <span class="bg-sel-dir" style={{ color: colorOf(sel.dir) }}>ĐANG CHỌN · {sel.dir ? `${sel.dir}/` : ROOT_LABEL}</span>
                    <button type="button" class="bg-icon-btn" aria-label="Bỏ chọn" onClick={() => setSelected(null)}><X size={15} /></button>
                  </div>
                  <strong class="bg-sel-title">{sel.title}</strong>
                  <code>{sel.path}</code>
                  <span>
                    Nối với {degree.get(sel.path) ?? 0} ghi chú. {readersText(usage.get(sel.path), nameOf)}
                    {(usage.get(sel.path)?.misses ?? 0) > 0 && ` Bot thiếu ý ở đây ${usage.get(sel.path)!.misses} lần.`}
                  </span>
                  <div class="bg-actions">
                    <Link href={fileHref(folder.id, sel.path)} class="bg-btn-primary"><FileText size={15} aria-hidden="true" />Mở ghi chú</Link>
                  </div>
                </div>
              )}
            </section>
          </div>

          <details class="bg-table" open={tableOpen} onToggle={(e) => setTableOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary>Danh sách ghi chú dạng bảng ({graph.nodes.length})</summary>
            {tableOpen && (
              <table>
                <caption class="sr-only">Các ghi chú trong {folder.name}, số liên kết và mức bot dùng hôm nay. Chế độ: {modeInfo.label}.</caption>
                <thead>
                  <tr>
                    <th scope="col">Ghi chú</th>
                    <th scope="col">Thư mục</th>
                    <th scope="col">Số liên kết</th>
                    <th scope="col">Bot đọc hôm nay</th>
                    <th scope="col">Còn thiếu</th>
                    <th scope="col">Đang sáng</th>
                  </tr>
                </thead>
                <tbody>
                  {graph.nodes.map((n) => {
                    const on = !lit || lit.has(n.path);
                    const u = usage.get(n.path);
                    return (
                      <tr key={n.path} data-lit={on ? 'true' : 'false'}>
                        <th scope="row"><Link href={fileHref(folder.id, n.path)}>{n.title}</Link></th>
                        <td>{n.dir || ROOT_LABEL}</td>
                        <td>{degree.get(n.path) ?? 0}</td>
                        <td>{u?.hits ?? 0}</td>
                        <td>{u?.misses ?? 0}</td>
                        <td>{on ? 'Có' : 'Không'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </details>
        </>
      )}
    </div>
  );
}

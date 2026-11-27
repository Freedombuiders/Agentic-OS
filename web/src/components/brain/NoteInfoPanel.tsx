// Right column of the Files screen for one note (GET /api/brain/note-info): which bots use it, who may write it
// (from each bot's access.brain), the notes that link here, and the git history with an undo per change.
import { useState } from 'preact/hooks';
import { ConfirmModal } from '@/components/ConfirmModal';
import { apiPost, errorText } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { pushToast } from '@/lib/toasts';
import { useFetch } from '@/lib/useFetch';
import '@/styles/brain-graph.css';

export interface NoteInfo {
  backlinks: string[];
  history: { hash: string; at: string; author: string; message: string }[];
  bots: { id: string; name: string; enabled: boolean; read: boolean; write: boolean; hitsToday: number; missesToday: number }[];
  questions: { question: string; count: number; lastAt: string }[];
}

/** how many commits the API returns at most: a shorter list ends with the note's creation */
const HISTORY_LIMIT = 20;

function authorLabel(author: string, botName: (id: string) => string): string {
  if (author === 'owner') return 'Bạn';
  if (author.startsWith('agent:')) return botName(author.slice(6));
  if (author.startsWith('module:')) return `Module ${author.slice(7)}`;
  if (author.startsWith('system:')) return author.slice(7) === 'packs' ? 'Kho dữ liệu' : 'Hệ thống';
  return author;
}

export function NoteInfoPanel({ folder, path, version = 0, onNavigate, onReverted }: {
  folder: string;
  path: string;
  /** bump after a save so the history refreshes */
  version?: number;
  onNavigate: (path: string) => void;
  onReverted: () => void;
}) {
  const q = useFetch<NoteInfo>(`/brain/note-info?folder=${encodeURIComponent(folder)}&path=${encodeURIComponent(path)}&v=${version}`);
  const [undo, setUndo] = useState<NoteInfo['history'][number] | null>(null);
  const [busy, setBusy] = useState(false);
  const info = q.data;
  const botName = (id: string) => info?.bots.find((b) => b.id === id)?.name ?? id;

  async function revert() {
    if (!undo) return;
    setBusy(true);
    try {
      await apiPost('/brain/revert', { folder, path, hash: undo.hash });
      pushToast({ tone: 'success', title: 'Đã hoàn tác', description: `Ghi chú đã về như trước lần “${undo.message}”.` });
      setUndo(null);
      q.refresh();
      // the undo is committed to git a moment later (writes are grouped for ~2 s): show it once it lands
      setTimeout(q.refresh, 2500);
      onReverted();
    } catch (e) {
      pushToast({ tone: 'error', title: 'Không hoàn tác được', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  if (q.error) return <div class="ni-panel"><p class="ni-muted" role="alert">{q.error}</p></div>;
  if (!info) return <div class="ni-panel"><p class="ni-muted" role="status">Đang đọc thông tin ghi chú…</p></div>;

  const readers = info.bots.filter((b) => b.read || b.hitsToday > 0);
  const writers = info.bots.filter((b) => b.write);
  return (
    <section class="ni-panel" aria-label="Thông tin ghi chú">
      {info.questions.length > 0 && (
        <div class="ni-gap">
          <strong>Khách hỏi mà ghi chú này chưa có</strong>
          {info.questions.map((x) => <span key={x.question}>{x.question} ({x.count} lần tuần này)</span>)}
        </div>
      )}

      <div>
        <h3>Bot nào đang dùng</h3>
        {readers.length ? (
          <ul class="ni-list">
            {readers.map((b) => (
              <li key={b.id} class="ni-bot">
                <strong>{b.name}{b.enabled ? '' : ' (đang tắt)'}</strong>
                <span class="ni-muted">
                  {b.read ? 'Được đọc' : 'Không còn quyền đọc'}
                  {b.hitsToday > 0 ? ` · hôm nay đọc ${b.hitsToday} lần` : ' · hôm nay chưa đọc'}
                  {b.missesToday > 0 ? ` · thiếu ý ${b.missesToday} lần` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p class="ni-muted m-0">Chưa bot nào được đọc ghi chú này.</p>
        )}
      </div>

      <div>
        <h3>Quyền ghi</h3>
        <span class="ni-pill">{writers.length ? `Bạn và ${writers.length} bot` : 'Chỉ bạn'}</span>
        <p class="ni-muted m-0">
          {writers.length
            ? `${writers.map((b) => b.name).join(', ')} được sửa ghi chú này, theo quyền brain của bot. Đổi ở trang Đội AI · Bot.`
            : 'Bot không được sửa ghi chú này. Muốn bot sửa thì cấp quyền ghi ở trang Đội AI · Bot.'}
        </p>
      </div>

      <div>
        <h3>Ghi chú nối tới đây</h3>
        {info.backlinks.length ? (
          <ul class="ni-list">
            {info.backlinks.map((p) => (
              <li key={p}><button type="button" class="ni-link" onClick={() => onNavigate(p)}>{p}</button></li>
            ))}
          </ul>
        ) : (
          <p class="ni-muted m-0">Chưa ghi chú nào nối tới đây.</p>
        )}
      </div>

      <div>
        <h3>Lịch sử</h3>
        {info.history.length ? (
          <ul class="ni-list ni-history">
            {info.history.map((h, i) => {
              const creation = i === info.history.length - 1 && info.history.length < HISTORY_LIMIT;
              return (
                <li key={h.hash}>
                  <span class="ni-muted">{h.message} · {authorLabel(h.author, botName)} · {formatDateTime(h.at)}</span>
                  {!creation && (
                    <button type="button" class="ni-undo" onClick={() => setUndo(h)} aria-label={`Hoàn tác thay đổi “${h.message}”`}>Hoàn tác</button>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p class="ni-muted m-0">Chưa có lịch sử. Lịch sử và hoàn tác có khi thư mục brain là một kho git.</p>
        )}
      </div>

      <ConfirmModal
        open={!!undo}
        onClose={() => !busy && setUndo(null)}
        onConfirm={revert}
        loading={busy}
        title="Hoàn tác thay đổi này?"
        body={undo ? `Ghi chú sẽ trở về như ngay trước lần “${undo.message}” (${formatDateTime(undo.at)}). Những thay đổi sau đó cũng được bỏ.` : ''}
        detail="Việc hoàn tác được ghi thành một thay đổi mới trong lịch sử, nên bạn có thể hoàn tác lại."
        confirmLabel="Hoàn tác"
      />
    </section>
  );
}

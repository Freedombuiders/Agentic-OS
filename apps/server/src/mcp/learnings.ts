// Học theo ý đồ: ER/Reach trung vị của bài đã đăng theo loại kịch bản, kiểu hook, trụ cột, 4A.
// Nguồn là ghi chú bai-dang của Học từ bài đăng (khoá ý đồ do Kho nội dung chép sang, hoặc chủ tự gắn).
import type { ContentAxisGroup, ContentLearnings } from '@aios/shared';
import type { ServerContext } from '../context.js';
import { postNotes } from '../learn/env.js';
import { getLearnService } from '../learn/service.js';
import { entryAt, inWindow, isMilestone, median, type NoteInput } from '../learn/stats.js';
import { contentCounts } from './content.js';
import { contentTaxonomy } from './taxonomy.js';

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export interface TopContent { title: string; hook: string | null; scriptType: string | null; hookType: string | null; er: number | null; reach: number | null; link: string | null; notePath: string }

function groups(notes: NoteInput[], key: (d: Record<string, unknown>) => string, labels: Record<string, string>, moc: string): ContentAxisGroup[] {
  const by = new Map<string, NoteInput[]>();
  for (const n of notes) {
    const k = key(n.data);
    if (!k) continue;
    by.set(k, [...(by.get(k) ?? []), n]);
  }
  const out: ContentAxisGroup[] = [];
  for (const [k, list] of by) {
    const ers = list.map((n) => num(entryAt(n.data, moc)?.er)).filter((v): v is number => v !== null);
    const reach = list.map((n) => num(entryAt(n.data, moc)?.reach)).filter((v): v is number => v !== null);
    out.push({ key: k, label: labels[k] ?? k, n: list.length, measured: ers.length, medianEr: median(ers), medianReach: median(reach) });
  }
  return out.sort((a, b) => (b.medianEr ?? -1) - (a.medianEr ?? -1) || b.n - a.n);
}

export async function contentLearnings(ctx: ServerContext, q: { days?: number; moc?: string } = {}): Promise<ContentLearnings & { topContents: TopContent[]; note: string | null }> {
  const svc = getLearnService(ctx);
  const moc = q.moc && isMilestone(q.moc) ? q.moc : svc.env.moc();
  const days = q.days ?? 90;
  const counts = await contentCounts(ctx);
  const t = await contentTaxonomy(ctx);
  const status = (await svc.status()).state;
  const empty = { moc, days, totals: { ...counts, measured: 0 }, byScriptType: [], byHookType: [], byPillar: [], byFormat4a: [], verifiedLessons: [], topContents: [] };
  if (status !== 'ok') return { ...empty, note: 'Chưa chọn thư mục Kho kiến thức cho Học từ bài đăng, nên chưa có số đo để học.' };

  const notes = inWindow(await postNotes(svc.env), { days, moc, now: svc.env.now() });
  const hookKey = (d: Record<string, unknown>) => str(d.kieu_hook) || str(d.mo_dau);
  const pillarLabels = Object.fromEntries(Object.values(t.pillars).map((l) => [l, l]));
  const measured = notes.filter((n) => num(entryAt(n.data, moc)?.er) !== null);
  const verifiedLessons = (await svc.playbook.list()).filter((l) => l.state === 'da-kiem-chung').map((l) => ({ path: l.path, title: l.title, summary: l.summary }));
  const topContents: TopContent[] = [...measured]
    .sort((a, b) => (num(entryAt(b.data, moc)?.er) ?? 0) - (num(entryAt(a.data, moc)?.er) ?? 0))
    .slice(0, 5)
    .map((n) => ({
      title: str(n.data.tieu_de) || n.relPath,
      hook: str(n.data.hook) || null,
      scriptType: str(n.data.loai_kich_ban) || null,
      hookType: hookKey(n.data) || null,
      er: num(entryAt(n.data, moc)?.er),
      reach: num(entryAt(n.data, moc)?.reach),
      link: str(n.data.link) || null,
      notePath: n.relPath,
    }));
  const tagged = notes.filter((n) => str(n.data.loai_kich_ban) || hookKey(n.data)).length;
  return {
    moc, days,
    totals: { ...counts, measured: measured.length },
    byScriptType: groups(notes, (d) => str(d.loai_kich_ban), t.scriptTypes, moc),
    byHookType: groups(notes, hookKey, t.hookTypes, moc),
    byPillar: groups(notes, (d) => str(d.tru_cot), pillarLabels, moc),
    byFormat4a: groups(notes, (d) => str(d.dinh_dang_4a), t.formats4a, moc),
    verifiedLessons,
    topContents,
    note: notes.length && tagged < 3 ? `Mới ${tagged}/${notes.length} bài có gắn loại kịch bản hoặc kiểu hook. Ghi ý đồ bằng content_create để bảng này có ý nghĩa.` : null,
  };
}

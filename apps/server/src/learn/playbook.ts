// Sổ bài học: ghi chú `bai-hoc` trong `bai-hoc/`. Mọi chuyển trạng thái đi qua MỘT hàm `transition`; người gọi (owner hay
// system:learn) do đường gọi cấp, không lấy từ payload. Bot không đi được bước nào. Máy chỉ đề xuất, chủ bấm mới áp dụng
// những bước cần chủ (đã kiểm chứng, bác bỏ).
import { z } from 'zod';
import { writeNote, type Principal, principalName } from '../brain/notes.js';
import { folderState, postNotes, type Env } from './env.js';
import { buildNote, setKeys } from './fm.js';
import {
  AREAS, AREA_LABELS, LESSON_STATES, STATE_LABELS, checkRules, factsOfPost, follows, hasRules, isArea, isLessonState, linkTarget, lessonSummary, lessonTitle, rulesOf,
  type Area, type LessonRules, type LessonState,
} from './lesson-rules.js';
import { DEFAULT_TZ, LESSON_DIR, MILESTONE_LABELS, slugify } from './format.js';
import { listNotes, readNoteFile, type NoteFile } from './notes.js';
import { DEFAULT_DAYS, DEFAULT_MOC, erAt, inWindow, isMilestone, median, type NoteInput } from './stats.js';
import { SYSTEM } from './sync.js';
import { seqMap } from '../lib/seq.js';

export const MIN_EVIDENCE = 3;
export const RECENT_FOLLOWS = 5;
export const DEFAULT_TRIAL_POSTS = 4;

export class LessonError extends Error {
  constructor(readonly code: 'forbidden' | 'bad_request' | 'not_found' | 'conflict', message: string) {
    super(message);
    this.name = 'LessonError';
  }
}

export interface EvidenceView { link: string; path: string | null; title: string | null; live: boolean; er: number | null }

export interface TrialView {
  posts: number;
  measured: number;
  threshold: number;
  medianEr: number | null;
  channelMedian: number | null;
  channelN: number;
  moc: string;
  label: string;
  verdict: 'chua-du' | 'dat' | 'khong-dat' | 'on-dinh' | 'giam';
  recent: Array<{ path: string; title: string; er: number | null; below: boolean | null }>;
}

export interface LessonView {
  path: string;
  title: string;
  summary: string;
  state: LessonState;
  stateLabel: string;
  area: Area | null;
  areaLabel: string;
  platform: string;
  evidence: EvidenceView[];
  liveEvidence: number;
  rules: LessonRules;
  ruleText: string[];
  trial: TrialView | null;
  /** da-kiem-chung do chủ đặt qua app (không thì không dùng để chấm bản nháp) */
  ownerVerified: boolean;
  proposedBy: string | null;
  changedAt: string | null;
}

export interface ProposalView {
  id: number;
  kind: 'new' | 'transition';
  path: string;
  title: string;
  from: LessonState | null;
  to: LessonState | null;
  reason: string;
  proposedBy: string;
  createdAt: number;
  lesson: LessonView | null;
  /** nội dung giả thuyết mới (kind = new) */
  draft: { title: string; area: Area; text: string } | null;
}

export const newLessonSchema = z.object({
  title: z.string().trim().min(3, 'Viết tiêu đề bài học').max(160),
  area: z.enum(AREAS).default('noi-dung'),
  text: z.string().trim().max(4000).default(''),
  evidence: z.array(z.string().max(300)).max(20).optional(),
  rules: z.unknown().optional(),
  platform: z.string().max(30).optional(),
});
export type NewLessonInput = z.infer<typeof newLessonSchema>;

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const iso = (sec: number) => new Date(sec * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
const publishedSec = (d: Record<string, unknown>): number | null => {
  const t = Date.parse(str(d.dang_luc));
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
};

/** `[[x]]`, `<NOTE_DIR>/x.md` hay `x` → `[[x]]`; không hợp lệ thì undefined. */
export function toWikiLink(ref: unknown): string | undefined {
  if (typeof ref !== 'string') return undefined;
  const t = linkTarget(ref);
  if (t) return `[[${t}]]`;
  const s = ref.trim().replace(/\.md$/i, '');
  if (!s || /[[\]|\n]/.test(s) || s.split('/').includes('..')) return undefined;
  return `[[${s.split('/').pop()}]]`;
}

function rulesToData(r: LessonRules): Record<string, unknown> | undefined {
  if (!hasRules(r)) return undefined;
  const vnDay = (d: number) => (d === 0 ? 'cn' : d + 1);
  const out: Record<string, unknown> = {};
  if (r.dinhDang) out.dinh_dang = r.dinhDang;
  if (r.gio) out.gio_dang = `${r.gio.from}-${r.gio.to}`;
  if (r.thu) out.thu = r.thu.map(vnDay);
  if (r.doDaiToiDa !== undefined) out.do_dai_toi_da = r.doDaiToiDa;
  if (r.doDaiToiThieu !== undefined) out.do_dai_toi_thieu = r.doDaiToiThieu;
  if (r.moDau) out.mo_dau = r.moDau;
  return out;
}

export function ruleTexts(r: LessonRules): string[] {
  return checkRules(r, {}).map((c) => c.text.replace(/;.*$/, ''));
}

interface Loaded {
  folder: string;
  posts: NoteInput[];
  byTarget: Map<string, NoteInput>;
  lessons: NoteFile[];
}

export interface Playbook {
  list(): Promise<LessonView[]>;
  get(relPath: string): Promise<LessonView | null>;
  transition(relPath: string, to: LessonState, principal: Principal, opts?: { reason?: string }): Promise<{ from: LessonState; to: LessonState; path: string }>;
  create(input: NewLessonInput, principal: Principal, opts?: { proposedBy?: string }): Promise<LessonView>;
  /** chủ bấm "Xác nhận đã kiểm chứng" cho bài học đã tự sửa tay thành da-kiem-chung */
  confirmVerified(relPath: string, principal: Principal): Promise<LessonView>;
  evaluate(): Promise<{ moved: Array<{ path: string; from: LessonState; to: LessonState }>; proposed: number }>;
  /** bot đề xuất giả thuyết mới: chỉ thêm một mục Chờ duyệt */
  proposeNew(proposedBy: string, draft: { title: string; area: Area; text: string; rules?: unknown }): Promise<number>;
  proposals(): Promise<ProposalView[]>;
  accept(id: number, principal: Principal): Promise<ProposalView>;
  dismiss(id: number, principal: Principal): Promise<ProposalView>;
  verified(): Promise<LessonView[]>;
  changes(fromSec: number, toSec: number): Promise<Array<{ path: string; title: string; from: LessonState | null; to: LessonState; actor: string; reason: string; at: number }>>;
  counts(): Promise<Record<LessonState, number>>;
}

interface LogRow { from_state: string | null; to_state: string; actor: string; reason: string; at: number }

export function createPlaybook(env: Env): Playbook {
  const db = env.ctx.db;
  const moc = () => (isMilestone(env.moc()) ? env.moc() : DEFAULT_MOC);
  const threshold = () => {
    const n = Number(env.trialPosts());
    return Number.isInteger(n) && n >= 2 && n <= 50 ? n : DEFAULT_TRIAL_POSTS;
  };
  const folderOrThrow = () => {
    if (folderState(env) !== 'ok') throw new LessonError('bad_request', 'Chưa chọn thư mục Kho kiến thức cho Học từ bài đăng (hoặc thư mục không còn).');
    return env.folder();
  };

  async function load(): Promise<Loaded> {
    const folder = env.folder().trim();
    if (folderState(env) !== 'ok') return { folder, posts: [], byTarget: new Map(), lessons: [] };
    const posts = await postNotes(env);
    const lessons = await listNotes(env.ctx, folder, LESSON_DIR, 'bai-hoc');
    const byTarget = new Map<string, NoteInput>();
    for (const p of posts) {
      const noExt = p.relPath.replace(/\.md$/, '');
      byTarget.set(noExt, p);
      const base = noExt.split('/').pop()!;
      if (!byTarget.has(base)) byTarget.set(base, p);
    }
    return { folder, posts, byTarget, lessons };
  }

  const platformOf = (d: Record<string, unknown>) => str(d.nen_tang) || 'facebook';
  const stateOf = (d: Record<string, unknown>): LessonState => (isLessonState(d.trang_thai) ? d.trang_thai : 'gia-thuyet');

  const lastLog = async (folder: string, path: string) =>
    (await db.prepare('SELECT from_state, to_state, actor, reason, at FROM learn_lesson_log WHERE folder_id = ? AND rel_path = ? ORDER BY id DESC LIMIT 1').get(folder, path)) as LogRow | undefined;

  function resolve(L: Loaded, links: unknown, platform: string): { views: EvidenceView[]; live: NoteInput[] } {
    const views: EvidenceView[] = [];
    const live: NoteInput[] = [];
    const seen = new Set<string>();
    for (const raw of list(links)) {
      const target = linkTarget(raw);
      if (!target) continue;
      const note = L.byTarget.get(target);
      const ok = !!note && str(note.data.nen_tang) === platform;
      if (ok && seen.has(note!.relPath)) continue;
      if (ok) { seen.add(note!.relPath); live.push(note!); }
      views.push({ link: String(raw), path: ok ? note!.relPath : null, title: ok ? str(note!.data.tieu_de) || null : null, live: ok, er: ok ? erAt(note!.data, moc()) : null });
    }
    return { views, live };
  }

  /** Bài làm theo bài học: liên kết ở bai_thu, cộng (khi có quy tắc) các bài đăng từ `since` mà khớp mọi quy tắc. */
  function followers(L: Loaded, data: Record<string, unknown>, sinceSec: number | null): NoteInput[] {
    const platform = platformOf(data);
    const out = new Map<string, NoteInput>();
    for (const p of resolve(L, data.bai_thu, platform).live) out.set(p.relPath, p);
    const rules = rulesOf(data);
    if (hasRules(rules) && sinceSec !== null) {
      for (const p of L.posts) {
        if (str(p.data.nen_tang) !== platform) continue;
        const t = publishedSec(p.data);
        if (t === null || t < sinceSec) continue;
        if (follows(rules, factsOfPost(p.data))) out.set(p.relPath, p);
      }
    }
    return [...out.values()].sort((a, b) => (publishedSec(b.data) ?? 0) - (publishedSec(a.data) ?? 0));
  }

  const dateSec = (v: unknown): number | null => {
    const t = Date.parse(str(v));
    return Number.isFinite(t) ? Math.floor(t / 1000) : null;
  };

  function trialOf(L: Loaded, data: Record<string, unknown>, state: LessonState): TrialView | null {
    if (state !== 'dang-thu' && state !== 'da-kiem-chung') return null;
    const m = moc();
    const platform = platformOf(data);
    const since = state === 'dang-thu' ? (dateSec(data.thu_tu) ?? dateSec(data.doi_trang_thai_luc)) : 0;
    const posts = followers(L, data, since);
    const judged = state === 'dang-thu' ? posts : posts.filter((p) => erAt(p.data, m) !== null).slice(0, RECENT_FOLLOWS);
    const judgedPaths = new Set(judged.map((p) => p.relPath));
    const peers = inWindow(L.posts, { days: DEFAULT_DAYS, platform, now: env.now() }).filter((p) => !judgedPaths.has(p.relPath));
    const channelVals = peers.map((p) => erAt(p.data, m)).filter((v): v is number => v !== null);
    const channelMedian = median(channelVals);
    const vals = judged.map((p) => erAt(p.data, m)).filter((v): v is number => v !== null);
    const med = median(vals);
    const n = threshold();
    let verdict: TrialView['verdict'] = 'chua-du';
    if (state === 'dang-thu') {
      if (vals.length >= n && med !== null && channelMedian !== null) verdict = med > channelMedian ? 'dat' : 'khong-dat';
    } else if (channelMedian !== null && vals.length >= RECENT_FOLLOWS) {
      verdict = vals.every((v) => v < channelMedian) ? 'giam' : 'on-dinh';
    }
    return {
      posts: posts.length,
      measured: vals.length,
      threshold: state === 'dang-thu' ? n : RECENT_FOLLOWS,
      medianEr: med === null ? null : Math.round((med + Number.EPSILON) * 100) / 100,
      channelMedian: channelMedian === null ? null : Math.round((channelMedian + Number.EPSILON) * 100) / 100,
      channelN: channelVals.length,
      moc: m,
      label: MILESTONE_LABELS[m] ?? m,
      verdict,
      recent: judged.slice(0, 5).map((p) => {
        const er = erAt(p.data, m);
        return { path: p.relPath, title: str(p.data.tieu_de) || p.relPath, er, below: er === null || channelMedian === null ? null : er < channelMedian };
      }),
    };
  }

  async function view(L: Loaded, n: NoteFile): Promise<LessonView> {
    const state = stateOf(n.data);
    const platform = platformOf(n.data);
    const ev = resolve(L, n.data.bang_chung, platform);
    const rules = rulesOf(n.data);
    const log = await lastLog(L.folder, n.relPath);
    const area = isArea(n.data.mang) ? n.data.mang : null;
    return {
      path: n.relPath,
      title: lessonTitle(n.relPath, n.data, n.body),
      summary: lessonSummary(n.data, n.body),
      state,
      stateLabel: STATE_LABELS[state],
      area,
      areaLabel: area ? AREA_LABELS[area] : 'Chưa gắn',
      platform,
      evidence: ev.views,
      liveEvidence: ev.live.length,
      rules,
      ruleText: ruleTexts(rules),
      trial: trialOf(L, n.data, state),
      ownerVerified: state === 'da-kiem-chung' && log?.to_state === 'da-kiem-chung' && log.actor === 'owner',
      proposedBy: str(n.data.de_xuat_boi) || null,
      changedAt: str(n.data.doi_trang_thai_luc) || null,
    };
  }

  const ORDER: Record<LessonState, number> = { 'dang-thu': 0, 'gia-thuyet': 1, 'da-kiem-chung': 2, 'bi-bac-bo': 3 };
  const all = async (): Promise<LessonView[]> => {
    const L = await load();
    return (await seqMap(L.lessons, async (n) => await view(L, n))).sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.title.localeCompare(b.title, 'vi'));
  };

  async function logChange(folder: string, path: string, from: LessonState | null, to: LessonState, actor: string, reason: string) {
    await db.prepare('INSERT INTO learn_lesson_log (folder_id, rel_path, from_state, to_state, actor, reason, at) VALUES (?,?,?,?,?,?,?)').run(folder, path, from, to, actor, reason, env.now());
  }

  const OWNER_ONLY = new Set(['dang-thu>da-kiem-chung', 'dang-thu>bi-bac-bo', 'gia-thuyet>bi-bac-bo', 'da-kiem-chung>bi-bac-bo', 'bi-bac-bo>gia-thuyet']);
  const EITHER = new Set(['gia-thuyet>dang-thu', 'da-kiem-chung>dang-thu']);

  async function transition(relPath: string, to: LessonState, principal: Principal, opts: { reason?: string } = {}) {
    // Bot và mọi người gọi khác bị từ chối trước khi đọc ghi chú.
    if (principal.kind === 'bot') throw new LessonError('forbidden', 'Bot không được đổi trạng thái bài học.');
    if (principal.kind === 'system' && principal.id !== 'learn') throw new LessonError('forbidden', 'Chỉ chủ hoặc máy của Học mới đổi trạng thái bài học.');
    const folder = folderOrThrow();
    const note = await readNoteFile(env.ctx, folder, relPath);
    if (!note || note.data.loai !== 'bai-hoc') throw new LessonError('not_found', 'Không tìm thấy bài học.');
    const from = stateOf(note.data);
    if (from === to) return { from, to, path: relPath };
    const key = `${from}>${to}`;
    if (OWNER_ONLY.has(key) && principal.kind !== 'owner') throw new LessonError('forbidden', `Bước "${STATE_LABELS[from]} → ${STATE_LABELS[to]}" chỉ chủ làm được.`);
    if (!OWNER_ONLY.has(key) && !EITHER.has(key)) throw new LessonError('bad_request', `Không đi được từ "${STATE_LABELS[from]}" sang "${STATE_LABELS[to]}".`);
    if (key === 'gia-thuyet>dang-thu') {
      const L = await load();
      const live = resolve(L, note.data.bang_chung, platformOf(note.data)).live.length;
      if (live < MIN_EVIDENCE) throw new LessonError('bad_request', `Cần ít nhất ${MIN_EVIDENCE} bằng chứng còn tồn tại (đang có ${live}) để chuyển sang Đang thử.`);
    }
    const patch: Record<string, unknown> = { trang_thai: to, doi_trang_thai_luc: iso(env.now()) };
    if (to === 'dang-thu') patch.thu_tu = iso(env.now());
    await writeNote(env.ctx, folder, relPath, setKeys(note.text, patch), { expectHash: note.hash, message: `Học: ${STATE_LABELS[from]} → ${STATE_LABELS[to]}` }, principal.kind === 'owner' ? principal : SYSTEM);
    await logChange(folder, relPath, from, to, principalName(principal), opts.reason ?? '');
    return { from, to, path: relPath };
  }

  async function uniquePath(folder: string, title: string): Promise<string> {
    const slug = slugify(title, 60) || 'bai-hoc';
    for (let i = 1; i < 200; i++) {
      const p = `${LESSON_DIR}/${slug}${i === 1 ? '' : `-${i}`}.md`;
      if (!await readNoteFile(env.ctx, folder, p)) return p;
    }
    return `${LESSON_DIR}/${slug}-${env.now()}.md`;
  }

  async function create(input: NewLessonInput, principal: Principal, opts: { proposedBy?: string } = {}): Promise<LessonView> {
    if (principal.kind === 'bot') throw new LessonError('forbidden', 'Bot không tự ghi bài học; bot chỉ đề xuất vào Chờ duyệt.');
    const folder = folderOrThrow();
    const rules = rulesToData(rulesOf({ ap_dung: input.rules }));
    const evidence = (input.evidence ?? []).map(toWikiLink).filter((x): x is string => !!x);
    const data: Record<string, unknown> = {
      loai: 'bai-hoc',
      tieu_de: input.title,
      mang: input.area,
      trang_thai: 'gia-thuyet',
      nen_tang: input.platform || 'facebook',
      bang_chung: evidence,
      bai_thu: [],
      dung_boi: [],
      ...(rules ? { ap_dung: rules } : {}),
      ...(opts.proposedBy ? { de_xuat_boi: opts.proposedBy } : {}),
      doi_trang_thai_luc: iso(env.now()),
    };
    const path = await uniquePath(folder, input.title);
    await writeNote(env.ctx, folder, path, buildNote(data, `# ${input.title}\n\n${input.text}\n`), { message: `Học: giả thuyết "${input.title}"` }, SYSTEM);
    await logChange(folder, path, null, 'gia-thuyet', principalName(principal), opts.proposedBy ? `Đề xuất bởi ${opts.proposedBy}` : '');
    const L = await load();
    const n = L.lessons.find((x) => x.relPath === path);
    return await view(L, n ?? { relPath: path, data, body: '' });
  }

  async function confirmVerified(relPath: string, principal: Principal): Promise<LessonView> {
    if (principal.kind !== 'owner') throw new LessonError('forbidden', 'Chỉ chủ xác nhận đã kiểm chứng.');
    const folder = folderOrThrow();
    const note = await readNoteFile(env.ctx, folder, relPath);
    if (!note || note.data.loai !== 'bai-hoc') throw new LessonError('not_found', 'Không tìm thấy bài học.');
    if (stateOf(note.data) !== 'da-kiem-chung') throw new LessonError('bad_request', 'Bài học này chưa ở trạng thái Đã kiểm chứng.');
    await logChange(folder, relPath, 'da-kiem-chung', 'da-kiem-chung', 'owner', 'Chủ xác nhận trong app');
    const L = await load();
    return await view(L, L.lessons.find((x) => x.relPath === relPath)!);
  }

  // ── Chờ duyệt ──────────────────────────────────────────────────────────────
  interface PropRow {
    id: number; kind: 'new' | 'transition'; rel_path: string; title: string; from_state: string | null; to_state: string | null;
    reason: string; payload: string | null; proposed_by: string; status: string; created_at: number;
  }
  const toProposal = (r: PropRow, lessons: LessonView[]): ProposalView => {
    let draft: ProposalView['draft'] = null;
    if (r.kind === 'new' && r.payload) {
      try {
        const p = JSON.parse(r.payload) as { title?: string; area?: string; text?: string };
        draft = { title: String(p.title ?? r.title), area: isArea(p.area) ? p.area : 'noi-dung', text: String(p.text ?? '') };
      } catch { /* bỏ */ }
    }
    return {
      id: r.id, kind: r.kind, path: r.rel_path, title: r.title,
      from: isLessonState(r.from_state) ? r.from_state : null, to: isLessonState(r.to_state) ? r.to_state : null,
      reason: r.reason, proposedBy: r.proposed_by, createdAt: r.created_at,
      lesson: lessons.find((l) => l.path === r.rel_path) ?? null, draft,
    };
  };
  const openRows = async () => (await db.prepare("SELECT * FROM learn_proposals WHERE status = 'open' ORDER BY id DESC").all()) as PropRow[];

  async function proposeNew(proposedBy: string, draft: { title: string; area: Area; text: string; rules?: unknown }): Promise<number> {
    const title = draft.title.trim().slice(0, 160);
    if (!title) throw new LessonError('bad_request', 'Đề xuất thiếu tiêu đề.');
    // không đề xuất trùng tiêu đề đang chờ
    const dup = (await openRows()).find((r) => r.kind === 'new' && r.title === title);
    if (dup) return dup.id;
    const r = await db.prepare("INSERT INTO learn_proposals (kind, title, reason, payload, proposed_by, created_at) VALUES ('new',?,?,?,?,?)")
          .run(title, 'Bot đề xuất giả thuyết mới từ số liệu bài đăng.', JSON.stringify({ title, area: draft.area, text: draft.text.slice(0, 4000), rules: draft.rules }), proposedBy, env.now());
    return Number(r.lastInsertRowid);
  }

  async function proposeTransition(path: string, title: string, from: LessonState, to: LessonState, reason: string, measured: number): Promise<boolean> {
    const open = await db.prepare("SELECT id FROM learn_proposals WHERE status = 'open' AND kind = 'transition' AND rel_path = ? AND to_state = ?").get(path, to);
    if (open) return false;
    // đã bỏ thì chỉ đề xuất lại khi có thêm bài đã đo
    const dismissed = (await db.prepare("SELECT payload FROM learn_proposals WHERE status = 'dismissed' AND kind = 'transition' AND rel_path = ? AND to_state = ? ORDER BY id DESC LIMIT 1").get(path, to)) as { payload: string | null } | undefined;
    if (dismissed) {
      let was = 0;
      try { was = Number((JSON.parse(dismissed.payload ?? '{}') as { measured?: number }).measured ?? 0); } catch { /* bỏ */ }
      if (measured <= was) return false;
    }
    await db.prepare("INSERT INTO learn_proposals (kind, rel_path, title, from_state, to_state, reason, payload, proposed_by, created_at) VALUES ('transition',?,?,?,?,?,?,?,?)")
            .run(path, title, from, to, reason, JSON.stringify({ measured }), 'system:learn', env.now());
    return true;
  }

  async function evaluate() {
    const moved: Array<{ path: string; from: LessonState; to: LessonState }> = [];
    let proposed = 0;
    if (folderState(env) !== 'ok') return { moved, proposed };
    for (const l of await all()) {
      try {
        if (l.state === 'gia-thuyet' && l.liveEvidence >= MIN_EVIDENCE) {
          await transition(l.path, 'dang-thu', SYSTEM, { reason: `Đủ ${l.liveEvidence} bằng chứng còn tồn tại.` });
          moved.push({ path: l.path, from: 'gia-thuyet', to: 'dang-thu' });
        } else if (l.state === 'dang-thu' && l.trial && (l.trial.verdict === 'dat' || l.trial.verdict === 'khong-dat')) {
          const t = l.trial;
          const to = t.verdict === 'dat' ? 'da-kiem-chung' : 'bi-bac-bo';
          const reason = `${t.measured} bài thử đã đo ở mốc ${t.label}: ER trung vị ${t.medianEr}% ${t.verdict === 'dat' ? 'cao hơn' : 'không cao hơn'} trung vị kênh ${t.channelMedian}% (${t.channelN} bài). Ít bài nên chỉ là thăm dò.`;
          if (await proposeTransition(l.path, l.title, 'dang-thu', to, reason, t.measured)) proposed++;
        } else if (l.state === 'da-kiem-chung' && l.trial?.verdict === 'giam') {
          await transition(l.path, 'dang-thu', SYSTEM, { reason: `${RECENT_FOLLOWS} bài gần nhất làm theo đều dưới trung vị kênh.` });
          moved.push({ path: l.path, from: 'da-kiem-chung', to: 'dang-thu' });
        }
      } catch (e) {
        env.ctx.log(`learn: xét bài học ${l.path}: ${(e as Error).message}`);
      }
    }
    return { moved, proposed };
  }

  async function resolveProposal(id: number, status: 'accepted' | 'dismissed') {
    await db.prepare('UPDATE learn_proposals SET status = ?, resolved_at = ? WHERE id = ?').run(status, env.now(), id);
  }
  const rowOf = async (id: number): Promise<PropRow> => {
    const r = (await db.prepare('SELECT * FROM learn_proposals WHERE id = ?').get(id)) as PropRow | undefined;
    if (!r) throw new LessonError('not_found', 'Không tìm thấy mục chờ duyệt.');
    if (r.status !== 'open') throw new LessonError('conflict', 'Mục này đã được xử lý.');
    return r;
  };

  return {
    list: all,
    get: async (p) => (await all()).find((l) => l.path === p) ?? null,
    transition,
    create,
    confirmVerified,
    evaluate,
    proposeNew,
    async proposals() {
      const lessons = await all();
      return (await openRows()).map((r) => toProposal(r, lessons));
    },
    async accept(id, principal) {
      if (principal.kind !== 'owner') throw new LessonError('forbidden', 'Chỉ chủ duyệt được.');
      const r = await rowOf(id);
      if (r.kind === 'new') {
        const d = toProposal(r, []).draft ?? { title: r.title, area: 'noi-dung' as Area, text: '' };
        let rules: unknown;
        try { rules = (JSON.parse(r.payload ?? '{}') as { rules?: unknown }).rules; } catch { /* bỏ */ }
        const lesson = await create({ title: d.title, area: d.area, text: d.text, rules }, principal, { proposedBy: r.proposed_by });
        await resolveProposal(id, 'accepted');
        return { ...toProposal(r, []), path: lesson.path, lesson };
      }
      await transition(r.rel_path, r.to_state as LessonState, principal, { reason: r.reason });
      await resolveProposal(id, 'accepted');
      return toProposal(r, await all());
    },
    async dismiss(id, principal) {
      if (principal.kind !== 'owner') throw new LessonError('forbidden', 'Chỉ chủ bỏ được.');
      const r = await rowOf(id);
      await resolveProposal(id, 'dismissed');
      return toProposal(r, []);
    },
    verified: async () => (await all()).filter((l) => l.ownerVerified),
    async changes(fromSec, toSec) {
      const rows = (await db.prepare('SELECT rel_path, from_state, to_state, actor, reason, at FROM learn_lesson_log WHERE at >= ? AND at < ? AND to_state != IFNULL(from_state, \'\') ORDER BY id').all(fromSec, toSec)) as Array<LogRow & { rel_path: string }>;
      const titles = new Map((await all()).map((l) => [l.path, l.title]));
      return rows.map((r) => ({
        path: r.rel_path, title: titles.get(r.rel_path) ?? r.rel_path.split('/').pop()!.replace(/\.md$/, ''),
        from: isLessonState(r.from_state) ? r.from_state : null, to: r.to_state as LessonState, actor: r.actor, reason: r.reason, at: r.at,
      }));
    },
    async counts() {
      const out = Object.fromEntries(LESSON_STATES.map((s) => [s, 0])) as Record<LessonState, number>;
      for (const l of await all()) out[l.state]++;
      return out;
    },
  };
}

export { DEFAULT_TZ };

// What the customer screens read (read-only). Built from care's customer view and the exporter's index row, so the
// screens work from the database even when no notes folder is set.
import type { CareCustomerHistoryEntry, CareCustomerView } from '../../care/server/customers-service.js';
import { logWhat, NEED_LABEL, STAGE_SLUG } from './note.js';
import type { Order } from './orders.js';
import type { Rank, ScoreRow, Weights } from './score.js';
import type { ConflictRow } from './sync.js';

export interface NoteIndexRow {
  folder_id: string;
  rel_path: string;
  exported_at: number;
}

export type NoteState = 'da-xuat' | 'cho-xuat' | 'chua-xuat';

export interface CustomerRowDto {
  id: string;
  ten: string;
  sdt: string | null;
  email: string | null;
  congTy: string | null;
  /** care's stage key (new, consulting, quoted, deposit, won, lost) */
  giaiDoan: CareCustomerView['stage'];
  /** the same stage as written in the note's `giai_doan` */
  giaiDoanGhiChu: string;
  /** tags as the person typed them (the note holds slugs) */
  the: string[];
  /** earliest open follow-up */
  viecTiep: { id: string; title: string; dueAtMs: number } | null;
  soViec: number;
  revision: number;
  capNhatMs: number;
  folderId: string | null;
  notePath: string | null;
  exportedAt: number | null;
  /** da-xuat: the note was written after the customer's last change; cho-xuat: a change is not exported yet */
  trangThai: NoteState;
  /** A/B/C when ranked (has orders and every criterion) */
  hang: Rank | null;
  /** giai_doan differs between the app and the note and the owner has not picked a side yet */
  xungDot: boolean;
}

export interface RowExtras {
  hang?: Rank | null;
  xungDot?: boolean;
}

export function customerRow(v: CareCustomerView, row: NoteIndexRow | undefined, folderId: string | null, extra: RowExtras = {}): CustomerRowDto {
  const inFolder = !!row && !!folderId && row.folder_id === folderId;
  const next = v.openTasks[0];
  return {
    id: v.id,
    ten: v.displayName,
    sdt: v.phone,
    email: v.email,
    congTy: v.company,
    giaiDoan: v.stage,
    giaiDoanGhiChu: STAGE_SLUG[v.stage],
    the: v.tags,
    viecTiep: next ? { id: next.id, title: next.title, dueAtMs: next.dueAtMs } : null,
    soViec: v.openTasks.length,
    revision: v.revision,
    capNhatMs: v.lastChangeAtMs,
    folderId: inFolder ? row!.folder_id : null,
    notePath: inFolder ? row!.rel_path : null,
    exportedAt: inFolder ? row!.exported_at : null,
    trangThai: !inFolder ? 'chua-xuat' : row!.exported_at >= v.lastChangeAtMs ? 'da-xuat' : 'cho-xuat',
    hang: extra.hang ?? null,
    xungDot: extra.xungDot ?? false,
  };
}

export interface OrderDto {
  id: string;
  amount: number;
  orderedAtMs: number;
  dueAtMs: number | null;
  paidAtMs: number | null;
  note: string | null;
  revision: number;
  /** paid after the due date, or unpaid and past it */
  late: boolean;
}

export const orderDto = (o: Order, nowMs: number): OrderDto => ({
  id: o.id,
  amount: o.amount,
  orderedAtMs: o.orderedAtMs,
  dueAtMs: o.dueAtMs,
  paidAtMs: o.paidAtMs,
  note: o.note,
  revision: o.revision,
  late: o.dueAtMs !== null && (o.paidAtMs !== null ? o.paidAtMs > o.dueAtMs : nowMs > o.dueAtMs),
});

export interface ConflictDto {
  id: number;
  field: string;
  /** values as written in the note (slugs) */
  noteValue: string | null;
  appValue: string | null;
  baseValue: string | null;
  notePath: string;
  atMs: number;
}

export const conflictDto = (c: ConflictRow): ConflictDto => ({
  id: c.id,
  field: c.field,
  noteValue: c.note_value,
  appValue: c.db_value,
  baseValue: c.base_value,
  notePath: c.rel_path,
  atMs: c.at,
});

export interface ScoreDto {
  /** the owner's rating, null when not rated */
  ease: number | null;
  /** null when the customer has no order */
  revenue: number | null;
  onTime: number | null;
  referral: number | null;
  total: number | null;
  rank: Rank | null;
  missing: string[];
}

export const scoreDto = (r: ScoreRow | undefined, ease: number | null): ScoreDto =>
  r
    ? { ease: r.ease, revenue: r.revenue, onTime: r.onTime, referral: r.referral, total: r.total, rank: r.rank, missing: r.missing }
    : { ease, revenue: null, onTime: null, referral: null, total: null, rank: null, missing: [] };

export interface CustomerDetailDto extends CustomerRowDto {
  nhuCau: Array<{ field: string; label: string; value: string }>;
  ghiChuChamSoc: string | null;
  viecMo: Array<{ id: string; title: string; dueAtMs: number }>;
  nhatKy: Array<{ atMs: number; text: string }>;
  /** orders the owner recorded, newest first */
  donHang: OrderDto[];
  diem: ScoreDto;
  /** open giai_doan conflicts of this customer's note */
  xungDotGiaiDoan: ConflictDto[];
  /** how many of group A's code-counted traits this customer shares; null when there is nothing to compare */
  giongNhomA: { matched: number; of: number } | null;
}

export interface DetailExtras extends RowExtras {
  donHang?: OrderDto[];
  diem?: ScoreDto;
  xungDotGiaiDoan?: ConflictDto[];
  giongNhomA?: { matched: number; of: number } | null;
}

export function customerDetail(
  v: CareCustomerView,
  history: CareCustomerHistoryEntry[],
  row: NoteIndexRow | undefined,
  folderId: string | null,
  extra: DetailExtras = {},
): CustomerDetailDto {
  return {
    ...customerRow(v, row, folderId, extra),
    donHang: extra.donHang ?? [],
    diem: extra.diem ?? scoreDto(undefined, null),
    xungDotGiaiDoan: extra.xungDotGiaiDoan ?? [],
    giongNhomA: extra.giongNhomA ?? null,
    nhuCau: v.need.map((n) => ({ field: n.field, label: NEED_LABEL[n.field], value: n.value })),
    ghiChuChamSoc: v.careNote,
    viecMo: v.openTasks,
    nhatKy: history.slice(0, 20).map((e) => ({ atMs: e.atMs, text: logWhat(e) })),
  };
}

// ---- Khách tốt nhất (GET /top)

export interface TopRow {
  id: string;
  ten: string;
  the: string[];
  rank: Rank | null;
  total: number | null;
  revenue: number;
  onTime: number;
  referral: number;
  ease: number | null;
  revenueTotal: number;
  orderCount: number;
  lateCount: number;
  missing: string[];
}

export interface TopTrait {
  text: string;
  a: number;
  b: number;
  source: 'du-lieu' | 'bot';
}

export interface TopDto {
  weights: Weights;
  /** orders recorded in total; 0 = the screen shows how to record the first one, and no number */
  orderCount: number;
  folderConfigured: boolean;
  /** false without a notes folder: referrals cannot be counted (shown as unknown, not 0) */
  referralsKnown: boolean;
  rows: TopRow[];
  sizeA: number;
  sizeRest: number;
  /** customers with orders but no total yet (missing a criterion) */
  unranked: number;
  traits: TopTrait[];
  /** why there is no data trait */
  traitsReason: string | null;
  hypothesis: string | null;
  portraitPath: string | null;
  portraitAtMs: number | null;
  lookalikes: Array<{ id: string; ten: string; matched: number; of: number }>;
  /** bots that can run the optional "find more traits" pass; defaultBot is preselected */
  bots: Array<{ id: string; name: string }>;
  defaultBot: string | null;
}

// Hồ sơ có cấu trúc (BMC, VPC…): đọc/ghi file .md gồm frontmatter + khối hiển thị máy sinh + khối ```aios-data (JSON).
// Khối aios-data là nguồn chuẩn; khối hiển thị (<!-- aios:begin hien-thi -->) sinh lại mỗi lần lưu; phần chữ khác của chủ giữ nguyên.
import {
  BMC_BLOCKS, BMC_BLOCK_LABELS, BMC_INTERVIEW, RECORD_DATA_FENCE, RECORD_SCHEMAS, RECORD_SCHEMA_VERSION, RECORD_STATES, RECORD_STATE_LABELS,
  RECORD_VIEW_BLOCK, VPC_BLOCK_LABELS, VPC_MAP, VPC_PROFILE,
  type BmcData, type BrainRecord, type CanvasItem, type RecordKind, type RecordState, type VpcData,
} from '@aios/shared';
import type { ServerContext } from '../context.js';
import { BrainError } from './errors.js';
import { readNote, writeNote, type Principal } from './notes.js';
import { buildNote, parseNote, setBlock, setKeys } from '../learn/fm.js';

const FENCE_RE = new RegExp('```' + RECORD_DATA_FENCE + '[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```[ \\t]*\\r?\\n?', 'm');

const isKind = (k: unknown): k is RecordKind => typeof k === 'string' && k in RECORD_SCHEMAS;
const isState = (s: unknown): s is RecordState => typeof s === 'string' && (RECORD_STATES as readonly string[]).includes(s);
const today = (): string => new Date().toISOString().slice(0, 10);

function itemLine(i: CanvasItem): string {
  const tag = i.xacNhan === 'da-xac-nhan' ? '' : ' *(giả định)*';
  const src = i.nguon ? ` · nguồn: ${i.nguon}` : '';
  return `- ${i.text}${tag}${src}`;
}

function section(title: string, hint: string, list: CanvasItem[]): string {
  return `### ${title}\n${list.length ? list.map(itemLine).join('\n') : `- _(chưa có. ${hint})_`}`;
}

/** Phần chữ người đọc được trong Obsidian, sinh từ dữ liệu. */
export function renderView(kind: RecordKind, data: unknown, state: RecordState): string {
  const head = `> [!info] Hồ sơ có cấu trúc. Sửa trong AIOS (form) hoặc sửa khối \`${RECORD_DATA_FENCE}\` cuối file; phần này sinh lại mỗi lần lưu.\n> Trạng thái: **${RECORD_STATE_LABELS[state]}**. Ý ghi *(giả định)* là chưa kiểm chứng.`;
  if (kind === 'bmc') {
    const d = data as BmcData;
    const body = BMC_BLOCKS.map((b) => section(BMC_BLOCK_LABELS[b].vi, BMC_BLOCK_LABELS[b].hint, d[b] ?? [])).join('\n\n');
    const asked = BMC_INTERVIEW.filter((q) => d.phongVan?.[q.id]?.trim());
    const qa = asked.length ? `\n\n## Phỏng vấn\n\n${asked.map((q) => `**${q.vi}**\n${d.phongVan![q.id]!.trim()}`).join('\n\n')}` : '';
    return `${head}\n\n${d.moTa ? `${d.moTa}\n\n` : ''}${body}${qa}`;
  }
  const d = data as VpcData;
  const prof = VPC_PROFILE.map((b) => section(VPC_BLOCK_LABELS[b].vi, VPC_BLOCK_LABELS[b].hint, d[b] ?? [])).join('\n\n');
  const map = VPC_MAP.map((b) => section(VPC_BLOCK_LABELS[b].vi, VPC_BLOCK_LABELS[b].hint, d[b] ?? [])).join('\n\n');
  return `${head}\n\n${d.moTa ? `${d.moTa}\n\n` : ''}## Hồ sơ khách hàng\n\n${prof}\n\n## Bản đồ giá trị\n\n${map}`;
}

function setFence(text: string, json: string): string {
  const fence = '```' + RECORD_DATA_FENCE + '\n' + json + '\n```\n';
  return FENCE_RE.test(text) ? text.replace(FENCE_RE, fence) : `${text}${text.endsWith('\n') ? '' : '\n'}\n${fence}`;
}

/** Đọc dữ liệu từ chữ của file. Lỗi rõ ràng khi thiếu khối hoặc JSON hỏng. */
export function parseRecordText(text: string): { kind: RecordKind; state: RecordState; revision: number; schema: number; approver: string | null; updated: string | null; title: string; data: unknown } {
  const { data: fm, body } = parseNote(text);
  if (!isKind(fm.aios_kind)) throw new BrainError('Ghi chú này không phải hồ sơ có cấu trúc (thiếu aios_kind).', 400);
  const m = FENCE_RE.exec(body);
  if (!m) throw new BrainError(`Thiếu khối \`\`\`${RECORD_DATA_FENCE} trong hồ sơ.`, 400);
  let raw: unknown;
  try {
    raw = JSON.parse(m[1]!);
  } catch (e) {
    throw new BrainError(`Khối ${RECORD_DATA_FENCE} không phải JSON hợp lệ: ${e instanceof Error ? e.message : e}`, 400);
  }
  const parsed = RECORD_SCHEMAS[fm.aios_kind].safeParse(raw);
  if (!parsed.success) throw new BrainError(`Dữ liệu hồ sơ sai cấu trúc: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`, 400);
  const title = /^#\s+(.+)$/m.exec(body)?.[1]?.trim() ?? '';
  return {
    kind: fm.aios_kind,
    state: isState(fm.trang_thai) ? fm.trang_thai : 'nhap',
    revision: Number(fm.aios_revision) || 0,
    schema: Number(fm.aios_schema) || RECORD_SCHEMA_VERSION[fm.aios_kind],
    approver: typeof fm.nguoi_duyet === 'string' ? fm.nguoi_duyet : null,
    updated: fm.cap_nhat ? String(fm.cap_nhat) : null,
    title,
    data: parsed.data,
  };
}

/** Dựng file mới hoàn chỉnh (dùng khi tạo hồ sơ lần đầu). */
export function buildRecordText(kind: RecordKind, title: string, data: unknown, o: { state?: RecordState; approver?: string; extra?: Record<string, unknown>; notes?: string } = {}): string {
  const clean = RECORD_SCHEMAS[kind].parse(data);
  const state = o.state ?? 'nhap';
  const fm = {
    aios_kind: kind, aios_schema: RECORD_SCHEMA_VERSION[kind], aios_revision: 1, trang_thai: state,
    nguoi_duyet: o.approver ?? 'Hoàng', cap_nhat: today(), ...o.extra, tags: [`aios/${kind}`],
  };
  const notes = o.notes?.trim() ? `\n## Ghi chú\n\n${o.notes.trim()}\n` : '';
  let text = buildNote(fm, `# ${title}\n`);
  text = setBlock(text, RECORD_VIEW_BLOCK, renderView(kind, clean, state));
  text = `${text}${notes}`;
  return setFence(text, JSON.stringify(clean, null, 1));
}

/** Sinh lại khối hiển thị + dữ liệu + frontmatter cho chữ hiện có (giữ nguyên phần chủ viết). */
export function updateRecordText(text: string, data: unknown, state?: RecordState): string {
  const cur = parseRecordText(text);
  const clean = RECORD_SCHEMAS[cur.kind].parse(data);
  const nextState = state ?? cur.state;
  let next = setKeys(text, { aios_revision: cur.revision + 1, trang_thai: nextState, cap_nhat: today() });
  next = setBlock(next, RECORD_VIEW_BLOCK, renderView(cur.kind, clean, nextState));
  return setFence(next, JSON.stringify(clean, null, 1));
}

export async function readRecord(ctx: ServerContext, folderId: string, relPath: string, p?: Principal): Promise<BrainRecord> {
  const f = await readNote(ctx, folderId, relPath, p);
  const r = parseRecordText(f.content);
  return {
    folderId, path: f.path, title: r.title, hash: f.hash, data: r.data,
    meta: { kind: r.kind, schema: r.schema, revision: r.revision, state: r.state, approver: r.approver, updated: r.updated },
  };
}

/** Lưu dữ liệu mới; `hash` phải là hash lúc đọc (lệch → 409 từ writeNote). Chỉ chủ hoặc người được phép mới đổi sang da-duyet. */
export async function saveRecord(ctx: ServerContext, folderId: string, relPath: string, hash: string, data: unknown, state: RecordState | undefined, p: Principal = { kind: 'owner' }): Promise<BrainRecord> {
  if (state === 'da-duyet' && p.kind !== 'owner') throw new BrainError('Chỉ chủ mới chuyển hồ sơ sang Đã duyệt.', 403);
  const f = await readNote(ctx, folderId, relPath, p);
  const next = updateRecordText(f.content, data, state);
  await writeNote(ctx, folderId, relPath, next, { expectHash: hash, message: `Hồ sơ: sửa ${relPath}` }, p);
  return await readRecord(ctx, folderId, relPath, p);
}

/** Tạo hồ sơ mới; đã có file ở đường dẫn đó thì 409. */
export async function createRecord(ctx: ServerContext, folderId: string, relPath: string, kind: RecordKind, title: string, data: unknown, p: Principal = { kind: 'owner' }): Promise<BrainRecord> {
  const text = buildRecordText(kind, title, data);
  try {
    await readNote(ctx, folderId, relPath, p);
    throw new BrainError(`Đã có ghi chú ${relPath}.`, 409);
  } catch (e) {
    if (!(e instanceof BrainError) || e.status !== 404) throw e;
  }
  await writeNote(ctx, folderId, relPath, text, { message: `Hồ sơ: tạo ${relPath}` }, p);
  return await readRecord(ctx, folderId, relPath, p);
}

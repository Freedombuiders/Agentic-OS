// Mock of /api/m/crm/* and the bits of /api/m/care/* the customer screens write through, for the UI preview.
// Add ?mock=1 to the URL. To see the "no folder" banner run sessionStorage.setItem('aios.mock.crm', 'unconfigured').
// To see the best-customers screen without any order run sessionStorage.setItem('aios.mock.crm', 'no-orders').
import { DEFAULT_WEIGHTS, isLate, scoreCustomers, weightsProblem, type Weights } from '@modules/crm/server/score';
import { commonTraits, hypothesisLine, lookalikes, MIN_SOLID, type TraitCustomer } from '@modules/crm/server/traits';
import * as d from './data';

type Handler = (params: string[], q: URLSearchParams, body: any) => unknown;
export const crmMockRoutes: Array<[string, string, Handler]> = [];

class CrmMockError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
export { CrmMockError };

const DAY = 86_400_000;
const HOUR = 3_600_000;
const FOLDER = 'ban-hang';
type Stage = 'new' | 'consulting' | 'quoted' | 'deposit' | 'won' | 'lost';
const SLUG: Record<Stage, string> = { new: 'moi', consulting: 'dang-tu-van', quoted: 'da-bao-gia', deposit: 'dat-coc', won: 'da-chot', lost: 'mat' };
const STAGE_VI: Record<Stage, string> = { new: 'Mới', consulting: 'Đang tư vấn', quoted: 'Đã báo giá', deposit: 'Đặt cọc', won: 'Đã chốt', lost: 'Mất' };
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const mode = () => {
  try { return sessionStorage.getItem('aios.mock.crm'); } catch { return null; }
};
const unconfigured = () => mode() === 'unconfigured';

interface MockTask { id: string; title: string; dueAtMs: number; done: boolean; revision: number }
interface MockOrder { id: string; amount: number; orderedAtMs: number; dueAtMs: number | null; paidAtMs: number | null; note: string | null; revision: number }
interface MockCustomer {
  id: string; ten: string; sdt: string | null; email: string | null; congTy: string | null; stage: Stage; the: string[];
  revision: number; capNhatMs: number; tasks: MockTask[]; need: Array<{ field: string; label: string; value: string }>; note: string | null; log: Array<{ atMs: number; text: string }>;
  orders: MockOrder[]; ease: number | null; referredBy: string | null; nguon: string | null;
}

const now = Date.now();
const mk = (ten: string, stage: Stage, o: Partial<MockCustomer> & { due?: [string, number] }): MockCustomer => {
  const id = `c-${slug(ten)}`;
  return {
    id, ten, sdt: o.sdt ?? null, email: o.email ?? null, congTy: o.congTy ?? null, stage, the: o.the ?? [], revision: 3, capNhatMs: o.capNhatMs ?? now - DAY,
    tasks: o.due ? [{ id: `t-${id}`, title: o.due[0], dueAtMs: now + o.due[1], done: false, revision: 1 }] : [],
    need: o.need ?? [], note: o.note ?? null,
    log: o.log ?? [{ atMs: now - 3 * DAY, text: 'Tạo khách' }],
    orders: o.orders ?? [], ease: o.ease ?? null, referredBy: o.referredBy ?? null, nguon: o.nguon ?? null,
  };
};
let orderSeq = 0;
/** amounts in millions of đồng; late = paid 5 days after the due date, open = not paid yet */
const ords = (...list: Array<[number, 'paid' | 'late' | 'open']>): MockOrder[] =>
  list.map(([m, kind], i) => {
    const at = now - (60 - i * 12) * DAY;
    return { id: `o-${++orderSeq}`, amount: m * 1_000_000, orderedAtMs: at, dueAtMs: at + 14 * DAY, paidAtMs: kind === 'open' ? null : at + (kind === 'late' ? 19 : 10) * DAY, note: null, revision: 1 };
  });

const customers: MockCustomer[] = [
  mk('Chị Hoa', 'new', { sdt: '0987000111', the: ['quà tết'], due: ['Trả lời tin Combo Tết', -2 * HOUR], capNhatMs: now - 3 * HOUR }),
  mk('Anh Tuấn', 'new', { sdt: '0912000222', the: ['hỏi sỉ'] }),
  mk('Chị Lan', 'consulting', {
    sdt: '0901234567', congTy: 'Cửa hàng Lan Anh', the: ['hỏi sỉ', 'ô long sen'], due: ['Gửi báo giá 60 hộp ô long sen', 2 * HOUR], capNhatMs: now - HOUR, referredBy: 'c-tra-quan-moc',
    need: [{ field: 'service', label: 'Dịch vụ', value: 'Trà ô long sen để bán ở cửa hàng' }, { field: 'people', label: 'Số người', value: '60 hộp' }, { field: 'budget', label: 'Ngân sách', value: 'Khoảng 14 triệu' }],
    note: 'Hay nhắn buổi tối. Muốn được chiết khấu khi nhập 60 hộp.',
    log: [{ atMs: now - HOUR, text: 'Đổi giai đoạn: Mới → Đang tư vấn' }, { atMs: now - 2 * HOUR, text: 'Cập nhật nhu cầu' }, { atMs: now - 2 * HOUR, text: 'Thêm việc: Gửi báo giá 60 hộp ô long sen' }, { atMs: now - 5 * HOUR, text: 'Tạo khách' }],
  }),
  mk('Cửa hàng An Nhiên', 'consulting', { sdt: '0933555666', the: ['đại lý'], due: ['Gọi lại, khách muốn lấy thử 10 hộp', 2 * DAY] }),
  mk('Chị Thu', 'consulting', { the: ['quà tặng công ty'] }),
  mk('Anh Minh', 'quoted', { sdt: '0944777888', the: ['hỏi sỉ', 'trà sen tây hồ'], due: ['Hỏi lại báo giá 200 hộp', -3 * DAY], capNhatMs: now - 4 * DAY }),
  mk('Cô Hạnh', 'quoted', { sdt: '0966111999', the: ['đại lý'], due: ['Hỏi lại đại lý cấp 2', 4 * DAY] }),
  mk('Anh Dũng', 'deposit', { sdt: '0977222333', the: ['hỏi sỉ', 'ô long sen'], due: ['Xác nhận ngày giao 80 hộp', DAY], referredBy: 'c-tra-quan-moc' }),
  mk('Trà quán Mộc', 'won', { sdt: '0922888777', the: ['đại lý', 'ô long sen'], due: ['Chăm định kỳ', 9 * DAY], orders: ords([12, 'paid'], [14, 'paid'], [16, 'paid']), ease: 9 }),
  mk('Đại lý Hương Sen', 'won', { the: ['đại lý', 'ô long sen'], orders: ords([10, 'paid'], [12, 'paid']), ease: 7, referredBy: 'c-tra-quan-moc' }),
  mk('Chị Mai', 'won', { the: ['đại lý', 'cửa hàng đặc sản'], orders: ords([8, 'paid'], [6, 'paid']), ease: 8, referredBy: 'c-tra-quan-moc' }),
  mk('Anh Khôi', 'won', { the: ['quán cà phê'], orders: ords([9, 'paid'], [7, 'late']), ease: 8, referredBy: 'c-dai-ly-huong-sen' }),
  mk('Chị Ngân', 'won', { sdt: '0955333444', the: ['mua lẻ'], orders: ords([1, 'paid']), ease: 9, referredBy: 'c-chi-mai' }),
  mk('Công ty Việt An', 'won', { the: ['quà tặng công ty'], orders: ords([12, 'late'], [10, 'late'], [9, 'late']), ease: 4 }),
  mk('Chị Yến', 'won', { the: ['mua lẻ'], orders: ords([2, 'paid']), ease: 8 }),
  mk('Chị Vy', 'won', { the: ['mua lẻ'], orders: ords([1, 'paid']), ease: 7 }),
  mk('Anh Phong', 'won', { the: ['mua lẻ'], orders: ords([3, 'late']), ease: 6 }),
  mk('Anh Sơn', 'won', { the: ['mua lẻ'], orders: ords([2, 'late']), ease: null }),
  mk('Anh Phúc', 'lost', { the: ['hỏi sỉ'] }),
];
if (mode() === 'no-orders') for (const c of customers) c.orders = [];

// Anh Dũng's note was changed in Obsidian (Mất) while the app moved him to Đặt cọc: an open giai_doan conflict
const conflicts: Array<{ id: number; customerId: string; noteValue: string; appValue: string; baseValue: string; atMs: number }> = [
  { id: 1, customerId: 'c-anh-dung', noteValue: 'mat', appValue: 'dat-coc', baseValue: 'da-bao-gia', atMs: now - 20 * 60_000 },
];
let weights: Weights = DEFAULT_WEIGHTS;
let portraitAt: number | null = null;

const find = (id: string) => {
  const c = customers.find((x) => x.id === id);
  if (!c) throw new CrmMockError(404, 'not_found', 'Không tìm thấy khách này.');
  return c;
};

const referrals = (id: string) => customers.filter((c) => c.referredBy === id).length;
const scores = () =>
  scoreCustomers(
    customers.map((c) => ({ id: c.id, orders: c.orders.map((o) => ({ amount: o.amount, dueAtMs: o.dueAtMs, paidAtMs: o.paidAtMs })), ease: c.ease, referrals: referrals(c.id) })),
    weights,
    Date.now(),
  );
const traitC = (c: MockCustomer): TraitCustomer => ({ id: c.id, tags: c.the, referred: !!c.referredBy, nguon: c.nguon });
function groups() {
  const rows = scores();
  const byId = new Map(customers.map((c) => [c.id, c]));
  const a = rows.filter((r) => r.rank === 'A').map((r) => traitC(byId.get(r.id)!));
  const rest = rows.filter((r) => r.rank === 'B' || r.rank === 'C').map((r) => traitC(byId.get(r.id)!));
  const buyers = new Set(rows.map((r) => r.id));
  const candidates = customers.filter((c) => !buyers.has(c.id) && c.stage !== 'lost').map(traitC);
  const summary = commonTraits(a, rest);
  return { rows, summary, matches: lookalikes(candidates, summary.traits) };
}
const orderDto = (o: MockOrder) => ({ ...o, late: isLate(o, Date.now()) });
const conflictDto = (k: (typeof conflicts)[number]) => ({
  id: k.id, field: 'giai_doan', noteValue: k.noteValue, appValue: k.appValue, baseValue: k.baseValue, notePath: `khach-hang/${slug(find(k.customerId).ten)}.md`, atMs: k.atMs,
});
const touch = (c: MockCustomer, text: string) => {
  c.log.unshift({ atMs: Date.now(), text });
  c.capNhatMs = Date.now();
};
const rankOf = (id: string) => scores().find((r) => r.id === id)?.rank ?? null;
const vnd = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;

/** the note as it would be on disk, built from the same data */
const noteOf = (c: MockCustomer) => {
  const next = c.tasks.find((t) => !t.done);
  const conflict = conflicts.find((k) => k.customerId === c.id);
  const rank = rankOf(c.id);
  const fm = [
    '---', 'loai: khach-hang', `id: ${c.id}`, `ten: ${c.ten}`, ...(c.sdt ? [`sdt: "${c.sdt}"`] : []), `giai_doan: ${conflict ? conflict.noteValue : SLUG[c.stage]}`,
    ...(c.the.length ? [`the: [${c.the.map(slug).join(', ')}]`] : []), ...(next ? [`viec_tiep: ${next.title}`, `han: ${new Date(next.dueAtMs + 7 * HOUR).toISOString().slice(0, 10)}`] : []),
    `cap_nhat: ${new Date(c.capNhatMs).toISOString()}`, ...(c.orders.length ? [`da_mua: ${c.orders.reduce((n, o) => n + o.amount, 0)}`] : []), ...(rank ? [`hang: ${rank}`] : []),
    ...(c.referredBy ? [`gioi_thieu_boi: "[[${slug(find(c.referredBy).ten)}]]"`] : []), 'nguon: Bài đăng "Trà sen Tây Hồ"', '---',
  ];
  const orders = c.orders.length
    ? `\n\n<!-- aios:begin don-hang -->\n## Đơn hàng\n\n${c.orders.map((o) => `- ${new Date(o.orderedAtMs + 7 * HOUR).toISOString().slice(0, 10)} · ${vnd(o.amount)}`).join('\n')}\n<!-- aios:end don-hang -->`
    : '';
  return `${fm.join('\n')}\n# ${c.ten}\n\n<!-- aios:begin khach-can-gi -->\n## Khách cần gì\n\n${c.need.length ? c.need.map((n) => `- ${n.label}: ${n.value}`).join('\n') : 'Chưa có thông tin.'}\n<!-- aios:end khach-can-gi -->\n\nGhi chú của tôi: khách này hay hỏi giá lúc 9 giờ tối.\n\n<!-- aios:begin nhat-ky -->\n## Nhật ký\n\n${c.log.map((l) => `- ${new Date(l.atMs + 7 * HOUR).toISOString().slice(0, 16).replace('T', ' ')} · ${l.text}`).join('\n')}\n<!-- aios:end nhat-ky -->${orders}\n`;
};

const row = (c: MockCustomer) => {
  const open = c.tasks.filter((t) => !t.done).sort((a, b) => a.dueAtMs - b.dueAtMs);
  const folder = unconfigured() ? null : FOLDER;
  return {
    id: c.id, ten: c.ten, sdt: c.sdt, email: c.email, congTy: c.congTy, giaiDoan: c.stage, giaiDoanGhiChu: SLUG[c.stage], the: c.the,
    viecTiep: open[0] ? { id: open[0].id, title: open[0].title, dueAtMs: open[0].dueAtMs } : null, soViec: open.length, revision: c.revision, capNhatMs: c.capNhatMs,
    folderId: folder, notePath: folder ? `khach-hang/${slug(c.ten)}.md` : null, exportedAt: folder ? c.capNhatMs + 1000 : null, trangThai: folder ? 'da-xuat' : 'chua-xuat',
    hang: rankOf(c.id), xungDot: conflicts.some((k) => k.customerId === c.id),
  };
};

crmMockRoutes.push(['GET', '/m/crm/status', () => (unconfigured()
  ? { state: 'chua-cau-hinh', message: 'Chưa chọn thư mục Second Brain cho ghi chú khách. Vào cài đặt module CRM, điền mã thư mục.', running: false }
  : { state: 'san-sang', message: 'Ghi chú khách đã khớp với dữ liệu.', folderId: FOLDER, exported: customers.length, conflicts: conflicts.length })]);
crmMockRoutes.push(['GET', '/m/crm/customers', () => ({ items: customers.map(row), next: null })]);
crmMockRoutes.push(['GET', '/m/crm/customers/:id', ([id]) => {
  const c = find(id!);
  const g = groups();
  const s = g.rows.find((r) => r.id === c.id);
  const look = g.matches.find((m) => m.id === c.id);
  return {
    ...row(c), nhuCau: c.need, ghiChuChamSoc: c.note, viecMo: c.tasks.filter((t) => !t.done), nhatKy: c.log,
    donHang: [...c.orders].sort((a, b) => b.orderedAtMs - a.orderedAtMs).map(orderDto),
    diem: s
      ? { ease: s.ease, revenue: s.revenue, onTime: s.onTime, referral: s.referral, total: s.total, rank: s.rank, missing: s.missing }
      : { ease: c.ease, revenue: null, onTime: null, referral: null, total: null, rank: null, missing: [] },
    xungDotGiaiDoan: conflicts.filter((k) => k.customerId === c.id).map(conflictDto),
    giongNhomA: !s && g.summary.traits.length ? { matched: look?.matched ?? 0, of: g.summary.traits.length } : null,
  };
}]);
crmMockRoutes.push(['GET', '/m/care/customers/:id', ([id]) => {
  const c = find(id!);
  return {
    id: c.id, revision: c.revision,
    conversations: [{ id: `conv-${c.id}`, title: c.ten, channel: 'zalo', primaryCustomerId: c.id, lastActivityMs: c.capNhatMs }],
    tasks: c.tasks,
  };
}]);
crmMockRoutes.push(['PUT', '/m/care/conversations/:id/customer-care', ([id], _q, b) => {
  const c = find(id!.replace(/^conv-/, ''));
  if (b.expectedCustomerRevision !== c.revision) throw new CrmMockError(409, 'STALE_REVISION', 'Hồ sơ vừa được sửa ở nơi khác.');
  const to = b.customer?.stage as Stage | undefined;
  if (to) {
    c.log.unshift({ atMs: Date.now(), text: `Đổi giai đoạn: ${STAGE_VI[c.stage]} → ${STAGE_VI[to]}` });
    c.stage = to;
  }
  c.revision += 1;
  c.capNhatMs = Date.now();
  return { ok: true };
}]);
crmMockRoutes.push(['PATCH', '/m/care/tasks/:id', ([id], _q, b) => {
  for (const c of customers) {
    const t = c.tasks.find((x) => x.id === id);
    if (!t) continue;
    if (b.expectedRevision !== t.revision) throw new CrmMockError(409, 'STALE_REVISION', 'Việc vừa được sửa ở nơi khác.');
    if (typeof b.done === 'boolean') { t.done = b.done; c.log.unshift({ atMs: Date.now(), text: `Xong việc: ${t.title}` }); }
    if (typeof b.dueAtMs === 'number') { t.dueAtMs = b.dueAtMs; c.log.unshift({ atMs: Date.now(), text: `Đổi hạn việc: ${t.title}` }); }
    t.revision += 1;
    c.capNhatMs = Date.now();
    return { ...t, customerId: c.id };
  }
  throw new CrmMockError(404, 'not_found', 'Không tìm thấy việc này.');
}]);

// ---- orders, ranking, portrait, conflicts

crmMockRoutes.push(['GET', '/m/crm/top', () => {
  const g = groups();
  const byId = new Map(customers.map((c) => [c.id, c]));
  const orderCount = customers.reduce((n, c) => n + c.orders.length, 0);
  return {
    weights, orderCount, folderConfigured: !unconfigured(), referralsKnown: !unconfigured(),
    rows: g.rows.map((r) => ({ ...r, ten: byId.get(r.id)!.ten, the: byId.get(r.id)!.the })),
    sizeA: g.summary.sizeA, sizeRest: g.summary.sizeRest, unranked: g.rows.filter((r) => r.total === null).length,
    traits: [
      ...g.summary.traits.map((t) => ({ text: t.text, a: t.inA.length, b: t.inRest.length, source: 'du-lieu' })),
      ...(portraitAt && g.summary.sizeA ? [{ text: 'Hỏi chính sách sỉ ngay tuần đầu', a: Math.min(2, g.summary.sizeA), b: 1, source: 'bot' }] : []),
    ],
    traitsReason: g.summary.reason,
    hypothesis: g.summary.sizeA > 0 && g.summary.sizeA < MIN_SOLID ? hypothesisLine(g.summary.sizeA) : null,
    portraitPath: portraitAt ? 'khach-hang/_chan-dung-khach-tot.md' : null, portraitAtMs: portraitAt,
    lookalikes: g.matches.map((m) => ({ ...m, ten: byId.get(m.id)!.ten })),
    bots: [{ id: 'bot-tro-ly', name: 'Trợ lý' }], defaultBot: 'bot-tro-ly',
  };
}]);
crmMockRoutes.push(['PUT', '/m/crm/weights', (_p, _q, b) => {
  const problem = weightsProblem(b);
  if (problem) throw new CrmMockError(400, 'bad_request', problem);
  weights = { revenue: b.revenue, onTime: b.onTime, referral: b.referral, ease: b.ease };
  return { ok: true, weights };
}]);
crmMockRoutes.push(['POST', '/m/crm/portrait', () => {
  portraitAt = Date.now();
  return { path: 'khach-hang/_chan-dung-khach-tot.md', botError: null, botTraits: 1 };
}]);
crmMockRoutes.push(['PUT', '/m/crm/customers/:id/ease', ([id], _q, b) => {
  const c = find(id!);
  if (b.ease !== null && (typeof b.ease !== 'number' || b.ease < 0 || b.ease > 10)) throw new CrmMockError(400, 'bad_request', 'Điểm dễ phục vụ là số từ 0 đến 10, hoặc để trống.');
  c.ease = b.ease;
  return { ok: true, ease: c.ease };
}]);
crmMockRoutes.push(['POST', '/m/crm/orders', (_p, _q, b) => {
  const c = find(b.customerId);
  if (!Number.isInteger(b.amount) || b.amount < 0) throw new CrmMockError(400, 'bad_request', 'Số tiền là số nguyên (đồng).');
  const o: MockOrder = { id: `o-${++orderSeq}`, amount: b.amount, orderedAtMs: b.orderedAtMs, dueAtMs: b.dueAtMs ?? null, paidAtMs: b.paidAtMs ?? null, note: b.note ?? null, revision: 1 };
  c.orders.push(o);
  touch(c, 'Ghi nhận đơn');
  return orderDto(o);
}]);
const orderOf = (id: string) => {
  for (const c of customers) {
    const o = c.orders.find((x) => x.id === id);
    if (o) return { c, o };
  }
  throw new CrmMockError(404, 'not_found', 'Không tìm thấy đơn này.');
};
crmMockRoutes.push(['PUT', '/m/crm/orders/:id', ([id], _q, b) => {
  const { c, o } = orderOf(id!);
  if (b.expectedRevision !== o.revision) throw new CrmMockError(409, 'conflict', 'Đơn vừa được sửa ở nơi khác. Tải lại rồi sửa tiếp.');
  Object.assign(o, { amount: b.amount ?? o.amount, orderedAtMs: b.orderedAtMs ?? o.orderedAtMs, dueAtMs: b.dueAtMs ?? null, paidAtMs: b.paidAtMs ?? null, note: b.note ?? null, revision: o.revision + 1 });
  touch(c, 'Sửa đơn');
  return orderDto(o);
}]);
crmMockRoutes.push(['DELETE', '/m/crm/orders/:id', ([id], q) => {
  const { c, o } = orderOf(id!);
  if (Number(q.get('expectedRevision')) !== o.revision) throw new CrmMockError(409, 'conflict', 'Đơn vừa được sửa ở nơi khác. Tải lại rồi xoá.');
  c.orders = c.orders.filter((x) => x !== o);
  touch(c, 'Xoá đơn');
  return { ok: true };
}]);
crmMockRoutes.push(['GET', '/m/crm/conflicts', () => ({ items: conflicts.map((k) => ({ ...conflictDto(k), customerId: k.customerId, ten: find(k.customerId).ten })) })]);
crmMockRoutes.push(['POST', '/m/crm/conflicts/:id/resolve', ([id], _q, b) => {
  const i = conflicts.findIndex((k) => k.id === Number(id));
  if (i < 0) throw new CrmMockError(404, 'not_found', 'Không tìm thấy mục khác nhau này.');
  const k = conflicts[i]!;
  const c = find(k.customerId);
  if (b.keep === 'note') {
    const to = (Object.keys(SLUG) as Stage[]).find((s) => SLUG[s] === k.noteValue)!;
    touch(c, `Đổi giai đoạn: ${STAGE_VI[c.stage]} → ${STAGE_VI[to]}`);
    c.stage = to;
    c.revision += 1;
  }
  conflicts.splice(i, 1);
  return { ...conflictDto(k), resolution: b.keep };
}]);

// the notes themselves: the existing mock GET /brain/file reads d.brainFiles
for (const c of customers) Object.defineProperty(d.brainFiles, `${FOLDER}:khach-hang/${slug(c.ten)}.md`, { enumerable: true, configurable: true, get: () => noteOf(c) });

// the module itself, so it shows as on and /m/crm/* routes are mounted
if (!d.modules.some((m) => m.manifest.id === 'crm')) {
  d.modules.push({
    manifest: {
      id: 'crm', name: 'Khách hàng (ghi chú)', description: 'Mỗi khách trong Chăm sóc khách hàng có một ghi chú khach-hang/<ten>.md trong Second Brain.', version: '0.2.0', category: 'sales', requires: { modules: ['care'] },
      tables: ['crm_note_index', 'crm_sync_state', 'crm_orders', 'crm_scores', 'crm_export_queue', 'crm_field_base', 'crm_sync_conflicts', 'crm_portrait', 'crm_weights'],
    },
    state: { id: 'crm', enabled: true, version: '0.2.0', installedAt: new Date(now - 2 * DAY).toISOString(), settings: { folderId: FOLDER } },
    requirements: [{ kind: 'module', id: 'care', ok: true, message: 'Module care đã bật' }], ready: true, hasServer: true, hasWeb: true, agentTemplates: [],
  });
}

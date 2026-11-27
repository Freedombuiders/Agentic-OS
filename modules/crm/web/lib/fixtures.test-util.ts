import { vi } from 'vitest';
import type { CareCustomerLite, CrmApi, CrmStatus, CustomerDetailDto, CustomerRowDto, TopDto } from './types';

export const NOW = Date.UTC(2026, 10, 26, 3, 0, 0); // 26/11/2026 10:00 in Vietnam
const H = 3_600_000;
const D = 24 * H;

export const row = (o: Partial<CustomerRowDto> & Pick<CustomerRowDto, 'id' | 'ten'>): CustomerRowDto => ({
  sdt: null, email: null, congTy: null, giaiDoan: 'new', giaiDoanGhiChu: 'moi', the: [], viecTiep: null, soViec: 0, revision: 2, capNhatMs: NOW - D,
  folderId: 'ban-hang', notePath: `khach-hang/${o.id}.md`, exportedAt: NOW, trangThai: 'da-xuat', hang: null, xungDot: false, ...o,
});

export const ROWS: CustomerRowDto[] = [
  row({ id: 'hoa', ten: 'Chị Hoa', giaiDoan: 'new', giaiDoanGhiChu: 'moi', the: ['quà tết'], viecTiep: { id: 't-hoa', title: 'Trả lời tin Combo Tết', dueAtMs: NOW - 2 * H }, soViec: 1 }),
  row({ id: 'lan', ten: 'Chị Lan', sdt: '0901234567', giaiDoan: 'consulting', giaiDoanGhiChu: 'dang-tu-van', the: ['hỏi sỉ', 'ô long sen'], viecTiep: { id: 't-lan', title: 'Gửi báo giá', dueAtMs: NOW + 2 * D }, soViec: 1 }),
  row({ id: 'minh', ten: 'Anh Minh', giaiDoan: 'quoted', giaiDoanGhiChu: 'da-bao-gia', the: ['hỏi sỉ'], viecTiep: { id: 't-minh', title: 'Hỏi lại báo giá', dueAtMs: NOW - 3 * D }, soViec: 1 }),
  row({ id: 'tuan', ten: 'Anh Tuấn', giaiDoan: 'new', giaiDoanGhiChu: 'moi', notePath: null, folderId: null, trangThai: 'chua-xuat' }),
];

export const DETAIL_LAN: CustomerDetailDto = {
  ...ROWS[1]!,
  nhuCau: [{ field: 'service', label: 'Dịch vụ', value: 'Trà ô long sen' }, { field: 'people', label: 'Số người', value: '60 hộp' }],
  ghiChuChamSoc: 'Hay nhắn buổi tối',
  viecMo: [{ id: 't-lan', title: 'Gửi báo giá', dueAtMs: NOW + 2 * D }],
  nhatKy: [{ atMs: NOW - H, text: 'Đổi giai đoạn: Mới → Đang tư vấn' }, { atMs: NOW - 5 * H, text: 'Tạo khách' }],
  donHang: [],
  diem: { ease: null, revenue: null, onTime: null, referral: null, total: null, rank: null, missing: [] },
  xungDotGiaiDoan: [],
  giongNhomA: null,
};

export const CARE_LAN: CareCustomerLite = {
  id: 'lan', revision: 2,
  conversations: [
    { id: 'conv-old', title: 'Nhóm khác', channel: 'zalo', primaryCustomerId: 'someone-else', lastActivityMs: NOW },
    { id: 'conv-lan', title: 'Chị Lan', channel: 'zalo', primaryCustomerId: 'lan', lastActivityMs: NOW - H },
  ],
  tasks: [
    { id: 't-lan', title: 'Gửi báo giá', dueAtMs: NOW + 2 * D, done: false, revision: 4 },
    { id: 't-old', title: 'Việc đã xong', dueAtMs: NOW - D, done: true, revision: 1 },
  ],
};

/** no order recorded yet */
export const TOP_EMPTY: TopDto = {
  weights: { revenue: 40, onTime: 20, referral: 25, ease: 15 }, orderCount: 0, folderConfigured: true, referralsKnown: true, rows: [], sizeA: 0, sizeRest: 0,
  unranked: 0, traits: [], traitsReason: 'Chưa có khách hạng A.', hypothesis: null, portraitPath: null, portraitAtMs: null, lookalikes: [], bots: [], defaultBot: null,
};

const rankRow = (id: string, ten: string, rank: 'A' | 'B' | 'C' | null, total: number | null, o: Partial<TopDto['rows'][number]> = {}): TopDto['rows'][number] => ({
  id, ten, the: [], rank, total, revenue: 5, onTime: 10, referral: 0, ease: total === null ? null : 7, revenueTotal: 5_000_000, orderCount: 1, lateCount: 0, missing: total === null ? ['ease'] : [], ...o,
});

export const TOP_FULL: TopDto = {
  ...TOP_EMPTY,
  orderCount: 6,
  rows: [
    rankRow('moc', 'Trà quán Mộc', 'A', 9.6, { revenue: 10, referral: 8, ease: 9, revenueTotal: 42_000_000, orderCount: 3 }),
    rankRow('mai', 'Chị Mai', 'B', 6.1),
    rankRow('vietan', 'Công ty Việt An', 'C', 4.6, { revenue: 10, onTime: 0, lateCount: 3, ease: 4 }),
    rankRow('ngan', 'Chị Ngân', null, null),
  ],
  sizeA: 1, sizeRest: 2, unranked: 1,
  traits: [{ text: 'Có thẻ “đại lý”', a: 1, b: 0, source: 'du-lieu' }, { text: 'Có cửa hàng riêng', a: 1, b: 1, source: 'bot' }],
  traitsReason: null,
  hypothesis: 'Giả thuyết: nhóm A mới có 1 khách, cần thêm dữ liệu (đơn hàng, điểm dễ phục vụ) thì kết quả mới chắc.',
  portraitPath: 'khach-hang/_chan-dung-khach-tot.md',
  lookalikes: [{ id: 'lan', ten: 'Chị Lan', matched: 1, of: 1 }],
  bots: [{ id: 'bot-tro-ly', name: 'Trợ lý' }], defaultBot: 'bot-tro-ly',
};

export const STATUS_OK: CrmStatus = { state: 'san-sang', message: 'Ghi chú khách đã khớp với dữ liệu.', folderId: 'ban-hang' };
export const STATUS_NONE: CrmStatus = { state: 'chua-cau-hinh', message: 'Chưa chọn thư mục Second Brain cho ghi chú khách.' };

/** A fake server: every method is a spy with a sensible default; pass overrides to change one. */
export function fakeApi(over: Partial<CrmApi> = {}): CrmApi & { [K in keyof CrmApi]: ReturnType<typeof vi.fn> } {
  const api = {
    status: vi.fn(async () => STATUS_OK),
    customers: vi.fn(async () => ROWS.map((r) => ({ ...r }))),
    customer: vi.fn(async () => DETAIL_LAN),
    careCustomer: vi.fn(async () => CARE_LAN),
    noteFile: vi.fn(async () => ({ content: '---\nloai: khach-hang\nten: Chị Lan\n---\n# Chị Lan\n' })),
    brainFolders: vi.fn(async () => [{ id: 'ban-hang', name: 'Bán hàng', path: '/Users/me/Brain/ban-hang' }]),
    changeStage: vi.fn(async () => undefined),
    patchTask: vi.fn(async () => undefined),
    top: vi.fn(async () => TOP_EMPTY),
    addOrder: vi.fn(async (_c: string, o: { amount: number; orderedAtMs: number }) => ({ id: 'o1', revision: 1, dueAtMs: null, paidAtMs: null, note: null, late: false, ...o })),
    updateOrder: vi.fn(async () => undefined),
    deleteOrder: vi.fn(async () => undefined),
    setEase: vi.fn(async () => undefined),
    setWeights: vi.fn(async () => undefined),
    refreshPortrait: vi.fn(async () => ({ path: 'khach-hang/_chan-dung-khach-tot.md', botError: null, botTraits: 0 })),
    conflicts: vi.fn(async () => []),
    resolveConflict: vi.fn(async () => undefined),
    ...over,
  };
  return api as never;
}

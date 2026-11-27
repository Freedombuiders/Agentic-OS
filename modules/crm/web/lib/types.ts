// DTOs of GET /api/m/crm/* (see modules/crm/server/views.ts) and the few care shapes the screens write through.
import type { ConflictDto, CustomerDetailDto, CustomerRowDto, OrderDto, TopDto } from '@modules/crm/server/views';

export type { ConflictDto, CustomerDetailDto, CustomerRowDto, OrderDto, TopDto };
export type Weights = TopDto['weights'];

export interface OrderInput {
  amount: number;
  orderedAtMs: number;
  dueAtMs: number | null;
  paidAtMs: number | null;
  note: string | null;
}

/** an open giai_doan conflict, with the customer it is about */
export interface ConflictItem extends ConflictDto {
  customerId: string;
  ten: string;
}
export type Stage = CustomerRowDto['giaiDoan'];

export interface CrmStatus {
  /** chua-cau-hinh | thieu-care | dang-chay | loi | san-sang */
  state: string;
  message: string;
  folderId?: string;
  exported?: number;
  /** open giai_doan conflicts */
  conflicts?: number;
}

export interface BrainFolderLite {
  id: string;
  name: string;
  /** absolute path on disk */
  path: string;
}

/** the part of care's customer detail the profile needs: tasks to act on and the chat to open */
export interface CareCustomerLite {
  id: string;
  revision: number;
  conversations: Array<{ id: string; title: string; channel: string; primaryCustomerId: string | null; lastActivityMs: number }>;
  tasks: Array<{ id: string; title: string; dueAtMs: number; done: boolean; revision: number }>;
}

/** Everything the three screens ask of the server. Tests pass a fake. */
export interface CrmApi {
  status(): Promise<CrmStatus>;
  /** every customer (all pages) */
  customers(): Promise<CustomerRowDto[]>;
  customer(id: string): Promise<CustomerDetailDto>;
  /** care's own customer record: revision, conversations and tasks (with revisions) */
  careCustomer(id: string): Promise<CareCustomerLite>;
  /** the actual markdown of a note, read through the existing GET /api/brain/file */
  noteFile(folderId: string, path: string): Promise<{ content: string }>;
  brainFolders(): Promise<BrainFolderLite[]>;
  /** care's owner-only customer update (PUT /conversations/:id/customer-care); the note follows through the exporter */
  changeStage(customerId: string, stage: Stage): Promise<void>;
  /** care's PATCH /tasks/:id */
  patchTask(taskId: string, body: { expectedRevision: number; done?: boolean; dueAtMs?: number }): Promise<void>;
  /** Khách tốt nhất: ranking, traits, lookalikes */
  top(): Promise<TopDto>;
  addOrder(customerId: string, o: OrderInput): Promise<OrderDto>;
  updateOrder(id: string, expectedRevision: number, o: OrderInput): Promise<OrderDto>;
  deleteOrder(id: string, expectedRevision: number): Promise<void>;
  /** the owner's "dễ phục vụ" 0..10, null to clear */
  setEase(customerId: string, ease: number | null): Promise<void>;
  setWeights(w: Weights): Promise<void>;
  /** write the portrait note; with a bot id, ask that bot for more traits first */
  refreshPortrait(agentId: string | null): Promise<{ path: string | null; botError: string | null; botTraits: number }>;
  conflicts(): Promise<ConflictItem[]>;
  resolveConflict(id: number, keep: 'app' | 'note'): Promise<void>;
}

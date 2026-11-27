/**
 * Request and response shapes of agenticos-cloud (cloud/), as the app sees them.
 *
 * Types only: nothing here exists at run time, so import with `import type`.
 * cloud/ annotates its JSON helpers and responses with these types, so a route
 * that stops matching fails `npm run typecheck` there; cloud/src/routes/contract.test.ts
 * additionally checks the real responses carry exactly these keys.
 *
 * Times are ISO-8601 UTC strings. Errors are `ApiErrorBody`.
 */

/** Kinds of pack the store lists. Mirrors PACK_MODULES in cloud/src/packs/format.ts. */
export type PackModule = 'brain' | 'learn' | 'dream' | 'crm';
export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'disabled';
/** Why a session was created. The app always asks for `mobile`. */
export type SessionKind = 'mobile' | 'machine' | 'web';
export type ReleaseStatus = 'pending' | 'draft' | 'published' | 'yanked';
export type PackVisibility = 'public' | 'unlisted';

export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, unknown> };
}

export interface ApiUser {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  lastSeenAt: string | null;
}

export interface ApiSession {
  id: string;
  kind: SessionKind;
  label: string | null;
  createdAt: string;
  expiresAt: string;
  /** True for the session that made this request. */
  current: boolean;
}

/** POST /auth/google */
export interface GoogleSignInRequest {
  idToken: string;
  kind: SessionKind;
  label?: string;
}

/** Response of POST /auth/google (and /auth/exchange, /auth/dev). `token` is shown once. */
export interface AuthResponse {
  token: string;
  user: ApiUser;
  session: ApiSession;
}

/** GET /me */
export interface MeResponse {
  user: ApiUser;
  sessions: ApiSession[];
}

/** POST /auth/logout, DELETE /me/sessions/:id, DELETE /me */
export interface OkResponse {
  ok: true;
}

export interface ApiRelease {
  id: string;
  version: string;
  status: ReleaseStatus;
  /** Bytes of the zip. */
  size: number | null;
  sha256: string | null;
  notesCount: number | null;
  keyId: string | null;
  minAppVersion: string | null;
  license: string | null;
  author: string | null;
  createdAt: string;
  publishedAt: string | null;
  yankedAt: string | null;
}

export interface ApiPack {
  id: string;
  module: PackModule;
  name: string;
  summary: string | null;
  industry: string | null;
  visibility: PackVisibility;
  coverUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/** An item of GET /packs: the pack and its newest published release. */
export interface PackListItem extends ApiPack {
  latest: ApiRelease;
}

/** GET /packs?module=&industry=&q= */
export interface PackListResponse {
  items: PackListItem[];
}

export interface PackFile {
  path: string;
  /** Note kind (`loai`) for notes, null for assets. */
  loai: string | null;
  sha256: string;
}

/** GET /packs/:id. `latest` is null only for an admin looking at a pack with no published release. */
export interface PackDetail extends ApiPack {
  license: string | null;
  author: string | null;
  latest: ApiRelease | null;
  releases: ApiRelease[];
  /** Files of the latest release. */
  files: PackFile[];
}

// ---------------------------------------------------------------- machines and pairing (T23)

/** A computer running AIOS-Lite, as its owner sees it in GET /machines. */
export interface ApiMachine {
  id: string;
  label: string;
  /** Current address of the machine's tunnel (https://….trycloudflare.com), null when the phone gateway is off. */
  tunnelUrl: string | null;
  /** True when the machine reported in recently (see `lastSeenAt`). */
  online: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

/** GET /machines */
export interface MachineListResponse {
  items: ApiMachine[];
}

/** POST /machines (machine session). `publicKey` is the base64 raw Ed25519 public key of the machine. */
export interface RegisterMachineRequest {
  label: string;
  publicKey: string;
}

/**
 * PUT /machines/:id/tunnel (machine session). `signature` is base64 Ed25519, made with the machine's
 * private key, over the UTF-8 text `agenticos-tunnel-v1\n<machineId>\n<tunnelUrl or empty>\n<ts>`.
 */
export interface TunnelReportRequest {
  tunnelUrl: string | null;
  /** Milliseconds since epoch when the machine signed. Must be close to the cloud's clock and newer than the last report. */
  ts: number;
  signature: string;
}

/** POST /machines/:id/pair-ticket (mobile session). The ticket is a one-time ES256 JWT, valid 5 minutes. */
export interface PairTicketResponse {
  ticket: string;
  expiresAt: string;
  machine: ApiMachine;
}

// ---------------------------------------------------------------- the machine's phone gateway (/mobile/*, T23)

/** What a paired phone may do. Each /mobile route needs one. */
export type DeviceScope = 'read' | 'approve' | 'reply';

/** POST /mobile/pair on the machine, through its tunnel. */
export interface MobilePairRequest {
  ticket: string;
  /** Shown in the machine's device list, e.g. "iPhone của Lan". */
  label: string;
  /** Defaults to every scope. */
  scopes?: DeviceScope[];
}

export interface MobileDevice {
  id: string;
  label: string;
  scopes: DeviceScope[];
  createdAt: string;
  lastSeenAt: string | null;
}

/** The machine a phone is paired with. */
export interface MobileMachine {
  id: string;
  label: string;
}

/** Response of POST /mobile/pair. `token` is shown once; the machine keeps only its hash. */
export interface MobilePairResponse {
  token: string;
  device: MobileDevice;
  machine: MobileMachine;
}

/** GET /mobile/me */
export interface MobileMeResponse {
  device: MobileDevice;
  machine: MobileMachine;
}

export type AttentionSeverity = 'info' | 'warn' | 'error';

/** One "Cần bạn" item on the machine. `kind` is e.g. review, failed, budget, blocked, question. */
export interface MobileAttentionItem {
  key: string;
  kind: string;
  title: string;
  detail: string | null;
  severity: AttentionSeverity;
  taskId: number | null;
  moduleId: string | null;
  createdAt: string;
  /** T25: where tapping the item leads on the phone. */
  target: MobileTarget;
}

/** T25: a screen on the phone. `conversation` opens that chat; `attention` stays on Cần bạn. */
export type MobileTarget = { type: 'conversation'; conversationId: string } | { type: 'attention' };

/** GET /mobile/attention */
export interface MobileAttentionResponse {
  items: MobileAttentionItem[];
}

// ---------------------------------------------------------------- T25: inbox, drafts, replies, push on the phone

/** The three inbox filters: everything, unread, the customer waits for an answer. */
export type MobileInboxFilter = 'all' | 'unread' | 'unanswered';
/** Per-conversation bot mode (care `PUT /conversations/:id/ai`). */
export type MobileBotMode = 'auto' | 'draft' | 'off';
/**
 * The state label the machine computes for a conversation (T07):
 * review = Chờ bạn duyệt, active = Bot đang chăm, yielded = Bot nhường bạn, handoff = Chuyển cho bạn, none = Chưa gán bot.
 */
export type MobileBotLabel = 'review' | 'active' | 'yielded' | 'handoff' | 'none';

export interface MobileConversation {
  id: string;
  title: string;
  channel: string;
  isGroup: boolean;
  /** one-line preview of the newest message, or null */
  preview: string | null;
  previewFromCustomer: boolean;
  lastActivityAt: string;
  unread: boolean;
  /** the customer wrote last and waits for an answer */
  waiting: boolean;
  label: MobileBotLabel;
  pendingDrafts: number;
  paused: boolean;
  /** care's conversation revision; the phone passes it back when it sends */
  revision: number;
}

/** GET /mobile/inbox?filter=&cursor= */
export interface MobileInboxResponse {
  items: MobileConversation[];
  nextCursor: string | null;
}

/** GET /mobile/inbox/:id, and the answer of PUT /mobile/inbox/:id/mode */
export interface MobileConversationResponse {
  conversation: MobileConversation;
  /** what the bot does here: auto = replies by itself, draft = writes drafts for you, off = stays out */
  mode: MobileBotMode;
}

export type MobileSenderRole = 'customer' | 'self' | 'operator' | 'agent' | 'system';

export interface MobileMessage {
  id: string;
  direction: 'in' | 'out';
  /** customer, self (sent from the Zalo app outside AgenticOS), operator (the owner from AgenticOS), agent (the bot) */
  senderRole: MobileSenderRole;
  senderName: string | null;
  text: string;
  /** the message has pictures or files; the phone shows a placeholder in this version */
  hasAttachments: boolean;
  deleted: boolean;
  sentAt: string;
}

/** GET /mobile/inbox/:id/messages?before=|after= (40 at a time). Oldest first. */
export interface MobileMessagesResponse {
  items: MobileMessage[];
  /** pass as `before` to load older messages; null at the start of the conversation */
  olderCursor: string | null;
  /** pass as `after` to poll for newer messages */
  newerCursor: string | null;
}

export interface MobileDraft {
  id: string;
  conversationId: string;
  text: string;
  /** the revision the owner is looking at; approving another one is refused */
  revision: number;
  status: 'draft' | 'needs_review';
  /** why the bot stopped and asks the owner (free text from the machine), or null */
  reason: string | null;
  createdAt: string;
}

/** GET /mobile/inbox/:id/draft */
export interface MobileDraftResponse {
  draft: MobileDraft | null;
}

/** POST /mobile/drafts/:id/approve. With `text`, the edit becomes a new revision and that revision is approved ("Sửa rồi gửi"). */
export interface MobileApproveRequest {
  expectedRevision: number;
  text?: string;
}

/** Answer of approve / discard. */
export interface MobileDraftActionResponse {
  id: string;
  status: string;
  revision: number;
}

/** POST /mobile/inbox/:id/send. `clientRequestId` is made on the phone: a retry or double tap sends one message. */
export interface MobileSendRequest {
  clientRequestId: string;
  text: string;
}

export interface MobileSendResponse {
  intentId: string;
  status: string;
  duplicate: boolean;
}

/** PUT /mobile/inbox/:id/mode */
export interface MobileModeRequest {
  mode: MobileBotMode;
}

/** PUT /mobile/push-token. `token: null` turns notifications off for this phone. */
export interface MobilePushTokenRequest {
  token: string | null;
  /** "HH:MM" in the phone's own time; null = no quiet hours */
  quietHours?: { start: string; end: string } | null;
  utcOffsetMinutes?: number;
}

/** GET /mobile/push/:ref: what a notification was about. */
export interface MobilePushRefResponse {
  target: MobileTarget;
  count: number;
}

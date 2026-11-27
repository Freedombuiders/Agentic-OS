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
}

/** GET /mobile/attention */
export interface MobileAttentionResponse {
  items: MobileAttentionItem[];
}

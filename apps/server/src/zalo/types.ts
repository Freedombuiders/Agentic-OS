// Phần tối thiểu của zca-js mà server dùng. Test thay bằng lớp giả; bản thật nằm ở zca-adapter.ts.
export interface ZaloListenerLike {
  on(event: string, cb: (...args: any[]) => void): unknown;
  start(opts?: { retryOnClose?: boolean }): void;
  stop(): void;
}
export interface ZaloApiLike {
  listener: ZaloListenerLike;
  getOwnId(): string;
  sendMessage(msg: string, threadId: string, type?: number): Promise<{ message: { msgId: number | string } | null }>;
  getUserInfo(id: string): Promise<{ changed_profiles?: Record<string, { displayName?: string; zaloName?: string; avatar?: string; phoneNumber?: string }> }>;
}
export interface ZaloCredentials { imei: string; cookie: unknown; userAgent: string }
export type QrEvent =
  | { type: 'generated'; image: string }
  | { type: 'expired' }
  | { type: 'scanned'; displayName: string }
  | { type: 'declined' }
  | { type: 'credentials'; creds: ZaloCredentials };
export interface QrHandle { abort(): void; retry(): void }
export interface ZaloLibLike {
  loginQR(onEvent: (e: QrEvent, h: QrHandle) => void): Promise<ZaloApiLike>;
  login(creds: ZaloCredentials): Promise<ZaloApiLike>;
}

/** Tin đã chuẩn hoá từ listener. */
export interface NormalizedMessage {
  accountId: string;
  peerId: string;
  kind: 'dm' | 'group';
  isSelf: boolean;
  extId: string;
  text: string;
  msgKind: string;
  sentAtMs: number;
  senderName: string;
  /** Chỉ có ở nhóm: tin có @nhắc tới nick mình (zca-js data.mentions[].uid). */
  mentionsMe?: boolean;
  /** Tin trả lời (quote) một tin do nick mình gửi (zca-js data.quote.ownerId). */
  quoteOfMine?: boolean;
}

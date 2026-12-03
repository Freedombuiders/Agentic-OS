// Phần tối thiểu của zca-js mà server dùng. Test thay bằng lớp giả; bản thật nằm ở zca-adapter.ts.
export interface ZaloListenerLike {
  on(event: string, cb: (...args: any[]) => void): unknown;
  start(opts?: { retryOnClose?: boolean }): void;
  stop(): void;
  off?(event: string, cb: (...args: any[]) => void): unknown;
  /** Xin Zalo đẩy tin cũ (sự kiện 'old_messages'). threadType: 0 = 1-1, 1 = nhóm. */
  requestOldMessages?(threadType: number, lastMsgId?: string | null): void;
}
export interface ZaloApiLike {
  listener: ZaloListenerLike;
  getOwnId(): string;
  sendMessage(
    msg: string | { msg: string; attachments?: Array<{ data: Buffer; filename: string; metadata: { totalSize: number; width?: number; height?: number } }>; quote?: ZaloQuote; mentions?: ZaloMention[]; urgency?: number },
    threadId: string,
    type?: number,
  ): Promise<{ message: { msgId: number | string } | null; attachment?: { msgId: number | string }[] }>;
  /** Thả cảm xúc (icon '' = bỏ cảm xúc). Tuỳ chọn để lớp giả cũ vẫn biên dịch. */
  addReaction?(icon: string, dest: { data: { msgId: string; cliMsgId: string }; threadId: string; type: number }): Promise<unknown>;
  /** Thu hồi tin của mình. */
  undo?(payload: { msgId: string | number; cliMsgId: string | number }, threadId: string, type?: number): Promise<unknown>;
  /** Hiện "đang soạn tin…" phía người nhận (type 0 = người, 1 = nhóm). Zalo tự tắt sau vài giây. */
  sendTypingEvent?(threadId: string, type?: number): Promise<unknown>;
  sendSticker?(sticker: { id: number; cateId: number; type: number }, threadId: string, type?: number): Promise<{ msgId: number | string }>;
  getStickers?(keyword: string): Promise<number[]>;
  getStickersDetail?(ids: number | number[]): Promise<{ id: number; cateId: number; type: number; stickerUrl?: string; stickerWebpUrl?: string | null; stickerSpriteUrl?: string }[]>;
  getUserInfo(id: string): Promise<{ changed_profiles?: Record<string, { displayName?: string; zaloName?: string; avatar?: string; phoneNumber?: string }> }>;
  /** Thông tin nhóm (nhận 1 id hoặc mảng id). Tuỳ chọn để lớp giả cũ vẫn biên dịch. */
  getGroupInfo?(groupId: string | string[]): Promise<{ gridInfoMap?: Record<string, { name?: string; avt?: string; fullAvt?: string; totalMember?: number; currentMems?: { id?: string; dName?: string; zaloName?: string; avatar?: string }[]; memberIds?: string[]; memVerList?: string[]; adminIds?: string[]; creatorId?: string; hasMoreMember?: number }> }>;
  /** Hồ sơ nhiều thành viên (nhận 1 id hoặc mảng id). */
  getGroupMembersInfo?(memberId: string | string[]): Promise<{ profiles?: Record<string, { displayName?: string; zaloName?: string; avatar?: string }> }>;
  /** Lịch sử một nhóm (tối đa count tin gần nhất). */
  getGroupChatHistory?(groupId: string, count?: number): Promise<{ groupMsgs?: any[]; more?: number }>;
  /** Hồ sơ của chính nick. */
  fetchAccountInfo?(): Promise<{ profile?: { displayName?: string; zaloName?: string; avatar?: string; phoneNumber?: string } }>;

  // ---- Nhóm & gửi hàng loạt (zalo-outreach). Tất cả tuỳ chọn để lớp giả cũ vẫn biên dịch. ----
  /** Mọi nhóm nick đang ở: { gridVerMap: { [groupId]: version } }. */
  getAllGroups?(): Promise<{ gridVerMap?: Record<string, string> }>;
  /** Xem trước nhóm qua link mời (không cần vào nhóm). memberPage bắt đầu từ 1. */
  getGroupLinkInfo?(payload: { link: string; memberPage?: number }): Promise<ZaloGroupLinkInfo>;
  joinGroupLink?(link: string): Promise<unknown>;
  leaveGroup?(groupId: string, silent?: boolean): Promise<unknown>;
  /** Bạn bè (phân trang: count mặc định 20000, page từ 1). */
  getAllFriends?(count?: number, page?: number): Promise<ZaloFriendLike[]>;
  sendFriendRequest?(msg: string, userId: string): Promise<unknown>;
  getSentFriendRequest?(): Promise<Record<string, { userId: string; displayName?: string; zaloName?: string; avatar?: string; fReqInfo?: { message?: string; time?: number } }>>;
  undoFriendRequest?(friendId: string): Promise<unknown>;
  getFriendRequestStatus?(friendId: string): Promise<{ is_friend?: number; is_requested?: number; is_requesting?: number; addFriendPrivacy?: number }>;
  /** Tra người theo số điện thoại. */
  findUser?(phoneNumber: string): Promise<{ uid?: string; display_name?: string; zalo_name?: string; avatar?: string } | null>;
}
export interface ZaloGroupLinkInfo {
  groupId: string;
  name?: string;
  desc?: string;
  avt?: string;
  fullAvt?: string;
  adminIds?: string[];
  creatorId?: string;
  currentMems?: { id?: string; dName?: string; zaloName?: string; avatar?: string }[];
  hasMoreMember?: number;
  totalMember?: number;
}
export interface ZaloFriendLike { userId: string; displayName?: string; zaloName?: string; avatar?: string; phoneNumber?: string }
/** Tin trích dẫn đúng dạng zca-js SendMessageQuote. */
export interface ZaloQuote { content: unknown; msgType: string; propertyExt: unknown; uidFrom: string; msgId: string; cliMsgId: string; ts: string; ttl: number }
export interface ZaloMention { pos: number; uid: string; len: number }
/** Kết quả tra hồ sơ một hội thoại. */
export interface ThreadProfile { name?: string; avatar?: string; phone?: string; memberCount?: number; members?: { uid: string; name: string; avatar?: string }[] }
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
  /** uid Zalo của người gửi ('' nếu không rõ; tin của mình = id nick). */
  senderUid?: string;
  /** Chỉ có ở nhóm: tin có @nhắc tới nick mình (zca-js data.mentions[].uid). */
  mentionsMe?: boolean;
  /** Tin trả lời (quote) một tin do nick mình gửi (zca-js data.quote.ownerId). */
  quoteOfMine?: boolean;
  /** Id client của tin (cần để thả cảm xúc / thu hồi / trích dẫn). */
  cliMsgId?: string;
  /** Loại tin của Zalo (webchat, chat.photo, chat.sticker, share.file...). */
  msgType?: string;
  ttl?: number;
  /** Nội dung thô của Zalo (chuỗi hoặc object) dạng JSON, dùng để trích dẫn lại. */
  contentJson?: string | null;
  /** Tin này trả lời tin nào (zca-js data.quote). */
  quote?: { ownerId: string; globalMsgId: string; cliMsgId: string; text: string; fromName: string } | null;
  /** Ảnh/tệp/sticker/video xem được. */
  media?: NormalizedMedia | null;
  /** Thẻ xem trước liên kết / video YouTube. */
  link?: NormalizedLink | null;
  urgency?: number;
}
export interface NormalizedMedia { url: string | null; thumb: string | null; name: string | null; size: number | null; width: number | null; height: number | null }
export interface NormalizedLink {
  url: string;
  title: string | null;
  desc: string | null;
  thumb: string | null;
  domain: string | null;
  youtubeId: string | null;
  youtubeStart: number | null;
}

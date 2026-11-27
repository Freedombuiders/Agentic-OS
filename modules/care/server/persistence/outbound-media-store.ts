/**
 * Files the OWNER uploads to send in a chat (images, PDF). Upload, check and hash happen once, here; the outbox then only
 * carries a descriptor (id, type, size, SHA-256) inside its hashed payload, and the dispatcher reads the bytes back
 * through `read()`, which refuses anything whose hash no longer matches.
 *
 *  - The type is sniffed from the bytes (magic numbers); the browser's declared type and the file extension are ignored.
 *  - Each type has its own size cap (SENDABLE_ATTACHMENT_TYPES in the connector contract).
 *  - The bytes are sealed with the Care key (AES-256-GCM) under <module data dir>/outbound-media; the media id and hash
 *    are the associated data, so a file cannot be swapped under another id.
 *  - An upload is bound to one conversation of one account; the outbox refuses it anywhere else.
 *  - The same bytes uploaded twice to the same conversation give the same id (a retried upload is not a second file).
 *  - `prune` drops files nothing open refers to any more, after a grace period.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import { CareError } from '../../../_lib/care-kit/errors.js';
import { SENDABLE_ATTACHMENT_TYPES, type DeliveryAttachment } from '../../../_lib/care-kit/contract.js';
import { decryptCareFieldStrict, encryptCareField, resolveEncryptionKey, type CareKeyInput } from './crypto.js';
import { requireConversationOfAccount } from './shared.js';

export interface OutboundMediaRecord {
  id: string;
  accountId: string;
  conversationId: string;
  sha256: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  createdAtMs: number;
}

const IV_BYTES = 12;
const TAG_BYTES = 16;
const ID = /^[A-Za-z0-9_-]{8,128}$/;
/** An upload nobody sent is kept this long before `prune` may remove it. */
export const OUTBOUND_MEDIA_GRACE_MS = 7 * 24 * 60 * 60_000;

export function ensureOutboundMediaSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS care_outbound_media (
      id              TEXT PRIMARY KEY,
      account_id      TEXT NOT NULL REFERENCES care_accounts(id) ON DELETE CASCADE,
      conversation_id TEXT NOT NULL REFERENCES care_conversations(id) ON DELETE CASCADE,
      sha256          TEXT NOT NULL,
      mime_type       TEXT NOT NULL,
      file_name_enc   TEXT NOT NULL,
      size_bytes      INTEGER NOT NULL CHECK (size_bytes >= 1),
      width           INTEGER,
      height          INTEGER,
      created_at      INTEGER NOT NULL,
      UNIQUE(conversation_id, sha256)
    );
  `);
}

// ── content checks ───────────────────────────────────────────────────────────────────────────

/** Sendable type from the first bytes; null for anything else. */
export function sniffSendable(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (b.length >= 5 && b.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  return null;
}

/** Pixel size from the image header (PNG IHDR, JPEG SOFn, WebP VP8/VP8L/VP8X); null when it cannot be read. */
export function imageSize(b: Buffer, mimeType: string): { width: number; height: number } | null {
  try {
    if (mimeType === 'image/png' && b.length >= 24) return ok(b.readUInt32BE(16), b.readUInt32BE(20));
    if (mimeType === 'image/webp' && b.length >= 30) {
      const chunk = b.subarray(12, 16).toString('latin1');
      if (chunk === 'VP8X') return ok(1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3));
      if (chunk === 'VP8L') {
        const bits = b.readUInt32LE(21);
        return ok((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
      }
      if (chunk === 'VP8 ') return ok(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
      return null;
    }
    if (mimeType === 'image/jpeg') {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          i += 2;
          continue;
        }
        const len = b.readUInt16BE(i + 2);
        // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC)
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return ok(b.readUInt16BE(i + 7), b.readUInt16BE(i + 5));
        }
        i += 2 + len;
      }
    }
  } catch {
    /* a truncated header: no size */
  }
  return null;
}

function ok(width: number, height: number): { width: number; height: number } | null {
  return width >= 1 && height >= 1 && width <= 100_000 && height <= 100_000 ? { width, height } : null;
}

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

/**
 * A display-safe file name whose extension matches the sniffed type (Zalo picks the upload kind by extension, so a
 * `photo.pdf` that is really a JPEG must not travel as a PDF).
 */
export function safeFileName(raw: string | null | undefined, mimeType: string): string {
  const ext = EXT[mimeType] ?? 'bin';
  const base = String(raw ?? '')
    .split(/[\\/]/)
    .pop()!
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\.[A-Za-z0-9]{1,8}$/, '')
    .trim()
    .slice(0, 120);
  return `${base || 'tep'}.${ext}`;
}

const aad = (id: string, sha256: string) => Buffer.from(`care-outbound-media:${id}:${sha256}`);

function seal(key: Buffer, plain: Buffer, ad: Buffer): Buffer {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(ad);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

function unseal(key: Buffer, sealed: Buffer, ad: Buffer): Buffer {
  if (sealed.length < IV_BYTES + TAG_BYTES) throw new Error('sealed media is truncated');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, sealed.subarray(0, IV_BYTES));
  decipher.setAAD(ad);
  decipher.setAuthTag(sealed.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(sealed.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]);
}

// ── store ────────────────────────────────────────────────────────────────────────────────────

export interface SaveOutboundMediaInput {
  accountId: string;
  conversationId: string;
  bytes: Buffer;
  fileName?: string | null;
  nowMs?: number;
}

export class CareOutboundMediaStore {
  constructor(
    private readonly db: Database.Database,
    private readonly dir: string,
    private readonly key: CareKeyInput,
  ) {}

  private file(id: string): string {
    if (!ID.test(id)) throw new CareError('INVALID_TARGET', 'Malformed media id', 400);
    return path.join(this.dir, `${id}.bin`);
  }

  /** Checks, hashes and seals one upload. Idempotent per (conversation, bytes). */
  save(input: SaveOutboundMediaInput): { record: OutboundMediaRecord; created: boolean } {
    const bytes = input.bytes;
    if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new CareError('INVALID_COMMAND', 'The file is empty', 400, { reason: 'FILE_EMPTY' });
    const mimeType = sniffSendable(bytes);
    if (!mimeType) throw new CareError('UNSUPPORTED_CAPABILITY', 'Only JPEG, PNG, WebP images and PDF files can be sent', 415, { reason: 'FILE_TYPE' });
    const cap = SENDABLE_ATTACHMENT_TYPES[mimeType];
    if (bytes.length > cap) {
      throw new CareError('INVALID_COMMAND', `The file is larger than ${Math.round(cap / 1024 / 1024)} MB`, 413, { reason: 'FILE_TOO_LARGE', maxBytes: cap });
    }
    requireConversationOfAccount(this.db, input.conversationId, input.accountId);

    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const existing = this.db
      .prepare('SELECT * FROM care_outbound_media WHERE conversation_id = ? AND sha256 = ?')
      .get(input.conversationId, sha256) as Row | undefined;
    if (existing && fs.existsSync(this.file(existing.id))) return { record: this.map(existing), created: false };

    const id = existing?.id ?? `om_${crypto.randomUUID().replace(/-/g, '')}`;
    const size = mimeType.startsWith('image/') ? imageSize(bytes, mimeType) : null;
    const fileName = safeFileName(input.fileName, mimeType);
    const now = input.nowMs ?? Date.now();

    // The sealed file first, then the row: a row never points at a file that was not written.
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const target = this.file(id);
    const tmp = `${target}.${crypto.randomUUID()}.tmp`;
    try {
      fs.writeFileSync(tmp, seal(resolveEncryptionKey(this.key), bytes, aad(id, sha256)), { mode: 0o600 });
      fs.renameSync(tmp, target);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO care_outbound_media (id, account_id, conversation_id, sha256, mime_type, file_name_enc, size_bytes, width, height, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, input.accountId, input.conversationId, sha256, mimeType, encryptCareField(fileName, this.key), bytes.length, size?.width ?? null, size?.height ?? null, now);
    }
    return { record: this.get(id)!, created: !existing };
  }

  get(id: string): OutboundMediaRecord | null {
    if (typeof id !== 'string' || !ID.test(id)) return null;
    const row = this.db.prepare('SELECT * FROM care_outbound_media WHERE id = ?').get(id) as Row | undefined;
    return row ? this.map(row) : null;
  }

  /** The descriptor the outbox stores (and hashes) for one upload. */
  describe(id: string): DeliveryAttachment | null {
    const r = this.get(id);
    if (!r) return null;
    return {
      mediaId: r.id,
      fileName: r.fileName,
      mimeType: r.mimeType,
      sizeBytes: r.sizeBytes,
      sha256: r.sha256,
      ...(r.width && r.height ? { width: r.width, height: r.height } : {}),
    };
  }

  /**
   * The exact bytes of an upload, or null when the file is gone, cannot be opened with this key, or no longer matches
   * the descriptor (size or hash). Never returns bytes that differ from what the owner reviewed.
   */
  read(descriptor: Pick<DeliveryAttachment, 'mediaId' | 'sha256' | 'sizeBytes'>): Buffer | null {
    try {
      const bytes = unseal(resolveEncryptionKey(this.key), fs.readFileSync(this.file(descriptor.mediaId)), aad(descriptor.mediaId, descriptor.sha256));
      if (bytes.length !== descriptor.sizeBytes) return null;
      if (crypto.createHash('sha256').update(bytes).digest('hex') !== descriptor.sha256) return null;
      return bytes;
    } catch {
      return null;
    }
  }

  /**
   * Removes uploads older than the grace period that no open delivery refers to (`inUse`), and temp files left by a
   * crash. Returns the number of uploads removed.
   */
  prune(inUse: ReadonlySet<string>, nowMs = Date.now(), graceMs = OUTBOUND_MEDIA_GRACE_MS): number {
    const old = this.db.prepare('SELECT id FROM care_outbound_media WHERE created_at < ?').all(nowMs - graceMs) as Array<{ id: string }>;
    let removed = 0;
    for (const { id } of old) {
      if (inUse.has(id)) continue;
      fs.rmSync(this.file(id), { force: true });
      this.db.prepare('DELETE FROM care_outbound_media WHERE id = ?').run(id);
      removed += 1;
    }
    try {
      for (const name of fs.readdirSync(this.dir)) {
        if (!name.endsWith('.tmp')) continue;
        const full = path.join(this.dir, name);
        if (nowMs - fs.statSync(full).mtimeMs > 60 * 60_000) fs.rmSync(full, { force: true });
      }
    } catch {
      /* no directory yet */
    }
    return removed;
  }

  private map(row: Row): OutboundMediaRecord {
    return {
      id: row.id,
      accountId: row.account_id,
      conversationId: row.conversation_id,
      sha256: row.sha256,
      mimeType: row.mime_type,
      fileName: decryptCareFieldStrict(row.file_name_enc, this.key),
      sizeBytes: Number(row.size_bytes),
      width: row.width === null ? null : Number(row.width),
      height: row.height === null ? null : Number(row.height),
      createdAtMs: Number(row.created_at),
    };
  }
}

interface Row {
  id: string;
  account_id: string;
  conversation_id: string;
  sha256: string;
  mime_type: string;
  file_name_enc: string;
  size_bytes: number;
  width: number | null;
  height: number | null;
  created_at: number;
}

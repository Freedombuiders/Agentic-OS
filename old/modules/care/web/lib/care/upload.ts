// Owner files for a chat reply: a quick local check (so an obvious mistake is said at once), then the upload to
// POST /api/m/care/outbox/media. The server is the authority: it sniffs the type from the bytes, checks the size, hashes
// and stores the file; the answer's mediaId is what the reply carries.

import { apiFetch } from '@/lib/api';
import { CARE_API_BASE } from './client';
import type { ChatAttachment } from './composer';
import { ct } from './i18n';

/** Same caps as the server (SENDABLE_ATTACHMENT_TYPES / MAX_DELIVERY_ATTACHMENTS in the connector contract). */
export const ATTACH_TYPES: Readonly<Record<string, number>> = {
  'image/jpeg': 10 * 1024 * 1024,
  'image/png': 10 * 1024 * 1024,
  'image/webp': 10 * 1024 * 1024,
  'application/pdf': 20 * 1024 * 1024,
};
export const MAX_ATTACHMENTS = 10;
export const ATTACH_ACCEPT = Object.keys(ATTACH_TYPES).join(',');

export type AttachFailure = 'FILE_TYPE' | 'FILE_TOO_LARGE' | 'FILE_EMPTY' | 'NETWORK' | 'OTHER';

/** Local check before uploading. The browser's type can be empty or wrong; the server sniffs the real one. */
export function checkLocalFile(file: Pick<File, 'type' | 'size'>): AttachFailure | null {
  if (file.size === 0) return 'FILE_EMPTY';
  const cap = ATTACH_TYPES[file.type];
  if (file.type && cap === undefined) return 'FILE_TYPE';
  if (file.size > (cap ?? ATTACH_TYPES['application/pdf'])) return 'FILE_TOO_LARGE';
  return null;
}

export function attachFailureText(name: string, why: AttachFailure): string {
  return ct('inbox2.attach.failed', { name, why: ct(`inbox2.attach.why.${why}`) });
}

export class AttachError extends Error {
  constructor(readonly why: AttachFailure) {
    super(why);
    this.name = 'AttachError';
  }
}

interface UploadDto {
  mediaId: string;
  name: string;
  kind: string;
  mime: string;
  size: number;
}

/** Uploads one file to the conversation. Throws AttachError with the reason the UI shows. */
export async function uploadAttachment(conversationId: string, file: File): Promise<ChatAttachment> {
  const local = checkLocalFile(file);
  if (local) throw new AttachError(local);
  const form = new FormData();
  form.set('conversationId', conversationId);
  form.set('file', file, file.name);
  let res: Response;
  try {
    // no content-type header: the browser sets the multipart boundary itself
    res = await apiFetch(`${CARE_API_BASE}/outbox/media`, { method: 'POST', body: form });
  } catch {
    throw new AttachError('NETWORK');
  }
  const data = (await res.json().catch(() => null)) as (UploadDto & { details?: { reason?: string } }) | null;
  if (!res.ok || !data?.mediaId) {
    const reason = data?.details?.reason;
    throw new AttachError(reason === 'FILE_TYPE' || reason === 'FILE_TOO_LARGE' || reason === 'FILE_EMPTY' ? reason : 'OTHER');
  }
  return { mediaId: data.mediaId, name: data.name, kind: data.kind, mime: data.mime, size: data.size };
}

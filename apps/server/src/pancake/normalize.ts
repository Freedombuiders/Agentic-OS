// Tin Pancake -> NormalizedMessage (cùng dạng tin Zalo) để dùng lại ingest/bot của Chăm sóc.
import type { NormalizedMessage } from '../zalo/types.js';
import { parsePancakeTime, type PancakeAttachment, type PancakeMessage } from './client.js';

/** Tài khoản trong hộp thư của một page Pancake. */
export const accountIdOf = (pageId: string) => `pk:${pageId}`;
export const pageIdOf = (accountId: string) => (accountId.startsWith('pk:') ? accountId.slice(3) : null);

/** HTML đơn giản Pancake trả trong `message` -> chữ thường. */
export function htmlToText(s: string): string {
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function kindOf(a: PancakeAttachment): 'image' | 'video' | 'sticker' | 'file' | null {
  const t = (a.type ?? '').toLowerCase();
  if (t === 'photo' || t === 'image') return 'image';
  if (t === 'video') return 'video';
  if (t === 'sticker') return 'sticker';
  if (t === 'template' || t === 'system_message') return null;
  return a.url ? 'file' : null;
}

/**
 * Một tin Pancake có thể kèm nhiều ảnh: tách thành nhiều tin trong app (ảnh thứ hai trở đi có ext_id `<id>#<n>`).
 * `customerId` = id khách của hội thoại; tin không phải của khách là của page (nhân viên, bot, tự động) -> isSelf.
 */
export function normalizePancakeMessage(accountId: string, pageId: string, conversationId: string, customerId: string | null, m: PancakeMessage): NormalizedMessage[] {
  if (!m?.id) return [];
  const sentAtMs = parsePancakeTime(m.inserted_at) ?? Date.now();
  const fromId = m.from?.id ?? '';
  const isSelf = !!(fromId === pageId || m.from?.admin_id || m.from?.uid || (customerId && fromId && fromId !== customerId));
  const raw = m.original_message ?? (m.message ? htmlToText(m.message) : '');
  // Tin hệ thống / mẫu nút: gộp chữ vào nội dung.
  const extraText = (m.attachments ?? []).filter((a) => !kindOf(a)).map((a) => a.message ?? a.title ?? '').filter(Boolean);
  const text = [raw.trim(), ...extraText].filter(Boolean).join('\n');
  const media = (m.attachments ?? []).map((a) => ({ a, k: kindOf(a) })).filter((x): x is { a: PancakeAttachment; k: NonNullable<Awaited<ReturnType<typeof kindOf>>> } => !!x.k);

  const base = {
    accountId, peerId: conversationId, kind: 'dm' as const, isSelf, sentAtMs,
    senderName: isSelf ? (m.from?.admin_name ?? m.from?.name ?? '') : (m.from?.name ?? ''),
    senderUid: fromId,
  };
  const out: NormalizedMessage[] = [];
  if (!media.length) {
    if (!text && !m.is_removed) return [];
    out.push({ ...base, extId: m.id, cliMsgId: m.id, text: m.is_removed && !text ? '[Tin đã bị xoá]' : text, msgKind: 'text', msgType: 'pancake.text' });
    return out;
  }
  media.forEach(({ a, k }, i) => {
    const url = (k === 'video' ? a.video_data?.url : null) ?? a.url ?? null;
    out.push({
      ...base,
      extId: i === 0 ? m.id : `${m.id}#${i}`,
      cliMsgId: i === 0 ? m.id : `${m.id}#${i}`,
      text: i === 0 ? text : '',
      msgKind: k,
      msgType: `pancake.${k}`,
      media: { url, thumb: k === 'video' ? (a.url ?? null) : null, name: a.name ?? a.title ?? null, size: a.size ?? null, width: null, height: null },
    });
  });
  return out;
}

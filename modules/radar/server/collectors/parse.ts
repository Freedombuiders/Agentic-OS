/** Radar-specific parsing (RawItem, comments). The generic helpers live in modules/_lib/collect/parse.ts. */

import { itemIdFor } from '../util.js';
import type { LayerKey, RawComment, RawItem, SourceKind, SourceVia, Metrics } from '../types.js';
import { collapse, num, obj, pick, str, toIso } from '../../../_lib/collect/parse.js';

export { collapse, decodeEntities, hostOf, num, obj, parseFeed, pick, str, stripHtml, toIso, type FeedEntry } from '../../../_lib/collect/parse.js';

export interface ItemInit {
  layer: LayerKey; kind: SourceKind; sourceName: string; url: string; via: SourceVia;
  sourceUrl?: string; author?: string; title?: string; text?: string; postedAt?: string; postedText?: string;
  metrics?: Metrics; comments?: RawComment[]; media?: RawItem['media']; ad?: RawItem['ad'];
}

/** Builds a RawItem: id from the url, text collapsed, undefined metrics dropped, comments capped. */
export function makeItem(i: ItemInit): RawItem {
  const metrics: Metrics = {};
  for (const [k, v] of Object.entries(i.metrics ?? {})) if (typeof v === 'number' && Number.isFinite(v)) (metrics as Record<string, number>)[k] = v;
  return {
    id: itemIdFor(i.url),
    layer: i.layer, kind: i.kind, sourceName: i.sourceName, url: i.url, via: i.via,
    ...(i.sourceUrl ? { sourceUrl: i.sourceUrl } : {}),
    ...(i.author ? { author: i.author } : {}),
    ...(i.title ? { title: collapse(i.title, 500) } : {}),
    text: collapse(i.text),
    ...(i.postedAt ? { postedAt: i.postedAt } : {}),
    ...(i.postedText ? { postedText: i.postedText } : {}),
    metrics,
    comments: (i.comments ?? []).slice(0, 50),
    ...(i.media ? { media: i.media } : {}),
    ...(i.ad ? { ad: i.ad } : {}),
  };
}

/** Facebook-style comments from Apify `topComments` / `latestComments`-like arrays. */
export function mapComments(raw: unknown): RawComment[] {
  if (!Array.isArray(raw)) return [];
  const out: RawComment[] = [];
  for (const c of raw) {
    const o = obj(c);
    const text = collapse(str(pick(o, 'text', 'commentText', 'comment')) ?? '', 1500);
    if (!text) continue;
    out.push({
      text,
      ...(str(pick(o, 'profileName', 'ownerUsername', 'author', 'username')) ? { author: str(pick(o, 'profileName', 'ownerUsername', 'author', 'username')) } : {}),
      ...(str(pick(o, 'commentUrl', 'url')) ? { url: str(pick(o, 'commentUrl', 'url')) } : {}),
      ...(num(pick(o, 'likesCount', 'likes', 'likeCount')) !== undefined ? { likes: num(pick(o, 'likesCount', 'likes', 'likeCount')) } : {}),
      ...(toIso(pick(o, 'date', 'timestamp', 'createdAt')) ? { postedAt: toIso(pick(o, 'date', 'timestamp', 'createdAt')) } : {}),
    });
  }
  return out;
}

/** Whole days between two dates for actor inputs ("7 days"), at least 1. */
export function windowDays(sinceIso: string, now: Date): number {
  const ms = now.getTime() - new Date(sinceIso).getTime();
  return Math.max(1, Math.ceil(ms / 86_400_000));
}

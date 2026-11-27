import fs from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import type { SocialFeed, SocialFeedEvent, SocialPost } from '../../_lib/social-feed.js';
import { createSocialNoteSync } from './social-notes.js';
import { makeKit, type Kit } from './test-kit.js';

const T0 = Date.UTC(2026, 10, 27, 5, 0, 0) / 1000;
const HOUR = 3600;

let kit: Kit;
afterEach(() => kit?.cleanup());

function fakeFeed() {
  const posts = new Map<number, SocialPost>();
  const events: SocialFeedEvent[] = [];
  const feed: SocialFeed = {
    since: (cursor, limit = 100) => {
      const e = events.filter((x) => x.id > cursor).slice(0, limit);
      return { events: e, cursor: e.at(-1)?.id ?? cursor };
    },
    get: (id) => posts.get(id),
    publishedSince: (since, after = 0) => [...posts.values()].filter((p) => p.publishedAt >= since && p.id > after).map((p) => p.id),
  };
  return {
    feed,
    put(p: SocialPost, kind: SocialFeedEvent['kind'] = 'published', milestone: string | null = null) {
      posts.set(p.id, p);
      events.push({ id: events.length + 1, kind, postId: p.id, milestone, at: T0 });
    },
  };
}

const yt = (over: Partial<SocialPost> = {}): SocialPost => ({
  id: 1, platform: 'youtube', externalId: 'aaaaaaaaaa1', accountId: 'acc', account: '@trasen', title: 'Cách ướp trà sen Tây Hồ', caption: 'Mô tả video',
  permalink: 'https://www.youtube.com/watch?v=aaaaaaaaaa1', format: 'video', durationS: 125, publishedAt: T0 - 2 * HOUR, snapshots: [], ...over,
});

const ig = (over: Partial<SocialPost> = {}): SocialPost => ({
  id: 2, platform: 'instagram', externalId: '1790', accountId: 'acc2', account: '@trasen', title: 'Reel ướp trà', caption: 'Reel ướp trà',
  permalink: 'https://www.instagram.com/reel/A1/', format: 'reel', durationS: null, publishedAt: T0 - 2 * HOUR, snapshots: [], ...over,
});

const snap = (milestone: string, v: Partial<SocialPost['snapshots'][number]>) => ({
  milestone, capturedAt: T0, views: null, likes: null, comments: null, shares: null, saves: null, reach: null, er: null, ...v,
});

function sync(f: ReturnType<typeof fakeFeed>, folder = 'b1') {
  return createSocialNoteSync({ db: kit.db, notes: kit.notes, feed: () => f.feed, folder: () => folder, timezone: () => 'Asia/Ho_Chi_Minh', log: kit.log, now: () => T0 });
}

const notesDir = () => path.join(kit.brainDir, 'noi-dung', 'bai');

describe('social post notes', () => {
  it('YouTube: a bai-dang note with so_do per milestone, no reach and no ER ("không biết")', async () => {
    kit = makeKit();
    const f = fakeFeed();
    f.put(yt({ snapshots: [snap('1h', { views: 900, likes: 40, comments: 5, reach: 123, er: 9 })] }));
    const s = sync(f);
    expect(await s.run()).toMatchObject({ state: 'ok', created: 1, backfilled: true });
    const [file] = fs.readdirSync(notesDir());
    expect(file).toBe('2026-11-27-youtube-cach-uop-tra-sen-tay-ho.md');
    const note = kit.notes.read({ folderId: 'b1', relPath: `noi-dung/bai/${file}` })!;
    expect(note.data).toMatchObject({ loai: 'bai-dang', nen_tang: 'youtube', id: 'aaaaaaaaaa1', kenh: '@trasen', dinh_dang: 'video', do_dai: 125, moc_da_do: ['1h'] });
    expect(note.data.so_do).toEqual([{ moc: '1h', luc_do: '2026-11-27T12:00:00+07:00', luot_xem: 900, thich: 40, binh_luan: 5 }]);
    expect(note.body).toContain('| 1 giờ | 2026-11-27 12:00 | 900 | 40 | 5 | không biết | không biết |');

    // a later milestone is added, the earlier one kept; the cursor means a second run changes nothing
    f.put(yt({ snapshots: [snap('1h', { views: 900, likes: 40, comments: 5 }), snap('24h', { views: 3100, likes: 96 })] }), 'snapshot', '24h');
    expect(await s.run()).toMatchObject({ updated: 1, created: 0 });
    const again = kit.notes.read({ folderId: 'b1', relPath: `noi-dung/bai/${file}` })!;
    expect((again.data.so_do as { moc: string }[]).map((e) => e.moc)).toEqual(['1h', '24h']);
    expect(again.data.moc_da_do).toEqual(['1h', '24h']);
    expect(await s.run()).toMatchObject({ created: 0, updated: 0 });
    expect(s.status()).toMatchObject({ state: 'ok', notes: 1 });
  });

  it('Instagram: reach and ER when the platform gave reach; unknown values left out, never 0', async () => {
    kit = makeKit();
    const f = fakeFeed();
    f.put(ig({ snapshots: [snap('1h', { likes: 50, comments: 10, shares: 6, reach: 600, er: 11 }), snap('6h', { likes: 70 })] }));
    await sync(f).run();
    const [file] = fs.readdirSync(notesDir());
    const note = kit.notes.read({ folderId: 'b1', relPath: `noi-dung/bai/${file}` })!;
    expect(note.data).toMatchObject({ nen_tang: 'instagram', dinh_dang: 'video-ngan' });
    expect(note.data.so_do).toEqual([
      { moc: '1h', luc_do: '2026-11-27T12:00:00+07:00', thich: 50, binh_luan: 10, chia_se: 6, reach: 600, er: 11 },
      { moc: '6h', luc_do: '2026-11-27T12:00:00+07:00', thich: 70 },
    ]);
  });

  it('keeps what the owner wrote and finds a note the owner renamed', async () => {
    kit = makeKit();
    const f = fakeFeed();
    f.put(yt({ snapshots: [snap('1h', { views: 900 })] }));
    const s = sync(f);
    await s.run();
    const [file] = fs.readdirSync(notesDir());
    const ref = { folderId: 'b1', relPath: `noi-dung/bai/${file}` };
    const note = kit.notes.read(ref)!;
    kit.owner.patch(ref, { tru_cot: 'cach-pha-uop' }, { message: 'owner', expectHash: note.hash });
    fs.renameSync(path.join(notesDir(), file!), path.join(notesDir(), 'video-uop-tra.md'));
    kit.db.prepare('DELETE FROM learn_post_index').run();
    f.put(yt({ snapshots: [snap('1h', { views: 900 }), snap('6h', { views: 1500 })] }), 'snapshot', '6h');
    await s.run();
    expect(fs.readdirSync(notesDir())).toEqual(['video-uop-tra.md']);
    const moved = kit.notes.read({ folderId: 'b1', relPath: 'noi-dung/bai/video-uop-tra.md' })!;
    expect(moved.data.tru_cot).toBe('cach-pha-uop');
    expect(moved.data.moc_da_do).toEqual(['1h', '6h']);
  });

  it('does nothing without a folder or without the social module', async () => {
    kit = makeKit();
    const f = fakeFeed();
    f.put(yt());
    expect(await sync(f, '').run()).toMatchObject({ state: 'no-folder', created: 0 });
    const none = createSocialNoteSync({ db: kit.db, notes: kit.notes, feed: () => undefined, folder: () => 'b1', timezone: () => 'Asia/Ho_Chi_Minh', log: kit.log, now: () => T0 });
    expect(await none.run()).toMatchObject({ state: 'no-social' });
    expect(fs.existsSync(notesDir())).toBe(false);
  });
});

// Account identity and account-level numbers of a linked Instagram or YouTube account. Pure functions of a
// Composio `execute` already bound to one connection: no database, no settings, nothing logged.
import { SocialStatsError } from './errors.js';
import { asArr, asNum, asObj, asStr, findRecord } from './parse.js';
import type { Execute } from './types.js';

export interface ChannelIdentity {
  /** Instagram professional account id / YouTube channel id */
  externalId: string;
  handle: string;
  displayName: string;
  pictureUrl: string;
  /** followers (Instagram) or subscribers (YouTube); null when hidden or not returned */
  followers: number | null;
  /** media count (Instagram) or video count (YouTube); null when not returned */
  posts: number | null;
  /** YouTube only: total views of the channel since it was created; null on Instagram */
  views: number | null;
}

const IG_FIELDS = 'id,user_id,username,name,account_type,profile_picture_url,followers_count,media_count';

/**
 * INSTAGRAM_GET_USER_INFO. `user_id` (Instagram Login) is the professional account id the media endpoints want;
 * `id` is app-scoped. A personal account is refused (409): the API serves only Business and Creator accounts.
 */
export async function instagramIdentity(execute: Execute, igUserId?: string): Promise<ChannelIdentity> {
  const data = await execute('INSTAGRAM_GET_USER_INFO', { ig_user_id: igUserId || 'me', fields: IG_FIELDS });
  const info = findRecord(data, ['username', 'id', 'user_id']) ?? {};
  const id = asStr(info.user_id) ?? asStr(info.id);
  if (!id) throw new SocialStatsError(502, 'Instagram không trả về tài khoản nào cho kết nối này.');
  const username = asStr(info.username) ?? '';
  const type = asStr(info.account_type);
  if (type && !/business|creator/i.test(type)) {
    throw new SocialStatsError(
      409,
      `Tài khoản Instagram ${username ? `@${username} ` : ''}là tài khoản cá nhân. Instagram chỉ cho đăng bài qua API với tài khoản Business hoặc Creator: `
        + 'trong ứng dụng Instagram vào Cài đặt › Loại tài khoản và công cụ › Chuyển sang tài khoản chuyên nghiệp, rồi kết nối lại.',
    );
  }
  return {
    externalId: id,
    handle: username ? `@${username}` : '',
    displayName: asStr(info.name) ?? username,
    pictureUrl: asStr(info.profile_picture_url) ?? '',
    followers: asNum(info.followers_count),
    posts: asNum(info.media_count),
    views: null,
  };
}

/**
 * YOUTUBE_GET_CHANNEL_STATISTICS (mine). With `channelId`, the connection must own that channel (409 otherwise).
 * Public numbers only: subscribers (null when the channel hides them), total views, video count.
 */
export async function youtubeIdentity(execute: Execute, channelId?: string): Promise<ChannelIdentity> {
  const data = asObj(await execute('YOUTUBE_GET_CHANNEL_STATISTICS', { mine: true, part: 'snippet,statistics' }));
  const holder = findRecord(data, ['items', 'channels']) ?? {};
  const channels = asArr(holder.items ?? holder.channels).map(asObj);
  const ch = (channelId ? channels.find((c) => asStr(c.id) === channelId) : channels[0]) ?? null;
  if (!ch || !asStr(ch.id)) {
    throw new SocialStatsError(channelId ? 409 : 502, channelId ? 'Kết nối YouTube này không sở hữu kênh đã chọn.' : 'YouTube không trả về kênh nào cho kết nối này.');
  }
  const snippet = asObj(ch.snippet);
  const stats = asObj(ch.statistics);
  const thumbs = asObj(snippet.thumbnails);
  const custom = asStr(snippet.customUrl);
  return {
    externalId: asStr(ch.id)!,
    handle: custom ? (custom.startsWith('@') ? custom : `@${custom}`) : asStr(snippet.title) ?? '',
    displayName: asStr(snippet.title) ?? '',
    pictureUrl: asStr(asObj(thumbs.medium).url) ?? asStr(asObj(thumbs.default).url) ?? '',
    followers: stats.hiddenSubscriberCount === true ? null : asNum(stats.subscriberCount),
    posts: asNum(stats.videoCount),
    views: asNum(stats.viewCount),
  };
}

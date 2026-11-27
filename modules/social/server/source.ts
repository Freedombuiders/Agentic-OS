// Where account numbers and the account's own posts come from. The sync only talks to a SocialSource, so another
// data source (for example a pay-per-call gateway such as Treg) can be added next to the Composio one: implement
// SocialSource and return it from pickSource(). Account linking (which Composio connection) stays Composio's.
import { execute as composioExecute, listConnections, type ComposioConnection } from '../../_lib/composio.js';
import {
  classifyExecError,
  instagramIdentity,
  instagramMediaInsights,
  listInstagramMedia,
  listYoutubeVideos,
  youtubeIdentity,
  type AccountPost,
  type ChannelIdentity,
  type Execute,
  type ExecTarget,
  type MetricValues,
  type SocialPlatform,
} from '../../_lib/social-stats/index.js';

/** What a source needs to know about a linked account. */
export interface SourceAccount {
  platform: SocialPlatform;
  externalId: string;
  connectionId: string;
  entityId: string;
}

export interface SocialSource {
  /** 'composio' today */
  id: string;
  /** account identity and account-level numbers (followers, posts, YouTube total views) */
  identity(account: SourceAccount): Promise<ChannelIdentity>;
  /** the account's latest posts, newest first, with the counters the listing carries */
  listPosts(account: SourceAccount, max: number): Promise<{ post: AccountPost; metrics: MetricValues }[]>;
  /**
   * Extra per-post numbers (Instagram insights: reach, views, saves, shares). Called only for posts that reached a
   * milestone, because each call costs one request. Sources without it leave those numbers unknown.
   */
  postInsights?(account: SourceAccount, externalId: string): Promise<Partial<MetricValues>>;
}

export type ToolExecutor = (slug: string, args: Record<string, unknown>, target: ExecTarget) => Promise<unknown>;

/** Every call is charged to marketing's hourly Composio budget (area 'analytics'); a spent budget throws FbBudgetExceeded. */
const defaultExecutor: ToolExecutor = (slug, args, target) => composioExecute(slug, args, { area: 'analytics', ...target });

let executor: ToolExecutor = defaultExecutor;
let lister: (toolkit: string) => Promise<ComposioConnection[]> = (toolkit) => listConnections(toolkit);

/** Test hook: replace (or restore with null) the Composio executor. */
export function _setSocialExecutor(fn: ToolExecutor | null): void {
  executor = fn ?? defaultExecutor;
}

/** Test hook: replace (or restore with null) the Composio connection lister. */
export function _setSocialLister(fn: ((toolkit: string) => Promise<ComposioConnection[]>) | null): void {
  lister = fn ?? ((toolkit) => listConnections(toolkit));
}

export function listToolkitConnections(toolkit: string): Promise<ComposioConnection[]> {
  return lister(toolkit);
}

function bound(a: SourceAccount): Execute {
  const target = { connectionId: a.connectionId, entityId: a.entityId };
  return async (slug, args) => {
    try {
      return await executor(slug, args, target);
    } catch (err) {
      throw classifyExecError(err);
    }
  };
}

export const composioSource: SocialSource = {
  id: 'composio',
  identity: (a) => (a.platform === 'youtube' ? youtubeIdentity(bound(a), a.externalId || undefined) : instagramIdentity(bound(a), a.externalId || undefined)),
  listPosts: (a, max) => (a.platform === 'youtube' ? listYoutubeVideos(bound(a), a.externalId, max) : listInstagramMedia(bound(a), a.externalId, max)),
  postInsights: (a, id) => (a.platform === 'instagram' ? instagramMediaInsights(bound(a), id) : Promise.resolve({})),
};

/** The source for an account. One today; a second source would be chosen here (per platform or per setting). */
export function pickSource(_account: SourceAccount): SocialSource {
  return composioSource;
}

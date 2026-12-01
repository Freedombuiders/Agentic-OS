/**
 * Shared reading of Instagram and YouTube accounts through Composio, used by KOL Studio (the posts it publishes)
 * and by the social module (the shop's own channels). Pure functions: each takes an `execute` already bound to
 * one connection, so callers decide budget, logging and test doubles. Nothing here touches a database.
 *
 *   identity.ts     account identity + account-level numbers (followers, posts, YouTube total views)
 *   media.ts        the account's own videos / posts and their counters, Instagram insights
 *   ids.ts          post-id mapping (platform id ↔ permalink)
 *   connections.ts  account linking: the ACTIVE Composio connection to act through
 *   parse.ts        tolerant readers of Composio results
 *   errors.ts       typed errors
 */
export * from './connections.js';
export * from './errors.js';
export * from './identity.js';
export * from './ids.js';
export * from './media.js';
export * from './parse.js';
export * from './types.js';

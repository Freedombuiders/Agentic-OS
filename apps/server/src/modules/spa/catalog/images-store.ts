// Lenxy SMP — store ảnh sản phẩm/dịch vụ: images.ts (SQLite) hoặc images-pg.ts (Postgres), cùng hợp đồng.
import type Database from 'better-sqlite3';
import { bindLegacy, bindPg, pickFns, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import * as repo from './images.js';
import { imagesPgImpl } from './images-pg.js';

export const IMAGE_OPS = ['listImages', 'coverMap', 'addImages', 'deleteImage', 'reorderImages'] as const;

export type ImageOps = Pick<typeof repo, (typeof IMAGE_OPS)[number]>;
export type SpaImageStore = StoreOf<ImageOps>;

export const legacyImageStore = (db: Database.Database): SpaImageStore => bindLegacy(pickFns(repo, IMAGE_OPS), db);
export const pgImageStore = (pg: SpaPg): SpaImageStore => bindPg<ImageOps>(imagesPgImpl, pg);

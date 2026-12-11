// Lenxy SMP — store ảnh sản phẩm/dịch vụ: bọc images-pg.ts.
import { bindPg, type StoreOf } from '../db/bind.js';
import type { SpaPg } from '../db/pg.js';
import { imagesPgImpl } from './images-pg.js';

export const IMAGE_OPS = ['listImages', 'coverMap', 'addImages', 'deleteImage', 'reorderImages'] as const;

export type ImageOps = typeof imagesPgImpl;
export type SpaImageStore = StoreOf<ImageOps>;

export const pgImageStore = (pg: SpaPg): SpaImageStore => bindPg(imagesPgImpl, pg);

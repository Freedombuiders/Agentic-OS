// Đường dẫn dùng chung cho bộ di trú Lenxy SMP (07-data-migration.md mục 3).
// Dữ liệu thô nằm ở data/legacy-myspa/ — thư mục data/ đã gitignore vì chứa dữ liệu khách thật.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** Gốc repo: apps/server/src/modules/spa/migration → lùi 6 cấp. */
export const REPO_ROOT = path.resolve(HERE, '../../../../../..');
export const LEGACY_DIR = path.join(REPO_ROOT, 'data', 'legacy-myspa');
export const DEFAULT_DB = path.join(REPO_ROOT, 'data', 'aios.db');

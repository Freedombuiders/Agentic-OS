// vitest setupFiles: nạp bản mẫu Postgres test trước mọi test (openDb(':memory:') cần nó để mở CSDL đồng bộ).
import { prepareTestTemplate } from './test-db.js';

await prepareTestTemplate();

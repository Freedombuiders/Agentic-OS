import { sql } from 'kysely';
import { z } from 'zod';
import type { ServerContext } from '../context.js';
import type { Tool } from './tools.js';
import { getSettings } from '../crm/repo.js';
import { areaOf, datasets } from './read-catalog.js';

const catalog = z.object({ area: z.enum(['marketing', 'sales', 'spa']).optional(), q: z.string().trim().max(80).default('') }).strict();
const read = z.object({
  dataset: z.string(),
  fields: z.array(z.string()).min(1).max(30).optional(),
  filters: z.array(z.object({
    field: z.string(),
    op: z.enum(['eq', 'contains', 'gte', 'lt']).default('eq'),
    value: z.union([z.string().max(500), z.number(), z.boolean()]),
  }).strict()).max(10).default([]),
  orderBy: z.string().optional(),
  direction: z.enum(['asc', 'desc']).default('desc'),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().nonnegative().default(0),
}).strict();

async function readData(ctx: ServerContext, a: z.infer<typeof read>) {
  const columns = datasets.get(a.dataset);
  if (!columns) throw new Error('Chọn dataset trong data_catalog.');
  const field = (name: string) => {
    if (!columns.includes(name)) throw new Error('Trường không có trong data_catalog.');
    return sql.ref(name);
  };
  const conditions = a.filters.map(({ field: name, op, value }) => {
    const col = field(name);
    switch (op) {
      case 'contains': return sql`strpos(lower(${col}::text), lower(${String(value)})) > 0`;
      case 'gte': return sql`${col} >= ${value}`;
      case 'lt': return sql`${col} < ${value}`;
      case 'eq': return sql`${col} = ${value}`;
    }
  });
  if (columns.includes('deleted_at')) conditions.push(sql`deleted_at is null`);
  const where = conditions.length ? sql`where ${sql.join(conditions, sql` and `)}` : sql``;
  const sort = a.orderBy ?? (columns.includes('created_at') ? 'created_at' : columns[0]!);
  const direction = a.direction === 'desc' ? sql`desc` : sql`asc`;
  const projection = sql.join([...new Set(a.fields ?? columns)].map(field));
  const order = sql.join([...new Set([sort, ...columns.slice(0, 3)])].map(k => sql`${field(k)} ${direction} nulls last`));
  const db = await ctx.db.k();
  const source = sql`from ${sql.table(a.dataset)} ${where}`;
  const { rows } = await sql`select ${projection} ${source} order by ${order} limit ${a.limit} offset ${a.offset}`.execute(db);
  const count = await sql<{ n: number }>`select count(*)::int as n ${source}`.execute(db);
  const total = count.rows[0]!.n;
  return { total, rows, nextOffset: a.offset + rows.length < total ? a.offset + rows.length : null };
}

export const DATA_TOOLS: Tool[] = [
  {
    name: 'data_catalog', description: 'Danh mục Marketing, Sales và Spa. Lọc area theo nhóm, q theo tên bộ dữ liệu (mkt, dream, studio, vl, crm, pancake, care, zalo, spa…).',
    schema: catalog,
    run: (_ctx, { area, q }: z.infer<typeof catalog>) => ({
      datasets: [...datasets]
        .filter(([name]) => (!area || areaOf(name) === area) && name.includes(q.toLowerCase()))
        .map(([dataset, fields]) => ({ area: areaOf(dataset), dataset, fields })),
    }),
  },
  {
    name: 'sales_crm_settings', description: 'Đọc các giai đoạn bán hàng, xác suất chốt, nguồn khách, thẻ, người phụ trách và trường tùy chỉnh CRM.',
    schema: z.object({}).strict(), run: (ctx) => getSettings(ctx.db),
  },
  {
    name: 'data_read', description: 'Đọc dữ liệu theo data_catalog. Các filters kết hợp AND, contains tìm chuỗi, gte và lt lọc khoảng. Chọn fields cần dùng. total là tổng khớp trước phân trang. Dùng care_* để đọc hội thoại.',
    schema: read, run: readData,
  },
];

// Nhập sao kê ngân hàng / sổ MISA (.xlsx, .csv) vào sổ thu chi: xem trước (đoán cột), lưu, chống trùng, ghép CRM.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';
import type { AiosDb } from '../db.js';
import type { KtImport, KtImportCommit, KtImportMapping, KtImportPreview, KtImportResult } from '@aios/shared';
import { buildMapping, cellText, detectSource, findHeaderRow, guessCategory, isSummaryText, parseAmount, parseDate, readHeader, rowWidth, strip, type Cell } from './parse.js';
import { KtError, diffDays } from './util.js';

const TTL_MS = 60 * 60 * 1000;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

interface Parsed {
  fileName: string;
  sheets: string[];
  grids: Record<string, Cell[][]>;
  expires: number;
  filePath: string;
}
const cache = new Map<string, Parsed>();

// ---------- đọc file ----------

function parseCsv(text: string): Cell[][] {
  const src = text.replace(/^﻿/, '');
  const head = src.split(/\r?\n/).slice(0, 6).join('\n');
  const delim = ([',', ';', '\t', '|'] as const).map((d) => [d, head.split(d).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const rows: Cell[][] = [];
  let row: Cell[] = [];
  let cur = '';
  let q = false;
  const push = () => {
    const t = cur.trim();
    row.push(t === '' ? null : t);
    cur = '';
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) push();
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      push();
      rows.push(row);
      row = [];
    } else cur += ch;
  }
  if (cur !== '' || row.length) {
    push();
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== null));
}

function excelCell(v: unknown): Cell {
  if (v == null) return null;
  if (v instanceof Date || typeof v === 'number') return v;
  if (typeof v === 'string') return v.trim() === '' ? null : v;
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'object') {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: unknown; error?: unknown };
    if (o.richText) return o.richText.map((r) => r.text).join('') || null;
    if ('result' in o) return excelCell(o.result);
    if (o.text !== undefined) return excelCell(o.text);
    return null;
  }
  return null;
}

async function parseXlsx(buf: Buffer): Promise<{ sheets: string[]; grids: Record<string, Cell[][]> }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw new KtError('Không đọc được file Excel. Mở bằng Excel rồi lưu lại dạng .xlsx (hoặc xuất .csv) và tải lên lại.');
  }
  const sheets: string[] = [];
  const grids: Record<string, Cell[][]> = {};
  for (const ws of wb.worksheets) {
    const rows: Cell[][] = [];
    ws.eachRow({ includeEmpty: true }, (r, n) => {
      const vals = (r.values as unknown[]).slice(1).map(excelCell);
      while (rows.length < n - 1) rows.push([]);
      rows.push(vals);
    });
    if (!rows.some((r) => r.some((c) => c !== null))) continue;
    sheets.push(ws.name);
    grids[ws.name] = rows;
  }
  if (!sheets.length) throw new KtError('File Excel không có dữ liệu.');
  return { sheets, grids };
}

function importsDir(dataDir: string): string {
  const d = path.join(dataDir, 'ke-toan', 'imports');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
const safeName = (n: string) => n.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 80) || 'file';

export async function readFile(fileName: string, buf: Buffer): Promise<{ sheets: string[]; grids: Record<string, Cell[][]> }> {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.xls') throw new KtError('File .xls (Excel cũ) chưa đọc được. Mở bằng Excel, chọn Lưu thành (Save As) → định dạng .xlsx rồi tải lên lại.');
  if (ext === '.xlsx' || ext === '.xlsm') return parseXlsx(buf);
  if (ext === '.csv' || ext === '.txt') {
    const grid = parseCsv(buf.toString('utf8'));
    if (!grid.length) throw new KtError('File CSV không có dữ liệu.');
    return { sheets: ['CSV'], grids: { CSV: grid } };
  }
  throw new KtError('Chỉ nhận file .xlsx hoặc .csv.');
}

function sweep() {
  const now = Date.now();
  for (const [k, v] of cache) if (v.expires < now) cache.delete(k);
}

/** Lưu file đã đọc: giữ trong bộ nhớ 1 giờ và chép bản gốc vào data/ke-toan/imports. */
export async function openUpload(dataDir: string, fileName: string, buf: Buffer): Promise<string> {
  if (buf.length === 0) throw new KtError('File trống.');
  if (buf.length > MAX_IMPORT_BYTES) throw new KtError('File quá lớn (tối đa 10 MB).');
  const parsed = await readFile(fileName, buf);
  sweep();
  const token = crypto.randomBytes(12).toString('hex');
  const filePath = path.join(importsDir(dataDir), `${token}-${safeName(fileName)}`);
  fs.writeFileSync(filePath, buf);
  cache.set(token, { fileName, ...parsed, expires: Date.now() + TTL_MS, filePath });
  return token;
}

async function getUpload(dataDir: string, token: string): Promise<Parsed> {
  sweep();
  const hit = cache.get(token);
  if (hit) return hit;
  // Máy chủ khởi động lại: thử đọc lại bản gốc theo mã.
  if (/^[a-f0-9]{24}$/.test(token)) {
    const dir = importsDir(dataDir);
    const f = fs.readdirSync(dir).find((x) => x.startsWith(`${token}-`));
    if (f) {
      const fileName = f.slice(token.length + 1);
      const parsed = await readFile(fileName, fs.readFileSync(path.join(dir, f)));
      const p: Parsed = { fileName, ...parsed, expires: Date.now() + TTL_MS, filePath: path.join(dir, f) };
      cache.set(token, p);
      return p;
    }
  }
  throw new KtError('Phiên tải file đã hết hạn (giữ 1 giờ). Tải file lên lại.', 410);
}

// ---------- xem trước ----------

const show = (c: Cell | undefined): string => (c == null ? '' : c instanceof Date ? (parseDate(c) ?? '') : String(c));

export async function previewImport(dataDir: string, token: string, opts: { sheet?: string; headerRow?: number } = {}): Promise<KtImportPreview> {
  const up = await getUpload(dataDir, token);
  const sheet = opts.sheet && up.grids[opts.sheet] ? opts.sheet : up.sheets[0]!;
  const grid = up.grids[sheet]!;
  const warnings: string[] = [];
  let headerRow = opts.headerRow !== undefined && opts.headerRow >= 0 && opts.headerRow < grid.length ? opts.headerRow : null;
  if (headerRow === null) headerRow = findHeaderRow(grid);
  let mapping: KtImportPreview['mapping'] = null;
  let source: KtImportPreview['source'] = 'sao-ke';
  let columns: string[];
  if (headerRow === null) {
    headerRow = 0;
    warnings.push('Không tìm thấy hàng tiêu đề có cột ngày và cột tiền. Chọn hàng tiêu đề và ghép cột bằng tay.');
    columns = Array.from({ length: rowWidth(grid, 0) }, (_, i) => cellText(grid[0]?.[i]) || `Cột ${i + 1}`);
  } else {
    const width = Math.max(rowWidth(grid, headerRow), grid[headerRow]?.length ?? 0);
    const info = readHeader(grid, headerRow, width);
    source = detectSource(info.texts);
    mapping = buildMapping(info, source);
    columns = info.names;
    if (!mapping) warnings.push('Chưa đoán được cột ngày hoặc cột tiền. Ghép cột bằng tay.');
  }
  const sample: string[][] = [];
  for (let i = headerRow + 1; i < grid.length && sample.length < 8; i++) {
    const r = grid[i] ?? [];
    if (!r.some((c) => c !== null)) continue;
    sample.push(columns.map((_, c) => show(r[c])));
  }
  if (up.sheets.length > 1) warnings.push(`File có ${up.sheets.length} trang tính, đang xem "${sheet}".`);
  return { token, fileName: up.fileName, sheets: up.sheets, sheet, headerRow, columns, sample, mapping, source, warnings };
}

// ---------- lưu ----------

interface ParsedRow {
  date: string;
  direction: 'thu' | 'chi';
  amount: number;
  description: string;
  counterparty: string;
  docNo: string;
  account: string;
}

const normDesc = (s: string) => strip(s).slice(0, 120);

export function parseRows(grid: Cell[][], headerRow: number, m: KtImportMapping): { rows: ParsedRow[]; skipped: number } {
  const rows: ParsedRow[] = [];
  let skipped = 0;
  const get = (r: Cell[], i: number | null): Cell | undefined => (i === null ? undefined : r[i]);
  for (let i = headerRow + 1; i < grid.length; i++) {
    const r = grid[i] ?? [];
    if (!r.some((c) => c !== null)) continue;
    if (r.some((c) => typeof c === 'string' && isSummaryText(c))) {
      skipped++;
      continue;
    }
    const date = parseDate(r[m.date]);
    let dir: 'thu' | 'chi' | null = null;
    let amount = 0;
    if (m.inflow !== null || m.outflow !== null) {
      const a = Math.abs(parseAmount(get(r, m.inflow)) ?? 0);
      const b = Math.abs(parseAmount(get(r, m.outflow)) ?? 0);
      if (a > 0 && b > 0) {
        // Cả hai cột đều có số (hiếm): lấy chênh lệch ròng.
        if (a !== b) {
          dir = a > b ? 'thu' : 'chi';
          amount = Math.abs(a - b);
        }
      } else if (a > 0) {
        dir = 'thu';
        amount = a;
      } else if (b > 0) {
        dir = 'chi';
        amount = b;
      }
    } else if (m.amount !== null) {
      const v = parseAmount(r[m.amount]);
      if (v) {
        dir = v > 0 ? 'thu' : 'chi';
        amount = Math.abs(v);
      }
    }
    if (!date || !dir || amount <= 0) {
      skipped++;
      continue;
    }
    const acc = cellText(get(r, m.account));
    rows.push({
      date,
      direction: dir,
      amount,
      description: cellText(get(r, m.description)).slice(0, 1000),
      counterparty: cellText(get(r, m.counterparty)).slice(0, 300),
      docNo: cellText(get(r, m.docNo)).slice(0, 100),
      account: acc.slice(0, 20),
    });
  }
  return { rows, skipped };
}

export async function commitImport(db: AiosDb, dataDir: string, input: KtImportCommit): Promise<KtImportResult> {
  const up = await getUpload(dataDir, input.token);
  const sheet = input.sheet && up.grids[input.sheet] ? input.sheet : up.sheets[0]!;
  const grid = up.grids[sheet]!;
  const m = input.mapping;
  if (m.amount === null && m.inflow === null && m.outflow === null) throw new KtError('Chọn cột số tiền (hoặc cột tiền vào / tiền ra).');
  const { rows, skipped } = parseRows(grid, input.headerRow, m);
  if (!rows.length) throw new KtError('Không có dòng nào hợp lệ (cần có ngày và số tiền). Kiểm tra hàng tiêu đề và cách ghép cột.');
  const dates = rows.map((r) => r.date).sort();
  const result: KtImportResult = { importId: 0, added: 0, duplicates: 0, skipped, matchedCrm: 0, errors: [] };
  await db.transaction(async () => {
        const imp = await db
              .prepare('INSERT INTO kt_imports (file_name, source, rows, added, date_from, date_to, mapping) VALUES (?,?,?,0,?,?,?)')
              .run(up.fileName, input.source, rows.length, dates[0], dates[dates.length - 1], JSON.stringify(m));
        const importId = Number(imp.lastInsertRowid);
        result.importId = importId;
        const ins = db.prepare(
          `INSERT OR IGNORE INTO kt_transactions (date, direction, amount_vnd, category, counterparty, description, doc_no, account, source, import_id, dedupe_key)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        );
        const seen = new Map<string, number>();
        const added: { id: number; r: ParsedRow }[] = [];
        for (const r of rows) {
          const base = `${r.date}|${r.direction}|${r.amount}|${r.docNo.toLowerCase()}|${normDesc(r.description)}`;
          // Hai dòng giống hệt trong cùng file là hai giao dịch thật: thêm số thứ tự để cả hai đều được giữ, tải lại file vẫn trùng khớp.
          const n = seen.get(base) ?? 0;
          seen.set(base, n + 1);
          const key = n === 0 ? base : `${base}#${n}`;
          const category = guessCategory({ direction: r.direction, account: r.account, description: r.description, counterparty: r.counterparty });
          const res = await ins.run(r.date, r.direction, r.amount, category, r.counterparty, r.description, r.docNo, r.account, input.source, importId, key);
          if (res.changes === 0) result.duplicates++;
          else {
            result.added++;
            added.push({ id: Number(res.lastInsertRowid), r });
          }
        }
        await db.prepare('UPDATE kt_imports SET added = ? WHERE id = ?').run(result.added, importId);
        result.matchedCrm = await matchCrm(db, added.filter((a) => a.r.direction === 'thu').map((a) => ({ id: a.id, date: a.r.date, amount: a.r.amount })));
      })();
  // Giữ bản gốc theo mã lần nhập.
  try {
    const dest = path.join(importsDir(dataDir), `${result.importId}-${safeName(up.fileName)}`);
    if (fs.existsSync(up.filePath)) fs.renameSync(up.filePath, dest);
    up.filePath = dest;
  } catch {
    /* không giữ được bản gốc cũng không làm hỏng lần nhập */
  }
  cache.delete(input.token);
  return result;
}

/** Ghép tiền vào với đợt thanh toán CRM (số tiền bằng còn lại hoặc cả đợt, ngày gần hạn). Không sửa CRM. */
export async function matchCrm(db: AiosDb, txs: { id: number; date: string; amount: number }[]): Promise<number> {
  if (!txs.length) return 0;
  const pays = (await db
      .prepare(
        `SELECT p.id, p.due_date, p.amount_vnd, p.paid_at, p.paid_vnd
       FROM crm_payments p JOIN crm_contracts c ON c.id = p.contract_id
       WHERE c.deleted_at IS NULL AND c.status NOT IN ('huy','nhap')
         AND p.id NOT IN (SELECT crm_payment_id FROM kt_transactions WHERE crm_payment_id IS NOT NULL AND deleted_at IS NULL)`,
      )
      .all()) as { id: number; due_date: string; amount_vnd: number; paid_at: string | null; paid_vnd: number | null }[];
  const pairs: { tx: number; pay: number; dist: number }[] = [];
  for (const t of txs) {
    const date = String(t.date);
    for (const p of pays) {
      let ok = false;
      let dist = 0;
      if (p.paid_at) {
        const paid = p.paid_at.slice(0, 10);
        dist = Math.abs(diffDays(date, paid));
        ok = dist <= 7 && (t.amount === p.amount_vnd || t.amount === p.paid_vnd);
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(p.due_date)) {
        const remaining = p.amount_vnd - (p.paid_vnd ?? 0);
        const d = diffDays(date, p.due_date);
        dist = Math.abs(d);
        ok = d >= -30 && d <= 60 && remaining > 0 && (t.amount === remaining || t.amount === p.amount_vnd);
      }
      if (ok) pairs.push({ tx: t.id, pay: p.id, dist });
    }
  }
  pairs.sort((a, b) => a.dist - b.dist || a.tx - b.tx);
  const usedTx = new Set<number>();
  const usedPay = new Set<number>();
  const upd = db.prepare('UPDATE kt_transactions SET crm_payment_id = ? WHERE id = ?');
  let n = 0;
  for (const p of pairs) {
    if (usedTx.has(p.tx) || usedPay.has(p.pay)) continue;
    usedTx.add(p.tx);
    usedPay.add(p.pay);
    await upd.run(p.pay, p.tx);
    n++;
  }
  return n;
}

// ---------- danh sách / xoá ----------

export async function listImports(db: AiosDb): Promise<KtImport[]> {
  const rows = (await db.prepare('SELECT * FROM kt_imports ORDER BY id DESC').all()) as {
    id: number; file_name: string; source: 'sao-ke' | 'so-misa'; rows: number; added: number; date_from: string | null; date_to: string | null; created_at: string;
  }[];
  return rows.map((r) => ({ id: r.id, fileName: r.file_name, source: r.source, rows: r.rows, added: r.added, dateFrom: r.date_from, dateTo: r.date_to, createdAt: r.created_at }));
}

export async function deleteImport(db: AiosDb, dataDir: string, id: number): Promise<void> {
  const row = await db.prepare('SELECT id FROM kt_imports WHERE id = ?').get(id);
  if (!row) throw new KtError('Không thấy lần nhập này.', 404);
  await db.transaction(async () => {
        await db.prepare('DELETE FROM kt_transactions WHERE import_id = ?').run(id);
        await db.prepare('DELETE FROM kt_imports WHERE id = ?').run(id);
      })();
  try {
    const dir = importsDir(dataDir);
    for (const f of fs.readdirSync(dir)) if (f.startsWith(`${id}-`)) fs.rmSync(path.join(dir, f), { force: true });
  } catch {
    /* bỏ qua */
  }
}

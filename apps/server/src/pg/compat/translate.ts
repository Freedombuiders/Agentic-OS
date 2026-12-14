// Dịch câu SQL viết cho SQLite (better-sqlite3) sang Postgres, để mã cũ chạy qua AiosDb (pg/compat/db.ts).
//
// Làm được (tự động):
//   ?  ?NNN  @ten  :ten  $ten           → $1, $2… (tham số tên lấy từ object truyền vào)
//   định danh camelCase (alias botId)   → "botId" (Postgres hạ chữ thường nếu không đặt trong ngoặc kép)
//   IFNULL( → COALESCE(  ·  instr( → strpos(  ·  LIKE → ILIKE (LIKE của SQLite không phân biệt hoa thường)
//   ==  → =  ·  LIMIT -1 → LIMIT ALL  ·  max(a, b)/min(a, b) hai đối số → GREATEST/LEAST
//   datetime( date( strftime( julianday( unixepoch( json_extract( json_array_length(  → hàm sqlite_* (migration 0003)
//   GROUP_CONCAT(x[, sep])              → group_concat((x)::text[, sep])
//   INSERT OR IGNORE                    → INSERT … ON CONFLICT DO NOTHING
//   INSERT OR REPLACE / REPLACE INTO    → INSERT … ON CONFLICT (khoá chính) DO UPDATE SET mọi cột còn lại
//   UPDATE OR IGNORE                    → UPDATE
//   COLLATE NOCASE                      → bỏ (so sánh = vẫn phân biệt hoa thường: nơi cần thì tự lower())
//   $n IS [NOT] NULL, $n || , || $n     → $n::text (Postgres không tự đoán được kiểu tham số ở đó)
// Không làm (báo lỗi rõ ở thử nghiệm): json_each, PRAGMA, sqlite_master, GROUP BY cột trần, alias trong WHERE.
import { TABLES } from './registry.js';

export interface Translated {
  text: string;
  /** Thứ tự lấy tham số: số = vị trí trong mảng tham số; chuỗi = tên trong object tham số. */
  params: Array<number | string>;
  /** INSERT vào bảng có cột identity, chưa có RETURNING → đã thêm RETURNING <cột> để trả lastInsertRowid. */
  insertTable: string | null;
  returningAdded: string | null;
  /** Câu có nhắc cột rowid ở phần chọn → giữ khoá rowid trong kết quả. */
  keepsRowid: boolean;
}

type Tok = { k: 'code' | 'str' | 'ident' | 'comment'; v: string };

function tokenize(sql: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  let code = '';
  const flush = () => {
    if (code) out.push({ k: 'code', v: code });
    code = '';
  };
  while (i < sql.length) {
    const c = sql[i]!;
    if (c === "'" || c === '"' || c === '`' || c === '[') {
      const close = c === '[' ? ']' : c;
      if (c === '[' && !/^\[[A-Za-z_][\w ]*\]/.test(sql.slice(i))) {
        code += c;
        i++;
        continue;
      }
      flush();
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === close) {
          if (close !== ']' && sql[j + 1] === close) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      const body = sql.slice(i, j + 1);
      if (c === "'") out.push({ k: 'str', v: body });
      else out.push({ k: 'ident', v: `"${body.slice(1, -1).replace(/"/g, '""')}"` });
      i = j + 1;
      continue;
    }
    if (c === '-' && sql[i + 1] === '-') {
      flush();
      const j = sql.indexOf('\n', i);
      i = j < 0 ? sql.length : j;
      continue;
    }
    if (c === '/' && sql[i + 1] === '*') {
      flush();
      const j = sql.indexOf('*/', i + 2);
      i = j < 0 ? sql.length : j + 2;
      continue;
    }
    code += c;
    i++;
  }
  flush();
  return out;
}

const FN_RENAME: Record<string, string> = {
  datetime: 'sqlite_datetime',
  date: 'sqlite_date',
  strftime: 'sqlite_strftime',
  julianday: 'sqlite_julianday',
  unixepoch: 'sqlite_unixepoch',
  json_extract: 'sqlite_json_extract',
  json_array_length: 'sqlite_json_array_length',
  ifnull: 'COALESCE',
  instr: 'strpos',
};

/** Tìm dấu ')' khớp với '(' ở vị trí open trong chuỗi s (s đã thay chuỗi/định danh bằng dấu giữ chỗ). */
function matchParen(s: string, open: number): number {
  let d = 0;
  for (let j = open; j < s.length; j++) {
    if (s[j] === '(') d++;
    else if (s[j] === ')') {
      d--;
      if (d === 0) return j;
    }
  }
  return -1;
}

/** Tách đối số cấp ngoài cùng. */
function topArgs(inner: string): string[] {
  const out: string[] = [];
  let d = 0;
  let cur = '';
  for (const ch of inner) {
    if (ch === '(') d++;
    if (ch === ')') d--;
    if (ch === ',' && d === 0) {
      out.push(cur);
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

const cache = new Map<string, Translated>();

export function translateSql(input: string): Translated {
  const hit = cache.get(input);
  if (hit) return hit;
  const r = doTranslate(input);
  if (cache.size > 5000) cache.clear();
  cache.set(input, r);
  return r;
}

function doTranslate(input: string): Translated {
  // 1. Thay chuỗi/định danh bằng dấu giữ chỗ \u0000N\u0000 để các phép thay thế không đụng vào bên trong.
  const toks = tokenize(input);
  const saved: string[] = [];
  let s = '';
  for (const t of toks) {
    if (t.k === 'comment') continue;
    if (t.k === 'code') s += t.v;
    else {
      saved.push(t.v);
      s += `\u0000${saved.length - 1}\u0000`;
    }
  }

  // 2. Tham số.
  const params: Array<number | string> = [];
  const named = new Map<string, number>();
  let pos = 0;
  s = s.replace(/::|\?(\d+)?|[@:$]([A-Za-z_]\w*)/g, (m, num: string | undefined, name: string | undefined) => {
    if (m === '::') return m;
    if (m.startsWith('?')) {
      params.push(num ? Number(num) - 1 : pos++);
      return `$${params.length}`;
    }
    const key = name!;
    let idx = named.get(key);
    if (idx === undefined) {
      params.push(key);
      idx = params.length;
      named.set(key, idx);
    }
    return `$${idx}`;
  });

  // 3. Từ khoá / hàm.
  s = s.replace(/==/g, '=');
  s = s.replace(/\bCOLLATE\s+NOCASE\b/gi, '');
  s = s.replace(/\bLIMIT\s+-1\b/gi, 'LIMIT ALL');
  s = s.replace(/\b(NOT\s+)?LIKE\b/gi, (_m, not: string | undefined) => `${not ? 'NOT ' : ''}ILIKE`);
  s = s.replace(/\bUPDATE\s+OR\s+IGNORE\b/gi, 'UPDATE');
  s = s.replace(/(?<![.\w$])([A-Za-z_]\w*)\s*\(/g, (m, fn: string) => {
    const to = FN_RENAME[fn.toLowerCase()];
    return to ? `${to}(` : m;
  });
  // a IS b / a IS NOT b với b không phải NULL/TRUE/FALSE → so sánh coi NULL bằng nhau như SQLite.
  s = s.replace(/\bIS\s+NOT\s+(?!NULL\b|TRUE\b|FALSE\b|DISTINCT\b|UNKNOWN\b)/gi, 'IS DISTINCT FROM ');
  s = s.replace(/\bIS\s+(?!NOT\b|NULL\b|TRUE\b|FALSE\b|DISTINCT\b|UNKNOWN\b)/gi, 'IS NOT DISTINCT FROM ');
  // max(a, b) / min(a, b) vô hướng; GROUP_CONCAT(x[, sep]).
  for (const [re, kind] of [
    [/(?<![.\w$])()(max|min)\s*\(/gi, 'mm'],
    [/(?<![.\w$])()group_concat\s*\(/gi, 'gc'],
  ] as const) {
    let m: RegExpExecArray | null;
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      const open = s.indexOf('(', m.index + m[1]!.length);
      const close = matchParen(s, open);
      if (close < 0) break;
      const args = topArgs(s.slice(open + 1, close));
      let rep: string | null = null;
      if (kind === 'mm' && args.length >= 2) rep = `${m[2]!.toLowerCase() === 'max' ? 'GREATEST' : 'LEAST'}(${args.join(',')})`;
      if (kind === 'gc') rep = `group_concat((${args[0]})::text${args.length > 1 ? `, ${args.slice(1).join(',')}` : ''})`;
      if (rep) {
        const start = m.index + m[1]!.length;
        s = s.slice(0, start) + rep + s.slice(close + 1);
        re.lastIndex = start + rep.length;
      }
    }
  }
  // Tham số ở chỗ Postgres không suy được kiểu.
  s = s.replace(/(\$\d+)(?=\s*(IS\s+(NOT\s+)?NULL\b|\|\|))/gi, '$1::text');
  s = s.replace(/(\|\|\s*)(\$\d+)(?!\s*::)/g, '$1$2::text');

  // 4. camelCase → "camelCase" (cột trong lược đồ đều là snake_case; camelCase chỉ có ở alias).
  s = s.replace(/(^|[^\w$."\u0000])([a-z][a-z0-9]*[A-Z]\w*)\b/g, (_m, pre: string, id: string) => `${pre}"${id}"`);

  // 5. INSERT OR IGNORE / OR REPLACE.
  let insertTable: string | null = null;
  const ins = /^\s*(INSERT\s+OR\s+(IGNORE|REPLACE)|REPLACE|INSERT)\s+INTO\s+("?)(\w+)\3/i.exec(s);
  if (ins) {
    insertTable = ins[4]!;
    const mode = ins[2]?.toUpperCase() ?? (ins[1]!.toUpperCase() === 'REPLACE' ? 'REPLACE' : null);
    s = s.replace(/^\s*(INSERT\s+OR\s+(IGNORE|REPLACE)|REPLACE)\s+INTO/i, 'INSERT INTO');
    if (mode) {
      const info = TABLES[insertTable];
      let clause = ' ON CONFLICT DO NOTHING';
      if (mode === 'REPLACE') {
        if (!info) throw new Error(`[pg-compat] INSERT OR REPLACE vào bảng lạ ${insertTable}`);
        const colsM = /^\s*INSERT\s+INTO\s+"?\w+"?\s*\(([^)]*)\)/i.exec(s);
        const cols = colsM ? colsM[1]!.split(',').map((c) => c.trim().replace(/"/g, '')) : info.cols;
        const key = info.pk.length ? info.pk : (info.uniques[0] ?? []);
        const rest = cols.filter((c) => !key.includes(c));
        clause = ` ON CONFLICT (${key.map((c) => `"${c}"`).join(', ')}) DO ${rest.length ? `UPDATE SET ${rest.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ')}` : 'NOTHING'}`;
      }
      const ret = /\bRETURNING\b/i.exec(s);
      s = ret ? `${s.slice(0, ret.index)}${clause} ${s.slice(ret.index)}` : `${s.replace(/;\s*$/, '')}${clause}`;
    }
  }
  // ON CONFLICT … DO UPDATE SET: cột trần ở vế phải/WHERE thì Postgres báo mơ hồ (bảng đích hay EXCLUDED) → ghi rõ bảng đích.
  const du = insertTable ? /\bDO\s+UPDATE\s+SET\b/i.exec(s) : null;
  if (du && TABLES[insertTable!]) {
    const cols = new Set(TABLES[insertTable!]!.cols);
    const start = du.index + du[0].length;
    const ret = /\bRETURNING\b/i.exec(s.slice(start));
    const end = ret ? start + ret.index : s.length;
    const qual = (expr: string) =>
      expr.replace(/(?<![.\w$"])([a-z_]\w*)\b(?!\s*\()/g, (m, id: string) => (cols.has(id) ? `"${insertTable}"."${id}"` : m));
    const body = s.slice(start, end);
    const w = /\bWHERE\b/i.exec(body);
    const sets = w ? body.slice(0, w.index) : body;
    const fixedSets = topArgs(sets)
      .map((a) => {
        const eq = a.indexOf('=');
        return eq < 0 ? a : `${a.slice(0, eq + 1)}${qual(a.slice(eq + 1))}`;
      })
      .join(',');
    s = s.slice(0, start) + ' ' + fixedSets.trim() + (w ? ` ${qual(body.slice(w.index))}` : '') + ' ' + s.slice(end);
  }
  let returningAdded: string | null = null;
  if (insertTable && !/\bRETURNING\b/i.test(s)) {
    const info = TABLES[insertTable];
    if (info) {
      returningAdded = info.identity;
      s = `${s.replace(/;\s*$/, '')} RETURNING "${info.identity}"`;
    }
  }

  // 6. Trả chuỗi/định danh về chỗ cũ.
  const text = s.replace(/\u0000(\d+)\u0000/g, (_m, n: string) => saved[Number(n)]!);
  const head = text.split(/\bFROM\b/i)[0] ?? '';
  return { text, params, insertTable, returningAdded, keepsRowid: /\browid\b/i.test(head) || /\bRETURNING\b[^;]*\browid\b/i.test(text) };
}

/** Sắp tham số better-sqlite3 (vị trí hoặc một object tên) theo bản dịch. */
export function bindParams(t: Translated, args: unknown[]): unknown[] {
  const obj = args.length === 1 && args[0] !== null && typeof args[0] === 'object' && !Array.isArray(args[0]) && !(args[0] instanceof Uint8Array) ? (args[0] as Record<string, unknown>) : null;
  const flat = args.flat();
  return t.params.map((p) => {
    const v = typeof p === 'number' ? flat[p] : obj?.[p];
    if (v === undefined) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'bigint') return v.toString();
    return v;
  });
}

/** Tách nhiều câu (exec) theo dấu ; ngoài chuỗi. */
export function splitStatements(sql: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const t of tokenize(sql)) {
    if (t.k === 'comment') continue;
    if (t.k !== 'code') {
      cur += t.k === 'ident' ? t.v : t.v;
      continue;
    }
    const parts = t.v.split(';');
    cur += parts[0];
    for (const p of parts.slice(1)) {
      if (cur.trim()) out.push(cur.trim());
      cur = p;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// Chuyển Kho chính từ bố cục cũ (san-pham/, noi-dung/, marketing/…) sang bố cục đánh số (docs/KHO-CHINH.md, BRAIN_PATHS).
// Gộp thư mục chứ không ghi đè mù: file đích đã có và giống hệt thì bỏ bản cũ; khác nhau thì bản cũ (của chủ) thắng,
// bản đích (thường do app vừa tự chép) được giữ lại với đuôi ".app-moi". Kèm cập nhật đường dẫn lưu trong DB.
// Không xoá gì ngoài bản cũ đã chép xong; thư mục rỗng còn lại sau khi dời được dọn.
import fs from 'node:fs';
import path from 'node:path';
import type { AiosDb } from '../db.js';
import { BRAIN_AREAS, BRAIN_PATHS } from '@aios/shared';

const A = BRAIN_AREAS;

/** Cũ → mới (tương đối gốc kho). Thứ tự quan trọng: đường dẫn dài/cụ thể đứng trước. */
export const LEGACY_MOVES: ReadonlyArray<readonly [string, string]> = [
  ['marketing/ho-so.md', BRAIN_PATHS.brandProfile],
  ['marketing/tai-nguyen', BRAIN_PATHS.brandAssets],
  ['marketing/phan-loai-hook.md', BRAIN_PATHS.hookTaxonomy],
  ['marketing/video', BRAIN_PATHS.videoBriefs],
  ['noi-dung/ban-thao', BRAIN_PATHS.drafts],
  ['noi-dung/bai', BRAIN_PATHS.posts],
  ['tong-ket-tuan', BRAIN_PATHS.weekly],
  ['san-pham', BRAIN_PATHS.products],
  ['cong-thuc', BRAIN_PATHS.formulas],
  ['skills', BRAIN_PATHS.skills],
  ['bo-nho', BRAIN_PATHS.memory],
  ['bai-hoc', BRAIN_PATHS.lessons],
  ['giong-noi.md', BRAIN_PATHS.careVoice],
  ['ca-nhan/dream-100', `${A.customers}/26 Dream 100 & chuyên gia`],
  ['ca-nhan/muc-tieu-quy.md', `${A.business}/15 Mục tiêu & OKR/Mục tiêu quý (bản cũ).md`],
  ['ca-nhan', `${A.archive}/ca-nhan`],
  ['95 BUSINESS', `${A.archive}/95 BUSINESS`],
  ['README.md', `${A.archive}/README (bố cục cũ).md`],
];

export interface MoveOp {
  kind: 'move' | 'drop-same' | 'conflict';
  from: string;
  to: string;
}

export interface MigratePlan {
  ops: MoveOp[];
  /** Cặp thư mục/file cũ → mới thật sự có trên đĩa (dùng để sửa đường dẫn trong DB). */
  prefixes: Array<[string, string]>;
  /** Mục ở gốc kho không nằm trong bảng chuyển và không phải khu mới: để nguyên, chỉ báo. */
  untouched: string[];
}

const walk = (abs: string): string[] => {
  const st = fs.statSync(abs);
  if (!st.isDirectory()) return [''];
  const out: string[] = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    if (e.name === '.DS_Store') continue;
    const sub = walk(path.join(abs, e.name));
    for (const s of sub) out.push(s ? `${e.name}/${s}` : e.name);
  }
  return out;
};

const same = (a: string, b: string): boolean => {
  const sa = fs.statSync(a), sb = fs.statSync(b);
  return sa.size === sb.size && fs.readFileSync(a).equals(fs.readFileSync(b));
};

export function planMigration(root: string): MigratePlan {
  const ops: MoveOp[] = [];
  const prefixes: Array<[string, string]> = [];
  const claimed = new Set<string>();
  for (const [from, to] of LEGACY_MOVES) {
    const abs = path.join(root, ...from.split('/'));
    if (!fs.existsSync(abs)) continue;
    prefixes.push([from, to]);
    for (const rel of walk(abs)) {
      const src = rel ? `${from}/${rel}` : from;
      if (claimed.has(src)) continue;
      claimed.add(src);
      const dst = rel ? `${to}/${rel}` : to;
      const dstAbs = path.join(root, ...dst.split('/'));
      if (!fs.existsSync(dstAbs)) ops.push({ kind: 'move', from: src, to: dst });
      else if (same(path.join(root, ...src.split('/')), dstAbs)) ops.push({ kind: 'drop-same', from: src, to: dst });
      else ops.push({ kind: 'conflict', from: src, to: dst });
    }
    // Đánh dấu cả cây để mục cha chung (vd. ca-nhan sau ca-nhan/dream-100) không đụng lại.
  }
  const areas = new Set<string>(Object.values(A));
  const legacyTop = new Set(LEGACY_MOVES.map(([f]) => f.split('/')[0]!));
  const untouched = fs.readdirSync(root).filter((n) => !n.startsWith('.') && !areas.has(n.normalize('NFC')) && !legacyTop.has(n));
  return { ops, prefixes, untouched };
}

function removeEmptyDirs(dir: string): void {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
  for (const e of fs.readdirSync(dir)) removeEmptyDirs(path.join(dir, e));
  const left = fs.readdirSync(dir).filter((n) => n !== '.DS_Store');
  if (!left.length) fs.rmSync(dir, { recursive: true, force: true });
}

/** Dời file theo kế hoạch. Trả số file đã dời / bỏ trùng / xung đột. */
export function applyFiles(root: string, plan: MigratePlan): { moved: number; dropped: number; conflicts: number } {
  let moved = 0, dropped = 0, conflicts = 0;
  const abs = (rel: string) => path.join(root, ...rel.split('/'));
  for (const op of plan.ops) {
    const src = abs(op.from), dst = abs(op.to);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (op.kind === 'drop-same') {
      fs.rmSync(src);
      dropped++;
    } else if (op.kind === 'conflict') {
      fs.renameSync(dst, `${dst}.app-moi`);
      fs.renameSync(src, dst);
      conflicts++;
    } else {
      fs.renameSync(src, dst);
      moved++;
    }
  }
  for (const [from] of plan.prefixes) {
    const top = from.split('/')[0]!;
    removeEmptyDirs(abs(top));
  }
  return { moved, dropped, conflicts };
}

/** Sửa link ghi theo đường dẫn trong mọi file .md (trừ thư mục skills): `[[cũ/…`, `](cũ/…`, `brain://<id>/cũ/…`. */
export function rewriteLinks(root: string, folderId: string, prefixes: Array<[string, string]>): number {
  const pairs = [...prefixes].sort((a, b) => b[0].length - a[0].length);
  const skip = path.join(root, ...BRAIN_PATHS.skills.split('/'));
  let changed = 0;
  const visit = (dir: string): void => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.name.startsWith('.') || abs === skip) continue;
      if (e.isDirectory()) visit(abs);
      else if (e.name.endsWith('.md')) {
        const text = fs.readFileSync(abs, 'utf8');
        let next = text;
        for (const [from, to] of pairs) {
          for (const lead of ['[[', '](', `brain://${folderId}/`]) next = next.split(`${lead}${from}/`).join(`${lead}${to}/`).split(`${lead}${from}]`).join(`${lead}${to}]`).split(`${lead}${from})`).join(`${lead}${to})`);
        }
        if (next !== text) {
          fs.writeFileSync(abs, next);
          changed++;
        }
      }
    }
  };
  visit(root);
  return changed;
}

const hasTable = async (db: AiosDb, t: string) => !!(await db.prepare('SELECT 1 FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = ?').get(t));
const hasCol = async (db: AiosDb, t: string, c: string) => !!(await db.prepare('SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ? AND column_name = ?').get(t, c));

/** Sửa các cột lưu đường dẫn tương đối trong kho `folderId`. Chỉ mục tìm kiếm (brain_docs/links) bị xoá để server lập lại. */
export async function applyDb(db: AiosDb, folderId: string, prefixes: Array<[string, string]>): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const cols: Array<[string, string]> = [
    ['brain_usage', 'path'], ['brain_misses', 'path'], ['memory_events', 'path'],
    ['learn_post_index', 'rel_path'], ['learn_weekly', 'rel_path'], ['learn_lesson_log', 'rel_path'], ['learn_proposals', 'rel_path'],
    ['mkt_content', 'note_path'], ['experts_reports', 'note_path'],
  ];
  // Cụ thể trước (marketing/ho-so.md trước marketing/…): sắp theo độ dài giảm dần.
  const pairs = [...prefixes].sort((a, b) => b[0].length - a[0].length);
  await db.transaction(async () => {
        for (const [t, c] of cols) {
          if (!await hasTable(db, t) || !await hasCol(db, t, c)) continue;
          const scoped = await hasCol(db, t, 'folder_id');
          let n = 0;
          for (const [from, to] of pairs) {
            const where = `(${c} = @from OR substr(${c}, 1, length(@from) + 1) = @from || '/')${scoped ? ' AND folder_id = @folder' : ''}`;
            const sql = `UPDATE OR IGNORE ${t} SET ${c} = @to || substr(${c}, length(@from) + 1) WHERE ${where}`;
            n += (await db.prepare(sql).run({ from, to, folder: folderId })).changes;
          }
          if (n) out[`${t}.${c}`] = n;
        }
        // Tham chiếu brain://<folder>/<path> trong JSON của Kho nội dung và Studio.
        for (const [t, cs] of [['mkt_content', ['assets_json', 'source_json']], ['studio_jobs', ['source_json']]] as const) {
          if (!await hasTable(db, t)) continue;
          for (const c of cs) {
            if (!await hasCol(db, t, c)) continue;
            let n = 0;
            for (const [from, to] of pairs) {
              n += (await db.prepare(`UPDATE ${t} SET ${c} = replace(${c}, @a, @b) WHERE instr(${c}, @a) > 0`)
                          .run({ a: `brain://${folderId}/${from}`, b: `brain://${folderId}/${to}` })).changes;
            }
            if (n) out[`${t}.${c}`] = n;
          }
        }
        for (const t of ['brain_docs', 'brain_links']) {
          if (await hasTable(db, t)) out[`${t} (xoá để lập lại)`] = (await db.prepare(`DELETE FROM ${t} WHERE folder_id = ?`).run(folderId)).changes;
        }
      })();
  return out;
}

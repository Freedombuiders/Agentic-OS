// The one field that flows from a customer note back into the app: `giai_doan` (care's stage).
//
// Three values decide what happens: the note's value, the app's value, and the BASE, the last value both sides agreed
// on (crm_field_base, keyed by folder_id + rel_path + field, written each time the exporter brings the note in line).
//
//   note == app                 in sync; base := app
//   note == base, app != base   the app changed: write the app's value into the note
//   app == base, note != base   the owner changed the note: set care's stage to the note's value
//   neither equals base         both changed: CONFLICT. The app keeps its value, the note keeps the owner's value
//                               (the exporter leaves `giai_doan` alone), one open row in crm_sync_conflicts and an
//                               attention item, until the owner picks a side or the two sides agree again.
//   note value missing/invalid  the app's value is written back; an invalid value raises an attention item
//   no base yet                 (a note exported before this sync existed) treated as "the app changed": the app wins
//                               once, and from then on edits in the note are seen.
//
// Nothing else in the note is read back. Every other managed key stays app -> note only, and the body outside the
// machine blocks belongs to the owner.
import type Database from 'better-sqlite3';
import type { CareStage } from '../../_lib/care-kit/types.js';
import { STAGE_SLUG } from './note.js';

export const SYNCED_FIELD = 'giai_doan';

export type StageSlug = (typeof STAGE_SLUG)[keyof typeof STAGE_SLUG];
const SLUG_TO_STAGE = Object.fromEntries(Object.entries(STAGE_SLUG).map(([k, v]) => [v, k])) as Record<StageSlug, CareStage>;

export const isStageSlug = (v: unknown): v is StageSlug => typeof v === 'string' && Object.hasOwn(SLUG_TO_STAGE, v);
export const stageOfSlug = (s: StageSlug): CareStage => SLUG_TO_STAGE[s];

export type StageDecision =
  | { kind: 'in-sync' }
  /** write the app's value into the note; `invalid` holds the bad note value to report */
  | { kind: 'export'; invalid?: string }
  /** take the note's value into the app */
  | { kind: 'import'; value: StageSlug }
  | { kind: 'conflict'; note: StageSlug };

/** Pure three-way decision. `noteValue` is whatever YAML gave (any type). */
export function decideStage(noteValue: unknown, appValue: StageSlug, base: string | null | undefined): StageDecision {
  if (noteValue === undefined || noteValue === null || noteValue === '') return { kind: 'export' };
  if (!isStageSlug(noteValue)) return { kind: 'export', invalid: typeof noteValue === 'string' ? noteValue : JSON.stringify(noteValue) };
  if (noteValue === appValue) return { kind: 'in-sync' };
  if (base === undefined || base === null) return { kind: 'export' };
  if (noteValue === base) return { kind: 'export' };
  if (appValue === base) return { kind: 'import', value: noteValue };
  return { kind: 'conflict', note: noteValue };
}

export interface ConflictRow {
  id: number;
  folder_id: string;
  rel_path: string;
  customer_id: string;
  field: string;
  note_value: string | null;
  db_value: string | null;
  base_value: string | null;
  at: number;
  resolved_at: number | null;
  resolution: 'app' | 'note' | 'auto' | null;
}

export function createFieldSync(db: Database.Database, now: () => number = Date.now) {
  const q = {
    base: db.prepare('SELECT value FROM crm_field_base WHERE folder_id = ? AND rel_path = ? AND field = ?'),
    setBase: db.prepare(
      `INSERT INTO crm_field_base (folder_id, rel_path, field, customer_id, value, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(folder_id, rel_path, field) DO UPDATE SET customer_id = excluded.customer_id, value = excluded.value, updated_at = excluded.updated_at`,
    ),
    moveBase: db.prepare('UPDATE OR REPLACE crm_field_base SET rel_path = ? WHERE folder_id = ? AND rel_path = ?'),
    dropBase: db.prepare('DELETE FROM crm_field_base WHERE customer_id = ?'),
    open: db.prepare('SELECT * FROM crm_sync_conflicts WHERE folder_id = ? AND rel_path = ? AND field = ? AND resolved_at IS NULL'),
    openFor: db.prepare('SELECT * FROM crm_sync_conflicts WHERE customer_id = ? AND resolved_at IS NULL ORDER BY id'),
    openAll: db.prepare('SELECT * FROM crm_sync_conflicts WHERE resolved_at IS NULL ORDER BY at DESC, id DESC'),
    byId: db.prepare('SELECT * FROM crm_sync_conflicts WHERE id = ?'),
    insert: db.prepare(
      `INSERT INTO crm_sync_conflicts (folder_id, rel_path, customer_id, field, note_value, db_value, base_value, at)
       VALUES (@folder_id, @rel_path, @customer_id, @field, @note_value, @db_value, @base_value, @at)`,
    ),
    refresh: db.prepare('UPDATE crm_sync_conflicts SET note_value = ?, db_value = ?, at = ? WHERE id = ?'),
    resolve: db.prepare('UPDATE crm_sync_conflicts SET resolved_at = ?, resolution = ? WHERE id = ? AND resolved_at IS NULL'),
    movePath: db.prepare('UPDATE crm_sync_conflicts SET rel_path = ? WHERE folder_id = ? AND rel_path = ? AND resolved_at IS NULL'),
  };

  return {
    base: (folderId: string, relPath: string, field = SYNCED_FIELD): string | null =>
      (q.base.get(folderId, relPath, field) as { value: string | null } | undefined)?.value ?? null,
    hasBase: (folderId: string, relPath: string, field = SYNCED_FIELD): boolean => q.base.get(folderId, relPath, field) !== undefined,
    setBase(folderId: string, relPath: string, customerId: string, value: string | null, field = SYNCED_FIELD) {
      q.setBase.run(folderId, relPath, field, customerId, value, now());
    },
    /** the note moved (renamed by the owner, found again by its id): its base and open conflicts follow */
    move(folderId: string, from: string, to: string) {
      if (from === to) return;
      q.moveBase.run(to, folderId, from);
      q.movePath.run(to, folderId, from);
    },
    forget(customerId: string) {
      q.dropBase.run(customerId);
      for (const c of q.openFor.all(customerId) as ConflictRow[]) q.resolve.run(now(), 'auto', c.id);
    },
    openConflict: (folderId: string, relPath: string, field = SYNCED_FIELD) => q.open.get(folderId, relPath, field) as ConflictRow | undefined,
    openFor: (customerId: string) => q.openFor.all(customerId) as ConflictRow[],
    openAll: () => q.openAll.all() as ConflictRow[],
    get: (id: number) => q.byId.get(id) as ConflictRow | undefined,
    /** record (or refresh) the open conflict of this note's field; returns it and whether it is new */
    raise(row: { folder_id: string; rel_path: string; customer_id: string; field?: string; note_value: string; db_value: string; base_value: string | null }) {
      const field = row.field ?? SYNCED_FIELD;
      const cur = q.open.get(row.folder_id, row.rel_path, field) as ConflictRow | undefined;
      if (cur) {
        if (cur.note_value !== row.note_value || cur.db_value !== row.db_value) q.refresh.run(row.note_value, row.db_value, now(), cur.id);
        return { conflict: q.byId.get(cur.id) as ConflictRow, created: false };
      }
      const r = q.insert.run({ ...row, field, at: now() });
      return { conflict: q.byId.get(Number(r.lastInsertRowid)) as ConflictRow, created: true };
    },
    resolve(id: number, how: 'app' | 'note' | 'auto'): boolean {
      return q.resolve.run(now(), how, id).changes > 0;
    },
  };
}

export type FieldSync = ReturnType<typeof createFieldSync>;

// Browser-storage keys used to start with "claudeclaw." (name of the code base the port came from). They now start
// with "aios.". At start, every old key is copied to its new name (unless the new one exists) and removed, so drafts,
// panel widths and alert settings survive the rename. Safe to run on every load; does nothing once migrated.
export const LEGACY_PREFIX = 'claudeclaw.';
export const STORAGE_PREFIX = 'aios.';

export function migrateLegacyStorage(store: Storage | undefined = globalThis.localStorage): number {
  if (!store) return 0;
  let moved = 0;
  try {
    const old: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(LEGACY_PREFIX)) old.push(k);
    }
    for (const k of old) {
      const next = STORAGE_PREFIX + k.slice(LEGACY_PREFIX.length);
      const value = store.getItem(k);
      if (value !== null && store.getItem(next) === null) {
        store.setItem(next, value);
        moved++;
      }
      store.removeItem(k);
    }
  } catch {
    /* storage blocked (private mode): nothing to migrate */
  }
  return moved;
}

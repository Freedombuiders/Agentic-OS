// Which brain notes the bots use, and where the brain falls short (T11, graph highlight modes).
// brain_usage: one counter row per note, agent and local day. `hits` = the note was put into a run's prompt;
// `misses` = a module saw the bot lacked knowledge there (brain.reportMiss). path '' = a miss with no note at all.
// brain_misses: the questions behind the misses, so the Files screen can say what was asked.

export const CORE_MIGRATION_007 = /* sql */ `
CREATE TABLE IF NOT EXISTS brain_usage (
  folder_id TEXT NOT NULL,
  path      TEXT NOT NULL,
  agent_id  TEXT NOT NULL,
  day       TEXT NOT NULL,
  hits      INTEGER NOT NULL DEFAULT 0,
  misses    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (folder_id, path, agent_id, day)
);
CREATE INDEX IF NOT EXISTS idx_brain_usage_day ON brain_usage(day, folder_id);

CREATE TABLE IF NOT EXISTS brain_misses (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  folder_id TEXT NOT NULL,
  path      TEXT NOT NULL,
  agent_id  TEXT NOT NULL,
  question  TEXT NOT NULL,
  day       TEXT NOT NULL,
  at        TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_brain_misses_note ON brain_misses(folder_id, path, day);
CREATE INDEX IF NOT EXISTS idx_brain_misses_day ON brain_misses(day);
`;

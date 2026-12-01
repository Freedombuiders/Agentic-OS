-- Zalo (nick, hội thoại, tin) và Care (hộp thư, nháp, hàng gửi, nhật ký).
CREATE TABLE zalo_accounts (
  id            TEXT PRIMARY KEY,            -- uid Zalo của nick
  label         TEXT NOT NULL,
  phone         TEXT,
  session_enc   TEXT,                        -- v1:... mã hoá {imei, cookie, userAgent}
  send_enabled  INTEGER NOT NULL DEFAULT 0,
  locked_reason TEXT,
  warmup_enabled INTEGER NOT NULL DEFAULT 1,
  warmup_started_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE zalo_threads (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id      TEXT NOT NULL REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  peer_id         TEXT NOT NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('dm','group')),
  name            TEXT NOT NULL DEFAULT '',
  avatar          TEXT,
  phone           TEXT,
  last_message_at TEXT,
  UNIQUE (account_id, peer_id)
);

CREATE TABLE zalo_messages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id  TEXT NOT NULL,
  thread_id   INTEGER NOT NULL REFERENCES zalo_threads(id) ON DELETE CASCADE,
  ext_id      TEXT NOT NULL,
  sender      TEXT NOT NULL CHECK (sender IN ('customer','self','operator','agent')),
  kind        TEXT NOT NULL DEFAULT 'text',
  text        TEXT NOT NULL DEFAULT '',
  sent_at     TEXT NOT NULL,                 -- ISO UTC
  UNIQUE (account_id, ext_id)
);
CREATE INDEX idx_zalo_messages_thread ON zalo_messages(thread_id, sent_at);

CREATE TABLE zalo_usage (
  account_id TEXT NOT NULL,
  day        TEXT NOT NULL,                  -- YYYY-MM-DD giờ máy
  op         TEXT NOT NULL,
  count      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, day, op)
);

CREATE TABLE zalo_send_log (                 -- cho trần 20 tin / 30 giây
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL,
  at_ms      INTEGER NOT NULL
);
CREATE INDEX idx_zalo_send_log ON zalo_send_log(account_id, at_ms);

CREATE TABLE zalo_rejects (                  -- chuỗi Zalo từ chối liên tiếp theo hội thoại
  account_id  TEXT NOT NULL,
  thread_id   INTEGER NOT NULL,
  consecutive INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, thread_id)
);

CREATE TABLE zalo_optouts (
  account_id TEXT NOT NULL,
  thread_id  INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (account_id, thread_id)
);

CREATE TABLE care_conversations (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id        INTEGER NOT NULL UNIQUE REFERENCES zalo_threads(id) ON DELETE CASCADE,
  ai_mode          TEXT NOT NULL DEFAULT 'draft' CHECK (ai_mode IN ('observe','draft','auto')),
  status           TEXT NOT NULL DEFAULT 'reply' CHECK (status IN ('reply','waiting','done')),
  unread           INTEGER NOT NULL DEFAULT 0,
  needs_human      INTEGER NOT NULL DEFAULT 0,
  note             TEXT NOT NULL DEFAULT '',
  last_human_at_ms INTEGER,                  -- lần người thật trả lời gần nhất (điện thoại hoặc app)
  last_bot_run_ms  INTEGER,
  last_customer_msg_id INTEGER NOT NULL DEFAULT 0, -- tin khách mới nhất bot đã xử lý
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE care_drafts (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL REFERENCES care_conversations(id) ON DELETE CASCADE,
  text            TEXT NOT NULL,
  revision        INTEGER NOT NULL DEFAULT 1,
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','approved','discarded','superseded')),
  source          TEXT NOT NULL DEFAULT 'bot',
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_care_drafts_conv ON care_drafts(conversation_id, status);

CREATE TABLE care_outbox (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id      TEXT NOT NULL UNIQUE,
  conversation_id INTEGER NOT NULL,
  text            TEXT NOT NULL,
  actor           TEXT NOT NULL CHECK (actor IN ('manual','approved','auto')),
  state           TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sent','failed')),
  code            TEXT,
  error           TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE care_activity (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER,
  kind            TEXT NOT NULL,             -- bot-run, skip, reply-draft, handoff, no-bot, optout, ...
  reason          TEXT NOT NULL DEFAULT '',
  at              TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_care_activity ON care_activity(conversation_id, at);

-- Preserve existing overrides and account assignments, allowing draft-only mode.
ALTER TABLE care_conversations ADD COLUMN new_mode TEXT CHECK(new_mode IN ('observe','draft','suggest'));
UPDATE care_conversations SET new_mode=ai_mode_override;
ALTER TABLE care_conversations DROP COLUMN ai_mode_override;
ALTER TABLE care_conversations RENAME COLUMN new_mode TO ai_mode_override;
ALTER TABLE care_account_assignments RENAME TO old_assignments;
-- Ghép bot theo nick Zalo (chat cá nhân / chat nhóm) và ghi đè riêng theo hội thoại.
CREATE TABLE care_account_assignments (
  account_id      TEXT PRIMARY KEY REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  dm_bot_id       TEXT,                       -- NULL = bot CSKH mặc định
  dm_mode         TEXT NOT NULL DEFAULT 'draft' CHECK (dm_mode IN ('observe','draft','suggest')),
  group_bot_id    TEXT,
  group_mode      TEXT NOT NULL DEFAULT 'observe' CHECK (group_mode IN ('observe','draft','suggest')),
  group_daily_cap INTEGER NOT NULL DEFAULT 20 CHECK (group_daily_cap BETWEEN 1 AND 500)
);
INSERT INTO care_account_assignments SELECT * FROM old_assignments;
DROP TABLE old_assignments;
ALTER TABLE pancake_pages ADD COLUMN auth_mode text NOT NULL DEFAULT 'page';
ALTER TABLE pancake_pages ADD COLUMN page_name text;
ALTER TABLE pancake_pages ADD COLUMN role_in_page text;
ALTER TABLE pancake_pages ADD COLUMN meta_synced_at text;
ALTER TABLE pancake_pages ADD COLUMN meta_error text;
CREATE TABLE care_tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id text NOT NULL REFERENCES zalo_accounts (id) ON DELETE CASCADE,
    source text NOT NULL DEFAULT 'local',
    ext_id text,
    name text NOT NULL,
    color text,
    description text NOT NULL DEFAULT '',
    archived INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0,
    updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    UNIQUE (account_id, ext_id)
  );
CREATE TABLE care_thread_tags (
    thread_id INTEGER NOT NULL REFERENCES zalo_threads (id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES care_tags (id) ON DELETE CASCADE,
    tagged_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (thread_id, tag_id)
  );
CREATE INDEX care_thread_tags_tag_idx ON care_thread_tags (tag_id);
CREATE TABLE care_quick_replies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id text REFERENCES zalo_accounts (id) ON DELETE CASCADE,
    source text NOT NULL DEFAULT 'local',
    ext_id text,
    shortcut text NOT NULL DEFAULT '',
    topic text NOT NULL DEFAULT '',
    topic_color text,
    text text NOT NULL DEFAULT '',
    parts_json text NOT NULL DEFAULT '[]',
    position INTEGER NOT NULL DEFAULT 0,
    updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    UNIQUE (account_id, ext_id)
  );
CREATE TABLE pancake_threads (
    thread_id INTEGER REFERENCES zalo_threads (id) ON DELETE CASCADE,
    account_id text NOT NULL,
    conversation_id text NOT NULL,
    customer_id text,
    psid text,
    assignee_ids text NOT NULL DEFAULT '[]',
    unread_count INTEGER NOT NULL DEFAULT 0,
    seen INTEGER NOT NULL DEFAULT 1,
    last_sent_by text,
    has_phone INTEGER NOT NULL DEFAULT 0,
    post_id text,
    ad_ids text NOT NULL DEFAULT '[]',
    raw_tag_ids text NOT NULL DEFAULT '[]',
    pk_updated_at text,
    last_customer_at text,
    version INTEGER,
    synced_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (thread_id),
    UNIQUE (account_id, conversation_id)
  );
CREATE TABLE pancake_staff (
    account_id text NOT NULL REFERENCES zalo_accounts (id) ON DELETE CASCADE,
    user_id text NOT NULL,
    name text NOT NULL DEFAULT '',
    fb_id text,
    role text,
    status text,
    updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    PRIMARY KEY (account_id, user_id)
  );
CREATE TABLE care_agents (
    id text PRIMARY KEY,
    name text NOT NULL,
    webhook_url text,
    key_enc text NOT NULL,
    key_last4 text NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_called_at text,
    last_error text,
    created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
CREATE TABLE pos_shops (
    shop_id text PRIMARY KEY,
    name text NOT NULL DEFAULT '',
    auth_mode text NOT NULL DEFAULT 'user',
    key_enc text,
    key_last4 text,
    last_error text,
    checked_at text,
    created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
ALTER TABLE care_account_assignments ADD COLUMN dm_engine text NOT NULL DEFAULT 'genbot';
ALTER TABLE care_account_assignments ADD COLUMN sdk_agent_id text REFERENCES care_agents (id) ON DELETE SET NULL;
ALTER TABLE care_account_assignments ADD COLUMN escalate_bot_id text;
ALTER TABLE care_account_assignments ADD COLUMN escalate_keywords text NOT NULL DEFAULT '';
ALTER TABLE care_account_assignments ADD COLUMN pos_shop_id text REFERENCES pos_shops (shop_id) ON DELETE SET NULL;
ALTER TABLE care_conversations ADD COLUMN escalated_at text;
ALTER TABLE care_conversations ADD COLUMN escalated_reason text;
CREATE TABLE IF NOT EXISTS care_agent_profiles (
    agent_id text PRIMARY KEY REFERENCES care_agents (id) ON DELETE CASCADE,
    instructions text NOT NULL DEFAULT '',
    restricted_json text NOT NULL DEFAULT '[]',
    updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
CREATE TABLE IF NOT EXISTS care_agent_docs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id text NOT NULL REFERENCES care_agents (id) ON DELETE CASCADE,
    title text NOT NULL,
    body text NOT NULL DEFAULT '',
    position INTEGER NOT NULL DEFAULT 0,
    updated_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
CREATE INDEX IF NOT EXISTS care_agent_docs_agent ON care_agent_docs (agent_id, position);
CREATE TABLE IF NOT EXISTS care_agent_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    agent_id text NOT NULL REFERENCES care_agents (id) ON DELETE CASCADE,
    kind text NOT NULL DEFAULT 'live',
    conversation_id INTEGER,
    account_id text,
    action text NOT NULL DEFAULT '',
    outcome text NOT NULL DEFAULT '',
    model text NOT NULL DEFAULT '',
    reason text NOT NULL DEFAULT '',
    reply_text text,
    blocked_json text,
    template_json text,
    input_json text NOT NULL DEFAULT '[]',
    steps_json text NOT NULL DEFAULT '[]',
    usage_json text,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    error text,
    created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
CREATE INDEX IF NOT EXISTS care_agent_runs_agent ON care_agent_runs (agent_id, id DESC);
CREATE INDEX IF NOT EXISTS care_agent_runs_conv ON care_agent_runs (conversation_id, id DESC);
CREATE TABLE IF NOT EXISTS care_image_notes (
    message_id INTEGER PRIMARY KEY,
    text text NOT NULL DEFAULT '',
    model text NOT NULL DEFAULT '',
    error text,
    created_at text NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );

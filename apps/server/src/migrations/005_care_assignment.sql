-- Ghép bot theo nick Zalo (chat cá nhân / chat nhóm) và ghi đè riêng theo hội thoại.
CREATE TABLE care_account_assignments (
  account_id      TEXT PRIMARY KEY REFERENCES zalo_accounts(id) ON DELETE CASCADE,
  dm_bot_id       TEXT,                       -- NULL = bot CSKH mặc định
  dm_mode         TEXT NOT NULL DEFAULT 'draft' CHECK (dm_mode IN ('observe','draft')),
  group_bot_id    TEXT,
  group_mode      TEXT NOT NULL DEFAULT 'observe' CHECK (group_mode IN ('observe','draft')),
  group_daily_cap INTEGER NOT NULL DEFAULT 20 CHECK (group_daily_cap BETWEEN 1 AND 500)
);

-- Ghi đè theo hội thoại: NULL = theo thiết lập của nick. Cột ai_mode cũ giữ nguyên nhưng không còn dùng.
ALTER TABLE care_conversations ADD COLUMN bot_id TEXT;
ALTER TABLE care_conversations ADD COLUMN ai_mode_override TEXT CHECK (ai_mode_override IN ('observe','draft'));

-- Giá trị cũ trùng mặc định của loại chat (cá nhân=draft, nhóm=observe) coi là chưa đặt riêng; khác mặc định thì giữ làm ghi đè.
UPDATE care_conversations SET ai_mode_override = ai_mode
WHERE ai_mode IN ('observe','draft')
  AND ai_mode <> (SELECT CASE t.kind WHEN 'dm' THEN 'draft' ELSE 'observe' END FROM zalo_threads t WHERE t.id = care_conversations.thread_id);

-- Dấu hiệu nhóm: tin có @nhắc nick mình / trả lời đúng tin của nick mình.
ALTER TABLE zalo_messages ADD COLUMN mentions_me INTEGER NOT NULL DEFAULT 0;
ALTER TABLE zalo_messages ADD COLUMN quote_of_mine INTEGER NOT NULL DEFAULT 0;
ALTER TABLE zalo_messages ADD COLUMN sender_name TEXT NOT NULL DEFAULT '';

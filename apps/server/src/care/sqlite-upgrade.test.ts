import { expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { readdirSync, readFileSync } from 'node:fs';
import { migrate } from '../db.js';

it('nâng cấp hộp thư SQLite cũ giữ tin, chế độ riêng và phân công nick', () => {
  const db = new Database(':memory:');
  try {
    db.pragma('foreign_keys = ON');
    const dir = new URL('../migrations/', import.meta.url);
    db.exec('CREATE TABLE _migrations (name TEXT PRIMARY KEY)');
    for (const name of readdirSync(dir).filter(n => n.endsWith('.sql') && n < '047_').sort()) {
      db.exec(readFileSync(new URL(name, dir), 'utf8'));
      db.prepare('INSERT INTO _migrations VALUES (?)').run(name);
    }
    db.exec(`
      INSERT INTO zalo_accounts (id,label) VALUES ('z','Zalo');
      INSERT INTO zalo_threads (id,account_id,peer_id,kind) VALUES (5,'z','customer','dm');
      INSERT INTO zalo_messages (account_id,thread_id,ext_id,sender,text,sent_at)
        VALUES ('z',5,'m1','customer','xin chào',datetime('now'));
      INSERT INTO care_conversations (thread_id,ai_mode_override) VALUES (5,'observe');
      INSERT INTO care_account_assignments (account_id,dm_bot_id,dm_mode) VALUES ('z','b','draft');
    `);
    expect(migrate(db)).toContain('048_care_agents.sql');
    expect(migrate(db)).toEqual([]);
    expect(db.prepare(`SELECT channel,dm_bot_id,dm_mode,dm_engine,ai_mode_override,m.text
      FROM zalo_accounts a JOIN care_account_assignments b ON b.account_id=a.id
      JOIN zalo_messages m ON m.account_id=a.id JOIN care_conversations c ON c.thread_id=m.thread_id`).get())
      .toEqual({channel:'zalo',dm_bot_id:'b',dm_mode:'draft',dm_engine:'genbot',ai_mode_override:'observe',text:'xin chào'});
    db.exec("UPDATE care_conversations SET ai_mode_override='suggest'; UPDATE care_account_assignments SET dm_mode='suggest'");
    expect(db.pragma('foreign_key_check')).toEqual([]);
  } finally { db.close(); }
});

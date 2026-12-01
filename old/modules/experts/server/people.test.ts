import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addPerson, listAccounts, parseHandle, PeopleError, removePerson, setAccountStatus, updatePerson } from './people.js';
import { makeExpertsKit, type ExpertsKit } from './test-kit.js';

describe('parseHandle', () => {
  it.each([
    ['github', 'karpathy', 'karpathy'],
    ['github', '@Karpathy', 'karpathy'],
    ['github', 'https://github.com/karpathy', 'karpathy'],
    ['github', 'github.com/simonw/llm', 'simonw'],
    ['reddit', 'u/spez', 'spez'],
    ['reddit', '/u/Spez', 'spez'],
    ['reddit', 'https://www.reddit.com/user/spez/', 'spez'],
    ['reddit', 'https://old.reddit.com/u/spez', 'spez'],
    ['x', '@sama', 'sama'],
    ['x', 'https://x.com/sama', 'sama'],
    ['x', 'https://twitter.com/sama/status/1', 'sama'],
  ] as const)('%s %s → %s', (p, input, want) => {
    expect(parseHandle(p, input)).toBe(want);
  });

  it.each([
    ['github', 'https://gitlab.com/karpathy'],
    ['github', '-bad-'],
    ['reddit', 'https://www.reddit.com/r/LocalLLaMA/'],
    ['reddit', 'ab'],
    ['x', 'https://x.com/'],
    ['x', 'this_handle_is_too_long'],
    ['x', 'javascript:alert(1)'],
  ] as const)('%s %s → null', (p, input) => {
    expect(parseHandle(p, input)).toBeNull();
  });
});

describe('people', () => {
  let kit: ExpertsKit;
  beforeEach(() => { kit = makeExpertsKit(); });
  afterEach(() => kit.cleanup());

  it('adds a person with handles on several platforms', () => {
    const p = addPerson(kit.ctx, { name: 'Andrej', github: 'karpathy', x: '@karpathy', reddit: '' });
    expect(listAccounts(kit.ctx, p.id).map((a) => [a.platform, a.handle, a.status])).toEqual([
      ['github', 'karpathy', 'active'],
      ['x', 'karpathy', 'active'],
    ]);
  });

  it('refuses no name, no handle, a bad handle, a handle someone else has', () => {
    expect(() => addPerson(kit.ctx, { github: 'a' })).toThrow(PeopleError);
    expect(() => addPerson(kit.ctx, { name: 'A' })).toThrow('ít nhất một tài khoản');
    expect(() => addPerson(kit.ctx, { name: 'A', x: 'https://evil.example/x' })).toThrow('không phải');
    addPerson(kit.ctx, { name: 'A', x: 'sama' });
    expect(() => addPerson(kit.ctx, { name: 'B', x: 'https://x.com/SAMA' })).toThrow('đã có');
  });

  it('update: an emptied platform removes the account and its posts, a changed handle starts over', () => {
    const p = addPerson(kit.ctx, { name: 'A', github: 'aaa', x: 'aaa' });
    const x = listAccounts(kit.ctx, p.id).find((a) => a.platform === 'x')!;
    kit.ctx.db.prepare("INSERT INTO experts_posts (id, account_id, person_id, platform, native_id, kind, url, captured_at, first_seen) VALUES ('p1', ?, ?, 'x', '1', 'post', 'u', 0, 0)").run(x.id, p.id);
    updatePerson(kit.ctx, p.id, { name: 'A2', github: 'aaa', x: '' , reddit: 'bbb' });
    expect(listAccounts(kit.ctx, p.id).map((a) => `${a.platform}:${a.handle}`)).toEqual(['github:aaa', 'reddit:bbb']);
    expect(kit.ctx.db.prepare('SELECT COUNT(*) AS n FROM experts_posts').get()).toEqual({ n: 0 });
  });

  it('remove and account status', () => {
    const p = addPerson(kit.ctx, { name: 'A', github: 'aaa' });
    const [a] = listAccounts(kit.ctx, p.id);
    kit.ctx.db.prepare("UPDATE experts_accounts SET status = 'error', fail_days = 3, last_error = 'x' WHERE id = ?").run(a!.id);
    expect(setAccountStatus(kit.ctx, a!.id, 'active')).toMatchObject({ status: 'active', fail_days: 0, last_error: null });
    removePerson(kit.ctx, p.id);
    expect(listAccounts(kit.ctx)).toEqual([]);
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { migrateLegacyStorage } from './legacy-storage';

describe('migrateLegacyStorage', () => {
  beforeEach(() => localStorage.clear());

  it('moves claudeclaw.* keys to aios.* and keeps newer values', () => {
    localStorage.setItem('claudeclaw.care.drafts.v1', '{"a":1}');
    localStorage.setItem('claudeclaw.chatDock', '1');
    localStorage.setItem('aios.chatDock', '0');
    localStorage.setItem('other', 'x');
    expect(migrateLegacyStorage()).toBe(1);
    expect(localStorage.getItem('aios.care.drafts.v1')).toBe('{"a":1}');
    expect(localStorage.getItem('aios.chatDock')).toBe('0');
    expect(localStorage.getItem('claudeclaw.care.drafts.v1')).toBeNull();
    expect(localStorage.getItem('claudeclaw.chatDock')).toBeNull();
    expect(localStorage.getItem('other')).toBe('x');
    expect(migrateLegacyStorage()).toBe(0);
  });
});

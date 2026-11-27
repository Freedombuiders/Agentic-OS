import { describe, expect, it } from 'vitest';
import { decideStage } from './sync.js';

describe('decideStage: which side changed since the last sync', () => {
  it('equal values are in sync, whatever the base', () => {
    expect(decideStage('dat-coc', 'dat-coc', 'moi')).toEqual({ kind: 'in-sync' });
    expect(decideStage('dat-coc', 'dat-coc', undefined)).toEqual({ kind: 'in-sync' });
  });

  it('only the note changed: the app takes the note\'s value', () => {
    expect(decideStage('da-chot', 'dat-coc', 'dat-coc')).toEqual({ kind: 'import', value: 'da-chot' });
  });

  it('only the app changed: the note gets the app\'s value', () => {
    expect(decideStage('dat-coc', 'da-chot', 'dat-coc')).toEqual({ kind: 'export' });
  });

  it('both changed to different values: conflict, nobody wins silently', () => {
    expect(decideStage('mat', 'da-chot', 'dat-coc')).toEqual({ kind: 'conflict', note: 'mat' });
  });

  it('no base yet (note written before this sync existed): the app wins once', () => {
    expect(decideStage('mat', 'da-chot', undefined)).toEqual({ kind: 'export' });
    expect(decideStage('mat', 'da-chot', null)).toEqual({ kind: 'export' });
  });

  it('a missing or invalid value never reaches the app', () => {
    expect(decideStage(undefined, 'moi', 'moi')).toEqual({ kind: 'export' });
    expect(decideStage('', 'moi', 'moi')).toEqual({ kind: 'export' });
    expect(decideStage('abc', 'moi', 'moi')).toEqual({ kind: 'export', invalid: 'abc' });
    expect(decideStage(3, 'moi', 'moi')).toEqual({ kind: 'export', invalid: '3' });
    expect(decideStage(['da-chot'], 'moi', 'moi')).toEqual({ kind: 'export', invalid: '["da-chot"]' });
    expect(decideStage('Đã chốt', 'moi', 'moi')).toEqual({ kind: 'export', invalid: 'Đã chốt' });
  });
});

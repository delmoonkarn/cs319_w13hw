import { describe, expect, it } from 'vitest';
import { clampProgress, withProgress, withStatus, type LibraryEntry } from './library';

const entry = (over: Partial<LibraryEntry> = {}): LibraryEntry => ({ status: 'watching', progress: 0, addedAt: 1, ...over });

describe('collection rules', () => {
  it('clamps progress to 0..total', () => {
    expect(clampProgress(-3, 12)).toBe(0);
    expect(clampProgress(15, 12)).toBe(12);
    expect(clampProgress(500, null)).toBe(500);
  });

  it('reaching the last episode marks the show completed', () => {
    expect(withProgress(entry({ progress: 11 }), 12, 12)).toMatchObject({ status: 'completed', progress: 12 });
    expect(withProgress(entry({ progress: 11 }), 13, 12)).toMatchObject({ status: 'completed', progress: 12 });
  });

  it('watching the first episode of an interested show moves it to watching', () => {
    expect(withProgress(entry({ status: 'interested' }), 1, 12)).toMatchObject({ status: 'watching', progress: 1 });
  });

  it('keeps the status while the episode count is unknown', () => {
    expect(withProgress(entry({ progress: 1099 }), 1100, null)).toMatchObject({ status: 'watching', progress: 1100 });
  });

  it('marking completed fills progress only when the episode count is known', () => {
    expect(withStatus(entry({ progress: 3 }), 'completed', 12)).toMatchObject({ status: 'completed', progress: 12 });
    expect(withStatus(entry({ progress: 3 }), 'completed', null)).toMatchObject({ status: 'completed', progress: 3 });
  });

  it('adds a new entry at 0 episodes when a status is picked for a show not in the list', () => {
    expect(withStatus(undefined, 'interested', 12)).toMatchObject({ status: 'interested', progress: 0 });
  });
});

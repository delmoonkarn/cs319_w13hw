import { describe, expect, it } from 'vitest';
import sample from '../test/sample-anime.json';
import { isAnime, one, page, relatedAnime } from './guards';
import { ApiError } from './errors';

describe('list responses', () => {
  it('reads a real { items, total } anime list from the backend', () => {
    const result = page('anime', isAnime)(sample);
    expect(result.items).toHaveLength(sample.items.length);
    expect(result.items.length).toBeGreaterThanOrEqual(20);
    expect(result.total).toBe(sample.total);
    expect(result.items[0]?.canonicalTitle).toBe(sample.items[0]?.canonicalTitle);
  });

  it('skips malformed items but keeps the rest', () => {
    const result = page('anime', isAnime)({ items: [sample.items[0], { id: 'x', canonicalTitle: 1 }] });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBeNull();
  });

  it('throws a parse ApiError for a response of the wrong shape', () => {
    expect(() => one('anime', isAnime)({ error: 'nope' })).toThrow(ApiError);
    expect(() => page('anime', isAnime)({ items: null })).toThrow(ApiError);
  });
});

describe('relatedAnime', () => {
  const anime = sample.items[0];

  it('keeps entries with a known role and a valid show, skips the rest', () => {
    const related = relatedAnime([
      { role: 'prequel', anime },
      { role: 'made_up', anime },
      { role: 'sequel', anime: { id: 5 } },
    ]);
    expect(related).toHaveLength(1);
    expect(related[0]?.role).toBe('prequel');
    expect(related[0]?.anime.id).toBe(anime?.id);
  });

  it('throws a parse ApiError when the answer is not a list', () => {
    expect(() => relatedAnime({ items: [] })).toThrow(ApiError);
  });
});

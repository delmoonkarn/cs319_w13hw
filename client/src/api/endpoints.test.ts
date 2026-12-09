import { afterEach, describe, expect, it, vi } from 'vitest';
import sample from '../test/sample-anime.json';
import { fetchAnime, fetchSeason } from './endpoints';
import { isApiError } from './errors';

const [a, b] = sample.items;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('fetchAnime batching', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('loads shows requested together with one /anime?ids= request; a missing id is a 404', async () => {
    const fetchMock = vi.fn(async (_url: string) => json({ items: [a, b], total: 2 }));
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.allSettled([fetchAnime(Number(a?.id)), fetchAnime(Number(b?.id)), fetchAnime(99999999)]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(`/anime?ids=${a?.id},${b?.id},99999999`);
    expect(results[0]).toMatchObject({ status: 'fulfilled', value: { id: Number(a?.id) } });
    expect(results[1]).toMatchObject({ status: 'fulfilled', value: { id: Number(b?.id) } });
    const missing = results[2];
    expect(missing?.status === 'rejected' && isApiError(missing.reason) && missing.reason.isNotFound).toBe(true);
  });

  it('uses the single-show endpoint when only one show is asked for', async () => {
    const fetchMock = vi.fn(async (_url: string) => json(a));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAnime(Number(a?.id))).resolves.toMatchObject({ id: Number(a?.id) });
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(new RegExp(`/anime/${a?.id}$`));
  });
});

describe('errors from the backend', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('turns { error } answers into an ApiError with the server message and status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'Pass ?year=' }, 400)));
    await expect(fetchSeason('fall', 2026)).rejects.toMatchObject({ kind: 'http', status: 400, message: 'Pass ?year=' });
  });

  it('reports a server that is not running as a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(fetchSeason(null, 2026)).rejects.toMatchObject({ kind: 'network' });
  });
});

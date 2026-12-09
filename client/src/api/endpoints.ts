import type { Anime, Episode, Page, RelatedAnime } from '../types/anime';
import type { Season } from '../lib/season';
import { apiFetch } from './http';
import { ApiError } from './errors';
import { isAnime, isEpisode, one, page, relatedAnime } from './guards';

// Anime catalogue, read from our backend (server/src/routes/anime.ts).

const animeList = page('anime', isAnime);
const animeOne = one('anime', isAnime);

/** The backend's trending list, in order. */
export function fetchTrending(signal?: AbortSignal): Promise<Page<Anime>> {
  return apiFetch('/anime/trending', animeList, { signal });
}

// ---------- show details, batched ----------
// Pages like the Watchlist, Favorites and Edit links load many shows at once, one detail query each.
// Calls made within BATCH_WINDOW_MS are collected and loaded with one `/anime?ids=…` request
// (up to 100 per request). Each show still has its own cache entry.

const BATCH_WINDOW_MS = 10;
const BATCH_SIZE = 100;

interface Waiter {
  resolve: (anime: Anime) => void;
  reject: (error: unknown) => void;
}

let waiting = new Map<number, Waiter[]>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function settle(ids: readonly number[], batch: ReadonlyMap<number, Waiter[]>, found: ReadonlyMap<number, Anime>) {
  for (const id of ids) {
    const anime = found.get(id);
    for (const w of batch.get(id) ?? []) {
      if (anime) w.resolve(anime);
      else w.reject(new ApiError('http', `No anime with id ${id}.`, 404));
    }
  }
}

function flush() {
  flushTimer = null;
  const batch = waiting;
  waiting = new Map();
  const ids = [...batch.keys()];
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    const chunk = ids.slice(i, i + BATCH_SIZE);
    const fail = (error: unknown) => chunk.forEach((id) => batch.get(id)?.forEach((w) => w.reject(error)));
    if (chunk.length === 1) {
      // A lone show (the usual case on the Detail page) uses GET /anime/:id, with the server's own 404.
      const id = chunk[0] ?? 0;
      apiFetch(`/anime/${id}`, animeOne).then((a) => settle(chunk, batch, new Map([[id, a]])), fail);
    } else {
      apiFetch(`/anime?ids=${chunk.join(',')}`, animeList).then((p) => settle(chunk, batch, new Map(p.items.map((a) => [a.id, a]))), fail);
    }
  }
}

/** One show's details. Batched with other calls made at the same time (see above). */
export function fetchAnime(id: number, signal?: AbortSignal): Promise<Anime> {
  return new Promise<Anime>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    // A cancelled query stops waiting; the shared request still finishes for the other shows.
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    waiting.set(id, [...(waiting.get(id) ?? []), { resolve, reject }]);
    flushTimer ??= setTimeout(flush, BATCH_WINDOW_MS);
  });
}

/** The 20 highest-numbered episodes, newest first. */
export function fetchLatestEpisodes(animeId: number, signal?: AbortSignal): Promise<Page<Episode>> {
  return apiFetch(`/anime/${animeId}/episodes?limit=20`, page('episodes', isEpisode), { signal });
}

/** Prequels, sequels, side stories… of one show. */
export function fetchRelated(animeId: number, signal?: AbortSignal): Promise<RelatedAnime[]> {
  return apiFetch(`/anime/${animeId}/related`, relatedAnime, { signal });
}

/** The most popular shows airing right now; feeds the "Continuing" block on Explore. */
export function fetchAiring(signal?: AbortSignal): Promise<Page<Anime>> {
  return apiFetch('/anime/airing?limit=100', animeList, { signal });
}

/** Title search (English, romaji and Japanese titles), 20 matches, most popular first. */
export function fetchSearch(text: string, signal?: AbortSignal): Promise<Page<Anime>> {
  return apiFetch(`/anime/search?${new URLSearchParams({ q: text })}`, animeList, { signal });
}

/** The `limit` most popular shows of one season, for the Home page's "Trending this season" row. */
export function fetchSeasonTop(season: Season, year: number, limit: number, signal?: AbortSignal): Promise<Page<Anime>> {
  const qs = new URLSearchParams({ season, year: String(year), limit: String(limit) });
  return apiFetch(`/anime?${qs}`, animeList, { signal });
}

/** All anime of a season (or a whole year when `season` is null), most popular first. */
export function fetchSeason(season: Season | null, year: number, signal?: AbortSignal): Promise<Page<Anime>> {
  const qs = new URLSearchParams({ ...(season ? { season } : {}), year: String(year) });
  return apiFetch(`/anime?${qs}`, animeList, { signal });
}

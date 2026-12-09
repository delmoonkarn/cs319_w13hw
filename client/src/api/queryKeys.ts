import type { Season } from '../lib/season';

/** Shared "where to watch" links (GET /stream-links). */
export const sharedLinksKey = ['sharedLinks'] as const;

/** The team on the About page (GET /team). */
export const teamKey = ['team'] as const;

/** One user's watchlist, favorites and personal links. */
export const libraryKey = (userId: number) => ['library', userId] as const;

/** Every anime query key comes from here, so related queries share prefixes and never collide. */
export const animeKeys = {
  all: ['anime'] as const,
  trending: () => [...animeKeys.all, 'trending'] as const,
  airing: () => [...animeKeys.all, 'airing'] as const,
  /** `season: null` = the whole year. */
  season: (season: Season | null, year: number) => [...animeKeys.all, 'season', year, season ?? 'all'] as const,
  search: (text: string) => [...animeKeys.all, 'search', text] as const,
  seasonTop: (season: Season, year: number, limit: number) => [...animeKeys.all, 'seasonTop', year, season, limit] as const,
  /** Shared by the Detail, Watchlist and Favorites pages, so a show is fetched once. */
  detail: (id: number) => [...animeKeys.all, 'detail', id] as const,
  latestEpisodes: (id: number) => [...animeKeys.all, 'latestEpisodes', id] as const,
  related: (id: number) => [...animeKeys.all, 'related', id] as const,
};

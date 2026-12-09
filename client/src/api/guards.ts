import type { Anime, AnimeAttributes, AnimeStatus, Episode, EpisodeAttributes, Page, RelatedAnime, RelationRole } from '../types/anime';
import { ApiError } from './errors';

// Type guards for the backend's JSON. They check the fields the UI relies on,
// so a mismatch shows up as a clear "unexpected response" error instead of a crash deep in a component.

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isStringOrNull = (v: unknown): v is string | null => v === null || typeof v === 'string';
const isNumberOrNull = (v: unknown): v is number | null => v === null || typeof v === 'number';
const hasNumericId = (v: unknown): boolean => isRecord(v) && typeof v.id === 'number' && Number.isInteger(v.id);

const ANIME_STATUSES: ReadonlySet<string> = new Set(['current', 'finished', 'tba', 'unreleased', 'upcoming']);
const isAnimeStatus = (v: unknown): v is AnimeStatus => typeof v === 'string' && ANIME_STATUSES.has(v);

export function isAnimeAttributes(v: unknown): v is AnimeAttributes {
  return (
    isRecord(v) &&
    typeof v.canonicalTitle === 'string' &&
    isRecord(v.titles) &&
    isStringOrNull(v.synopsis) &&
    isStringOrNull(v.averageRating) &&
    isNumberOrNull(v.episodeCount) &&
    isAnimeStatus(v.status) &&
    isStringOrNull(v.startDate) &&
    isStringOrNull(v.endDate) &&
    isStringOrNull(v.ageRating) &&
    isStringOrNull(v.youtubeVideoId) &&
    (v.posterImage === null || isRecord(v.posterImage))
  );
}

export const isAnime = (v: unknown): v is Anime => isAnimeAttributes(v) && hasNumericId(v);

export function isEpisodeAttributes(v: unknown): v is EpisodeAttributes {
  return isRecord(v) && isNumberOrNull(v.number) && isStringOrNull(v.airdate);
}

export const isEpisode = (v: unknown): v is Episode => isEpisodeAttributes(v) && hasNumericId(v);

// ---------- parsers ----------

export type Parser<T> = (json: unknown) => T;

/** Parser for one object, e.g. GET /anime/:id */
export function one<T>(what: string, guard: (v: unknown) => v is T): Parser<T> {
  return (json) => {
    if (!guard(json)) throw new ApiError('parse', `Unexpected response shape for ${what}.`);
    return json;
  };
}

/** Parser for a list response `{ items, total }`. Malformed items are skipped, not fatal. */
export function page<T>(what: string, guard: (v: unknown) => v is T): Parser<Page<T>> {
  return (json) => {
    if (!isRecord(json) || !Array.isArray(json.items)) throw new ApiError('parse', `Unexpected response shape for ${what} list.`);
    return { items: json.items.filter(guard), total: typeof json.total === 'number' ? json.total : null };
  };
}

/** Parser for a plain JSON array; items that don't pass `guard` are skipped. */
export function list<T>(what: string, guard: (v: unknown) => v is T): Parser<T[]> {
  return (json) => {
    if (!Array.isArray(json)) throw new ApiError('parse', `Unexpected response shape for ${what}.`);
    return json.filter(guard);
  };
}

// ---------- relations ----------

const RELATION_ROLES: ReadonlySet<string> = new Set([
  'prequel', 'sequel', 'parent_story', 'side_story', 'full_story', 'summary',
  'alternative_setting', 'alternative_version', 'spinoff', 'adaptation', 'character', 'other',
]);
const isRelationRole = (v: unknown): v is RelationRole => typeof v === 'string' && RELATION_ROLES.has(v);

const isRelated = (v: unknown): v is RelatedAnime => isRecord(v) && isRelationRole(v.role) && isAnime(v.anime);

/** Parser for GET /anime/:id/related: `[{ role, anime }]`. Unknown roles and malformed entries are skipped. */
export const relatedAnime: Parser<RelatedAnime[]> = list('related anime', isRelated);

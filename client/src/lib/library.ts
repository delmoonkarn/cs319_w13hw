// The user's collection: types and the pure rules for progress and status.
// The data itself lives in the database; src/api/library.ts loads and saves it.

export type WatchStatus = 'watching' | 'interested' | 'completed';

export interface LibraryEntry {
  status: WatchStatus;
  /** Episodes watched. */
  progress: number;
  addedAt: number;
}

/** A user's own "where to watch" link. `url` is always an http(s) URL (see normalizeStreamUrl). */
export interface StreamLink {
  /** The database id as a string; "new-…" until the server has saved it. */
  id: string;
  label: string;
  url: string;
}

export interface LibraryData {
  /** Keyed by anime id. */
  entries: Record<number, LibraryEntry>;
  favoriteIds: number[];
  /** Keyed by anime id, independent of `entries` so links survive removing a show. */
  streamLinks: Record<number, StreamLink[]>;
}

export const EMPTY_LIBRARY: LibraryData = { entries: {}, favoriteIds: [], streamLinks: {} };

export const WATCH_STATUSES: readonly WatchStatus[] = ['watching', 'interested', 'completed'];

export const isWatchStatus = (v: unknown): v is WatchStatus => WATCH_STATUSES.some((s) => s === v);

export function clampProgress(progress: number, total: number | null): number {
  const max = total ?? Number.POSITIVE_INFINITY;
  return Math.min(Math.max(0, Math.floor(progress)), max);
}

/**
 * The entry with new progress. Watching the last episode (when the count is known) marks it completed;
 * watching the first episode of an "interested" show moves it to watching.
 */
export function withProgress(entry: LibraryEntry, progress: number, total: number | null): LibraryEntry {
  const clamped = clampProgress(progress, total);
  const finished = total !== null && total > 0 && clamped >= total;
  const started = entry.progress === 0 && clamped > 0 && entry.status === 'interested';
  const status: WatchStatus = finished ? 'completed' : started ? 'watching' : entry.status;
  return { ...entry, progress: clamped, status };
}

/** The entry after picking a status. "completed" fills progress to `total` when it is known. */
export function withStatus(entry: LibraryEntry | undefined, status: WatchStatus, total: number | null): LibraryEntry {
  const base = entry ?? { status, progress: 0, addedAt: Date.now() };
  const progress = status === 'completed' && total !== null ? total : base.progress;
  return { ...base, status, progress };
}

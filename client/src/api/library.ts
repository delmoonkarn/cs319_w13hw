import { useCallback, useMemo } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import {
  EMPTY_LIBRARY,
  isWatchStatus,
  withProgress,
  withStatus,
  type LibraryData,
  type LibraryEntry,
  type StreamLink,
  type WatchStatus,
} from '../lib/library';
import { serviceOf } from '../lib/streamLinks';
import { useSessionStore, useUserId } from '../store/useSessionStore';
import { errorMessage } from './errors';
import { isRecord, list } from './guards';
import { apiFetch, ignore } from './http';
import { usePublishedLinks } from './publishedLinks';
import { libraryKey } from './queryKeys';

// The logged-in user's collection (Personal Collection System), stored in the database:
//   GET/POST/PUT/DELETE /users/:userId/watchlist, /favorites, /stream-links  (server/src/routes/users.ts)
// Reads go through one TanStack Query entry per user; changes are TanStack mutations that update
// the screen first (optimistic) and refetch from the server if saving fails.

// ---------- loading ----------

interface ApiEntry {
  animeId: number;
  status: WatchStatus;
  progress: number;
  addedAt: number;
}
interface ApiFavorite {
  animeId: number;
}
interface ApiLink {
  id: number;
  animeId: number;
  label: string;
  url: string;
}

const isApiEntry = (v: unknown): v is ApiEntry =>
  isRecord(v) && typeof v.animeId === 'number' && isWatchStatus(v.status) && typeof v.progress === 'number' && typeof v.addedAt === 'number';
const isApiFavorite = (v: unknown): v is ApiFavorite => isRecord(v) && typeof v.animeId === 'number';
export const isApiLink = (v: unknown): v is ApiLink =>
  isRecord(v) && typeof v.id === 'number' && typeof v.animeId === 'number' && typeof v.label === 'string' && typeof v.url === 'string';

async function fetchLibrary(userId: number, signal?: AbortSignal): Promise<LibraryData> {
  const [entries, favorites, links] = await Promise.all([
    apiFetch(`/users/${userId}/watchlist`, list('watchlist', isApiEntry), { signal }),
    apiFetch(`/users/${userId}/favorites`, list('favorites', isApiFavorite), { signal }),
    apiFetch(`/users/${userId}/stream-links`, list('stream links', isApiLink), { signal }),
  ]);
  const streamLinks: Record<number, StreamLink[]> = {};
  for (const l of links) (streamLinks[l.animeId] ??= []).push({ id: String(l.id), label: l.label, url: l.url });
  return {
    entries: Object.fromEntries(entries.map((e) => [e.animeId, { status: e.status, progress: e.progress, addedAt: e.addedAt }])),
    favoriteIds: favorites.map((f) => f.animeId),
    streamLinks,
  };
}

export const libraryQuery = (userId: number) =>
  queryOptions({
    queryKey: libraryKey(userId),
    queryFn: ({ signal }) => fetchLibrary(userId, signal),
    staleTime: 5 * 60_000,
  });

/** Picks something out of the logged-in user's collection; logged out = an empty collection. */
function useLibrarySelect<T>(select: (data: LibraryData) => T): T {
  const userId = useUserId();
  const query = useQuery({ ...libraryQuery(userId ?? 0), enabled: userId !== null, select });
  return query.data ?? select(EMPTY_LIBRARY);
}

/** Loading state of the collection, for pages that show it (Watchlist, Favorites). */
export function useLibraryStatus() {
  const userId = useUserId();
  const query = useQuery({ ...libraryQuery(userId ?? 0), enabled: userId !== null, select: () => true });
  return {
    loggedIn: userId !== null,
    isPending: userId !== null && query.isPending,
    error: query.isError ? query.error : null,
    refetch: () => void query.refetch(),
  };
}

// ---------- reading (same names the components used with the old local store) ----------

export const useLibraryEntry = (id: number): LibraryEntry | undefined =>
  useLibrarySelect(useCallback((d: LibraryData) => d.entries[id], [id]));

export const useIsFavorite = (id: number): boolean => useLibrarySelect(useCallback((d: LibraryData) => d.favoriteIds.includes(id), [id]));

const selectFavoriteCount = (d: LibraryData) => d.favoriteIds.length;
export const useFavoriteCount = (): number => useLibrarySelect(selectFavoriteCount);

/** Ids with the given status (newest first), or the favorites. */
export function useCollectionIds(kind: WatchStatus | 'favorites'): number[] {
  return useLibrarySelect(
    useCallback(
      (d: LibraryData) =>
        kind === 'favorites'
          ? d.favoriteIds
          : Object.entries(d.entries)
              .filter(([, e]) => e.status === kind)
              .sort(([, a], [, b]) => b.addedAt - a.addedAt)
              .map(([id]) => Number(id)),
      [kind],
    ),
  );
}

const selectCounts = (d: LibraryData): Record<WatchStatus, number> => {
  const counts = { watching: 0, interested: 0, completed: 0 };
  for (const e of Object.values(d.entries)) counts[e.status]++;
  return counts;
};
export const useStatusCounts = (): Record<WatchStatus, number> => useLibrarySelect(selectCounts);

const NO_LINKS: StreamLink[] = [];
const selectAllLinks = (d: LibraryData) => d.streamLinks;

/** The user's own links for one show. */
export const useStreamLinks = (animeId: number): StreamLink[] =>
  useLibrarySelect(useCallback((d: LibraryData) => d.streamLinks[animeId] ?? NO_LINKS, [animeId]));

export interface WatchLink {
  label: string;
  url: string;
  /** true = shared link everyone sees, false = the user's own link. */
  shared: boolean;
}

/** Every link for a show: the shared ones first, then the user's own (a copy of a shared URL is left out). */
export function useWatchLinks(animeId: number): WatchLink[] {
  const personal = useStreamLinks(animeId);
  const published = usePublishedLinks();
  return useMemo(() => {
    const shared = published[animeId] ?? [];
    const sharedUrls = new Set(shared.map((l) => l.url));
    return [
      ...shared.map((l) => ({ label: l.label, url: l.url, shared: true })),
      ...personal.filter((l) => !sharedUrls.has(l.url)).map((l) => ({ label: l.label, url: l.url, shared: false })),
    ];
  }, [animeId, personal, published]);
}

export interface ServiceIndex {
  /** Streaming services a show has a link for (shared or personal), e.g. ["Netflix", "iQIYI"]. */
  servicesOf: (animeId: number) => readonly string[];
  /** One link per service, used to draw that service's logo. */
  logoLink: ReadonlyMap<string, { url: string; label: string }>;
}

const NO_SERVICES: readonly string[] = [];

/** Which shows are on which streaming service, from every shared and personal link. */
export function useServiceIndex(): ServiceIndex {
  const personal = useLibrarySelect(selectAllLinks);
  const published = usePublishedLinks();
  return useMemo(() => {
    const byAnime = new Map<number, string[]>();
    const logoLink = new Map<string, { url: string; label: string }>();
    const add = (id: number, links: readonly { url: string; label: string }[]) => {
      for (const l of links) {
        const name = serviceOf(l.url, l.label);
        const names = byAnime.get(id) ?? [];
        if (!names.includes(name)) names.push(name);
        byAnime.set(id, names);
        if (!logoLink.has(name)) logoLink.set(name, { url: l.url, label: l.label });
      }
    };
    for (const [id, links] of Object.entries(published)) add(Number(id), links);
    for (const [id, links] of Object.entries(personal)) add(Number(id), links);
    return { servicesOf: (id) => byAnime.get(id) ?? NO_SERVICES, logoLink };
  }, [personal, published]);
}

// ---------- saving ----------

type LibraryOp =
  | { kind: 'saveEntry'; userId: number; animeId: number; entry: LibraryEntry; isNew: boolean }
  | { kind: 'removeEntry'; userId: number; animeId: number }
  | { kind: 'favorite'; userId: number; animeId: number; on: boolean }
  | { kind: 'addLink'; userId: number; animeId: number; tempId: string; label: string; url: string }
  | { kind: 'updateLink'; userId: number; linkId: string; label: string; url: string }
  | { kind: 'removeLink'; userId: number; linkId: string };

/** "new-…" ids of links added on this page -> their database id, once the server has answered. */
const savedLinkIds = new Map<string, string>();

function databaseLinkId(id: string): string {
  const real = id.startsWith('new-') ? savedLinkIds.get(id) : id;
  if (!real) throw new Error('that link was never saved.');
  return real;
}

/** One change -> one REST call. Returns the new link's id for addLink. */
async function send(op: LibraryOp): Promise<string | void> {
  const base = `/users/${op.userId}`;
  switch (op.kind) {
    case 'saveEntry': {
      const { status, progress } = op.entry;
      return op.isNew
        ? apiFetch(`${base}/watchlist`, ignore, { method: 'POST', body: { animeId: op.animeId, status, progress } })
        : apiFetch(`${base}/watchlist/${op.animeId}`, ignore, { method: 'PUT', body: { status, progress } });
    }
    case 'removeEntry':
      return apiFetch(`${base}/watchlist/${op.animeId}`, ignore, { method: 'DELETE' });
    case 'favorite':
      return op.on
        ? apiFetch(`${base}/favorites`, ignore, { method: 'POST', body: { animeId: op.animeId } })
        : apiFetch(`${base}/favorites/${op.animeId}`, ignore, { method: 'DELETE' });
    case 'addLink': {
      const link = await apiFetch(`${base}/stream-links`, (json) => (isApiLink(json) ? json : null), {
        method: 'POST',
        body: { animeId: op.animeId, label: op.label, url: op.url },
      });
      return link ? String(link.id) : undefined;
    }
    case 'updateLink':
      return apiFetch(`${base}/stream-links/${databaseLinkId(op.linkId)}`, ignore, {
        method: 'PUT',
        body: { label: op.label, url: op.url },
      });
    case 'removeLink':
      return apiFetch(`${base}/stream-links/${databaseLinkId(op.linkId)}`, ignore, { method: 'DELETE' });
  }
}

const tempLinkId = () => `new-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export interface LibraryActions {
  add: (id: number, status?: WatchStatus) => void;
  /** Adds the show if it isn't in the collection yet. "completed" fills progress to `total` when it is known. */
  setStatus: (id: number, status: WatchStatus, total?: number | null) => void;
  /** Progress is clamped to 0..total. Reaching the last episode marks the show completed. */
  setProgress: (id: number, progress: number, total: number | null) => void;
  increment: (id: number, total: number | null) => void;
  toggleFavorite: (id: number) => void;
  /** Removes the watchlist entry. Favorites are independent and stay. */
  remove: (id: number) => void;
  /** `url` must already be normalized. */
  addStreamLink: (animeId: number, label: string, url: string) => void;
  updateStreamLink: (animeId: number, linkId: string, label: string, url: string) => void;
  removeStreamLink: (animeId: number, linkId: string) => void;
}

/**
 * Changes to the collection. Each one updates the screen straight away, then is saved with a
 * TanStack mutation. All saves share one mutation scope, so they reach the server one at a time,
 * in the order they were made. Logged out, every action goes to the login page instead.
 */
export function useLibraryActions(): LibraryActions {
  const client = useQueryClient();
  const userId = useUserId();
  const notify = useSessionStore((s) => s.notify);
  const navigate = useNavigate();
  const location = useLocation();

  const mutation = useMutation({
    scope: { id: 'library' },
    mutationFn: send,
    onSuccess: (newId, op) => {
      if (op.kind !== 'addLink' || !newId) return;
      savedLinkIds.set(op.tempId, newId);
      client.setQueryData(libraryKey(op.userId), (d: LibraryData | undefined) =>
        d && {
          ...d,
          streamLinks: {
            ...d.streamLinks,
            [op.animeId]: (d.streamLinks[op.animeId] ?? []).map((l) => (l.id === op.tempId ? { ...l, id: newId } : l)),
          },
        },
      );
    },
    onError: (error, op) => {
      notify({ kind: 'error', message: `Not saved: ${errorMessage(error)}` });
      // Show what the database really has.
      void client.invalidateQueries({ queryKey: libraryKey(op.userId) });
    },
  });
  const { mutate } = mutation;

  return useMemo<LibraryActions>(() => {
    const goLogin = () => {
      notify({ kind: 'info', message: 'Log in to save shows to your watchlist and favorites.' });
      void navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    };

    /** Applies `change` to the cached collection now, then saves the op it returns (if any). */
    const apply = (change: (d: LibraryData, userId: number) => { next: LibraryData; op: LibraryOp } | null) => {
      if (userId === null) return goLogin();
      const key = libraryKey(userId);
      void client.cancelQueries({ queryKey: key });
      const current = client.getQueryData<LibraryData>(key) ?? EMPTY_LIBRARY;
      const result = change(current, userId);
      if (!result) return;
      client.setQueryData(key, result.next);
      mutate(result.op);
    };

    const saveEntry = (id: number, makeEntry: (entry: LibraryEntry | undefined) => LibraryEntry | null) =>
      apply((d, uid) => {
        const before = d.entries[id];
        const entry = makeEntry(before);
        if (!entry) return null;
        return {
          next: { ...d, entries: { ...d.entries, [id]: entry } },
          op: { kind: 'saveEntry', userId: uid, animeId: id, entry, isNew: before === undefined },
        };
      });

    return {
      add: (id, status = 'interested') =>
        saveEntry(id, (e) => (e ? null : { status, progress: 0, addedAt: Date.now() })),
      setStatus: (id, status, total = null) => saveEntry(id, (e) => withStatus(e, status, total)),
      setProgress: (id, progress, total) => saveEntry(id, (e) => (e ? withProgress(e, progress, total) : null)),
      increment: (id, total) => saveEntry(id, (e) => (e ? withProgress(e, e.progress + 1, total) : null)),

      remove: (id) =>
        apply((d, uid) => {
          if (!d.entries[id]) return null;
          const { [id]: _removed, ...entries } = d.entries;
          return { next: { ...d, entries }, op: { kind: 'removeEntry', userId: uid, animeId: id } };
        }),

      toggleFavorite: (id) =>
        apply((d, uid) => {
          const on = !d.favoriteIds.includes(id);
          const favoriteIds = on ? [...d.favoriteIds, id] : d.favoriteIds.filter((f) => f !== id);
          return { next: { ...d, favoriteIds }, op: { kind: 'favorite', userId: uid, animeId: id, on } };
        }),

      addStreamLink: (animeId, label, url) =>
        apply((d, uid) => {
          const tempId = tempLinkId();
          const links = [...(d.streamLinks[animeId] ?? []), { id: tempId, label, url }];
          return {
            next: { ...d, streamLinks: { ...d.streamLinks, [animeId]: links } },
            op: { kind: 'addLink', userId: uid, animeId, tempId, label, url },
          };
        }),

      updateStreamLink: (animeId, linkId, label, url) =>
        apply((d, uid) => {
          const links = (d.streamLinks[animeId] ?? []).map((l) => (l.id === linkId ? { ...l, label, url } : l));
          return {
            next: { ...d, streamLinks: { ...d.streamLinks, [animeId]: links } },
            op: { kind: 'updateLink', userId: uid, linkId, label, url },
          };
        }),

      removeStreamLink: (animeId, linkId) =>
        apply((d, uid) => {
          const { [animeId]: current = [], ...rest } = d.streamLinks;
          const kept = current.filter((l) => l.id !== linkId);
          return {
            next: { ...d, streamLinks: kept.length > 0 ? { ...rest, [animeId]: kept } : rest },
            op: { kind: 'removeLink', userId: uid, linkId },
          };
        }),
    };
  }, [client, userId, mutate, notify, navigate, location.pathname, location.search]);
}

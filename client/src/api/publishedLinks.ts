import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isRecord, list } from './guards';
import { apiFetch, ignore } from './http';
import { sharedLinksKey } from './queryKeys';

// Shared "where to watch" links that everyone sees, stored in the database
// (StreamLink rows with no user). Edited on the Edit links page (/admin).
//   GET /stream-links, POST /stream-links, PUT /stream-links/:id, DELETE /stream-links/:id

export interface SharedStreamLink {
  id: number;
  animeId: number;
  label: string;
  url: string;
}

/** Keyed by anime id. */
export type SharedLinkMap = Record<number, SharedStreamLink[]>;

const isSharedLink = (v: unknown): v is SharedStreamLink =>
  isRecord(v) && typeof v.id === 'number' && typeof v.animeId === 'number' && typeof v.label === 'string' && typeof v.url === 'string';

function group(links: readonly SharedStreamLink[]): SharedLinkMap {
  const map: SharedLinkMap = {};
  for (const l of links) (map[l.animeId] ??= []).push(l);
  return map;
}

const sharedLinksQuery = () =>
  queryOptions({
    queryKey: sharedLinksKey,
    queryFn: async ({ signal }) => group(await apiFetch('/stream-links', list('stream links', isSharedLink), { signal })),
    staleTime: 5 * 60_000,
  });

const EMPTY: SharedLinkMap = {};

/** Every shared link, by anime id. Empty while loading (cards simply show no logos yet). */
export function usePublishedLinks(): SharedLinkMap {
  return useQuery(sharedLinksQuery()).data ?? EMPTY;
}

/** Loading state, for the Edit links page. */
export function usePublishedLinksStatus() {
  const query = useQuery(sharedLinksQuery());
  return { isPending: query.isPending, error: query.isError ? query.error : null, refetch: () => void query.refetch() };
}

type SharedLinkOp =
  | { kind: 'add'; animeId: number; label: string; url: string }
  | { kind: 'update'; link: SharedStreamLink; label: string; url: string }
  | { kind: 'remove'; link: SharedStreamLink };

const oneLink = (json: unknown): SharedStreamLink => {
  if (!isSharedLink(json)) throw new Error('Unexpected response from the server.');
  return json;
};

async function send(op: SharedLinkOp): Promise<SharedStreamLink | null> {
  switch (op.kind) {
    case 'add':
      return apiFetch('/stream-links', oneLink, { method: 'POST', body: { animeId: op.animeId, label: op.label, url: op.url } });
    case 'update':
      return apiFetch(`/stream-links/${op.link.id}`, oneLink, { method: 'PUT', body: { label: op.label, url: op.url } });
    case 'remove':
      await apiFetch(`/stream-links/${op.link.id}`, ignore, { method: 'DELETE' });
      return null;
  }
}

/**
 * Create, update and delete shared links. Each save waits for the server, then puts the saved
 * row into the cache, so every page shows it straight away. `status` drives "Saving… / Saved".
 */
export function useSharedLinkActions() {
  const client = useQueryClient();
  const mutation = useMutation({
    scope: { id: 'sharedLinks' },
    mutationFn: send,
    onSuccess: (saved, op) => {
      client.setQueryData(sharedLinksKey, (map: SharedLinkMap | undefined) => {
        const all = Object.values(map ?? {}).flat();
        const next =
          op.kind === 'add' && saved
            ? [...all, saved]
            : op.kind === 'update' && saved
              ? all.map((l) => (l.id === saved.id ? saved : l))
              : all.filter((l) => op.kind !== 'remove' || l.id !== op.link.id);
        return group(next);
      });
    },
  });
  const { mutate } = mutation;
  return {
    add: (animeId: number, label: string, url: string) => mutate({ kind: 'add', animeId, label, url }),
    update: (link: SharedStreamLink, label: string, url: string) => mutate({ kind: 'update', link, label, url }),
    remove: (link: SharedStreamLink) => mutate({ kind: 'remove', link }),
    status: mutation,
  };
}

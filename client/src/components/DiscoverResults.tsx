import { Fragment, useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Anime, AnimeSubtype, Page } from '../types/anime';
import { FORMAT_LABEL, countFormats, groupIntoSections, matchesTitle, sliceSections } from '../lib/discover';
import { useGridColumns } from '../hooks/useGridColumns';
import { Pagination } from './Pagination';
import { AnimeCard } from './AnimeCard';
import { Icon } from './Icon';
import { CardGridSkeleton, EmptyState, ErrorState, GRID_CLASSES } from './States';
import { pillClass as pill } from './pill';
import { ServiceLogo } from './ServiceLogo';
import { useServiceIndex } from '../api/library';

// ---------- filter state ----------

export interface DiscoverFilters {
  search: string;
  formats: AnimeSubtype[];
  continuingOnly: boolean;
  /** Streaming service names; a show passes if it is on any of them. */
  services: string[];
  /** 1-based page of the grid; every filter change goes back to page 1. */
  page: number;
  setPage: (page: number) => void;
  setSearch: (search: string) => void;
  toggleFormat: (format: AnimeSubtype) => void;
  toggleContinuing: () => void;
  toggleService: (service: string) => void;
  clearServices: () => void;
  clear: () => void;
}

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

/** Search, format and streaming-service state, owned by the page so the controls and the grid can sit in different places. */
export function useDiscoverFilters(): DiscoverFilters {
  const [search, setSearch] = useState('');
  const [formats, setFormats] = useState<AnimeSubtype[]>([]);
  const [continuingOnly, setContinuingOnly] = useState(false);
  const [services, setServices] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  // Wraps a filter change so it also goes back to the first page.
  const andFirstPage =
    <A extends unknown[]>(fn: (...args: A) => void) =>
    (...args: A) => {
      fn(...args);
      setPage(1);
    };
  return {
    search,
    formats,
    continuingOnly,
    services,
    page,
    setPage,
    setSearch: andFirstPage(setSearch),
    toggleFormat: andFirstPage((f: AnimeSubtype) => setFormats((cur) => toggle(cur, f))),
    toggleContinuing: andFirstPage(() => setContinuingOnly((v) => !v)),
    toggleService: andFirstPage((s: string) => setServices((cur) => toggle(cur, s))),
    clearServices: andFirstPage(() => setServices([])),
    clear: andFirstPage(() => {
      setFormats([]);
      setContinuingOnly(false);
      setServices([]);
    }),
  };
}

/** The season's own shows plus the continuing ones that aren't already in it. */
function splitItems(query: UseQueryResult<Page<Anime>>, continuing: readonly Anime[]) {
  const items = query.data?.items ?? [];
  const mainIds = new Set(items.map((a) => a.id));
  return { items, extra: continuing.filter((a) => !mainIds.has(a.id)) };
}

interface Props {
  query: UseQueryResult<Page<Anime>>;
  /** Long-runners from earlier seasons, shown as a "Continuing" block at the end. */
  continuing?: readonly Anime[];
  filters: DiscoverFilters;
}

// ---------- controls ----------

/** Title search and format pills. The pills appear once the list has loaded. */
export function DiscoverFilterBar({ query, continuing = [], filters }: Props) {
  const { items, extra } = splitItems(query, continuing);
  const all = [...items, ...extra];
  const { search, formats, continuingOnly, services } = filters;

  // Counts follow the search but not the other filters, so each pill says what it would show.
  const searched = all.filter((a) => matchesTitle(a, search));
  const counts = countFormats(searched);
  const continuingCount = extra.filter((a) => matchesTitle(a, search)).length;
  const anyFilter = formats.length > 0 || continuingOnly || services.length > 0;

  return (
    <>
      <label className="input input-sm w-full sm:w-60">
        <Icon name="search" className="size-4 opacity-50" />
        <input
          type="search"
          value={search}
          onChange={(e) => filters.setSearch(e.target.value)}
          aria-label="Filter these results by title"
        />
      </label>
      {counts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Format">
          {counts.map(([f, n]) => (
            <button key={f} type="button" className={pill(formats.includes(f))} aria-pressed={formats.includes(f)} onClick={() => filters.toggleFormat(f)}>
              {FORMAT_LABEL[f] ?? f} <span className="tabular-nums opacity-60">{n}</span>
            </button>
          ))}
          {continuingCount > 0 && (
            <button
              type="button"
              className={pill(continuingOnly, 'info')}
              aria-pressed={continuingOnly}
              onClick={filters.toggleContinuing}
              title="Show only shows from earlier seasons that are still airing"
            >
              Continuing <span className="tabular-nums opacity-60">{continuingCount}</span>
            </button>
          )}
          {anyFilter && (
            <button type="button" className="btn btn-link btn-xs text-base-content/60 no-underline" onClick={filters.clear}>
              Clear
            </button>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Multi-select dropdown of the streaming services the listed shows have links for (published or
 * personal), with a logo and a count each. A show passes if it is on any selected service.
 */
export function ServiceFilter({ query, continuing = [], filters }: Props) {
  const index = useServiceIndex();
  const { items, extra } = splitItems(query, continuing);
  const { search, services } = filters;

  // Counts follow the title search, like the format pills.
  const counts = new Map<string, number>();
  for (const a of [...items, ...extra]) {
    if (!matchesTitle(a, search)) continue;
    for (const s of index.servicesOf(a.id)) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  // A selected service stays listed even when the search hides all its shows, so it can be unticked.
  for (const s of services) if (!counts.has(s)) counts.set(s, 0);
  const list = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));

  const label = services.length === 0 ? 'All services' : services.length === 1 ? services[0] : `${services[0]} +${services.length - 1}`;
  const firstLogo = services[0] !== undefined ? index.logoLink.get(services[0]) : undefined;

  return (
    <div className="dropdown">
      <button
        type="button"
        tabIndex={0}
        disabled={list.length === 0}
        className={`btn btn-sm min-w-36 justify-between font-normal ${services.length > 0 ? 'border-primary/50 bg-primary/10 text-primary' : ''}`}
        aria-label={`Streaming service filter: ${label}`}
        title={list.length === 0 ? 'No show in this list has streaming links yet' : undefined}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {firstLogo ? <ServiceLogo url={firstLogo.url} label={firstLogo.label} className="size-4" /> : <Icon name="play" className="size-3.5 opacity-60" />}
          <span className="truncate">{label}</span>
        </span>
        <Icon name="chevronDown" className="size-3.5 opacity-60" />
      </button>
      <div tabIndex={0} className="dropdown-content surface z-30 mt-1 w-64 p-1.5 hard-shadow">
        <ul className="flex max-h-72 flex-col gap-0.5 overflow-y-auto" aria-label="Streaming services">
          {list.map(([s, n]) => {
            const logo = index.logoLink.get(s);
            return (
              <li key={s}>
                <label className="flex cursor-pointer items-center gap-2.5 px-2 py-1.5 text-sm hover:bg-base-200">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-xs checkbox-primary"
                    checked={services.includes(s)}
                    onChange={() => filters.toggleService(s)}
                    aria-label={`${s}, ${n} show${n === 1 ? '' : 's'}`}
                  />
                  {logo && <ServiceLogo url={logo.url} label={logo.label} className="size-5" />}
                  <span className="min-w-0 flex-1 truncate">{s}</span>
                  <span className="text-xs text-base-content/50 tabular-nums">{n}</span>
                </label>
              </li>
            );
          })}
        </ul>
        {services.length > 0 && (
          <button type="button" className="btn btn-ghost btn-xs mt-1 w-full" onClick={filters.clearServices}>
            Clear selection
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- results ----------

/** The grid grouped into format blocks, filtered client-side by `filters`. */
/** Rows of cards per page. */
const ROWS_PER_PAGE = 10;

export function DiscoverResults({ query, continuing = [], filters, emptyText }: Props & { emptyText: string }) {
  const index = useServiceIndex();
  const columns = useGridColumns();
  if (query.isPending) return <CardGridSkeleton />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  const { items, extra } = splitItems(query, continuing);
  if (items.length === 0 && extra.length === 0) return <EmptyState title="No results">{emptyText}</EmptyState>;

  const { search, formats, continuingOnly, services } = filters;
  const keep = (a: Anime) =>
    matchesTitle(a, search) &&
    (formats.length === 0 || formats.includes(a.subtype)) &&
    (services.length === 0 || index.servicesOf(a.id).some((s) => services.includes(s)));
  const visibleMain = continuingOnly ? [] : items.filter(keep);
  const sections = groupIntoSections(visibleMain, extra.filter(keep));
  const shown = sections.reduce((n, s) => n + s.items.length, 0);
  const perPage = ROWS_PER_PAGE * columns;
  const pageCount = Math.max(1, Math.ceil(shown / perPage));
  // The column count can change with the window size, so the page is clamped instead of trusted.
  const page = Math.min(filters.page, pageCount);
  const pageSections = sliceSections(sections, (page - 1) * perPage, page * perPage);
  const goTo = (p: number) => {
    filters.setPage(p);
    document.getElementById('explore-results')?.scrollIntoView({ block: 'start' });
  };

  if (sections.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-base-content/60">
        {search.trim() ? `No titles match “${search.trim()}”.` : 'No titles match these filters.'}
      </p>
    );
  }

  return (
    <>
      <div id="explore-results" className={`${GRID_CLASSES} scroll-mt-20 ${query.isFetching ? 'opacity-60 transition-opacity' : ''}`}>
        {pageSections.map((s) => (
          <Fragment key={s.key}>
            {s.heading && (
              <div className="col-span-full mt-4 mb-1 flex items-center gap-3 first:mt-0">
                <h2 className="shrink-0 text-sm font-semibold">{s.heading}</h2>
                <div className="flex-1 border-t border-base-300" aria-hidden />
              </div>
            )}
            {s.items.map((a) => (
              <AnimeCard key={a.id} anime={a} highlight />
            ))}
          </Fragment>
        ))}
      </div>
      <Pagination page={page} pageCount={pageCount} onChange={goTo} />
    </>
  );
}

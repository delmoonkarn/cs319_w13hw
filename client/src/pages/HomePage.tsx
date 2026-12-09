import type { ReactNode } from 'react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { seasonTopQuery, trendingQuery } from '../api/queries';
import { AnimeCard } from '../components/AnimeCard';
import { Icon } from '../components/Icon';
import { CARD_ROW_CLASSES as ROW_CLASSES, CARD_ROW_ITEM as ROW_ITEM, CardGridSkeleton, CardSkeleton, EmptyState, ErrorState, GRID_CLASSES } from '../components/States';
import { SEASON_LABEL, currentSeason } from '../lib/season';
import { useGridColumns } from '../hooks/useGridColumns';

function SectionHeading({ title, description, action }: { title: ReactNode; description: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
        <p className="text-sm text-base-content/60">{description}</p>
      </div>
      {action}
    </div>
  );
}

/** Cards in the "Trending this season" row; See more continues on Explore. */
const SEASON_ROW_SIZE = 10;
/** Rows of the trending grid shown at first, and added by each "Show more". */
const ROWS_PER_STEP = 6;

/** Home: the current season's most popular shows in one row, then the overall trending list. */
export function HomePage() {
  const now = currentSeason();
  const season = useQuery(seasonTopQuery(now.season, now.year, SEASON_ROW_SIZE));
  const trending = useQuery(trendingQuery());
  // Trending arrives in one request; only the first rows are rendered.
  const columns = useGridColumns();
  const [rows, setRows] = useState(ROWS_PER_STEP);
  const trendingItems = trending.data?.items ?? [];
  const visibleTrending = trendingItems.slice(0, rows * columns);

  return (
    <div className="flex flex-col gap-10">
      <h1 className="sr-only">Home</h1>

      <section aria-labelledby="season-heading">
        <SectionHeading
          title={
            <span id="season-heading" className="flex items-center gap-2">
              Trending this season
              <span className="inline-flex items-center gap-1 bg-warning/20 px-2 py-0.5 text-xs font-semibold">
                <Icon name="sparkle" filled className="size-3" />
                {SEASON_LABEL[now.season]} {now.year}
              </span>
            </span>
          }
          description="The most popular shows that started this season."
          action={
            <Link to="/explore" className="btn btn-ghost btn-sm">
              See more
              <Icon name="chevronLeft" className="size-3.5 rotate-180" />
            </Link>
          }
        />
        {season.isPending ? (
          <div className={ROW_CLASSES} aria-busy="true" aria-label="Loading">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className={ROW_ITEM}>
                <CardSkeleton />
              </div>
            ))}
          </div>
        ) : season.isError ? (
          <ErrorState error={season.error} onRetry={() => void season.refetch()} />
        ) : season.data.items.length === 0 ? (
          <EmptyState title="Nothing listed yet">The database has no shows for this season yet.</EmptyState>
        ) : (
          <ul className={ROW_CLASSES}>
            {season.data.items.map((a) => (
              <li key={a.id} className={`${ROW_ITEM} flex *:w-full`}>
                <AnimeCard anime={a} highlight />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="trending-heading">
        <SectionHeading
          title={<span id="trending-heading">Trending now</span>}
          description="What people are watching right now, across all years."
        />
        {trending.isPending ? (
          <CardGridSkeleton />
        ) : trending.isError ? (
          <ErrorState error={trending.error} onRetry={() => void trending.refetch()} />
        ) : trendingItems.length === 0 ? (
          <EmptyState title="No results">No trending anime right now.</EmptyState>
        ) : (
          <>
            <div className={GRID_CLASSES}>
              {visibleTrending.map((a) => (
                <AnimeCard key={a.id} anime={a} highlight />
              ))}
            </div>
            {visibleTrending.length < trendingItems.length && (
              <div className="mt-8 flex justify-center">
                <button type="button" className="btn btn-outline border-base-300" onClick={() => setRows((r) => r + ROWS_PER_STEP)}>
                  <Icon name="chevronDown" className="size-4" />
                  Show more
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

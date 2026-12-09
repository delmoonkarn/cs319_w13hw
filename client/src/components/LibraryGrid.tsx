import { Link } from 'react-router';
import { useCollectionIds, useLibraryStatus } from '../api/library';
import { useAnimeDetails } from '../api/hooks';
import { AnimeCard } from './AnimeCard';
import { CardGridSkeleton, CardSkeleton, EmptyState, ErrorState, GRID_CLASSES } from './States';
import { LoginPrompt } from './LoginPrompt';

type Kind = 'interested' | 'completed' | 'favorites';

const EMPTY_TEXT: Record<Kind, string> = {
  interested: 'Shows you add from Explore land here.',
  completed: 'Mark a show as completed on its detail page.',
  favorites: 'Tap the heart on any show to keep it here.',
};

export function LibraryGrid({ kind }: { kind: Kind }) {
  const library = useLibraryStatus();
  const ids = useCollectionIds(kind);
  const queries = useAnimeDetails(ids);

  if (!library.loggedIn) return <LoginPrompt what={kind === 'favorites' ? 'favorites' : 'watchlist'} />;
  if (library.isPending) return <CardGridSkeleton />;
  if (library.error) return <ErrorState error={library.error} onRetry={library.refetch} />;
  if (ids.length === 0) {
    return (
      <EmptyState title={`No ${kind} shows yet`}>
        <p>{EMPTY_TEXT[kind]}</p>
        <Link to="/explore" className="btn btn-primary btn-sm mt-3">
          Explore anime
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className={GRID_CLASSES}>
      {queries.map((q, i) => {
        if (q.isPending) return <CardSkeleton key={ids[i]} />;
        if (q.isError) return <ErrorState key={ids[i]} compact error={q.error} onRetry={() => void q.refetch()} />;
        return <AnimeCard key={q.data.id} anime={q.data} />;
      })}
    </div>
  );
}

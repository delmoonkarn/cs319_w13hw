import { Link, useLocation } from 'react-router';
import { EmptyState } from './States';

/** Shown instead of a personal list (Watchlist, Favorites) when nobody is logged in. */
export function LoginPrompt({ what }: { what: string }) {
  const { pathname, search } = useLocation();
  return (
    <EmptyState title={`Log in to see your ${what}`}>
      <p>Your watchlist, favorites and streaming links are saved to your account in the database.</p>
      <Link to={`/login?next=${encodeURIComponent(pathname + search)}`} className="btn btn-primary btn-sm mt-3">
        Log in
      </Link>
    </EmptyState>
  );
}

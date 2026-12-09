import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { useSessionStore } from '../store/useSessionStore';
import { useLogout } from '../api/auth';
import { Icon } from '../components/Icon';
import { GlobalSearch } from '../components/GlobalSearch';

const NAV: readonly { to: string; label: string }[] = [
  { to: '/', label: 'Home' },
  { to: '/explore', label: 'Explore' },
  { to: '/watchlist', label: 'Watchlist' },
  { to: '/favorites', label: 'Favorites' },
  { to: '/about', label: 'About' },
  // Shared streaming links, saved in the database for everyone.
  { to: '/admin', label: 'Edit links' },
];

function ThemeToggle() {
  const theme = useSessionStore((s) => s.theme);
  const toggleTheme = useSessionStore((s) => s.toggleTheme);
  const label = `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`;
  return (
    <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={toggleTheme} aria-label={label} title={label}>
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}

/** "Log in" when logged out; the user's name with a Log out item when logged in. */
function AccountMenu() {
  const user = useSessionStore((s) => s.user);
  const logout = useLogout();
  const { pathname, search } = useLocation();

  if (!user) {
    const next = pathname === '/login' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    return (
      <Link to={`/login${next}`} className="btn btn-primary btn-sm">
        <Icon name="user" className="size-3.5" />
        <span className="hidden sm:inline">Log in</span>
      </Link>
    );
  }
  return (
    <div className="dropdown dropdown-end">
      <button type="button" tabIndex={0} className="btn btn-ghost btn-sm max-w-40" aria-label={`Account: ${user.name}`}>
        <Icon name="user" className="size-4" />
        <span className="hidden truncate sm:inline">{user.name}</span>
      </button>
      <ul tabIndex={0} className="dropdown-content surface z-30 mt-2 flex w-56 flex-col gap-0.5 p-1.5 hard-shadow">
        <li className="px-3 py-2 text-xs text-base-content/60">
          Logged in as
          <span className="block truncate font-semibold text-base-content">{user.email}</span>
        </li>
        <li>
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-base-200"
            onClick={(e) => {
              logout();
              e.currentTarget.blur();
            }}
          >
            <Icon name="logout" className="size-3.5" />
            Log out
          </button>
        </li>
      </ul>
    </div>
  );
}

/** One message at a time (e.g. "Not saved: …"), at the bottom of the screen until dismissed. */
function NoticeBar() {
  const notice = useSessionStore((s) => s.notice);
  const dismiss = useSessionStore((s) => s.dismissNotice);
  if (!notice) return null;
  return (
    <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4" role={notice.kind === 'error' ? 'alert' : 'status'}>
      <div
        className={`surface flex max-w-xl items-center gap-3 p-3 text-sm hard-shadow ${
          notice.kind === 'error' ? 'border-error/40' : 'border-primary/40'
        }`}
      >
        <Icon name={notice.kind === 'error' ? 'alert' : 'user'} className={`size-4 ${notice.kind === 'error' ? 'text-error' : 'text-primary'}`} />
        <span className="flex-1">{notice.message}</span>
        <button type="button" className="btn btn-ghost btn-xs btn-square" onClick={dismiss} aria-label="Dismiss">
          <Icon name="x" className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

export function RootLayout() {
  const user = useSessionStore((s) => s.user);
  const links = (mobile: boolean) =>
    NAV.map((n) => (
      <li key={n.to}>
        <NavLink
          to={n.to}
          end={n.to === '/'}
          className={({ isActive }) =>
            `px-3 py-1.5 text-sm font-medium transition-colors ${
              isActive ? 'bg-primary/10 text-primary' : 'text-base-content/70 hover:bg-base-200 hover:text-base-content'
            } ${mobile ? 'flex' : 'inline-flex items-center'}`
          }
        >
          {n.label}
        </NavLink>
      </li>
    ));

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-base-300 bg-base-100/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 md:gap-4">
          <div className="dropdown md:hidden">
            <button type="button" tabIndex={0} className="btn btn-ghost btn-sm btn-square" aria-label="Open menu">
              <Icon name="menu" className="size-5" />
            </button>
            <ul tabIndex={0} className="dropdown-content surface z-30 mt-2 flex w-52 flex-col gap-0.5 p-1.5 hard-shadow">
              {links(true)}
            </ul>
          </div>

          <Link to="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="grid size-8 place-items-center bg-primary text-primary-content">
              <Icon name="play" filled className="size-4" />
            </span>
            <span className="hidden text-[0.95rem] sm:inline">Anime Tracker</span>
          </Link>

          <nav aria-label="Main" className="ml-2 hidden md:block">
            <ul className="flex items-center gap-1">{links(false)}</ul>
          </nav>

          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2">
            <GlobalSearch />
            <ThemeToggle />
            <AccountMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-base-300 bg-base-100">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-base-content/60 sm:flex-row">
          <p>Anime data is served from our own database (sample data originally from Kitsu).</p>
          <p>{user ? `Your collection is saved to your account (${user.email}).` : 'Log in to save your watchlist and favorites.'}</p>
        </div>
      </footer>
      <NoticeBar />
      <ScrollRestoration />
    </div>
  );
}

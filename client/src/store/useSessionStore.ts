import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Client state only (Zustand): who is logged in, the theme and the current notice.
// Everything from the database (anime, watchlist, favorites, links) lives in TanStack Query.

export type Theme = 'light' | 'dark';

/** The logged-in user, as returned by POST /auth/login (no password). */
export interface SessionUser {
  id: number;
  email: string;
  name: string;
}

export interface Notice {
  kind: 'error' | 'info';
  message: string;
}

interface SessionState {
  user: SessionUser | null;
  theme: Theme;
  notice: Notice | null;
  login: (user: SessionUser) => void;
  logout: () => void;
  toggleTheme: () => void;
  notify: (notice: Notice) => void;
  dismissNotice: () => void;
}

const prefersDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      user: null,
      theme: prefersDark() ? 'dark' : 'light',
      notice: null,
      login: (user) => set({ user: { id: user.id, email: user.email, name: user.name }, notice: null }),
      logout: () => set({ user: null }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      notify: (notice) => set({ notice }),
      dismissNotice: () => set({ notice: null }),
    }),
    // Only the user and theme are remembered across reloads.
    { name: 'anime-tracker-session', version: 1, partialize: (s) => ({ user: s.user, theme: s.theme }) },
  ),
);

/** The logged-in user's id, or null. */
export const useUserId = () => useSessionStore((s) => s.user?.id ?? null);

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSessionStore, type SessionUser } from '../store/useSessionStore';
import { isRecord } from './guards';
import { apiFetch } from './http';
import { libraryQuery } from './library';

// Simple login for this homework (email + plain-text password), see server/src/routes/auth.ts.
//   POST /auth/login     { email, password }
//   POST /auth/register  { email, password, name }

const parseUser = (json: unknown): SessionUser => {
  if (!isRecord(json) || typeof json.id !== 'number' || typeof json.email !== 'string' || typeof json.name !== 'string') {
    throw new Error('Unexpected response from the server.');
  }
  return { id: json.id, email: json.email, name: json.name };
};

export interface Credentials {
  email: string;
  password: string;
  /** Only when registering. */
  name?: string;
}

/** Logs in (or registers then logs in), keeps the user in the session store and loads their collection. */
export function useAuth(mode: 'login' | 'register') {
  const client = useQueryClient();
  const login = useSessionStore((s) => s.login);
  return useMutation({
    mutationFn: (body: Credentials) => apiFetch(`/auth/${mode}`, parseUser, { method: 'POST', body }),
    onSuccess: (user) => {
      login(user);
      void client.prefetchQuery(libraryQuery(user.id));
    },
  });
}

/** Forgets the user and their cached collection. */
export function useLogout() {
  const client = useQueryClient();
  const logout = useSessionStore((s) => s.logout);
  return () => {
    client.removeQueries({ queryKey: ['library'] });
    logout();
  };
}

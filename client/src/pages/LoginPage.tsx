import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../api/auth';
import { errorMessage } from '../api/errors';
import { Icon } from '../components/Icon';
import { useSessionStore } from '../store/useSessionStore';

/** Only paths inside the app, so ?next= can't send people to another site. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/watchlist';
}

/**
 * /login: log in or create an account. Simple login for this homework only:
 * email + password, stored as plain text in the database.
 */
export function LoginPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const user = useSessionStore((s) => s.user);
  const [mode, setMode] = useState<'login' | 'register'>('login');

  if (user) return <Navigate to={next} replace />;

  return (
    <section className="mx-auto flex max-w-md flex-col gap-6 py-4">
      <header className="text-center">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{mode === 'login' ? 'Log in' : 'Create an account'}</h1>
        <p className="mt-1 text-sm text-base-content/60">Your watchlist, favorites and links are saved to your account.</p>
      </header>

      <div role="tablist" className="grid grid-cols-2 border border-base-300 bg-base-100 p-0.5">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`py-1.5 text-sm font-semibold transition-colors ${
              mode === m ? 'bg-primary text-primary-content' : 'text-base-content/60 hover:text-base-content'
            }`}
          >
            {m === 'login' ? 'Log in' : 'Register'}
          </button>
        ))}
      </div>

      {/* key: switching tabs starts a fresh form */}
      <AuthForm key={mode} mode={mode} next={next} />

      {mode === 'login' && (
        <p className="surface p-4 text-sm text-base-content/70">
          Demo account: <span className="font-mono">earth@example.com</span> / <span className="font-mono">earth1234</span>
        </p>
      )}
    </section>
  );
}

function AuthForm({ mode, next }: { mode: 'login' | 'register'; next: string }) {
  const auth = useAuth(mode);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    auth.mutate(
      { email: email.trim(), password, ...(mode === 'register' ? { name: name.trim() } : {}) },
      { onSuccess: () => void navigate(next, { replace: true }) },
    );
  };

  return (
    <form onSubmit={submit} className="surface flex flex-col gap-4 p-5">
      {mode === 'register' && (
        <label className="flex flex-col gap-1.5">
          <span className="eyebrow">Name</span>
          <input className="input w-full" value={name} onChange={(e) => setName(e.target.value)} required maxLength={50} autoComplete="nickname" />
        </label>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="eyebrow">Email</span>
        <input
          className="input w-full"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          autoFocus
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="eyebrow">Password</span>
        <input
          className="input w-full"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === 'register' ? 4 : undefined}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
        />
      </label>

      {auth.isError && (
        <p role="alert" className="flex items-center gap-2 border border-error/30 bg-error/5 p-3 text-sm">
          <Icon name="alert" className="size-4 text-error" />
          {errorMessage(auth.error)}
        </p>
      )}

      <button type="submit" className="btn btn-primary" disabled={auth.isPending}>
        {auth.isPending && <span className="loading loading-spinner loading-xs" />}
        {mode === 'login' ? 'Log in' : 'Create account'}
      </button>
    </form>
  );
}

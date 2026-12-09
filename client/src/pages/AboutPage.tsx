import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { teamQuery, type Member } from '../api/team';
import { photoUrl } from '../lib/memberPhotos';
import { PageHeader } from '../components/PageHeader';
import { Icon } from '../components/Icon';
import { ErrorState } from '../components/States';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** The member's photo, or their initials when there is no photo (or the file can't be loaded). */
function MemberPhoto({ member }: { member: Member }) {
  const [failed, setFailed] = useState(false);
  const src = photoUrl(member.photo);
  const showPhoto = src !== null && !failed;
  return (
    <div className={`avatar mb-4 ${showPhoto ? '' : 'avatar-placeholder'}`}>
      <div className="w-36 bg-primary/10 text-primary ring-4 ring-base-200 sm:w-44">
        {showPhoto ? (
          <img src={src ?? ''} alt={member.fullName} onError={() => setFailed(true)} />
        ) : (
          <span className="text-4xl font-semibold">{initials(member.fullName)}</span>
        )}
      </div>
    </div>
  );
}

function MemberSkeleton() {
  return (
    <div className="surface flex flex-col items-center gap-3 p-8" aria-hidden>
      <div className="skeleton size-36 rounded-full sm:size-44" />
      <div className="skeleton h-6 w-48" />
      <div className="skeleton h-4 w-24" />
    </div>
  );
}

export function AboutPage() {
  const team = useQuery(teamQuery());

  return (
    <section className="flex flex-col gap-8">
      <PageHeader
        title="About"
        description={
          <>
            Anime Tracker is a full-stack app for keeping track of what you watch: a React frontend (TanStack Query for
            server data, Zustand for the login session and theme) talking to our own Express REST API, which stores
            everything in PostgreSQL through Prisma ORM.
          </>
        }
      />

      <div>
        <h2 className="mb-4 flex items-baseline gap-3">
          <span className="eyebrow">Team</span>
          <span className="text-2xl font-bold tracking-tight">{team.data?.name ?? '…'}</span>
        </h2>
        {team.isPending ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
            <MemberSkeleton />
          </div>
        ) : team.isError ? (
          <ErrorState error={team.error} onRetry={() => void team.refetch()} />
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {team.data.members.map((m) => (
              <li key={m.id} className="surface flex flex-col items-center gap-1.5 p-8 text-center">
                <MemberPhoto member={m} />
                <h3 className="text-xl font-bold">{m.fullName}</h3>
                <p className="text-base text-base-content/60">“{m.nickname}”</p>
                <p className="font-mono text-sm text-base-content/50">{m.studentId}</p>
                <span className="mt-3 bg-primary/10 px-3 py-1 text-sm font-medium text-primary">{m.role}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="surface flex gap-4 p-5">
        <span className="grid size-10 shrink-0 place-items-center bg-primary/10 text-primary">
          <Icon name="link" className="size-5" />
        </span>
        <div>
          <h2 className="font-semibold">Data</h2>
          <p className="mt-1 text-sm text-base-content/70">
            Every page reads from our backend and database only: anime, episodes, related shows, streaming links, users,
            watchlists, favorites and this team. The sample anime data was exported once from the public Kitsu API and loaded
            with <code className="font-mono">prisma db seed</code>. This project is not affiliated with Kitsu.
          </p>
        </div>
      </div>
    </section>
  );
}

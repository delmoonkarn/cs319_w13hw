# Anime Tracker (HW3 Full-Stack CRUD)

Mini Project 2's anime tracker, now full-stack: every page reads from our own backend and database.
No data comes from another API at runtime and no data is written in the frontend code.

- `client/` frontend: React 19 + Vite + TypeScript, React Router v7, TanStack Query, Zustand, Tailwind + DaisyUI
- `server/` backend: Express 5 RESTful API + Prisma ORM 7 + PostgreSQL (Supabase)

## Run

Backend (first terminal):

```bash
cd server
npm install
npx prisma generate         # builds the Prisma client
npx prisma migrate reset    # deletes all data, then creates all tables from prisma/migrations (answer y)
npx prisma db seed          # loads the sample data
npm run dev                 # http://localhost:3000/api (check: /api/health)
```

`server/.env` (the Supabase connection) is included. Without it, copy `.env.example` to `.env` and fill in the
Supabase Session pooler string (port 5432) for both `DATABASE_URL` (used by the app and the seed) and `DIRECT_URL`
(used by `prisma migrate`).

Frontend (second terminal):

```bash
cd client
npm install
npm test                    # unit tests (Vitest)
npm run dev                 # http://localhost:5173
```

Demo login: `earth@example.com` / `earth1234` (also `mint@example.com` / `mint1234`, `ploy@example.com` / `ploy1234`).

## Pages

- `/` home: popular this season + trending
- `/explore` browse by season/year, filter by format or streaming service
- `/anime/:id` detail: status, episode progress, favorite, where to watch, related shows, trailer
- `/watchlist` watching / interested / completed (Personal Collection System)
- `/favorites` favorites
- `/login` log in / register (simple login for this homework: email + plain-text password)
- `/about` team (from the database)
- `/admin` edit the shared streaming links

## Database (server/prisma/schema.prisma)

| Table | What | Keys |
| --- | --- | --- |
| `User` | email, plain-text password, name | PK id, email unique |
| `Anime` | titles, synopsis, dates, season, poster/cover image URLs, ratings, trending rank | PK id (the Kitsu id) |
| `Episode` | episode number + air date | FK animeId, `@@unique([animeId, number])` |
| `AnimeRelation` | prequel / sequel / side story... | FK sourceId + destinationId, `@@unique([sourceId, destinationId])` |
| `Watchlist` | status + episodes watched | FK userId + animeId, `@@unique([userId, animeId])` |
| `Favorite` | favorite shows | FK userId + animeId, `@@unique([userId, animeId])` |
| `StreamLink` | "where to watch" links; `userId` empty = shared | FK animeId, userId |
| `Team`, `Member` | About page | FK teamId |

Sample data: `server/prisma/data/*.json`, loaded by `prisma/seed.ts`. It was exported once from the Kitsu API with
`server/scripts/export-kitsu.ts` (a one-time tool, not used by the app).

## REST API (server/src/routes)

| Method | Path | |
| --- | --- | --- |
| GET | `/api/health` | server check: `{ "status": "ok", "anime": <count> }` |
| GET | `/api/anime?season=fall&year=2026` | shows of a season (or `?year=` alone for the whole year, `?ids=1,2` by id) |
| GET | `/api/anime/trending`, `/api/anime/airing`, `/api/anime/search?q=` | lists |
| GET | `/api/anime/:id`, `/api/anime/:id/episodes`, `/api/anime/:id/related` | one show |
| POST | `/api/auth/register`, `/api/auth/login` | simple login |
| GET | `/api/users/:userId` | one user (without the password) |
| GET POST PUT DELETE | `/api/users/:userId/watchlist[/:animeId]` | watchlist CRUD |
| GET POST DELETE | `/api/users/:userId/favorites[/:animeId]` | favorites |
| GET POST PUT DELETE | `/api/users/:userId/stream-links[/:linkId]` | personal links CRUD |
| GET POST PUT DELETE | `/api/stream-links[/:id]` | shared links CRUD |
| GET | `/api/team` | About page |

Errors come back as `{ "error": "message" }` with a 400 / 401 / 404 / 409 / 500 status.

## State in the frontend

- TanStack Query (`client/src/api/`): everything from the backend. The watchlist, favorites and links are
  TanStack mutations that update the screen first and run one at a time in order (`useLibraryActions`).
- Zustand (`client/src/store/useSessionStore.ts`): only client state: the logged-in user, theme and notices.

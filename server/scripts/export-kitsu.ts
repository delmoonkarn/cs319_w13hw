/**
 * ============================================================================
 * File: scripts/export-kitsu.ts
 * ONE-TIME data export, not part of the running app.
 *
 * Downloads sample anime data from the Kitsu API once and saves it as JSON in
 * prisma/data/. prisma/seed.ts then loads those files into OUR database.
 * After that, the frontend and backend only use our own database.
 *
 * Run from the server folder (takes about 3-5 minutes):
 *   npx tsx scripts/export-kitsu.ts
 *
 * What it saves:
 *   anime.json      every show below (titles, synopsis, dates, posters...)
 *   episodes.json   latest 20 episodes of shows that are airing now
 *   relations.json  prequels / sequels / side stories between shows
 *   trending.json   Kitsu's trending list, in order
 *
 * Which shows: trending, top 60 of every season from 2 years ago up to next
 * season, top 60 airing now, the 100 most popular of all time, the shows in
 * prisma/data/stream-links.json and the demo watchlists, plus every show those
 * are related to.
 * ============================================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const KITSU = "https://kitsu.io/api/edge";
const OUT_DIR = path.resolve("prisma", "data");

/** Kitsu allows at most 20 items per page. */
const PAGE = 20;
/** Requests at the same time, and the minimum gap between two requests (be polite to Kitsu). */
const CONCURRENCY = 4;
const GAP_MS = 120;

/** Shows used by the demo users in seed.ts, so they are always in the data. */
const DEMO_IDS = [12, 1376, 3936, 7442, 8133, 11614, 41370, 42765, 48649, 49746];

const ANIME_FIELDS = [
  "canonicalTitle", "titles", "synopsis", "averageRating", "userCount", "favoritesCount",
  "popularityRank", "ratingRank", "episodeCount", "episodeLength", "status", "subtype",
  "startDate", "endDate", "nextRelease", "ageRating", "ageRatingGuide",
  "posterImage", "coverImage", "youtubeVideoId",
].join(",");

const STATUSES = new Set(["current", "finished", "tba", "unreleased", "upcoming"]);
const SUBTYPES = new Set(["TV", "movie", "OVA", "ONA", "special", "music"]);
const ROLES = new Set([
  "prequel", "sequel", "parent_story", "side_story", "full_story", "summary",
  "alternative_setting", "alternative_version", "spinoff", "adaptation", "character", "other",
]);
const SEASONS = ["winter", "spring", "summer", "fall"] as const;

// ---------- the rows we save ----------

export interface AnimeRecord {
  id: number;
  canonicalTitle: string;
  titleEn: string | null;
  titleEnJp: string | null;
  titleJaJp: string | null;
  synopsis: string | null;
  averageRating: number | null;
  userCount: number;
  favoritesCount: number;
  popularityRank: number | null;
  ratingRank: number | null;
  episodeCount: number | null;
  episodeLength: number | null;
  status: string;
  subtype: string;
  startDate: string | null;
  endDate: string | null;
  nextRelease: string | null;
  ageRating: string | null;
  ageRatingGuide: string | null;
  posterSmall: string | null;
  posterMedium: string | null;
  posterLarge: string | null;
  coverLarge: string | null;
  youtubeVideoId: string | null;
}

export interface EpisodeRecord {
  animeId: number;
  number: number;
  airdate: string | null;
}

export interface RelationRecord {
  sourceId: number;
  destinationId: number;
  role: string;
}

// ---------- requests ----------

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

let nextStart = 0;
async function waitTurn() {
  const now = Date.now();
  const wait = Math.max(0, nextStart - now);
  nextStart = Math.max(now, nextStart) + GAP_MS;
  if (wait > 0) await sleep(wait);
}

let requestCount = 0;

/** GET from Kitsu with retries for rate limits, server errors and network hiccups. null on 404. */
async function kitsu(pathAndQuery: string): Promise<Json | null> {
  for (let attempt = 0; ; attempt++) {
    await waitTurn();
    let res: Response;
    try {
      requestCount++;
      res = await fetch(KITSU + pathAndQuery, {
        headers: { Accept: "application/vnd.api+json" },
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      if (attempt < 5) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      throw new Error(`Could not reach Kitsu (${(e as Error).message}). Check your internet connection.`);
    }
    if (res.ok) return res.json();
    if (res.status === 404) return null;
    if ((res.status === 429 || res.status >= 500) && attempt < 5) {
      const retryAfter = Number(res.headers.get("Retry-After"));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** attempt);
      continue;
    }
    throw new Error(`Kitsu answered HTTP ${res.status} for ${pathAndQuery}`);
  }
}

/** Runs `fn` for every item, `limit` at a time. */
async function eachLimit<T>(items: readonly T[], limit: number, fn: (item: T) => Promise<void>) {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++] as T);
  });
  await Promise.all(workers);
}

const qs = (params: Record<string, string>) => new URLSearchParams({ "fields[anime]": ANIME_FIELDS, ...params }).toString();

// ---------- Kitsu resource -> our row ----------

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const int = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

function toAnime(resource: Json): AnimeRecord | null {
  if (resource?.type !== "anime") return null;
  const a = resource.attributes ?? {};
  const id = Number(resource.id);
  if (!Number.isInteger(id) || typeof a.canonicalTitle !== "string") return null;
  if (!STATUSES.has(a.status) || !SUBTYPES.has(a.subtype)) return null;
  const titles = a.titles ?? {};
  const rating = Number(a.averageRating);
  return {
    id,
    canonicalTitle: a.canonicalTitle,
    titleEn: str(titles.en) ?? str(titles.en_us),
    titleEnJp: str(titles.en_jp),
    titleJaJp: str(titles.ja_jp),
    synopsis: str(a.synopsis),
    averageRating: a.averageRating == null || Number.isNaN(rating) ? null : rating,
    userCount: int(a.userCount) ?? 0,
    favoritesCount: int(a.favoritesCount) ?? 0,
    popularityRank: int(a.popularityRank),
    ratingRank: int(a.ratingRank),
    episodeCount: int(a.episodeCount),
    episodeLength: int(a.episodeLength),
    status: a.status,
    subtype: a.subtype,
    startDate: str(a.startDate),
    endDate: str(a.endDate),
    nextRelease: str(a.nextRelease),
    ageRating: str(a.ageRating),
    ageRatingGuide: str(a.ageRatingGuide),
    posterSmall: str(a.posterImage?.small),
    posterMedium: str(a.posterImage?.medium),
    posterLarge: str(a.posterImage?.large),
    coverLarge: str(a.coverImage?.large) ?? str(a.coverImage?.original),
    youtubeVideoId: str(a.youtubeVideoId),
  };
}

const anime = new Map<number, AnimeRecord>();
/** Shows whose episodes and relations are exported (related shows only get their own row). */
const core = new Set<number>();

function addList(doc: Json | null, isMain: boolean): number[] {
  const ids: number[] = [];
  for (const r of doc?.data ?? []) {
    const a = toAnime(r);
    if (!a) continue;
    anime.set(a.id, a);
    if (isMain) core.add(a.id);
    ids.push(a.id);
  }
  return ids;
}

/** `pages` pages of an /anime query, 20 per page. */
async function pagesOf(params: Record<string, string>, pages: number) {
  for (let p = 0; p < pages; p++) {
    const doc = await kitsu(`/anime?${qs({ ...params, "page[limit]": String(PAGE), "page[offset]": String(p * PAGE) })}`);
    const got = addList(doc, true);
    if (got.length < PAGE) break;
  }
}

/** Every season from winter two years ago up to next season, e.g. Winter 2024 ... Winter 2027. */
function seasonsToExport(now = new Date()) {
  const current = Math.floor(now.getMonth() / 3);
  const list: { season: string; year: number }[] = [];
  for (let year = now.getFullYear() - 2; year <= now.getFullYear() + 1; year++) {
    for (let i = 0; i < 4; i++) {
      const isPast = year < now.getFullYear() || (year === now.getFullYear() && i <= current + 1);
      const isNext = year === now.getFullYear() + 1 && current === 3 && i === 0;
      if (isPast || isNext) list.push({ season: SEASONS[i]!, year });
    }
  }
  return list;
}

function writeJsonLines(file: string, rows: readonly unknown[]) {
  const body = rows.length === 0 ? "[]\n" : `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
  writeFileSync(path.join(OUT_DIR, file), body, "utf8");
}

// ---------- main ----------

async function main() {
  if (!existsSync(path.resolve("prisma", "schema.prisma"))) {
    throw new Error("Run this from the server folder (the one with prisma/schema.prisma).");
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const started = Date.now();

  console.log("1/6 Trending...");
  const trending = addList(await kitsu(`/trending/anime?limit=60&${qs({})}`), true);

  const seasons = seasonsToExport();
  console.log(`2/6 Top 60 of ${seasons.length} seasons (${seasons[0]!.season} ${seasons[0]!.year} to ${seasons.at(-1)!.season} ${seasons.at(-1)!.year})...`);
  for (const s of seasons) {
    await pagesOf({ "filter[season]": s.season, "filter[seasonYear]": String(s.year), sort: "-userCount" }, 3);
  }

  console.log("3/6 Airing now and most popular of all time...");
  await pagesOf({ "filter[status]": "current", sort: "-userCount" }, 3);
  await pagesOf({ sort: "-userCount" }, 5);

  // Shows that have streaming links, plus the demo users' shows
  const linksFile = path.join(OUT_DIR, "stream-links.json");
  const linkIds = existsSync(linksFile) ? Object.keys(JSON.parse(readFileSync(linksFile, "utf8"))).map(Number) : [];
  const extra = [...new Set([...linkIds, ...DEMO_IDS])].filter((id) => !anime.has(id));
  for (let i = 0; i < extra.length; i += PAGE) {
    const chunk = extra.slice(i, i + PAGE);
    addList(await kitsu(`/anime?${qs({ "filter[id]": chunk.join(","), "page[limit]": String(PAGE) })}`), true);
  }
  for (const id of [...linkIds, ...DEMO_IDS]) if (anime.has(id)) core.add(id);
  console.log(`    ${core.size} shows so far`);

  // Latest episodes, only for airing shows (the app works out finished shows from episodeCount)
  const airing = [...core].filter((id) => anime.get(id)?.status === "current");
  console.log(`4/6 Latest episodes of ${airing.length} airing shows...`);
  const episodes: EpisodeRecord[] = [];
  await eachLimit(airing, CONCURRENCY, async (animeId) => {
    const doc = await kitsu(
      `/episodes?${new URLSearchParams({
        "filter[mediaType]": "Anime",
        "filter[mediaId]": String(animeId),
        sort: "-number",
        "page[limit]": String(PAGE),
        "fields[episodes]": "number,airdate",
      })}`,
    );
    const seen = new Set<number>();
    for (const e of doc?.data ?? []) {
      const number = int(e.attributes?.number);
      if (number === null || seen.has(number)) continue;
      seen.add(number);
      episodes.push({ animeId, number, airdate: str(e.attributes?.airdate) });
    }
  });

  // Relations of every main show; the related shows come in the same response
  const mainIds = [...core];
  console.log(`5/6 Related shows of ${mainIds.length} shows (the slow part)...`);
  const relations: RelationRecord[] = [];
  let done = 0;
  await eachLimit(mainIds, CONCURRENCY, async (sourceId) => {
    const doc = await kitsu(
      `/anime/${sourceId}/media-relationships?${new URLSearchParams({
        include: "destination",
        "page[limit]": String(PAGE),
        "fields[anime]": ANIME_FIELDS,
        "fields[manga]": "canonicalTitle",
      })}`,
    );
    for (const inc of doc?.included ?? []) {
      const a = toAnime(inc);
      if (a && !anime.has(a.id)) anime.set(a.id, a);
    }
    const seen = new Set<number>();
    for (const rel of doc?.data ?? []) {
      const role = rel.attributes?.role;
      const dest = rel.relationships?.destination?.data;
      const destinationId = Number(dest?.id);
      if (!ROLES.has(role) || dest?.type !== "anime" || !Number.isInteger(destinationId)) continue;
      if (destinationId === sourceId || seen.has(destinationId)) continue;
      seen.add(destinationId);
      relations.push({ sourceId, destinationId, role });
    }
    if (++done % 100 === 0) console.log(`    ${done} / ${mainIds.length}`);
  });
  // A relation can only point at a show we have a row for
  const kept = relations.filter((r) => anime.has(r.destinationId));

  console.log("6/6 Saving prisma/data/*.json...");
  const byId = <T extends { id: number }>(a: T, b: T) => a.id - b.id;
  writeJsonLines("anime.json", [...anime.values()].sort(byId));
  writeJsonLines("episodes.json", episodes.sort((a, b) => a.animeId - b.animeId || a.number - b.number));
  writeJsonLines("relations.json", kept.sort((a, b) => a.sourceId - b.sourceId || a.destinationId - b.destinationId));
  writeFileSync(path.join(OUT_DIR, "trending.json"), `${JSON.stringify(trending)}\n`, "utf8");

  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(
    `Done in ${seconds}s (${requestCount} requests): ${anime.size} anime, ${episodes.length} episodes, ` +
      `${kept.length} relations, ${trending.length} trending.`,
  );
}

main().catch((e) => {
  console.error("Export failed:", (e as Error).message);
  process.exit(1);
});

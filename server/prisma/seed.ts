/**
 * ============================================================================
 * File: prisma/seed.ts
 * Sample data for the Anime Tracker database. Run: npx prisma db seed
 *
 * Anime data comes from prisma/data/*.json, exported once from the Kitsu API
 * (scripts/export-kitsu.ts) and split into our tables:
 *   anime.json        -> Anime
 *   episodes.json     -> Episode
 *   relations.json    -> AnimeRelation
 *   trending.json     -> Anime.trendingRank
 *   stream-links.json -> StreamLink (shared links, userId empty)
 * Plus: the team for the About page, 3 demo users, their watchlists,
 * favorites and personal links.
 *
 * Delete child tables before parent tables (foreign keys),
 * and create parent tables before child tables.
 * ============================================================================
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  AnimeStatus,
  AnimeSubtype,
  PrismaClient,
  RelationRole,
  Season,
  WatchStatus,
  type Prisma,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import "dotenv/config";

// Connect Prisma Client to PostgreSQL for seeding
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// ---------- reading prisma/data/*.json ----------

const DATA_DIR = path.resolve("prisma", "data");

function readData<T>(file: string): T {
  const full = path.join(DATA_DIR, file);
  if (!existsSync(full)) {
    throw new Error(`prisma/data/${file} is missing. Run "npx tsx scripts/export-kitsu.ts" first.`);
  }
  return JSON.parse(readFileSync(full, "utf8")) as T;
}

/** One row of anime.json (see scripts/export-kitsu.ts). */
interface AnimeRecord {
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

const SEASONS: Season[] = [Season.winter, Season.spring, Season.summer, Season.fall];

/** "2026-10-04" -> Date at UTC midnight (DATE column). */
const toDate = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`) : null);

/** Season of a start date: Jan-Mar winter, Apr-Jun spring, Jul-Sep summer, Oct-Dec fall. */
function seasonOf(startDate: string | null): { season: Season | null; seasonYear: number | null } {
  const m = startDate?.match(/^(\d{4})-(\d{2})/);
  if (!m) return { season: null, seasonYear: null };
  return { season: SEASONS[Math.floor((Number(m[2]) - 1) / 3)] ?? null, seasonYear: Number(m[1]) };
}

const isOneOf = <T extends string>(values: Record<string, T>, v: string): v is T =>
  (Object.values(values) as string[]).includes(v);

/** Inserts rows in chunks so one statement never gets too big. */
async function inChunks<T>(rows: T[], size: number, insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
}

async function main() {
  console.log("🌸 Starting Anime Tracker database seed...");

  // -------------------------------------------------------------
  // Step 1: Clear old records (child tables first, then parents)
  // -------------------------------------------------------------
  console.log("🧹 Clearing old records...");
  await prisma.streamLink.deleteMany();
  await prisma.favorite.deleteMany();
  await prisma.watchlist.deleteMany();
  await prisma.episode.deleteMany();
  await prisma.animeRelation.deleteMany();
  await prisma.anime.deleteMany();
  await prisma.user.deleteMany();
  await prisma.member.deleteMany();
  await prisma.team.deleteMany();

  // -------------------------------------------------------------
  // Step 2: Team and members (About page)
  // -------------------------------------------------------------
  console.log("👥 Creating the team...");
  await prisma.team.create({
    data: {
      name: "TM",
      members: {
        create: [
          {
            fullName: "Theeraphat Moonkarn",
            nickname: "Earth",
            studentId: "1650701897",
            role: "Features, UI/UX, Testing",
            photo: "theeraphatmoonkarn.jpg",
            sortOrder: 1,
          },
        ],
      },
    },
  });

  // -------------------------------------------------------------
  // Step 3: Anime (from anime.json + trending.json)
  // -------------------------------------------------------------
  const records = readData<AnimeRecord[]>("anime.json");
  const trending = readData<number[]>("trending.json");
  const trendingRank = new Map(trending.map((id, i) => [id, i + 1]));

  const animeRows: Prisma.AnimeCreateManyInput[] = [];
  for (const a of records) {
    if (!isOneOf(AnimeStatus, a.status) || !isOneOf(AnimeSubtype, a.subtype)) continue;
    animeRows.push({
      id: a.id,
      canonicalTitle: a.canonicalTitle,
      titleEn: a.titleEn,
      titleEnJp: a.titleEnJp,
      titleJaJp: a.titleJaJp,
      synopsis: a.synopsis,
      averageRating: a.averageRating,
      userCount: a.userCount,
      favoritesCount: a.favoritesCount,
      popularityRank: a.popularityRank,
      ratingRank: a.ratingRank,
      trendingRank: trendingRank.get(a.id) ?? null,
      episodeCount: a.episodeCount,
      episodeLength: a.episodeLength,
      status: a.status,
      subtype: a.subtype,
      startDate: toDate(a.startDate),
      endDate: toDate(a.endDate),
      ...seasonOf(a.startDate),
      nextRelease: a.nextRelease ? new Date(a.nextRelease) : null,
      ageRating: a.ageRating,
      ageRatingGuide: a.ageRatingGuide,
      posterSmall: a.posterSmall,
      posterMedium: a.posterMedium,
      posterLarge: a.posterLarge,
      coverImage: a.coverLarge,
      youtubeVideoId: a.youtubeVideoId,
    });
  }
  console.log(`📺 Creating ${animeRows.length} anime...`);
  await inChunks(animeRows, 500, (data) => prisma.anime.createMany({ data }));
  const animeIds = new Set(animeRows.map((a) => a.id));

  // -------------------------------------------------------------
  // Step 4: Episodes and related shows
  // -------------------------------------------------------------
  const episodes = readData<{ animeId: number; number: number; airdate: string | null }[]>("episodes.json")
    .filter((e) => animeIds.has(e.animeId))
    .map((e) => ({ animeId: e.animeId, number: e.number, airdate: toDate(e.airdate) }));
  console.log(`🎞️  Creating ${episodes.length} episodes...`);
  await inChunks(episodes, 1000, (data) => prisma.episode.createMany({ data, skipDuplicates: true }));

  const relations = readData<{ sourceId: number; destinationId: number; role: string }[]>("relations.json").filter(
    (r): r is { sourceId: number; destinationId: number; role: RelationRole } =>
      animeIds.has(r.sourceId) && animeIds.has(r.destinationId) && isOneOf(RelationRole, r.role),
  );
  console.log(`🔀 Creating ${relations.length} anime relations...`);
  await inChunks(relations, 1000, (data) => prisma.animeRelation.createMany({ data, skipDuplicates: true }));

  // -------------------------------------------------------------
  // Step 5: Shared streaming links (Edit links page, userId empty)
  // -------------------------------------------------------------
  const sharedLinks = Object.entries(readData<Record<string, { label: string; url: string }[]>>("stream-links.json"))
    .filter(([animeId]) => animeIds.has(Number(animeId)))
    .flatMap(([animeId, links]) => links.map((l) => ({ animeId: Number(animeId), label: l.label, url: l.url })));
  console.log(`🔗 Creating ${sharedLinks.length} shared streaming links...`);
  await prisma.streamLink.createMany({ data: sharedLinks });

  // -------------------------------------------------------------
  // Step 6: Demo users (simple login: email + plain-text password)
  // -------------------------------------------------------------
  console.log("👤 Creating 3 users...");
  const earth = await prisma.user.create({ data: { email: "earth@example.com", password: "earth1234", name: "Earth" } });
  const mint = await prisma.user.create({ data: { email: "mint@example.com", password: "mint1234", name: "Mint" } });
  const ploy = await prisma.user.create({ data: { email: "ploy@example.com", password: "ploy1234", name: "Ploy" } });

  // Kitsu ids of the demo shows
  const ONE_PIECE = 12;
  const DEATH_NOTE = 1376;
  const FMA_BROTHERHOOD = 3936;
  const ATTACK_ON_TITAN = 7442;
  const HAIKYUU = 8133;
  const YOUR_NAME = 11614;
  const DEMON_SLAYER = 41370;
  const JUJUTSU_KAISEN = 42765;
  const APOTHECARY_DIARIES_2 = 48649;
  const REZERO_4 = 49746;

  // Shows that aren't in the exported data are skipped
  const known = <T extends { animeId: number }>(rows: T[]) => rows.filter((r) => animeIds.has(r.animeId));

  // -------------------------------------------------------------
  // Step 7: Watchlists (status + episodes watched)
  // -------------------------------------------------------------
  const watchlist = known([
    { userId: earth.id, animeId: ONE_PIECE, status: WatchStatus.watching, progress: 1100 },
    { userId: earth.id, animeId: REZERO_4, status: WatchStatus.watching, progress: 12 },
    { userId: earth.id, animeId: APOTHECARY_DIARIES_2, status: WatchStatus.watching, progress: 18 },
    { userId: earth.id, animeId: JUJUTSU_KAISEN, status: WatchStatus.completed, progress: 24 },
    { userId: earth.id, animeId: HAIKYUU, status: WatchStatus.interested, progress: 0 },
    { userId: mint.id, animeId: ATTACK_ON_TITAN, status: WatchStatus.watching, progress: 17 },
    { userId: mint.id, animeId: FMA_BROTHERHOOD, status: WatchStatus.watching, progress: 40 },
    { userId: mint.id, animeId: DEMON_SLAYER, status: WatchStatus.completed, progress: 26 },
    { userId: mint.id, animeId: YOUR_NAME, status: WatchStatus.completed, progress: 1 },
    { userId: ploy.id, animeId: DEATH_NOTE, status: WatchStatus.completed, progress: 37 },
    { userId: ploy.id, animeId: HAIKYUU, status: WatchStatus.watching, progress: 9 },
    { userId: ploy.id, animeId: YOUR_NAME, status: WatchStatus.interested, progress: 0 },
  ]);
  console.log(`📌 Creating ${watchlist.length} watchlist entries...`);
  await prisma.watchlist.createMany({ data: watchlist });

  // -------------------------------------------------------------
  // Step 8: Favorites (a favorite doesn't have to be on the watchlist)
  // -------------------------------------------------------------
  const favorites = known([
    { userId: earth.id, animeId: JUJUTSU_KAISEN },
    { userId: earth.id, animeId: ONE_PIECE },
    { userId: earth.id, animeId: FMA_BROTHERHOOD },
    { userId: mint.id, animeId: DEMON_SLAYER },
    { userId: mint.id, animeId: YOUR_NAME },
    { userId: ploy.id, animeId: DEATH_NOTE },
  ]);
  console.log(`⭐ Creating ${favorites.length} favorites...`);
  await prisma.favorite.createMany({ data: favorites });

  // -------------------------------------------------------------
  // Step 9: Personal streaming links (only their owner sees them)
  // -------------------------------------------------------------
  const personalLinks = known([
    { userId: earth.id, animeId: HAIKYUU, label: "Netflix", url: "https://www.netflix.com/search?q=Haikyuu" },
    { userId: mint.id, animeId: ATTACK_ON_TITAN, label: "Crunchyroll", url: "https://www.crunchyroll.com/search?q=Attack%20on%20Titan" },
  ]);
  console.log(`🔗 Creating ${personalLinks.length} personal links...`);
  await prisma.streamLink.createMany({ data: personalLinks });

  console.log(
    `✅ Seed completed! ${animeRows.length} anime, ${episodes.length} episodes, ${relations.length} relations, ` +
      `${sharedLinks.length + personalLinks.length} links, 3 users, ${watchlist.length} watchlist, ${favorites.length} favorites.`,
  );
}

// Run main and catch any error
main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    // Close Prisma's connection when done
    await prisma.$disconnect();
  });

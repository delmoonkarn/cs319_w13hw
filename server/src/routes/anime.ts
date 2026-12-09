import { Router } from "express";
import { z } from "zod";
import { Season, type Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { HttpError, idParam, parse } from "../lib/http";
import { page, toApiAnime, toApiEpisode } from "../lib/serialize";

/**
 * Anime catalogue (read only), all from our database:
 *   GET /api/anime?season=fall&year=2026   shows of a season (or a whole year), most popular first
 *   GET /api/anime?ids=12,1376             several shows by id
 *   GET /api/anime/trending                trending list, in order
 *   GET /api/anime/airing                  airing now, most popular first
 *   GET /api/anime/search?q=titan          title search
 *   GET /api/anime/:id                     one show
 *   GET /api/anime/:id/episodes            latest episodes, newest first
 *   GET /api/anime/:id/related             prequels, sequels, side stories...
 */
export const animeRouter = Router();

const POPULAR_FIRST: Prisma.AnimeOrderByWithRelationInput[] = [{ userCount: "desc" }, { id: "asc" }];

const listQuery = z.object({
  ids: z
    .string()
    .regex(/^\d+(,\d+)*$/, "ids must look like 12,1376")
    .transform((s) => [...new Set(s.split(",").map(Number))])
    .refine((ids) => ids.length <= 100, "at most 100 ids")
    .optional(),
  season: z.enum(Season).optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(500),
});

animeRouter.get("/", async (req, res) => {
  const q = parse(listQuery, req.query);

  if (q.ids) {
    const rows = await prisma.anime.findMany({ where: { id: { in: q.ids } } });
    res.json(page(rows.map(toApiAnime)));
    return;
  }
  if (q.year === undefined) throw new HttpError(400, "Pass ?year= (and optionally ?season=), or ?ids=");

  const where: Prisma.AnimeWhereInput = { seasonYear: q.year, ...(q.season ? { season: q.season } : {}) };
  const [rows, total] = await Promise.all([
    prisma.anime.findMany({ where, orderBy: POPULAR_FIRST, take: q.limit }),
    prisma.anime.count({ where }),
  ]);
  res.json(page(rows.map(toApiAnime), total));
});

animeRouter.get("/trending", async (_req, res) => {
  const rows = await prisma.anime.findMany({ where: { trendingRank: { not: null } }, orderBy: { trendingRank: "asc" } });
  res.json(page(rows.map(toApiAnime)));
});

const limitQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

animeRouter.get("/airing", async (req, res) => {
  const { limit } = parse(limitQuery, req.query);
  const where: Prisma.AnimeWhereInput = { status: "current" };
  const [rows, total] = await Promise.all([
    prisma.anime.findMany({ where, orderBy: POPULAR_FIRST, take: limit }),
    prisma.anime.count({ where }),
  ]);
  res.json(page(rows.map(toApiAnime), total));
});

const searchQuery = z.object({
  q: z.string().trim().min(2, "Type at least 2 characters").max(100),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

/** Matches any title (English, romaji, Japanese), most popular first. */
animeRouter.get("/search", async (req, res) => {
  const { q, limit } = parse(searchQuery, req.query);
  const contains = { contains: q, mode: "insensitive" } as const;
  const where: Prisma.AnimeWhereInput = {
    OR: [{ canonicalTitle: contains }, { titleEn: contains }, { titleEnJp: contains }, { titleJaJp: contains }],
  };
  const [rows, total] = await Promise.all([
    prisma.anime.findMany({ where, orderBy: POPULAR_FIRST, take: limit }),
    prisma.anime.count({ where }),
  ]);
  res.json(page(rows.map(toApiAnime), total));
});

async function findAnime(rawId: unknown) {
  const id = parse(idParam, rawId);
  const anime = await prisma.anime.findUnique({ where: { id } });
  if (!anime) throw new HttpError(404, `No anime with id ${id}.`);
  return anime;
}

animeRouter.get("/:id", async (req, res) => {
  res.json(toApiAnime(await findAnime(req.params.id)));
});

animeRouter.get("/:id/episodes", async (req, res) => {
  const anime = await findAnime(req.params.id);
  const { limit } = parse(limitQuery, req.query);
  const [rows, total] = await Promise.all([
    prisma.episode.findMany({ where: { animeId: anime.id }, orderBy: { number: "desc" }, take: limit }),
    prisma.episode.count({ where: { animeId: anime.id } }),
  ]);
  res.json(page(rows.map(toApiEpisode), total));
});

animeRouter.get("/:id/related", async (req, res) => {
  const anime = await findAnime(req.params.id);
  const rows = await prisma.animeRelation.findMany({
    where: { sourceId: anime.id },
    include: { destination: true },
    orderBy: { id: "asc" },
  });
  res.json(rows.map((r) => ({ role: r.role, anime: toApiAnime(r.destination) })));
});

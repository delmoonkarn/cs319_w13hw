import { Router } from "express";
import { z } from "zod";
import { WatchStatus, type Watchlist } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { HttpError, idParam, parse } from "../lib/http";
import { linkLabel, linkUrl, toApiLink } from "../lib/links";
import { publicUser } from "./auth";

/**
 * A user's own collection (Personal Collection System). Full CRUD on each:
 *   GET    /api/users/:userId
 *   GET    /api/users/:userId/watchlist
 *   POST   /api/users/:userId/watchlist               { animeId, status?, progress? }
 *   PUT    /api/users/:userId/watchlist/:animeId      { status?, progress? }
 *   DELETE /api/users/:userId/watchlist/:animeId
 *   GET    /api/users/:userId/favorites
 *   POST   /api/users/:userId/favorites               { animeId }
 *   DELETE /api/users/:userId/favorites/:animeId
 *   GET    /api/users/:userId/stream-links            personal "where to watch" links
 *   POST   /api/users/:userId/stream-links            { animeId, label, url }
 *   PUT    /api/users/:userId/stream-links/:linkId    { label?, url? }
 *   DELETE /api/users/:userId/stream-links/:linkId
 */
export const usersRouter = Router();

async function findUser(rawId: unknown) {
  const id = parse(idParam, rawId);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(404, `No user with id ${id}.`);
  return user;
}

async function findAnime(animeId: number) {
  const anime = await prisma.anime.findUnique({ where: { id: animeId }, select: { id: true, episodeCount: true } });
  if (!anime) throw new HttpError(404, `No anime with id ${animeId}.`);
  return anime;
}

/** Progress can't go below 0 or past the last episode (when the count is known). */
const clampProgress = (progress: number, episodeCount: number | null) =>
  Math.max(0, episodeCount === null ? progress : Math.min(progress, episodeCount));

const toApiEntry = (w: Watchlist) => ({
  animeId: w.animeId,
  status: w.status,
  progress: w.progress,
  addedAt: w.createdAt.getTime(),
});

usersRouter.get("/:userId", async (req, res) => {
  res.json(publicUser(await findUser(req.params.userId)));
});

// ---------- watchlist ----------

usersRouter.get("/:userId/watchlist", async (req, res) => {
  const user = await findUser(req.params.userId);
  const rows = await prisma.watchlist.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  res.json(rows.map(toApiEntry));
});

const progress = z.number().int().min(0).max(100_000);

const addEntryBody = z.object({
  animeId: z.number().int().positive(),
  status: z.enum(WatchStatus).default("interested"),
  progress: progress.default(0),
});

usersRouter.post("/:userId/watchlist", async (req, res) => {
  const user = await findUser(req.params.userId);
  const body = parse(addEntryBody, req.body);
  const anime = await findAnime(body.animeId);
  const exists = await prisma.watchlist.findUnique({ where: { userId_animeId: { userId: user.id, animeId: anime.id } } });
  if (exists) throw new HttpError(409, "This show is already on your watchlist.");
  const entry = await prisma.watchlist.create({
    data: { userId: user.id, animeId: anime.id, status: body.status, progress: clampProgress(body.progress, anime.episodeCount) },
  });
  res.status(201).json(toApiEntry(entry));
});

const updateEntryBody = z
  .object({ status: z.enum(WatchStatus).optional(), progress: progress.optional() })
  .refine((b) => b.status !== undefined || b.progress !== undefined, "Send status and/or progress");

usersRouter.put("/:userId/watchlist/:animeId", async (req, res) => {
  const user = await findUser(req.params.userId);
  const animeId = parse(idParam, req.params.animeId);
  const body = parse(updateEntryBody, req.body);
  const key = { userId_animeId: { userId: user.id, animeId } };
  const existing = await prisma.watchlist.findUnique({ where: key });
  if (!existing) throw new HttpError(404, "This show is not on your watchlist.");
  const anime = await findAnime(animeId);
  const entry = await prisma.watchlist.update({
    where: key,
    data: {
      status: body.status ?? existing.status,
      progress: body.progress === undefined ? existing.progress : clampProgress(body.progress, anime.episodeCount),
    },
  });
  res.json(toApiEntry(entry));
});

usersRouter.delete("/:userId/watchlist/:animeId", async (req, res) => {
  const user = await findUser(req.params.userId);
  const animeId = parse(idParam, req.params.animeId);
  const { count } = await prisma.watchlist.deleteMany({ where: { userId: user.id, animeId } });
  if (count === 0) throw new HttpError(404, "This show is not on your watchlist.");
  res.status(204).end();
});

// ---------- favorites ----------

usersRouter.get("/:userId/favorites", async (req, res) => {
  const user = await findUser(req.params.userId);
  const rows = await prisma.favorite.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
  res.json(rows.map((f) => ({ animeId: f.animeId, addedAt: f.createdAt.getTime() })));
});

usersRouter.post("/:userId/favorites", async (req, res) => {
  const user = await findUser(req.params.userId);
  const { animeId } = parse(z.object({ animeId: z.number().int().positive() }), req.body);
  await findAnime(animeId);
  const exists = await prisma.favorite.findUnique({ where: { userId_animeId: { userId: user.id, animeId } } });
  if (exists) throw new HttpError(409, "This show is already in your favorites.");
  const fav = await prisma.favorite.create({ data: { userId: user.id, animeId } });
  res.status(201).json({ animeId: fav.animeId, addedAt: fav.createdAt.getTime() });
});

usersRouter.delete("/:userId/favorites/:animeId", async (req, res) => {
  const user = await findUser(req.params.userId);
  const animeId = parse(idParam, req.params.animeId);
  const { count } = await prisma.favorite.deleteMany({ where: { userId: user.id, animeId } });
  if (count === 0) throw new HttpError(404, "This show is not in your favorites.");
  res.status(204).end();
});

// ---------- personal streaming links ----------

usersRouter.get("/:userId/stream-links", async (req, res) => {
  const user = await findUser(req.params.userId);
  const rows = await prisma.streamLink.findMany({ where: { userId: user.id }, orderBy: { id: "asc" } });
  res.json(rows.map(toApiLink));
});

usersRouter.post("/:userId/stream-links", async (req, res) => {
  const user = await findUser(req.params.userId);
  const body = parse(z.object({ animeId: z.number().int().positive(), label: linkLabel, url: linkUrl }), req.body);
  await findAnime(body.animeId);
  const link = await prisma.streamLink.create({ data: { ...body, userId: user.id } });
  res.status(201).json(toApiLink(link));
});

async function findOwnLink(userId: number, rawLinkId: unknown) {
  const id = parse(idParam, rawLinkId);
  const link = await prisma.streamLink.findUnique({ where: { id } });
  if (!link || link.userId !== userId) throw new HttpError(404, `You have no link with id ${id}.`);
  return link;
}

usersRouter.put("/:userId/stream-links/:linkId", async (req, res) => {
  const user = await findUser(req.params.userId);
  const link = await findOwnLink(user.id, req.params.linkId);
  const body = parse(z.object({ label: linkLabel.optional(), url: linkUrl.optional() }), req.body);
  const updated = await prisma.streamLink.update({
    where: { id: link.id },
    data: { label: body.label ?? link.label, url: body.url ?? link.url },
  });
  res.json(toApiLink(updated));
});

usersRouter.delete("/:userId/stream-links/:linkId", async (req, res) => {
  const user = await findUser(req.params.userId);
  const link = await findOwnLink(user.id, req.params.linkId);
  await prisma.streamLink.delete({ where: { id: link.id } });
  res.status(204).end();
});

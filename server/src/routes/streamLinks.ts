import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { HttpError, idParam, parse } from "../lib/http";
import { linkLabel, linkUrl, toApiLink } from "../lib/links";

/**
 * Shared "where to watch" links that everyone sees (the Edit links page). userId is empty.
 *   GET    /api/stream-links            all shared links
 *   POST   /api/stream-links            { animeId, label, url }
 *   PUT    /api/stream-links/:id        { label?, url? }
 *   DELETE /api/stream-links/:id
 */
export const streamLinksRouter = Router();

streamLinksRouter.get("/", async (_req, res) => {
  const rows = await prisma.streamLink.findMany({ where: { userId: null }, orderBy: [{ animeId: "asc" }, { id: "asc" }] });
  res.json(rows.map(toApiLink));
});

streamLinksRouter.post("/", async (req, res) => {
  const body = parse(z.object({ animeId: z.number().int().positive(), label: linkLabel, url: linkUrl }), req.body);
  const anime = await prisma.anime.findUnique({ where: { id: body.animeId }, select: { id: true } });
  if (!anime) throw new HttpError(404, `No anime with id ${body.animeId}.`);
  const link = await prisma.streamLink.create({ data: body });
  res.status(201).json(toApiLink(link));
});

async function findSharedLink(rawId: unknown) {
  const id = parse(idParam, rawId);
  const link = await prisma.streamLink.findUnique({ where: { id } });
  if (!link || link.userId !== null) throw new HttpError(404, `No shared link with id ${id}.`);
  return link;
}

streamLinksRouter.put("/:id", async (req, res) => {
  const link = await findSharedLink(req.params.id);
  const body = parse(z.object({ label: linkLabel.optional(), url: linkUrl.optional() }), req.body);
  const updated = await prisma.streamLink.update({
    where: { id: link.id },
    data: { label: body.label ?? link.label, url: body.url ?? link.url },
  });
  res.json(toApiLink(updated));
});

streamLinksRouter.delete("/:id", async (req, res) => {
  const link = await findSharedLink(req.params.id);
  await prisma.streamLink.delete({ where: { id: link.id } });
  res.status(204).end();
});

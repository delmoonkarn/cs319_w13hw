/**
 * ============================================================================
 * File: src/server.ts
 * Anime Tracker backend: Express RESTful API + Prisma ORM + PostgreSQL (Supabase)
 *
 *   /api/health          is the server up?
 *   /api/anime           anime catalogue (src/routes/anime.ts)
 *   /api/auth            register / login (src/routes/auth.ts)
 *   /api/users/:userId   watchlist, favorites, personal links (src/routes/users.ts)
 *   /api/stream-links    shared "where to watch" links (src/routes/streamLinks.ts)
 *   /api/team            About page (src/routes/team.ts)
 * ============================================================================
 */

import express from "express";
import cors from "cors";
import "dotenv/config";
import { prisma } from "./lib/prisma";
import { errorHandler, notFound } from "./lib/http";
import { animeRouter } from "./routes/anime";
import { authRouter } from "./routes/auth";
import { usersRouter } from "./routes/users";
import { streamLinksRouter } from "./routes/streamLinks";
import { teamRouter } from "./routes/team";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Global middleware
app.use(cors()); // lets the frontend on http://localhost:5173 call this API
app.use(express.json()); // turns JSON request bodies into req.body

app.get("/api/health", async (_req, res) => {
  const anime = await prisma.anime.count();
  res.json({ status: "ok", anime });
});

app.use("/api/anime", animeRouter);
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/stream-links", streamLinksRouter);
app.use("/api/team", teamRouter);

app.use(notFound);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`🚀 Anime Tracker backend running on http://localhost:${PORT}`);
});

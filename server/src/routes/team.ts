import { Router } from "express";
import { prisma } from "../lib/prisma";
import { HttpError } from "../lib/http";

/** GET /api/team: the team and its members, for the About page. */
export const teamRouter = Router();

teamRouter.get("/", async (_req, res) => {
  const team = await prisma.team.findFirst({
    include: { members: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } },
    orderBy: { id: "asc" },
  });
  if (!team) throw new HttpError(404, "No team in the database. Run npx prisma db seed.");
  res.json({
    name: team.name,
    members: team.members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      nickname: m.nickname,
      studentId: m.studentId,
      role: m.role,
      photo: m.photo,
    })),
  });
});

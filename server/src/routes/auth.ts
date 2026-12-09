import { Router } from "express";
import { z } from "zod";
import type { User } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { HttpError, parse } from "../lib/http";

/**
 * Simple login for this homework only: email + plain-text password, no hashing, no tokens.
 *   POST /api/auth/register   { email, password, name }  -> 201 user
 *   POST /api/auth/login      { email, password }        -> 200 user
 */
export const authRouter = Router();

/** The user without the password. */
export const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name, createdAt: u.createdAt });

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email"));

const registerBody = z.object({
  email,
  password: z.string().min(4, "Password needs at least 4 characters").max(100),
  name: z.string().trim().min(1, "Enter your name").max(50),
});

authRouter.post("/register", async (req, res) => {
  const body = parse(registerBody, req.body);
  const exists = await prisma.user.findUnique({ where: { email: body.email } });
  if (exists) throw new HttpError(409, "An account with this email already exists.");
  const user = await prisma.user.create({ data: body });
  res.status(201).json(publicUser(user));
});

const loginBody = z.object({ email, password: z.string().min(1, "Enter your password") });

authRouter.post("/login", async (req, res) => {
  const body = parse(loginBody, req.body);
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  if (!user || user.password !== body.password) throw new HttpError(401, "Wrong email or password.");
  res.json(publicUser(user));
});

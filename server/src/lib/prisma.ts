import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";

// Load DATABASE_URL from .env
dotenv.config();

// 1. Connection pool to PostgreSQL (handles many requests at once)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// 2. Wrap the pg pool in Prisma 7's driver adapter
const adapter = new PrismaPg(pool);

// 3. One PrismaClient for the whole project
export const prisma = new PrismaClient({ adapter });

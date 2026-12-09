import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  // Schema file with the tables
  schema: "prisma/schema.prisma",
  migrations: {
    // Folder that keeps the SQL migration history
    path: "prisma/migrations",
    // Runs on 'npx prisma db seed'
    seed: "npx tsx prisma/seed.ts",
  },
  datasource: {
    // Prisma CLI (migrate) uses the Supabase Session pooler, port 5432
    url: process.env["DIRECT_URL"],
  },
});

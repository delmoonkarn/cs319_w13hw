/*
  HW3: the full app schema (anime catalogue, episodes, relations, team members).
  Adds required columns to "Anime" and "StreamLink", so it needs empty tables:
  run `npx prisma migrate reset`, then `npx prisma db seed`.
*/
-- CreateEnum
CREATE TYPE "AnimeStatus" AS ENUM ('current', 'finished', 'tba', 'unreleased', 'upcoming');

-- CreateEnum
CREATE TYPE "AnimeSubtype" AS ENUM ('TV', 'movie', 'OVA', 'ONA', 'special', 'music');

-- CreateEnum
CREATE TYPE "Season" AS ENUM ('winter', 'spring', 'summer', 'fall');

-- CreateEnum
CREATE TYPE "RelationRole" AS ENUM ('prequel', 'sequel', 'parent_story', 'side_story', 'full_story', 'summary', 'alternative_setting', 'alternative_version', 'spinoff', 'adaptation', 'character', 'other');

-- AlterTable
ALTER TABLE "Anime" DROP COLUMN "posterUrl",
DROP COLUMN "title",
DROP COLUMN "titleJa",
ADD COLUMN     "ageRating" TEXT,
ADD COLUMN     "ageRatingGuide" TEXT,
ADD COLUMN     "canonicalTitle" TEXT NOT NULL,
ADD COLUMN     "coverImage" TEXT,
ADD COLUMN     "endDate" DATE,
ADD COLUMN     "episodeLength" INTEGER,
ADD COLUMN     "favoritesCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "nextRelease" TIMESTAMP(3),
ADD COLUMN     "popularityRank" INTEGER,
ADD COLUMN     "posterLarge" TEXT,
ADD COLUMN     "posterMedium" TEXT,
ADD COLUMN     "posterSmall" TEXT,
ADD COLUMN     "ratingRank" INTEGER,
ADD COLUMN     "season" "Season",
ADD COLUMN     "seasonYear" INTEGER,
ADD COLUMN     "titleEn" TEXT,
ADD COLUMN     "titleEnJp" TEXT,
ADD COLUMN     "titleJaJp" TEXT,
ADD COLUMN     "trendingRank" INTEGER,
ADD COLUMN     "userCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "youtubeVideoId" TEXT,
DROP COLUMN "subtype",
ADD COLUMN     "subtype" "AnimeSubtype" NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "AnimeStatus" NOT NULL;

-- AlterTable
ALTER TABLE "StreamLink" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "label" SET DATA TYPE VARCHAR(40);

-- CreateTable
CREATE TABLE "Team" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Member" (
    "id" SERIAL NOT NULL,
    "teamId" INTEGER NOT NULL,
    "fullName" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "photo" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Episode" (
    "id" SERIAL NOT NULL,
    "animeId" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "airdate" DATE,

    CONSTRAINT "Episode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimeRelation" (
    "id" SERIAL NOT NULL,
    "sourceId" INTEGER NOT NULL,
    "destinationId" INTEGER NOT NULL,
    "role" "RelationRole" NOT NULL,

    CONSTRAINT "AnimeRelation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Team_name_key" ON "Team"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Member_studentId_key" ON "Member"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "Episode_animeId_number_key" ON "Episode"("animeId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "AnimeRelation_sourceId_destinationId_key" ON "AnimeRelation"("sourceId", "destinationId");

-- CreateIndex
CREATE INDEX "Anime_seasonYear_season_idx" ON "Anime"("seasonYear", "season");

-- CreateIndex
CREATE INDEX "Anime_status_idx" ON "Anime"("status");

-- CreateIndex
CREATE INDEX "StreamLink_animeId_idx" ON "StreamLink"("animeId");

-- AddForeignKey
ALTER TABLE "Member" ADD CONSTRAINT "Member_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Episode" ADD CONSTRAINT "Episode_animeId_fkey" FOREIGN KEY ("animeId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimeRelation" ADD CONSTRAINT "AnimeRelation_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimeRelation" ADD CONSTRAINT "AnimeRelation_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "Anime"("id") ON DELETE CASCADE ON UPDATE CASCADE;


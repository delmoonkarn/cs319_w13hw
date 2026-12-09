import type { Anime, Episode } from "@prisma/client";

// Database rows -> the JSON the frontend reads (client/src/types/anime.ts)

/** DATE column -> "YYYY-MM-DD" */
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function toApiAnime(a: Anime) {
  const poster = { small: a.posterSmall, medium: a.posterMedium, large: a.posterLarge };
  return {
    id: a.id,
    canonicalTitle: a.canonicalTitle,
    titles: { en: a.titleEn, en_jp: a.titleEnJp, ja_jp: a.titleJaJp },
    synopsis: a.synopsis,
    /** Percentage as a string with 2 decimals, e.g. "84.41" */
    averageRating: a.averageRating === null ? null : a.averageRating.toFixed(2),
    userCount: a.userCount,
    episodeCount: a.episodeCount,
    episodeLength: a.episodeLength,
    status: a.status,
    subtype: a.subtype,
    startDate: day(a.startDate),
    endDate: day(a.endDate),
    season: a.season,
    seasonYear: a.seasonYear,
    nextRelease: a.nextRelease ? a.nextRelease.toISOString() : null,
    ageRating: a.ageRating,
    ageRatingGuide: a.ageRatingGuide,
    posterImage: a.posterSmall || a.posterMedium || a.posterLarge ? poster : null,
    coverImage: a.coverImage ? { large: a.coverImage } : null,
    youtubeVideoId: a.youtubeVideoId,
    popularityRank: a.popularityRank,
    trendingRank: a.trendingRank,
  };
}

export function toApiEpisode(e: Episode) {
  return { id: e.id, number: e.number, airdate: day(e.airdate) };
}

/** A list response: `{ items, total }` */
export const page = <T>(items: T[], total = items.length) => ({ items, total });

// Shapes of the JSON our backend sends (server/src/lib/serialize.ts).
// The anime data was exported once from Kitsu and now lives in our own database.

// ---------- anime ----------

/** `current` = airing now. `tba`/`unreleased`/`upcoming` have not aired yet. */
export type AnimeStatus = 'current' | 'finished' | 'tba' | 'unreleased' | 'upcoming';
export type AgeRating = 'G' | 'PG' | 'R' | 'R18';
export type AnimeSubtype = 'ONA' | 'OVA' | 'TV' | 'movie' | 'music' | 'special';

export interface ImageSet {
  small?: string | null;
  medium?: string | null;
  large?: string | null;
  original?: string | null;
}

export interface AnimeAttributes {
  canonicalTitle: string;
  /** en = English, en_jp = romaji, ja_jp = Japanese */
  titles: Record<string, string | null>;
  synopsis: string | null;
  /** Percentage as a string, e.g. "84.41". null when nobody has rated it. */
  averageRating: string | null;
  /** null while a show is airing and its length is unknown. */
  episodeCount: number | null;
  episodeLength: number | null;
  status: AnimeStatus;
  /** "YYYY-MM-DD" */
  startDate: string | null;
  endDate: string | null;
  /** ISO timestamp of the next episode, rarely filled in. */
  nextRelease: string | null;
  ageRating: AgeRating | null;
  ageRatingGuide: string | null;
  subtype: AnimeSubtype;
  posterImage: ImageSet | null;
  coverImage: ImageSet | null;
  youtubeVideoId: string | null;
  popularityRank: number | null;
}

// ---------- episodes ----------

/** Future episodes can exist as placeholders with airdate null. */
export interface EpisodeAttributes {
  /** Absolute episode number across the whole show (1-based). */
  number: number | null;
  /** "YYYY-MM-DD" */
  airdate: string | null;
}

/** Attributes plus the numeric id. */
export type Flat<A> = A & { id: number };

export type Anime = Flat<AnimeAttributes>;
export type Episode = Flat<EpisodeAttributes>;

// ---------- relations ----------

/** How the related show relates to this one. */
export type RelationRole =
  | 'prequel'
  | 'sequel'
  | 'parent_story'
  | 'side_story'
  | 'full_story'
  | 'summary'
  | 'alternative_setting'
  | 'alternative_version'
  | 'spinoff'
  | 'adaptation'
  | 'character'
  | 'other';

export interface RelatedAnime {
  role: RelationRole;
  anime: Anime;
}

/** A list response from the backend: `{ items, total }`. */
export interface Page<T> {
  items: T[];
  /** How many match in total (can be more than `items` when the list is limited). */
  total: number | null;
}

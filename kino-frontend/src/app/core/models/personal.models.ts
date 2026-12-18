import { MediaItemType } from './watchlist.models';
import { MediaType } from './media-card.dto';

/** What a favorite/rating row points at, mirroring the backend save target. */
export interface PersonalTarget {
  mediaType: MediaItemType;
  tmdbId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
}

export interface FavoriteEntryDto {
  id: number;
  itemType: MediaItemType;
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  rating: number | null;
  addedAt: string;
  detailId: number;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

export interface RatingEntryDto {
  id: number;
  itemType: MediaItemType;
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  rating: number | null;
  /** The user's own score, 1–10. */
  score: number;
  ratedAt: string;
  detailId: number;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

/** A stable key for one target, matching the watchlist key scheme. */
export function personalKey(target: PersonalTarget): string {
  return target.mediaType === 'EPISODE'
    ? `EPISODE:${target.tmdbId}:${target.seasonNumber}:${target.episodeNumber}`
    : `${target.mediaType}:${target.tmdbId}`;
}

/** Scores are 1–10; the UI shows 5 half-stars (score / 2). */
export function toStars(score: number | null | undefined): number {
  return score == null ? 0 : score / 2;
}

/** Converts a star amount (e.g. 3.5) to the nearest 1–10 score, clamped to the scale. */
export function toScore(stars: number): number {
  return Math.min(10, Math.max(1, Math.round(stars * 2)));
}

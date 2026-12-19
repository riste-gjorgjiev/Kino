import { MediaItemType } from './watchlist.models';

/** One of the four profile pin slots. Null detail fields represent an empty slot. */
export interface PinnedFavoriteDto {
  slotPosition: number;
  favoriteItemId: number | null;
  itemType: Extract<MediaItemType, 'MOVIE' | 'TV'> | null;
  mediaType: 'MOVIE' | 'TV' | null;
  tmdbId: number | null;
  detailId: number | null;
  title: string | null;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  releaseYear: number | null;
}

/** Canonical private-profile aggregate. averageStars is already display-ready. */
export interface ProfileSummaryDto {
  watchlistCount: number;
  likesCount: number;
  ratingsCount: number;
  reviewsCount: number;
  watchedCount: number;
  watchedThisYearCount: number;
  /** Display-ready 0.5–5.0 average, or null when the member has no ratings. */
  averageStars: number | null;
  /** Raw 1–10 score buckets; keys are the JSON strings "1" through "10". */
  ratingDistribution: Record<string, number>;
  /** Exactly four entries, including empty slots. */
  pinnedFavorites: PinnedFavoriteDto[];
}

export type ProfileTab =
  | 'profile'
  | 'watched'
  | 'diary'
  | 'reviews'
  | 'watchlist'
  | 'likes'
  | 'lists'
  | 'network'
  /** Legacy query aliases accepted by the profile router. */
  | 'favorites'
  | 'ratings'
  | 'overview';

export type EnabledProfileTab = Exclude<
  ProfileTab,
  'watchlist' | 'lists' | 'network' | 'favorites' | 'ratings' | 'overview'
>;

export function emptyPinnedFavorite(slotPosition: number): PinnedFavoriteDto {
  return {
    slotPosition,
    favoriteItemId: null,
    itemType: null,
    mediaType: null,
    tmdbId: null,
    detailId: null,
    title: null,
    subtitle: null,
    posterUrl: null,
    releaseDate: null,
    releaseYear: null,
  };
}

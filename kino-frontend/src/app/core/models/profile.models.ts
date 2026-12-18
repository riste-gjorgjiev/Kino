export interface ProfileSummaryDto {
  watchlistCount: number;
  favoriteCount: number;
  ratingCount: number;
  reviewCount: number;
  /** Average of the user's own 1–10 scores, or null when they have none. */
  averageScore: number | null;
}

export type ProfileTab = 'watchlist' | 'favorites' | 'ratings' | 'reviews';

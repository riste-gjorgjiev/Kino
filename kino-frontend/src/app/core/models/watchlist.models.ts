import { MediaType } from './media-card.dto';

/** What a watchlist row points at. Mirrors the backend MediaItemType enum. */
export type MediaItemType = 'MOVIE' | 'TV' | 'EPISODE';

export interface MediaSnapshot {
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  rating: number | null;
}

/** The caller's relationship to a title; null for anonymous visitors. */
export interface PersonalState {
  inWatchlist: boolean;
  favorite: boolean;
  /** The user's own score, 1–10, or null when unrated. */
  rating: number | null;
  /** Current watched marker; historical diary rows are counted separately. */
  watched: boolean;
  /** Number of REVIEW + WATCH diary entries for this target. */
  logCount: number;
}

export interface WatchlistEntryDto {
  id: number;
  itemType: MediaItemType;
  /** TV for episodes, so existing media cards can render the row. */
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  rating: number | null;
  addedAt: string;
  /** Id to link to: the movie/TV id, or the parent show id for an episode. */
  detailId: number;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

/** What the client asks to save. Episodes carry their season/episode numbers. */
export interface WatchlistTarget {
  mediaType: MediaItemType;
  tmdbId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
}

export function watchlistKey(target: WatchlistTarget): string {
  return target.mediaType === 'EPISODE'
    ? `EPISODE:${target.tmdbId}:${target.seasonNumber}:${target.episodeNumber}`
    : `${target.mediaType}:${target.tmdbId}`;
}

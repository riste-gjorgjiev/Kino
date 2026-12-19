import { MediaItemType, MediaSnapshot, PersonalState } from './watchlist.models';
import { PersonalTarget } from './personal.models';

export interface WatchedState {
  watched: boolean;
  logCount: number;
}

export interface WatchedEntryDto {
  id: number;
  itemType: MediaItemType;
  mediaType: 'MOVIE' | 'TV';
  tmdbId: number;
  detailId: number;
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  rating: number | null;
  watchedOn: string | null;
  watchedAt: string;
  seasonNumber: number | null;
  episodeNumber: number | null;
  /** True when the current target has at least one textual REVIEW entry. */
  hasReview: boolean;
  personal?: PersonalState | null;
  snapshot?: MediaSnapshot;
}

export interface WatchedListParams {
  mediaType?: MediaItemType;
  minRating?: number;
  decade?: number | string;
  sortBy?: 'recent' | 'title' | 'releaseDate' | 'rating';
  sortOrder?: 'asc' | 'desc';
  page?: number;
}

export type WatchedTarget = PersonalTarget;

export type WatchedCheckMediaType = 'MOVIE' | 'TV';

export interface WatchedCheckRequest {
  mediaType: WatchedCheckMediaType;
  tmdbIds: number[];
}

export interface WatchedCheckResponse {
  mediaType: WatchedCheckMediaType;
  watchedTmdbIds: number[];
}

import { MediaItemType } from './watchlist.models';
import { MediaType } from './media-card.dto';

/** One entry in a title's review log. */
export interface ReviewDto {
  id: number;
  itemType: MediaItemType;
  mediaType: MediaType;
  tmdbId: number;
  authorId: number | null;
  authorDisplayName: string;
  body: string;
  /** Optional 1–10 score retained for edit forms and compatibility. */
  score: number | null;
  /** Optional display-ready 0.5–5.0 score added in S5. */
  ratingStars?: number | null;
  /** The date the title was watched (YYYY-MM-DD). */
  watchedOn: string;
  rewatch: boolean;
  createdAt: string;
  updatedAt: string;
  mine: boolean;
  detailId: number;
  seasonNumber: number | null;
  episodeNumber: number | null;
  entryType?: 'REVIEW' | 'WATCH';
  /** Snapshot metadata supplied by private review and diary reads. */
  title: string | null;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  releaseYear: number | null;
  /** Current Like state, not the state at the time the entry was written. */
  liked?: boolean | null;
}

export interface ReviewSummary {
  count: number;
  averageScore: number | null;
}

export interface ReviewPageDto {
  page: number;
  totalPages: number;
  totalResults: number;
  items: ReviewDto[];
  summary: ReviewSummary;
}

/** What the client sends to create or edit an entry. */
export interface SaveReviewRequest {
  mediaType: MediaItemType;
  tmdbId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  body: string;
  score: number | null;
  /** YYYY-MM-DD; omit to let the server use today. */
  watchedOn: string | null;
  rewatch: boolean;
}

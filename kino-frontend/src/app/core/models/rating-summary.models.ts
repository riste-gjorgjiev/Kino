import { MediaType } from './media-card.dto';

/** Public community aggregate for one exact movie/TV target (never an episode). */
export interface RatingSummaryTarget {
  mediaType: Exclude<MediaType, 'PERSON'>;
  tmdbId: number;
}

export interface RatingSummaryDto {
  /** Community average on the 0.5–5.0 scale; null when there are no ratings. */
  averageStars: number | null;
  totalRatings: number;
  /** Exact-target REVIEW + WATCH diary events, not current watched markers. */
  totalWatches: number;
  totalLikes: number;
  /** JSON object keys are the stored integer scores 1–10 (0.5–5.0 stars). */
  distribution: Record<string, number>;
}

export interface RatingSummaryState {
  data: RatingSummaryDto | null;
  loading: boolean;
  error: string;
  stale: boolean;
}

export function ratingSummaryKey(target: RatingSummaryTarget): string {
  return `${target.mediaType}:${target.tmdbId}`;
}

export function normalizeRatingSummary(summary: RatingSummaryDto): RatingSummaryDto {
  const distribution: Record<string, number> = {};
  for (let score = 1; score <= 10; score++) {
    distribution[String(score)] = Math.max(0, Number(summary.distribution?.[String(score)] ?? 0));
  }
  return {
    averageStars: summary.averageStars == null ? null : Number(summary.averageStars),
    totalRatings: Math.max(0, Number(summary.totalRatings ?? 0)),
    totalWatches: Math.max(0, Number(summary.totalWatches ?? 0)),
    totalLikes: Math.max(0, Number(summary.totalLikes ?? 0)),
    distribution,
  };
}

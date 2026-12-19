import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { RatingSummaryDto } from '../../core/models/rating-summary.models';
import { ProfileSummaryDto } from '../../core/models/profile.models';

interface RatingBucket {
  score: number;
  stars: number;
  label: string;
  count: number;
  height: number;
}

let nextHistogramId = 0;

/** Read-only community or personal ten-bucket rating histogram. */
@Component({
  selector: 'app-ratings-histogram',
  standalone: true,
  templateUrl: './ratings-histogram.component.html',
  styleUrl: './ratings-histogram.component.css',
})
export class RatingsHistogramComponent {
  /** Existing community DTO input, retained for title detail pages. */
  @Input() summary: RatingSummaryDto | null = null;
  /** Canonical personal profile input. */
  @Input() personalSummary: ProfileSummaryDto | null = null;
  @Input() variant: 'community' | 'personal' = 'community';
  /** Alias for callers that prefer mode="personal". */
  @Input() mode: 'community' | 'personal' = 'community';
  /** Boolean shorthand retained for simple personal call sites. */
  @Input() personal = false;
  @Input() ratingDistribution: Record<string, number> | null | undefined = undefined;
  @Input() distribution: Record<string, number> | null | undefined = undefined;
  @Input() ratingsCount: number | null | undefined = undefined;
  @Input() totalRatings: number | null | undefined = undefined;
  /** Display-ready 0.5–5.0 value; never divided by two here. */
  @Input() averageStars: number | null | undefined = undefined;
  @Input() title: string | null = null;
  @Input() loading = false;
  @Input() error = '';
  @Input() emptyText: string | null = null;
  @Input() showSecondaryStats: boolean | null = null;
  @Output() retry = new EventEmitter<void>();

  readonly id = `ratings-histogram-${++nextHistogramId}`;
  readonly activeBucket = signal<number | null>(null);
  readonly scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  get isPersonal(): boolean {
    return this.variant === 'personal' || this.mode === 'personal' || this.personal
      || this.personalSummary !== null || this.ratingDistribution !== undefined
      || this.distribution !== undefined || this.ratingsCount !== undefined
      || this.totalRatings !== undefined || this.averageStars !== undefined;
  }

  get hasData(): boolean {
    if (!this.isPersonal) return this.summary !== null;
    return this.personalSummary !== null || this.ratingDistribution != null
      || this.distribution != null || this.ratingsCount != null || this.totalRatings != null
      || this.averageStars !== undefined;
  }

  get headingText(): string {
    return this.title ?? (this.isPersonal ? 'Your ratings' : 'Community ratings');
  }

  get loadingMessage(): string {
    return this.isPersonal ? 'Loading your ratings…' : 'Loading community ratings…';
  }

  get emptyMessage(): string {
    return this.emptyText ?? (this.isPersonal ? 'No personal ratings yet' : 'No Kino ratings yet');
  }

  get chartLabel(): string {
    return this.isPersonal ? 'Personal rating distribution' : 'Community rating distribution';
  }

  get averageValue(): number | null {
    if (this.personalSummary) return this.personalSummary.averageStars;
    if (this.averageStars !== undefined) return this.averageStars;
    return this.isPersonal ? null : this.summary?.averageStars ?? null;
  }

  get totalValue(): number {
    if (this.personalSummary) return this.personalSummary.ratingsCount;
    if (this.ratingsCount !== undefined) return this.ratingsCount ?? 0;
    if (this.totalRatings !== undefined) return this.totalRatings ?? 0;
    return this.isPersonal ? 0 : this.summary?.totalRatings ?? 0;
  }

  get averageLabel(): string {
    const average = this.averageValue;
    return average == null ? '—' : average.toFixed(1);
  }

  get averageDescription(): string {
    const average = this.averageValue;
    const owner = this.isPersonal ? 'personal' : 'community';
    return average == null
      ? `No ${owner} average rating yet`
      : `Average ${owner} rating: ${average.toFixed(1)} out of 5 stars`;
  }

  get showCommunityStats(): boolean {
    return !this.isPersonal && this.showSecondaryStats !== false && this.summary !== null;
  }

  get buckets(): RatingBucket[] {
    const counts = this.scores.map(score => this.countFor(score));
    const maximum = Math.max(0, ...counts);
    return this.scores.map((score, index) => {
      const stars = score / 2;
      const count = counts[index];
      const starLabel = Number.isInteger(stars) ? String(stars) : stars.toFixed(1);
      return {
        score,
        stars,
        label: `${starLabel}★`,
        count,
        height: maximum > 0 ? (count / maximum) * 100 : 0,
      };
    });
  }

  countLabel(count: number): string {
    return `${count} ${count === 1 ? 'rating' : 'ratings'}`;
  }

  bucketDescription(bucket: RatingBucket): string {
    const starLabel = `${bucket.stars} ${bucket.stars === 1 ? 'star' : 'stars'}`;
    return `${starLabel}: ${this.countLabel(bucket.count)}`;
  }

  tooltipId(score: number): string {
    return `${this.id}-tooltip-${score}`;
  }

  showTooltip(score: number): void {
    this.activeBucket.set(score);
  }

  hideTooltip(score: number): void {
    if (this.activeBucket() === score) this.activeBucket.set(null);
  }

  private countFor(score: number): number {
    const distribution = this.personalSummary?.ratingDistribution
      ?? this.ratingDistribution ?? this.distribution ?? this.summary?.distribution;
    const value = Number(distribution?.[String(score)] ?? 0);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }
}

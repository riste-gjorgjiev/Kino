import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { RatingSummaryDto } from '../../core/models/rating-summary.models';

interface RatingBucket {
  score: number;
  stars: number;
  label: string;
  count: number;
  /** Percentage of the tallest bucket, before the CSS baseline minimum is applied. */
  height: number;
}

let nextHistogramId = 0;

/** Public, read-only community rating summary. The parent owns loading and retries. */
@Component({
  selector: 'app-ratings-histogram',
  standalone: true,
  templateUrl: './ratings-histogram.component.html',
  styleUrl: './ratings-histogram.component.css',
})
export class RatingsHistogramComponent {
  @Input() summary: RatingSummaryDto | null = null;
  @Input() loading = false;
  @Input() error = '';
  @Output() retry = new EventEmitter<void>();

  readonly id = `ratings-histogram-${++nextHistogramId}`;
  readonly activeBucket = signal<number | null>(null);
  readonly scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  /** Always expose all ten score buckets, including buckets missing from the DTO. */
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

  get averageLabel(): string {
    const average = this.summary?.averageStars;
    return average == null ? '—' : average.toFixed(1);
  }

  get averageDescription(): string {
    const average = this.summary?.averageStars;
    return average == null
      ? 'No community average rating yet'
      : `Average community rating: ${average.toFixed(1)} out of 5 stars`;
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
    const value = Number(this.summary?.distribution?.[String(score)] ?? 0);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }
}

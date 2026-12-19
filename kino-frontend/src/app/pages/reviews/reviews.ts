import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KinoApiService } from '../../kino-api.service';
import { RecentReviewDto } from '../../core/models/browse.models';
import { toStars } from '../../core/models/personal.models';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

/** Public, cross-user feed of the latest reviews. Bodies stay on each title's page. */
@Component({
  selector: 'app-reviews',
  imports: [RouterLink, SkeletonLoaderComponent, EmptyStateComponent],
  templateUrl: './reviews.html',
  styleUrl: './reviews.css',
})
export class Reviews implements OnInit {
  items: RecentReviewDto[] = [];
  loading = true;
  error = '';

  private readonly api = inject(KinoApiService);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.api.recentReviews().subscribe({
      next: items => {
        this.items = items;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.error = 'Failed to load public reviews. Please try again.';
      },
    });
  }

  link(item: RecentReviewDto): unknown[] {
    return item.mediaType === 'MOVIE'
      ? ['/movies/details', item.detailId]
      : ['/tv/details', item.detailId];
  }

  queryParams(item: RecentReviewDto): Record<string, number> {
    if (item.itemType === 'EPISODE' && item.seasonNumber !== null && item.episodeNumber !== null) {
      return { seasonNumber: item.seasonNumber, episodeNumber: item.episodeNumber };
    }
    return {};
  }

  typeLabel(item: RecentReviewDto): string {
    if (item.itemType === 'EPISODE') return 'Episode';
    return item.mediaType === 'MOVIE' ? 'Film' : 'Show';
  }

  episodeCode(item: RecentReviewDto): string {
    if (item.seasonNumber === null || item.episodeNumber === null) return '';
    return `S${item.seasonNumber} E${item.episodeNumber}`;
  }

  year(item: RecentReviewDto): string {
    return item.releaseDate?.slice(0, 4) ?? '';
  }

  scoreValue(item: RecentReviewDto): string {
    return toStars(item.score).toFixed(1);
  }

  reviewedOn(item: RecentReviewDto): string {
    if (!item.createdAt) return '';
    const parsed = new Date(item.createdAt);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
}

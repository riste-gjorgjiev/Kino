import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KinoApiService } from '../../kino-api.service';
import { HomeActivityDto } from '../../core/models/home.models';
import { toStars } from '../../core/models/personal.models';
import { LogModalService } from '../../core/logs/log-modal.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

/** A member's recent ratings and reviews, newest first. */
@Component({
  selector: 'app-activity',
  imports: [RouterLink, EmptyStateComponent],
  templateUrl: './activity.html',
  styleUrl: './activity.css',
})
export class Activity implements OnInit {
  items: HomeActivityDto[] = [];
  loading = true;
  error = '';

  private readonly api = inject(KinoApiService);
  private readonly logModal = inject(LogModalService);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.api.homeActivity().subscribe({
      next: items => {
        this.items = items;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.error = 'Failed to load your activity. Please try again.';
      },
    });
  }

  openLog(): void {
    this.logModal.openBlank();
  }

  link(item: HomeActivityDto): unknown[] {
    return item.mediaType === 'MOVIE'
      ? ['/movies/details', item.detailId]
      : ['/tv/details', item.detailId];
  }

  queryParams(item: HomeActivityDto): Record<string, number> {
    if (item.itemType === 'EPISODE' && item.seasonNumber !== null && item.episodeNumber !== null) {
      return { seasonNumber: item.seasonNumber, episodeNumber: item.episodeNumber };
    }
    return {};
  }

  title(item: HomeActivityDto): string {
    return item.subtitle ? `${item.title} · ${item.subtitle}` : item.title;
  }

  typeLabel(item: HomeActivityDto): string {
    if (item.itemType === 'EPISODE') return 'Episode';
    return item.mediaType === 'MOVIE' ? 'Film' : 'Show';
  }

  actionLabel(item: HomeActivityDto): string {
    return item.activityType === 'RATING' ? 'Rated' : 'Reviewed';
  }

  scoreLabel(item: HomeActivityDto): string | null {
    return item.score == null ? null : `${toStars(item.score).toFixed(1)} ★`;
  }

  year(item: HomeActivityDto): string {
    return item.releaseDate?.slice(0, 4) ?? '';
  }

  activityDate(item: HomeActivityDto): string {
    if (!item.activityAt) return '';
    const parsed = new Date(item.activityAt);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
}

import { Component, Input, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { KinoApiService } from '../../../kino-api.service';
import { UserDto } from '../../../core/models/auth.models';
import { HomeActivityDto } from '../../../core/models/home.models';
import { MediaCardDto } from '../../../core/models/media-card.dto';
import { toStars } from '../../../core/models/personal.models';
import { LogModalService } from '../../../core/logs/log-modal.service';
import { MediaCarouselComponent } from '../../../shared/media-carousel/media-carousel.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';

@Component({
  selector: 'app-member-home',
  imports: [RouterLink, MediaCarouselComponent, SkeletonLoaderComponent, EmptyStateComponent],
  templateUrl: './member-home.html',
  styleUrl: './member-home.css',
})
export class MemberHomeComponent implements OnInit {
  @Input({ required: true }) user!: UserDto;

  private readonly logModal = inject(LogModalService);

  movies: MediaCardDto[] = [];
  shows: MediaCardDto[] = [];
  activity: HomeActivityDto[] = [];

  loadingTrending = true;
  trendingError = '';
  loadingActivity = true;
  activityError = '';

  constructor(private readonly api: KinoApiService) {}

  ngOnInit(): void {
    this.loadTrending();
    this.loadActivity();
  }

  openLog(): void {
    this.logModal.openBlank();
  }

  loadTrending(): void {
    this.loadingTrending = true;
    this.trendingError = '';
    forkJoin({
      movies: this.api.trendingMovies('week', 1),
      shows: this.api.trendingTv('week', 1),
    }).subscribe({
      next: ({ movies, shows }) => {
        this.movies = movies.items.slice(0, 6);
        this.shows = shows.items.slice(0, 6);
        this.loadingTrending = false;
      },
      error: () => {
        this.trendingError = 'Failed to load this week’s popular titles.';
        this.loadingTrending = false;
      },
    });
  }

  loadActivity(): void {
    this.loadingActivity = true;
    this.activityError = '';
    this.api.homeActivity().subscribe({
      next: activity => {
        this.activity = activity.slice(0, 6);
        this.loadingActivity = false;
      },
      error: () => {
        this.activityError = 'Failed to load your recent activity.';
        this.loadingActivity = false;
      },
    });
  }

  activityLink(item: HomeActivityDto): unknown[] {
    return item.mediaType === 'MOVIE'
      ? ['/movies/details', item.detailId]
      : ['/tv/details', item.detailId];
  }

  activityTypeLabel(item: HomeActivityDto): string {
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
}

import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { MediaDetailsDto } from '../../core/models/media-details-dto';
import { KinoApiService } from '../../kino-api.service';
import { MediaCarouselComponent } from '../../shared/media-carousel/media-carousel.component';
import { TrailerModalComponent } from '../../shared/trailer-modal/trailer-modal.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { toHighResBackdropUrl } from '../../shared/utils/tmdb-image';

@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    MediaCarouselComponent,
    TrailerModalComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
  ],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  movies: MediaCardDto[] = [];
  tv: MediaCardDto[] = [];
  hero?: MediaDetailsDto;

  loading = true;
  heroLoading = false;
  error = '';
  selectedVideoKey: string | null = null;

  constructor(private api: KinoApiService) {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.hero = undefined;
    this.selectedVideoKey = null;

    forkJoin({
      movies: this.api.trendingMovies('day', 1),
      tv: this.api.trendingTv('day', 1),
    }).subscribe({
      next: ({ movies, tv }) => {
        this.movies = (movies.items ?? []).slice(0, 20);
        this.tv = (tv.items ?? []).slice(0, 20);
        this.loading = false;
        this.loadHero();
      },
      error: () => {
        this.error = 'Failed to load trending content.';
        this.loading = false;
        this.heroLoading = false;
      },
    });
  }

  get heroLink(): any[] {
    if (!this.hero) return ['/'];
    return this.hero.mediaType === 'MOVIE'
      ? ['/movies/details', this.hero.id]
      : ['/tv/details', this.hero.id];
  }

  get heroYear(): string {
    return this.hero?.date?.slice(0, 4) || '—';
  }

  get heroRating(): string {
    return this.hero?.rating?.toFixed(1) || 'N/A';
  }

  get heroBackdropUrl(): string | null {
    return toHighResBackdropUrl(this.hero?.backdropUrl);
  }

  get trailerKey(): string | null {
    const videos = this.hero?.videos ?? [];
    const trailer = videos.find(video => video.type === 'Trailer' && video.site === 'YouTube')
      ?? videos.find(video => video.site === 'YouTube');
    return trailer?.key ?? null;
  }

  watchTrailer(): void {
    if (this.trailerKey) this.selectedVideoKey = this.trailerKey;
  }

  closeTrailer(): void {
    this.selectedVideoKey = null;
  }

  private loadHero(): void {
    const featured = this.movies[0] ?? this.tv[0];
    if (!featured) {
      this.heroLoading = false;
      return;
    }

    this.heroLoading = true;
    const request = featured.mediaType === 'MOVIE'
      ? this.api.detailsMovie(featured.id)
      : this.api.detailsTv(featured.id);

    request.subscribe({
      next: details => {
        this.hero = details;
        this.heroLoading = false;
      },
      error: () => {
        // Trending cards remain usable if the optional hero enrichment fails.
        this.heroLoading = false;
      },
    });
  }
}

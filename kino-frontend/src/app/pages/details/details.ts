import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { KinoApiService } from '../../kino-api.service';
import { MediaDetailsDto } from '../../core/models/media-details-dto';
import { CrewDto } from '../../core/models/crew-dto';
import { PersonalTarget, personalKey } from '../../core/models/personal.models';
import { MediaSnapshot, PersonalState } from '../../core/models/watchlist.models';
import { RatingSummaryState, RatingSummaryTarget } from '../../core/models/rating-summary.models';
import { RatingSummaryService } from '../../core/ratings/rating-summary.service';
import { PersonalService } from '../../core/personal/personal.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { LogSavedEvent } from '../../core/models/log.models';
import { toHighResBackdropUrl } from '../../shared/utils/tmdb-image';
import { VideoSectionComponent } from '../../shared/video-section/video-section.component';
import { TrailerModalComponent } from '../../shared/trailer-modal/trailer-modal.component';
import { MediaCarouselComponent } from '../../shared/media-carousel/media-carousel.component';
import { SeasonEpisodeGuideComponent } from '../../shared/season-episode-guide/season-episode-guide.component';
import { ReviewSectionComponent } from '../../shared/review-section/review-section.component';
import { SkeletonLoaderComponent } from '../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { DetailActionPanelComponent } from '../../shared/detail-action-panel/detail-action-panel.component';
import { RatingsHistogramComponent } from '../../shared/ratings-histogram/ratings-histogram.component';
import { DetailMetadataTabsComponent } from '../../shared/detail-metadata-tabs/detail-metadata-tabs.component';

const EMPTY_SUMMARY: RatingSummaryState = { data: null, loading: false, error: '', stale: false };

@Component({
  selector: 'app-details',
  standalone: true,
  imports: [
    RouterLink,
    VideoSectionComponent,
    TrailerModalComponent,
    MediaCarouselComponent,
    SeasonEpisodeGuideComponent,
    ReviewSectionComponent,
    SkeletonLoaderComponent,
    EmptyStateComponent,
    DetailActionPanelComponent,
    RatingsHistogramComponent,
    DetailMetadataTabsComponent,
  ],
  templateUrl: './details.html',
  styleUrl: './details.css',
})
export class Details implements OnInit, OnDestroy {
  data?: MediaDetailsDto;
  loading = true;
  error = '';
  selectedVideoKey: string | null = null;

  private readonly auth = inject(AuthService);
  private readonly logModal = inject(LogModalService);
  private readonly personalService = inject(PersonalService);
  private readonly summaries = inject(RatingSummaryService);
  protected readonly isAuthenticated = this.auth.isAuthenticated;

  private readonly sub = new Subscription();
  private detailsRequest?: Subscription;
  private summaryRequest?: Subscription;
  private loadedRouteKey = '';
  private summaryTarget: RatingSummaryTarget | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly api: KinoApiService,
  ) {}

  ngOnInit(): void {
    this.sub.add(this.logModal.saved.subscribe(event => this.onLogSaved(event)));
    this.sub.add(this.router.events.pipe(filter(event => event instanceof NavigationEnd)).subscribe(() => this.load()));
    this.load();
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  get returnUrl(): string {
    return this.router.url;
  }

  get heroBackdropUrl(): string | null {
    return toHighResBackdropUrl(this.data?.backdropUrl);
  }

  get trailerKey(): string | null {
    const videos = this.data?.videos ?? [];
    const trailer = videos.find(video => video.type === 'Trailer' && video.site === 'YouTube')
      ?? videos.find(video => video.site === 'YouTube');
    return trailer?.key ?? null;
  }

  get initialSeasonNumber(): number | null {
    return queryNumber(this.route.snapshot.queryParamMap?.get('seasonNumber') ?? null, 0);
  }

  get initialEpisodeNumber(): number | null {
    return queryNumber(this.route.snapshot.queryParamMap?.get('episodeNumber') ?? null, 1);
  }

  summaryState(): RatingSummaryState {
    return this.summaryTarget ? this.summaries.state(this.summaryTarget) : { ...EMPTY_SUMMARY };
  }

  shareUrl(media: MediaDetailsDto): string {
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    return `${origin}/${media.mediaType === 'MOVIE' ? 'movies' : 'tv'}/details/${media.id}`;
  }

  targetForMedia(media: MediaDetailsDto): PersonalTarget {
    return media.mediaType === 'MOVIE'
      ? { mediaType: 'MOVIE', tmdbId: media.id }
      : { mediaType: 'TV', tmdbId: media.id };
  }

  snapshotForMedia(media: MediaDetailsDto): MediaSnapshot {
    return {
      title: media.title,
      subtitle: null,
      posterUrl: media.posterUrl,
      releaseDate: media.date,
      rating: media.rating,
    };
  }

  credits(role: 'Director' | 'Creator'): CrewDto[] {
    return this.data?.crew?.find(group => group.role === role)?.members ?? [];
  }

  formatRating(rating: number | null): string {
    return rating == null ? 'N/A' : rating.toFixed(1);
  }

  formatYear(date: string | null): string {
    return date?.slice(0, 4) || '—';
  }

  formatRuntime(minutes: number | null, mediaType: MediaDetailsDto['mediaType']): string {
    if (minutes == null || minutes <= 0) return '';
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    const value = hours > 0 ? `${hours}h${remainder ? ` ${remainder}m` : ''}` : `${remainder}m`;
    return mediaType === 'TV' ? `${value}/episode` : value;
  }

  onPlayVideo(key: string): void {
    this.selectedVideoKey = key;
  }

  watchTrailer(): void {
    if (this.trailerKey) this.selectedVideoKey = this.trailerKey;
  }

  onCloseModal(): void {
    this.selectedVideoKey = null;
  }

  onPersonalChanged(personal: PersonalState): void {
    if (this.data) this.data.personal = personal;
  }

  retryHydration(target: PersonalTarget): void {
    this.sub.add(this.personalService.hydrateMany([target]).subscribe());
  }

  retrySummary(): void {
    if (!this.summaryTarget) return;
    this.summaryRequest?.unsubscribe();
    this.summaryRequest = this.summaries.load(this.summaryTarget).subscribe({ error: () => undefined });
    this.sub.add(this.summaryRequest);
  }

  onReviewsMutated(): void {
    if (!this.data) return;
    const target = this.targetForMedia(this.data);
    this.summaries.invalidate(target);
    this.sub.add(this.personalService.rehydrate(target).subscribe());
  }

  load(force = false): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const isMovie = this.router.url.startsWith('/movies');
    const routeKey = `${isMovie ? 'MOVIE' : 'TV'}:${id}`;
    if (!force && routeKey === this.loadedRouteKey) return;

    if (!Number.isInteger(id) || id <= 0) {
      this.error = 'Invalid ID';
      this.loading = false;
      return;
    }

    this.loadedRouteKey = routeKey;
    this.loading = true;
    this.error = '';
    this.data = undefined;
    this.selectedVideoKey = null;
    this.summaryTarget = { mediaType: isMovie ? 'MOVIE' : 'TV', tmdbId: id };
    this.detailsRequest?.unsubscribe();
    this.summaryRequest?.unsubscribe();
    this.retrySummary();

    const request = isMovie ? this.api.detailsMovie(id) : this.api.detailsTv(id);
    const sessionGeneration = this.personalService.generation;
    this.detailsRequest = request.subscribe({
      next: response => {
        if (sessionGeneration !== this.personalService.generation) return;
        if (this.isAuthenticated() && response.personal == null) this.auth.clearSession();
        this.data = response;
        this.loading = false;
        if (this.isAuthenticated() && response.personal != null) {
          const target = this.targetForMedia(response);
          this.personalService.seed(target, response.personal);
          this.retryHydration(target);
        }
      },
      error: error => {
        if (sessionGeneration !== this.personalService.generation) return;
        console.error(error);
        this.error = 'Failed to load details';
        this.loading = false;
      },
    });
    this.sub.add(this.detailsRequest);
  }

  private onLogSaved(event: LogSavedEvent): void {
    if (!this.data) return;
    const current = this.targetForMedia(this.data);
    if (personalKey(current) !== personalKey(event.target)) return;
    // LogService already applied and revalidates the shared state/row ids.
    this.data.personal = event.result.personal;
  }
}

function queryNumber(value: string | null, minimum = 1): number | null {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : null;
}

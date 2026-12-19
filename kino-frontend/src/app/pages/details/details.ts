import {Component, OnDestroy, OnInit, inject} from '@angular/core';
import {AuthService} from '../../core/auth/auth.service';
import {RouterLink} from '@angular/router';
import {MediaDetailsDto} from '../../core/models/media-details-dto';
import {ActivatedRoute, NavigationEnd, Router} from '@angular/router';
import {KinoApiService} from '../../kino-api.service';
import {filter, Subscription} from 'rxjs';
import {VideoSectionComponent} from '../../shared/video-section/video-section.component';
import {TrailerModalComponent} from '../../shared/trailer-modal/trailer-modal.component';
import {MediaCarouselComponent} from '../../shared/media-carousel/media-carousel.component';
import {KeywordSectionComponent} from '../../shared/keyword-section/keyword-section.component';
import {SeasonEpisodeGuideComponent} from '../../shared/season-episode-guide/season-episode-guide.component';
import {WatchlistButtonComponent} from '../../shared/watchlist-button/watchlist-button.component';
import {FavoriteButtonComponent} from '../../shared/favorite-button/favorite-button.component';
import {StarRatingComponent} from '../../shared/star-rating/star-rating.component';
import {ReviewSectionComponent} from '../../shared/review-section/review-section.component';
import {SkeletonLoaderComponent} from '../../shared/components/skeleton-loader/skeleton-loader.component';
import {EmptyStateComponent} from '../../shared/components/empty-state/empty-state.component';
import { toHighResBackdropUrl } from '../../shared/utils/tmdb-image';
import { CarouselScrollbarComponent } from '../../shared/carousel-scrollbar/carousel-scrollbar.component';
import { WatchedButtonComponent } from '../../shared/watched-button/watched-button.component';
import { LogModalService } from '../../core/logs/log-modal.service';
import { PersonalService } from '../../core/personal/personal.service';
import { WatchlistService } from '../../core/watchlist/watchlist.service';
import { PersonalTarget, personalKey } from '../../core/models/personal.models';
import { MediaSnapshot, PersonalState } from '../../core/models/watchlist.models';

@Component({
  selector: 'app-details',
  standalone: true,
  imports: [RouterLink, VideoSectionComponent, TrailerModalComponent, MediaCarouselComponent, KeywordSectionComponent, SeasonEpisodeGuideComponent, WatchlistButtonComponent, FavoriteButtonComponent, StarRatingComponent, ReviewSectionComponent, SkeletonLoaderComponent, EmptyStateComponent, CarouselScrollbarComponent, WatchedButtonComponent],
  templateUrl: './details.html',
  styleUrl: './details.css',
})
export class Details implements OnInit, OnDestroy{
  data?: MediaDetailsDto;
  loading = true;
  error = '';
  selectedVideoKey: string | null = null;
  private readonly auth = inject(AuthService);
  private readonly logModal = inject(LogModalService);
  private readonly personalService = inject(PersonalService);
  private readonly watchlistService = inject(WatchlistService);
  protected readonly isAuthenticated = this.auth.isAuthenticated;

  private sub = new Subscription();

  constructor(private route: ActivatedRoute, private router: Router, private api: KinoApiService) {}

  ngOnInit() {
    this.sub.add(this.logModal.saved.subscribe(event => this.onLogSaved(event)));
    this.sub.add(this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe(() => this.load())
    );
    this.load()
  }

  ngOnDestroy() {
    this.sub.unsubscribe();
  }

  get returnUrl(): string {
    return this.router.url;
  }

  onPlayVideo(key: string) {
    this.selectedVideoKey = key;
  }

  onCloseModal() {
    this.selectedVideoKey = null;
  }

  get trailerKey(): string | null {
    const videos = this.data?.videos ?? [];
    const trailer = videos.find(video => video.type === 'Trailer' && video.site === 'YouTube')
      ?? videos.find(video => video.site === 'YouTube');
    return trailer?.key ?? null;
  }

  watchTrailer(): void {
    if (this.trailerKey) this.selectedVideoKey = this.trailerKey;
  }

  formatRating(rating: number | null): string {
    return rating == null ? 'N/A' : rating.toFixed(1);
  }

  formatYear(date: string | null): string {
    return date?.slice(0, 4) || '—';
  }

  get heroBackdropUrl(): string | null {
    return toHighResBackdropUrl(this.data?.backdropUrl);
  }

  get initialSeasonNumber(): number | null {
    return queryNumber(this.route.snapshot.queryParamMap?.get('seasonNumber') ?? null, 0);
  }

  get initialEpisodeNumber(): number | null {
    return queryNumber(this.route.snapshot.queryParamMap?.get('episodeNumber') ?? null, 1);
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

  openLog(): void {
    if (!this.data) return;
    this.logModal.open({
      target: this.targetForMedia(this.data),
      snapshot: this.snapshotForMedia(this.data),
      personal: this.data.personal ?? null,
    });
  }

  patchPersonal(patch: Partial<PersonalState>): void {
    if (!this.data) return;
    const current = this.data.personal ?? {
      inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0,
    };
    this.data.personal = { ...current, ...patch };
  }

  onRatingChanged(score: number | null): void {
    if (!this.data) return;
    const target = this.targetForMedia(this.data);
    this.patchPersonal(score == null ? { rating: null } : {
      rating: score,
      watched: true,
      inWatchlist: false,
    });
    this.personalService.patch(target, this.data.personal ?? {});
    if (score != null) this.watchlistService.loadCount();
  }

  private onLogSaved(event: { target: PersonalTarget; result: { target: PersonalTarget; personal: PersonalState } }): void {
    if (!this.data) return;
    const current = this.targetForMedia(this.data);
    if (personalKey(current) !== personalKey(event.target)) return;
    this.data.personal = event.result.personal;
    this.personalService.seed(current, event.result.personal);
  }

  load() {
    const id = Number(this.route.snapshot.paramMap.get('id'))
    const isMovie = this.router.url.startsWith('/movies');

    if (!id){
      this.error = 'Invalid ID'
      this.loading = false;
      return;
    }
    this.loading = true;
    this.error = '';
    this.data = undefined;

    const req = isMovie ? this.api.detailsMovie(id) : this.api.detailsTv(id);

    this.sub.add(
      req.subscribe({
        next: res => {
          // A non-null personal object is returned for every valid viewer. If the
          // API says anonymous while local storage claims a session, the token is stale.
          if (this.isAuthenticated() && res.personal == null) {
            this.auth.clearSession();
          }
          this.data = res;
          this.personalService.seed(this.targetForMedia(res), res.personal);
          this.loading = false;
        },
        error: err => {
          console.error(err)
          this.error = 'Failed to load details'
          this.loading = false;
        },
      })
    );
  }
}

function queryNumber(value: string | null, minimum = 1): number | null {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : null;
}



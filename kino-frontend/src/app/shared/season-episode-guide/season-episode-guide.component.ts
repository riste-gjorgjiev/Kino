import { Component, DestroyRef, Input, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { KinoApiService } from '../../kino-api.service';
import { SeasonDto } from '../../core/models/season-dto';
import { SeasonDetailsDto } from '../../core/models/season-details-dto';
import { EpisodeDto } from '../../core/models/episode-dto';
import { WatchlistService } from '../../core/watchlist/watchlist.service';
import { WatchlistButtonComponent } from '../watchlist-button/watchlist-button.component';
import { FavoriteButtonComponent } from '../favorite-button/favorite-button.component';
import { StarRatingComponent } from '../star-rating/star-rating.component';
import { FavoriteService } from '../../core/favorites/favorite.service';
import { RatingService } from '../../core/ratings/rating.service';
import { AuthService } from '../../core/auth/auth.service';
import { WatchedButtonComponent } from '../watched-button/watched-button.component';
import { WatchedService } from '../../core/watched/watched.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';
import { personalKey } from '../../core/models/personal.models';
import { PersonalState } from '../../core/models/watchlist.models';

@Component({
  selector: 'app-season-episode-guide',
  standalone: true,
  imports: [WatchlistButtonComponent, FavoriteButtonComponent, StarRatingComponent, WatchedButtonComponent],
  templateUrl: './season-episode-guide.component.html',
  styleUrl: './season-episode-guide.component.css'
})
export class SeasonEpisodeGuideComponent implements OnInit {
  @Input({ required: true }) tvId!: number;
  @Input() initialSeasonNumber: number | null = null;
  @Input() initialEpisodeNumber: number | null = null;
  @Input() showTitle = '';

  seasons: SeasonDto[] = [];
  selectedSeasonNumber: number | null = null;
  season: SeasonDetailsDto | null = null;

  loadingSeasons = true;
  loadingSeason = false;
  error = '';

  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  protected readonly isAuthenticated = this.auth.isAuthenticated;
  private readonly watchlist = inject(WatchlistService);
  private readonly favorites = inject(FavoriteService);
  private readonly ratings = inject(RatingService);
  private readonly watched = inject(WatchedService);
  private readonly logModal = inject(LogModalService);
  private readonly personalService = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);

  /** Saved keys change over time, so saved-ness is recomputed when they do. */
  readonly savedKeys = this.watchlist.savedKeys;

  isEpisodeSaved(episode: EpisodeDto): boolean {
    const seasonNumber = this.season?.seasonNumber ?? this.selectedSeasonNumber;
    if (seasonNumber == null || episode.episodeNumber == null) return false;
    // Read the signal so the template re-evaluates when the set changes.
    this.savedKeys();
    return this.watchlist.isSaved({
      mediaType: 'EPISODE',
      tmdbId: this.tvId,
      seasonNumber,
      episodeNumber: episode.episodeNumber,
    });
  }

  isEpisodeFavorite(episode: EpisodeDto): boolean {
    return this.favorites.isFavorite(this.episodeTarget(episode));
  }

  episodeScore(episode: EpisodeDto): number | null {
    return this.ratings.score(this.episodeTarget(episode));
  }

  isEpisodeWatched(episode: EpisodeDto): boolean {
    return this.watched.isWatched(this.episodeTarget(episode));
  }

  episodeLogCount(episode: EpisodeDto): number {
    return this.watched.logCount(this.episodeTarget(episode));
  }

  isHydrated(episode: EpisodeDto): boolean {
    return this.personalService.status(this.episodeTarget(episode)) === 'loaded';
  }

  isBusy(episode: EpisodeDto): boolean {
    return this.actions.isPending(this.episodeTarget(episode));
  }

  hydrationError(): string {
    const episode = this.season?.episodes.find(item =>
      this.personalService.status(this.episodeTarget(item)) === 'error');
    return episode ? this.personalService.hydrationError(this.episodeTarget(episode)) : '';
  }

  retryHydration(): void {
    if (!this.season) return;
    this.hydrateEpisodes(this.season.episodes);
  }

  openEpisodeLog(episode: EpisodeDto): void {
    const target = this.episodeTarget(episode);
    if (this.actions.isPending(target)) return;
    const episodeName = episode.name || 'Untitled episode';
    this.logModal.open({
      target,
      snapshot: {
        title: this.showTitle ? `${this.showTitle} — ${episodeName}` : episodeName,
        subtitle: this.episodeCode(episode),
        posterUrl: episode.stillUrl,
        releaseDate: episode.airDate,
        rating: episode.rating,
      },
      personal: this.personalService.state(target) ?? episode.personal ?? null,
    });
  }

  patchEpisodePersonal(episode: EpisodeDto, patch: Partial<PersonalState>): void {
    const current = episode.personal ?? {
      inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0,
    };
    episode.personal = { ...current, ...patch };
    this.personalService.patch(this.episodeTarget(episode), episode.personal);
  }

  onEpisodeRatingChanged(episode: EpisodeDto, score: number | null): void {
    this.patchEpisodePersonal(episode, score == null ? { rating: null } : {
      rating: score, watched: true, inWatchlist: false,
    });
    if (score != null) this.watchlist.loadCount();
  }

  episodeTarget(episode: EpisodeDto) {
    return {
      mediaType: 'EPISODE' as const,
      tmdbId: this.tvId,
      seasonNumber: this.season?.seasonNumber ?? this.selectedSeasonNumber,
      episodeNumber: episode.episodeNumber,
    };
  }


  constructor(private api: KinoApiService) {
    this.logModal.saved.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      const episode = this.season?.episodes.find(item => {
        const target = this.episodeTarget(item);
        return personalKey(target) === personalKey(event.target);
      });
      // LogService owns shared-state reconciliation and post-log ID hydration.
      if (episode) episode.personal = event.result.personal;
    });
  }

  ngOnInit(): void {
    this.loadSeasons();
  }

  loadSeasons(): void {
    this.loadingSeasons = true;
    this.error = '';

    this.api.tvSeasons(this.tvId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: seasons => {
          this.seasons = seasons ?? [];
          this.loadingSeasons = false;

          if (this.seasons.length === 0) {
            this.selectedSeasonNumber = null;
            this.season = null;
            return;
          }

          const preferred =
            this.seasons.find(season => season.seasonNumber === this.initialSeasonNumber)
            ?? this.seasons.find(season => season.seasonNumber > 0)
            ?? this.seasons[0];
          this.selectSeason(preferred.seasonNumber);
        },
        error: err => {
          console.error(err);
          this.error = 'Failed to load seasons.';
          this.loadingSeasons = false;
        }
      });
  }

  onSeasonChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    this.selectSeason(value);
  }

  selectSeason(seasonNumber: number): void {
    if (this.selectedSeasonNumber === seasonNumber && this.season) {
      return;
    }
    this.selectedSeasonNumber = seasonNumber;
    this.loadSeason(seasonNumber);
  }

  loadSeason(seasonNumber: number): void {
    this.loadingSeason = true;
    this.error = '';

    this.api.tvSeasonDetails(this.tvId, seasonNumber)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: season => {
          if (this.selectedSeasonNumber !== seasonNumber) {
            return;
          }
          this.season = season;
          for (const episode of season.episodes) {
            this.personalService.seed(this.episodeTarget(episode), episode.personal);
          }
          this.hydrateEpisodes(season.episodes);
          this.loadingSeason = false;
        },
        error: err => {
          console.error(err);
          if (this.selectedSeasonNumber !== seasonNumber) {
            return;
          }
          this.error = 'Failed to load episodes.';
          this.loadingSeason = false;
        }
      });
  }

  private hydrateEpisodes(episodes: EpisodeDto[]): void {
    this.personalService.hydrateMany(episodes.map(episode => this.episodeTarget(episode)))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe();
  }

  retry(): void {
    if (this.seasons.length === 0) {
      this.loadSeasons();
      return;
    }
    if (this.selectedSeasonNumber != null) {
      this.loadSeason(this.selectedSeasonNumber);
    }
  }

  seasonLabel(season: SeasonDto): string {
    if (season.seasonNumber === 0) {
      return season.name ? `Specials · ${season.name}` : 'Specials';
    }
    const base = `Season ${season.seasonNumber}`;
    if (season.episodeCount != null) {
      return `${base} · ${season.episodeCount} episodes`;
    }
    return base;
  }

  isInitialEpisode(episode: EpisodeDto): boolean {
    return this.initialEpisodeNumber !== null
      && (episode.seasonNumber ?? this.selectedSeasonNumber) === this.initialSeasonNumber
      && episode.episodeNumber === this.initialEpisodeNumber;
  }

  episodeDomId(episode: EpisodeDto): string {
    return `episode-${episode.seasonNumber ?? this.selectedSeasonNumber ?? 0}-${episode.episodeNumber}`;
  }

  episodeCode(episode: EpisodeDto): string {
    const seasonNumber = (episode.seasonNumber ?? this.selectedSeasonNumber ?? 0)
      .toString()
      .padStart(2, '0');
    const episodeNumber = episode.episodeNumber.toString().padStart(2, '0');
    return `S${seasonNumber}E${episodeNumber}`;
  }

  episodeRating(rating: number | null): string {
    return rating == null ? '' : rating.toFixed(1);
  }

  episodeDate(date: string | null): string {
    if (!date) return '';
    const parsed = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
    if (Number.isNaN(parsed.getTime())) return date.slice(0, 4);
    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
}

import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KinoApiService } from '../../../kino-api.service';
import { HomeLandingDto } from '../../../core/models/home.models';
import { MediaCardComponent } from '../../../shared/media-card/media-card.component';
import { SkeletonLoaderComponent } from '../../../shared/components/skeleton-loader/skeleton-loader.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { toHighResBackdropUrl } from '../../../shared/utils/tmdb-image';

interface LandingFeature {
  icon: string;
  title: string;
  description: string;
}

@Component({
  selector: 'app-guest-landing',
  imports: [RouterLink, MediaCardComponent, SkeletonLoaderComponent, EmptyStateComponent],
  templateUrl: './guest-landing.html',
  styleUrl: './guest-landing.css',
})
export class GuestLandingComponent implements OnInit {
  landing: HomeLandingDto | null = null;
  loading = true;
  error = '';

  readonly features: LandingFeature[] = [
    {
      icon: '✓',
      title: 'Keep a Watchlist',
      description: 'Save films, series, and individual episodes to watch next.',
    },
    {
      icon: '◷',
      title: 'Log & Diary',
      description: 'Record every watch and rewatch with exact dates.',
    },
    {
      icon: '★',
      title: 'Rate with Half-Stars',
      description: 'Build a personal 0.5–5.0 star archive and see your rating spread.',
    },
    {
      icon: '♥',
      title: 'Favorite & Showcase',
      description: 'Heart the titles you love and pin your Top 4 to your profile.',
    },
    {
      icon: '✎',
      title: 'Write Reviews',
      description: 'Capture reactions and revisit them anytime.',
    },
    {
      icon: '▣',
      title: 'Track TV Seasons & Episodes',
      description: 'Rate and save down to the individual episode.',
    },
  ];

  constructor(private readonly api: KinoApiService) {}

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.api.homeLanding().subscribe({
      next: landing => {
        this.landing = landing;
        this.loading = false;
      },
      error: () => {
        this.error = 'Failed to load the latest popular titles. Please try again.';
        this.loading = false;
      },
    });
  }

  get heroBackdropUrl(): string | null {
    return toHighResBackdropUrl(this.landing?.hero?.backdropUrl);
  }

  get heroBackdropStyle(): string | null {
    const url = this.heroBackdropUrl;
    return url ? `url("${url}")` : null;
  }

  get heroLink(): unknown[] {
    const hero = this.landing?.hero;
    if (!hero) return ['/'];
    if (hero.mediaType === 'MOVIE') return ['/movies/details', hero.id];
    if (hero.mediaType === 'TV') return ['/tv/details', hero.id];
    return ['/person', hero.id];
  }

  get directorCredit(): string {
    return this.landing?.hero?.directors.join(', ') ?? '';
  }
}

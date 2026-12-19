import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { returnUrlQuery } from './core/auth/return-url';
import { WatchlistService } from './core/watchlist/watchlist.service';
import { FavoriteService } from './core/favorites/favorite.service';
import { RatingService } from './core/ratings/rating.service';
import { BrandLogoComponent } from './shared/components/brand-logo/brand-logo.component';
import { SearchAutocompleteComponent } from './shared/search-autocomplete/search-autocomplete.component';
import { LogModalComponent } from './shared/log-modal/log-modal.component';
import { PersonalService } from './core/personal/personal.service';
import { WatchedService } from './core/watched/watched.service';
import { LogModalService } from './core/logs/log-modal.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, RouterLinkActive, BrandLogoComponent, SearchAutocompleteComponent, LogModalComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('Kino');

  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly watchlist = inject(WatchlistService);
  private readonly favorites = inject(FavoriteService);
  private readonly ratings = inject(RatingService);
  private readonly personal = inject(PersonalService);
  private readonly watched = inject(WatchedService);
  private readonly logModal = inject(LogModalService);

  protected readonly user = this.auth.user;
  protected readonly isAuthenticated = this.auth.isAuthenticated;
  protected readonly activeUser = computed(() => this.isAuthenticated() ? this.user() : null);
  protected readonly watchlistCount = this.watchlist.count;

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly authQueryParams = computed(() => returnUrlQuery(this.currentUrl()));
  protected readonly overlayNav = computed(() => this.currentUrl() === '/' && !this.activeUser());
  protected readonly inMovies = computed(() => /^\/(films|movies)(\/|$)/.test(this.currentUrl()));
  protected readonly inTv = computed(() => /^\/(shows|tv)(\/|$)/.test(this.currentUrl()));

  constructor() {
    // Saved titles belong to a user: forget them when the session ends.
    this.auth.sessionCleared.subscribe(() => {
      this.watchlist.reset();
      this.favorites.reset();
      this.ratings.reset();
      this.personal.reset();
      this.watched.reset();
      this.logModal.reset();
    });

    // Seed the nav count for an existing session and refresh it at each new session.
    this.refreshCountIfSignedIn();
    this.auth.sessionStarted.subscribe(() => this.watchlist.loadCount());
  }

  private refreshCountIfSignedIn(): void {
    if (this.auth.isAuthenticated() && !this.watchlist.countLoaded()) {
      this.watchlist.loadCount();
    }
  }

  protected signOut(): void {
    this.auth.logout();
    void this.router.navigate(['/']);
  }
}

import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { WatchlistService } from './core/watchlist/watchlist.service';
import { FavoriteService } from './core/favorites/favorite.service';
import { RatingService } from './core/ratings/rating.service';
import { BrandLogoComponent } from './shared/components/brand-logo/brand-logo.component';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, RouterLinkActive, BrandLogoComponent],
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

  protected readonly user = this.auth.user;

  /** Badge on the Watchlist links; hidden while zero. */
  protected readonly watchlistCount = this.watchlist.count;

  constructor() {
    // Saved titles belong to a user: forget them when the session ends.
    this.auth.sessionCleared.subscribe(() => {
      this.watchlist.reset();
      this.favorites.reset();
      this.ratings.reset();
    });

    // Seed the nav count for an existing session (including one restored on reload),
    // and refresh it whenever a new session starts. A one-shot check rather than an
    // effect: later refreshes (after saving or removing) must not be skipped.
    this.refreshCountIfSignedIn();
    this.auth.sessionStarted.subscribe(() => this.watchlist.loadCount());
  }

  private refreshCountIfSignedIn(): void {
    if (this.auth.isAuthenticated() && !this.watchlist.countLoaded()) {
      this.watchlist.loadCount();
    }
  }
  protected readonly isAuthenticated = this.auth.isAuthenticated;
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly inMovies = computed(() => /^\/movies(\/|$)/.test(this.currentUrl()));
  protected readonly inTv = computed(() => /^\/tv(\/|$)/.test(this.currentUrl()));

  protected signOut(): void {
    this.auth.logout();
    void this.router.navigate(['/']);
  }
}

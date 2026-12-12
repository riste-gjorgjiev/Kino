import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { AuthService } from './core/auth/auth.service';
import { WatchlistService } from './core/watchlist/watchlist.service';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet, RouterLinkActive],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('Kino');

  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly watchlist = inject(WatchlistService);

  protected readonly user = this.auth.user;

  constructor() {
    // Saved titles belong to a user: forget them when the session ends.
    this.auth.sessionCleared.subscribe(() => this.watchlist.reset());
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

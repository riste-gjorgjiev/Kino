import { Component, ElementRef, HostListener, OnDestroy, ViewChild, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { Subscription, filter, map } from 'rxjs';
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
export class App implements OnDestroy {
  protected readonly title = signal('Kino');
  protected readonly accountOpen = signal(false);
  protected readonly accountMenuId = 'account-navigation-menu';
  private readonly subscriptions = new Subscription();

  @ViewChild('accountTrigger') private accountTrigger?: ElementRef<HTMLButtonElement>;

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
  protected readonly currentYear = new Date().getFullYear();

  constructor() {
    let lastPath = this.router.url.split('?')[0];
    this.subscriptions.add(this.router.events.pipe(
      filter(event => event instanceof NavigationEnd),
    ).subscribe(event => {
      this.closeAccountMenu(false);
      // New pages start at the top; in-page filter and pagination query changes keep their place.
      const path = event.urlAfterRedirects.split('?')[0];
      if (path !== lastPath) {
        lastPath = path;
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      }
    }));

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

  protected toggleAccountMenu(event?: Event): void {
    event?.stopPropagation();
    this.accountOpen.update(open => !open);
  }

  protected closeAccountMenu(restoreFocus = false): void {
    const wasOpen = this.accountOpen();
    this.accountOpen.set(false);
    if (restoreFocus && wasOpen) this.accountTrigger?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.accountOpen()) this.closeAccountMenu(true);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.accountOpen()) return;
    const target = event.target as Element | null;
    if (target?.closest('.account-dropdown')) return;
    this.closeAccountMenu(false);
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  protected signOut(): void {
    this.closeAccountMenu(false);
    this.auth.logout();
    void this.router.navigate(['/']);
  }

  protected openLog(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: returnUrlQuery(this.currentUrl()) });
      return;
    }
    this.logModal.openBlank();
  }
}

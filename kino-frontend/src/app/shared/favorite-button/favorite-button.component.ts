import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { FavoriteService } from '../../core/favorites/favorite.service';
import { describeError } from '../../core/forms/describe-error';
import { PersonalTarget } from '../../core/models/personal.models';

/**
 * Heart toggle for one title. Mirrors the watchlist button: optimistic flip,
 * revert on error, anonymous visitors sent to sign in and brought back.
 */
@Component({
  selector: 'app-favorite-button',
  imports: [NgClass],
  templateUrl: './favorite-button.component.html',
  styleUrl: './favorite-button.component.css',
})
export class FavoriteButtonComponent implements OnInit {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() initialFavorite = false;
  @Input() compact = false;

  private readonly auth = inject(AuthService);
  private readonly favorites = inject(FavoriteService);
  private readonly router = inject(Router);

  readonly favorite = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.favorite.set(this.initialFavorite);
    if (this.initialFavorite) {
      this.favorites.seed(this.target, true);
    }
  }

  toggle(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.busy()) return;

    const next = !this.favorite();
    this.error.set('');
    this.busy.set(true);
    this.favorite.set(next);

    const request: Observable<unknown> = next
      ? this.favorites.add(this.target)
      : this.favorites.remove(this.target);

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.favorites.loadCount();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.favorite.set(!next);
        this.error.set(describeError(error, 'Could not update your favorites. Please try again.'));
      },
    });
  }

  ariaLabel(): string {
    return this.favorite() ? 'Remove from favorites' : 'Add to favorites';
  }
}

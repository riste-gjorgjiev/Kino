import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { WatchlistService } from '../../core/watchlist/watchlist.service';
import { describeError } from '../../core/forms/describe-error';
import { WatchlistTarget } from '../../core/models/watchlist.models';

/**
 * Save/unsave toggle for one title. Optimistically flips, reverts on error.
 * Anonymous visitors are sent to sign in and brought back afterwards.
 */
@Component({
  selector: 'app-watchlist-button',
  imports: [NgClass],
  templateUrl: './watchlist-button.component.html',
  styleUrl: './watchlist-button.component.css',
})
export class WatchlistButtonComponent implements OnInit {
  /** The title this button saves. */
  @Input({ required: true }) target!: WatchlistTarget;
  /** Whether the backend already says it is saved (details response). */
  @Input() initialSaved = false;
  /** Visual variant: a full button or a compact icon-sized one for episode rows. */
  @Input() compact = false;

  private readonly auth = inject(AuthService);
  private readonly watchlist = inject(WatchlistService);
  private readonly router = inject(Router);

  readonly saved = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.saved.set(this.initialSaved);
    if (this.initialSaved) {
      this.watchlist.seed(this.target, true);
    }
  }

  toggle(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.busy()) return;

    const next = !this.saved();
    this.error.set('');
    this.busy.set(true);
    this.saved.set(next);

    const request: Observable<unknown> = next
      ? this.watchlist.add(this.target)
      : this.watchlist.remove(this.target);

    request.subscribe({
      next: () => {
        this.busy.set(false);
        this.initialSaved = next;
        this.saved.set(next);
        this.watchlist.loadCount();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.saved.set(!next);
        if (!next) {
          // Removing without a known row id is a legitimate local-only no-op.
          this.watchlist.seed(this.target, true);
        }
        this.error.set(describeError(error, 'Could not update your watchlist. Please try again.'));
      },
    });
  }

  label(): string {
    return this.saved() ? 'In watchlist' : 'Add to watchlist';
  }

  ariaLabel(): string {
    return this.saved() ? 'Remove from watchlist' : 'Add to watchlist';
  }
}

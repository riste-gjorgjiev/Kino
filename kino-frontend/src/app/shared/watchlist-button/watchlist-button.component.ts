import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { describeError } from '../../core/forms/describe-error';
import { PersonalState, WatchlistTarget } from '../../core/models/watchlist.models';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';

/** Save/unsave toggle backed by shared hydrated state and row ids. */
@Component({
  selector: 'app-watchlist-button',
  imports: [NgClass],
  templateUrl: './watchlist-button.component.html',
  styleUrl: './watchlist-button.component.css',
})
export class WatchlistButtonComponent {
  @Input({ required: true }) target!: WatchlistTarget;
  @Input() initialSaved = false;
  @Input() compact = false;
  @Input() disabled = false;
  @Output() changed = new EventEmitter<Partial<PersonalState>>();

  private readonly auth = inject(AuthService);
  private readonly personal = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);
  private readonly router = inject(Router);

  readonly saved = computed(() => {
    if (!this.target) return this.initialSaved;
    return this.personal.state(this.target)?.inWatchlist ?? this.initialSaved;
  });
  readonly busy = computed(() => this.target ? this.actions.isPending(this.target) : false);
  readonly error = signal('');

  toggle(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.disabled || this.busy()) return;

    this.error.set('');
    this.actions.toggleWatchlist(this.target).subscribe({
      next: () => this.changed.emit({ inWatchlist: this.saved() }),
      error: (error: unknown) => this.error.set(describeError(error, 'Could not update your watchlist. Please try again.')),
    });
  }

  label(): string {
    return this.saved() ? 'In watchlist' : 'Add to watchlist';
  }

  ariaLabel(): string {
    return this.saved() ? 'Remove from watchlist' : 'Add to watchlist';
  }
}

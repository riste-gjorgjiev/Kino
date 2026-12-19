import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { describeError } from '../../core/forms/describe-error';
import { PersonalTarget } from '../../core/models/personal.models';
import { PersonalState } from '../../core/models/watchlist.models';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';

/** Heart toggle backed by the same keyed state as detail panels and poster cards. */
@Component({
  selector: 'app-favorite-button',
  imports: [NgClass],
  templateUrl: './favorite-button.component.html',
  styleUrl: './favorite-button.component.css',
})
export class FavoriteButtonComponent {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() initialFavorite = false;
  @Input() compact = false;
  @Input() disabled = false;
  @Output() changed = new EventEmitter<Partial<PersonalState>>();

  private readonly auth = inject(AuthService);
  private readonly personal = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);
  private readonly router = inject(Router);

  readonly favorite = computed(() => {
    if (!this.target) return this.initialFavorite;
    return this.personal.state(this.target)?.favorite ?? this.initialFavorite;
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
    this.actions.toggleFavorite(this.target).subscribe({
      next: () => this.changed.emit({ favorite: this.favorite() }),
      error: (error: unknown) => this.error.set(describeError(error, 'Could not update your favorites. Please try again.')),
    });
  }

  ariaLabel(): string {
    return this.favorite() ? 'Remove from favorites' : 'Add to favorites';
  }
}

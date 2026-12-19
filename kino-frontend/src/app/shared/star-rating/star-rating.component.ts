import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { describeError } from '../../core/forms/describe-error';
import { PersonalTarget, toStars } from '../../core/models/personal.models';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';

/** One clickable half of a star: `value` is the score (1–10) that half stands for. */
interface StarHalf {
  star: number;
  value: number;
  side: 'left' | 'right';
}

/** Five stars with ten half-step buttons and an explicit clear action. */
@Component({
  selector: 'app-star-rating',
  templateUrl: './star-rating.component.html',
  styleUrl: './star-rating.component.css',
})
export class StarRatingComponent {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() initialScore: number | null = null;
  @Input() disabled = false;
  /** Tighter stars for narrow right-hand action rails. */
  @Input() compact = false;
  @Output() ratingChanged = new EventEmitter<number | null>();

  readonly stars = [1, 2, 3, 4, 5];
  readonly halves = this.stars.flatMap(star => [
    { star, value: star * 2 - 1, side: 'left' },
    { star, value: star * 2, side: 'right' },
  ] as StarHalf[]);

  private readonly auth = inject(AuthService);
  private readonly personal = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);
  private readonly router = inject(Router);

  readonly score = computed(() => {
    if (!this.target) return this.initialScore;
    const state = this.personal.state(this.target);
    return state ? state.rating : this.initialScore;
  });
  readonly busy = computed(() => this.target ? this.actions.isPending(this.target) : false);
  readonly hover = signal<number | null>(null);
  readonly error = signal('');

  starFill(star: number): number {
    const stars = toStars(this.hover() ?? this.score());
    return Math.min(1, Math.max(0, stars - (star - 1)));
  }

  label(): string {
    const shown = toStars(this.hover() ?? this.score());
    return shown === 0 ? 'Not rated' : `${shown} of 5 stars`;
  }

  preview(value: number): void {
    if (!this.disabled && !this.busy()) this.hover.set(value);
  }

  leave(): void {
    this.hover.set(null);
  }

  select(value: number): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.disabled || this.busy()) return;
    if (this.score() === value) {
      this.clear();
      return;
    }

    this.error.set('');
    this.actions.rate(this.target, value).subscribe({
      next: () => this.ratingChanged.emit(value),
      error: (error: unknown) => this.error.set(describeError(error, 'Could not save your rating. Please try again.')),
    });
  }

  clear(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.disabled || this.busy() || this.score() == null) return;
    this.error.set('');
    this.actions.clearRating(this.target).subscribe({
      next: () => this.ratingChanged.emit(null),
      error: (error: unknown) => this.error.set(describeError(error, 'Could not clear your rating. Please try again.')),
    });
  }
}

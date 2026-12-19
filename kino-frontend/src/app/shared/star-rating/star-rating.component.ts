import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { RatingService } from '../../core/ratings/rating.service';
import { describeError } from '../../core/forms/describe-error';
import { PersonalTarget, toScore, toStars } from '../../core/models/personal.models';

/** One clickable half of a star: `value` is the score (1–10) that half stands for. */
interface StarHalf {
  star: number;
  value: number;
  /** Left half or right half of the star. */
  side: 'left' | 'right';
}

/**
 * Five-half-star rating control. The backend stores a 1–10 score; this control only
 * translates. Clicking the half that is already chosen clears the rating.
 */
@Component({
  selector: 'app-star-rating',
  templateUrl: './star-rating.component.html',
  styleUrl: './star-rating.component.css',
})
export class StarRatingComponent implements OnInit {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() initialScore: number | null = null;
  @Output() ratingChanged = new EventEmitter<number | null>();

  /** Five stars; each exposes its lower and upper half as separate buttons. */
  readonly stars = [1, 2, 3, 4, 5];
  readonly halves = this.stars.flatMap(
    star => [
      { star, value: star * 2 - 1, side: 'left' },
      { star, value: star * 2, side: 'right' },
    ] as StarHalf[],
  );

  private readonly auth = inject(AuthService);
  private readonly ratings = inject(RatingService);
  private readonly router = inject(Router);

  readonly score = signal<number | null>(null);
  /** Score under the pointer/focus, for the preview fill. */
  readonly hover = signal<number | null>(null);
  readonly error = signal('');

  ngOnInit(): void {
    this.score.set(this.initialScore);
    if (this.initialScore != null) {
      this.ratings.seed(this.target, this.initialScore);
    }
  }

  /** Filled portion of a star in stars (0, 0.5 or 1), from preview or stored score. */
  starFill(star: number): number {
    const stars = toStars(this.hover() ?? this.score());
    return Math.min(1, Math.max(0, stars - (star - 1)));
  }

  label(): string {
    const shown = toStars(this.hover() ?? this.score());
    return shown === 0 ? 'Not rated' : `${shown} of 5 stars`;
  }

  preview(value: number): void {
    this.hover.set(value);
  }

  leave(): void {
    this.hover.set(null);
  }

  select(value: number): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.hover() === null) this.hover.set(value);

    if (this.score() === value) {
      this.clear();
      return;
    }

    const previous = this.score();
    this.error.set('');
    this.score.set(value);

    this.ratings.rate(this.target, value).subscribe({
      next: () => this.ratingChanged.emit(value),
      error: (err: unknown) => {
        this.score.set(previous);
        this.error.set(describeError(err, 'Could not save your rating. Please try again.'));
      },
    });
  }

  clear(): void {
    const previous = this.score();
    this.error.set('');
    this.score.set(null);
    this.ratings.clear(this.target).subscribe({
      next: () => this.ratingChanged.emit(null),
      error: (err: unknown) => {
        this.score.set(previous);
        this.error.set(describeError(err, 'Could not clear your rating. Please try again.'));
      },
    });
  }
}

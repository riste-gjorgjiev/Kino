import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { toStars } from '../../core/models/personal.models';

interface StarHalf { star: number; value: number; side: 'left' | 'right'; }

/** Presentational half-star input. It never performs HTTP; parents own the draft/save lifecycle. */
@Component({
  selector: 'app-rating-input',
  standalone: true,
  templateUrl: './rating-input.component.html',
  styleUrl: './rating-input.component.css',
})
export class RatingInputComponent {
  @Input() score: number | null = null;
  @Input() label = 'Your rating';
  @Output() scoreChange = new EventEmitter<number | null>();

  readonly stars = [1, 2, 3, 4, 5];
  readonly halves = this.stars.flatMap(star => [
    { star, value: star * 2 - 1, side: 'left' },
    { star, value: star * 2, side: 'right' },
  ] as StarHalf[]);
  readonly hover = signal<number | null>(null);

  starFill(star: number): number {
    const stars = toStars(this.hover() ?? this.score);
    return Math.min(1, Math.max(0, stars - (star - 1)));
  }

  labelText(): string {
    const value = toStars(this.hover() ?? this.score);
    return value === 0 ? 'Not rated' : `${value} of 5 stars`;
  }

  select(value: number): void {
    this.scoreChange.emit(this.score === value ? null : value);
  }
}

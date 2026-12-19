import { Component, Input } from '@angular/core';

/**
 * Read-only five-star display. The input is already on the 0–5 star scale;
 * this component deliberately has no service or HTTP dependency.
 */
@Component({
  selector: 'app-star-display',
  standalone: true,
  templateUrl: './star-display.component.html',
  styleUrl: './star-display.component.css',
})
export class StarDisplayComponent {
  /** Display-ready stars (for example 4.5), not a raw 1–10 score. */
  @Input() stars: number | null = null;
  /** Alias that makes the display-ready contract explicit at call sites. */
  @Input() displayStars: number | null | undefined = undefined;
  @Input() label: string | null = null;
  @Input() showValue = true;

  readonly starIndexes = [1, 2, 3, 4, 5];

  get value(): number | null {
    const input = this.displayStars ?? this.stars;
    if (input == null || !Number.isFinite(input)) return null;
    return Math.min(5, Math.max(0, input));
  }

  get valueLabel(): string {
    const value = this.value;
    return value == null ? 'Not rated' : `${formatStarValue(value)} / 5`;
  }

  get ariaLabel(): string {
    return this.label ?? (this.value == null ? 'Not rated' : `${this.valueLabel} stars`);
  }

  starFill(star: number): number {
    return Math.min(1, Math.max(0, (this.value ?? 0) - (star - 1))) * 100;
  }
}

function formatStarValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { WatchedService } from '../../core/watched/watched.service';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalTarget } from '../../core/models/personal.models';
import { PersonalState } from '../../core/models/watchlist.models';
import { describeError } from '../../core/forms/describe-error';

@Component({
  selector: 'app-watched-button',
  standalone: true,
  imports: [NgClass],
  templateUrl: './watched-button.component.html',
  styleUrl: './watched-button.component.css',
})
export class WatchedButtonComponent implements OnInit {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() initialWatched = false;
  @Input() initialLogCount = 0;
  @Input() compact = false;
  @Output() changed = new EventEmitter<Partial<PersonalState>>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly watched = inject(WatchedService);
  private readonly personal = inject(PersonalService);

  readonly busy = signal(false);
  readonly error = signal('');
  private fallbackWatched = signal(false);

  ngOnInit(): void {
    this.fallbackWatched.set(this.initialWatched);
    this.watched.seed(this.target, this.initialWatched, this.initialLogCount);
  }

  isWatched(): boolean {
    return this.watched.state(this.target)?.watched ?? this.fallbackWatched();
  }

  logCount(): number {
    return this.watched.state(this.target)?.logCount ?? this.initialLogCount;
  }

  label(): string {
    return this.isWatched() ? 'Watched' : 'Mark watched';
  }

  ariaLabel(): string {
    return this.isWatched() ? 'Remove watched marker (history is preserved)' : 'Mark as watched';
  }

  toggle(): void {
    if (!this.auth.isAuthenticated()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    if (this.busy()) return;
    const previous = this.isWatched();
    const next = !previous;
    const previousCount = this.logCount();
    this.error.set('');
    this.busy.set(true);
    this.watched.seed(this.target, next, previousCount);

    if (next) {
      this.watched.mark(this.target).subscribe({
        next: response => {
          this.busy.set(false);
          this.personal.applyResponse(response);
          this.changed.emit(response.personal);
        },
        error: (error: unknown) => this.rollback(previous, previousCount, error),
      });
    } else {
      this.watched.unmark(this.target).subscribe({
        next: () => {
          this.busy.set(false);
          this.watched.seed(this.target, false, previousCount);
          this.changed.emit({ watched: false, logCount: previousCount });
        },
        error: (error: unknown) => this.rollback(previous, previousCount, error),
      });
    }
  }

  private rollback(previous: boolean, previousCount: number, error: unknown): void {
    this.busy.set(false);
    this.watched.seed(this.target, previous, previousCount);
    this.error.set(describeError(error, 'Could not update watched state. Please try again.'));
  }
}

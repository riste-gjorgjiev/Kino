import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { NgClass } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { PersonalTarget } from '../../core/models/personal.models';
import { PersonalState } from '../../core/models/watchlist.models';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';
import { describeError } from '../../core/forms/describe-error';

@Component({
  selector: 'app-watched-button',
  standalone: true,
  imports: [NgClass],
  templateUrl: './watched-button.component.html',
  styleUrl: './watched-button.component.css',
})
export class WatchedButtonComponent {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() initialWatched = false;
  @Input() initialLogCount = 0;
  @Input() compact = false;
  @Input() disabled = false;
  @Output() changed = new EventEmitter<Partial<PersonalState>>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly personal = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);

  readonly busy = computed(() => this.target ? this.actions.isPending(this.target) : false);
  readonly error = signal('');

  isWatched(): boolean {
    if (!this.target) return this.initialWatched;
    return this.personal.state(this.target)?.watched ?? this.initialWatched;
  }

  logCount(): number {
    if (!this.target) return this.initialLogCount;
    return this.personal.state(this.target)?.logCount ?? this.initialLogCount;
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
    if (this.disabled || this.busy()) return;

    this.error.set('');
    this.actions.toggleWatched(this.target).subscribe({
      next: response => this.changed.emit(response?.personal ?? {
        watched: false,
        logCount: this.logCount(),
      }),
      error: (error: unknown) => this.error.set(describeError(error, 'Could not update watched state. Please try again.')),
    });
  }
}

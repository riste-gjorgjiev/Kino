import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { PersonalTarget } from '../../core/models/personal.models';
import { MediaSnapshot, PersonalState } from '../../core/models/watchlist.models';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';
import { WatchedButtonComponent } from '../watched-button/watched-button.component';
import { FavoriteButtonComponent } from '../favorite-button/favorite-button.component';
import { WatchlistButtonComponent } from '../watchlist-button/watchlist-button.component';
import { StarRatingComponent } from '../star-rating/star-rating.component';

@Component({
  selector: 'app-detail-action-panel',
  standalone: true,
  imports: [RouterLink, WatchedButtonComponent, FavoriteButtonComponent, WatchlistButtonComponent, StarRatingComponent],
  templateUrl: './detail-action-panel.component.html',
  styleUrl: './detail-action-panel.component.css',
})
export class DetailActionPanelComponent {
  @Input({ required: true }) target!: PersonalTarget;
  @Input({ required: true }) snapshot!: MediaSnapshot;
  @Input() initialPersonal: PersonalState | null = null;
  @Input({ required: true }) returnUrl!: string;
  @Input({ required: true }) shareUrl!: string;

  @Output() changed = new EventEmitter<PersonalState>();
  @Output() retryHydration = new EventEmitter<PersonalTarget>();

  private readonly auth = inject(AuthService);
  private readonly personal = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);
  private readonly logModal = inject(LogModalService);

  protected readonly isAuthenticated = this.auth.isAuthenticated;
  readonly shareMessage = signal('');
  readonly shareError = signal(false);

  state(): PersonalState {
    return this.personal.state(this.target) ?? this.initialPersonal ?? {
      inWatchlist: false,
      favorite: false,
      rating: null,
      watched: false,
      logCount: 0,
    };
  }

  ready(): boolean {
    return this.personal.status(this.target) === 'loaded';
  }

  busy(): boolean {
    return this.actions.isPending(this.target);
  }

  disabled(): boolean {
    return !this.ready() || this.busy();
  }

  hydrationError(): string {
    return this.personal.hydrationError(this.target);
  }

  retry(): void {
    this.retryHydration.emit(this.target);
  }

  emitChanged(): void {
    this.changed.emit({ ...this.state() });
  }

  openLog(): void {
    if (this.disabled()) return;
    this.logModal.open({
      target: this.target,
      snapshot: this.snapshot,
      personal: this.state(),
    });
  }

  async share(): Promise<void> {
    this.shareMessage.set('');
    this.shareError.set(false);
    try {
      await navigator.clipboard.writeText(this.shareUrl);
      this.shareMessage.set('Link copied to clipboard');
    } catch {
      this.shareError.set(true);
      this.shareMessage.set('Could not copy the link. Please copy it from the address bar.');
    }
  }
}

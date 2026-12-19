import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { MediaCardDto } from '../../core/models/media-card.dto';
import {
  PersonalTarget,
  personalTargetForCard,
} from '../../core/models/personal.models';
import { MediaSnapshot } from '../../core/models/watchlist.models';
import { PersonalService } from '../../core/personal/personal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';
import { describeError } from '../../core/forms/describe-error';
import { StarRatingComponent } from '../star-rating/star-rating.component';
import { StarDisplayComponent } from '../star-display/star-display.component';

type PopoverElement = HTMLElement & {
  showPopover?: () => void;
  hidePopover?: () => void;
};

let nextPopoverId = 0;

/** Dense poster primitive with optional authenticated quick-actions. */
@Component({
  selector: 'app-media-poster-card',
  standalone: true,
  imports: [RouterLink, StarRatingComponent, StarDisplayComponent],
  templateUrl: './media-poster-card.component.html',
  styleUrl: './media-poster-card.component.css',
})
export class MediaPosterCardComponent {
  @Input({ required: true }) item!: MediaCardDto;
  @Input() detailLink: unknown[] | null = null;
  @Input() detailQueryParams: Record<string, string | number> | null = null;
  @Input() target: PersonalTarget | null | undefined;
  @Input() snapshot: MediaSnapshot | null = null;
  @Input() quickActions = true;
  /**
   * Read-only watched marker supplied by a surface which already loaded it.
   * null means unknown/loading/failed and must not be displayed as false.
   * `watchedIndicator` is kept as a descriptive alias for template adapters.
   */
  @Input() watched: boolean | null = null;
  @Input() watchedIndicator: boolean | null = null;
  @Input() isWatched: boolean | null = null;
  /** Read-only personal footer inputs; stars are already display-ready. */
  @Input() showPersonal = false;
  @Input() personalStars: number | null = null;
  /** Display-ready aliases for personalStars. */
  @Input() stars: number | null | undefined = undefined;
  @Input() displayStars: number | null | undefined = undefined;
  @Input() liked: boolean | null = null;
  @Input() hasReview: boolean | null = null;
  /** Optional surface-level guard, e.g. warning before an unlike removes a pin. */
  @Input() beforeToggleFavorite: ((target: PersonalTarget, next: boolean) => boolean) | null = null;

  @Output() retryHydration = new EventEmitter<PersonalTarget>();
  @Output() personalChanged = new EventEmitter<void>();

  @ViewChild('popover') private popoverRef?: ElementRef<PopoverElement>;
  @ViewChild('popoverTrigger') private popoverTrigger?: ElementRef<HTMLButtonElement>;

  private readonly auth = inject(AuthService);
  private readonly personal = inject(PersonalService);
  private readonly actions = inject(PersonalActionsService);
  private readonly logModal = inject(LogModalService);

  readonly open = signal(false);
  readonly fallbackOpen = signal(false);
  readonly error = signal('');
  readonly popoverId = `poster-actions-${++nextPopoverId}`;

  get actionTarget(): PersonalTarget | null {
    return this.target !== undefined ? this.target : personalTargetForCard(this.item);
  }

  get detailRoute(): unknown[] {
    if (this.detailLink) return this.detailLink;
    switch (this.item.mediaType) {
      case 'MOVIE': return ['/movies/details', this.item.id];
      case 'TV': return ['/tv/details', this.item.id];
      case 'PERSON': return ['/person', this.item.id];
    }
  }

  get displayPersonalStars(): number | null {
    return this.displayStars ?? this.stars ?? this.personalStars;
  }

  get readOnlyWatched(): boolean | null {
    return this.watchedIndicator ?? this.isWatched ?? this.watched;
  }

  get hasPersonalMeta(): boolean {
    return this.showPersonal || this.displayPersonalStars !== null
      || this.liked !== null || this.hasReview !== null;
  }

  get personalStarsLabel(): string {
    const stars = this.displayPersonalStars;
    return stars == null ? 'Not rated' : `${stars} / 5 stars`;
  }

  get titleYear(): string {
    const year = this.item.date?.slice(0, 4);
    return `${this.item.title || 'Unknown Title'}${year ? ` (${year})` : ''}`;
  }

  showActions(): boolean {
    return this.quickActions && this.auth.isAuthenticated() && this.actionTarget !== null;
  }

  ready(): boolean {
    const target = this.actionTarget;
    return target !== null && this.personal.status(target) === 'loaded';
  }

  busy(): boolean {
    const target = this.actionTarget;
    return target !== null && this.actions.isPending(target);
  }

  hydrating(): boolean {
    const target = this.actionTarget;
    if (!target) return false;
    const status = this.personal.status(target);
    return status === 'unknown' || status === 'loading';
  }

  hydrationError(): string {
    const target = this.actionTarget;
    return target ? this.personal.hydrationError(target) : '';
  }

  personalState() {
    const target = this.actionTarget;
    return target ? this.personal.state(target) ?? null : null;
  }

  retry(): void {
    const target = this.actionTarget;
    if (target) this.retryHydration.emit(target);
  }

  toggleWatched(): void {
    const target = this.actionTarget;
    if (!target || !this.ready() || this.busy()) return;
    this.error.set('');
    this.actions.toggleWatched(target).subscribe({
      next: () => this.personalChanged.emit(),
      error: error => this.error.set(describeError(error, 'Could not update watched state.')),
    });
  }

  toggleFavorite(): void {
    const target = this.actionTarget;
    if (!target || !this.ready() || this.busy()) return;
    const next = !this.personalState()?.favorite;
    if (!next && this.beforeToggleFavorite && !this.beforeToggleFavorite(target, next)) return;
    this.error.set('');
    this.actions.toggleFavorite(target).subscribe({
      next: () => this.personalChanged.emit(),
      error: error => this.error.set(describeError(error, 'Could not update your Like.')),
    });
  }

  toggleWatchlist(): void {
    const target = this.actionTarget;
    if (!target || !this.ready() || this.busy()) return;
    this.error.set('');
    this.actions.toggleWatchlist(target).subscribe({
      next: () => {
        this.closePopover();
        this.personalChanged.emit();
      },
      error: error => this.error.set(describeError(error, 'Could not update your Watchlist.')),
    });
  }

  openLog(): void {
    const target = this.actionTarget;
    if (!target || !this.ready() || this.busy()) return;
    // Hide the popover before the modal becomes visible. This avoids a native
    // popover/toggle race where the dialog appears first and the popover stays open.
    this.closePopover();
    this.logModal.open({
      target,
      snapshot: this.snapshot ?? {
        title: this.item.title,
        subtitle: null,
        posterUrl: this.item.posterUrl,
        releaseDate: this.item.date,
        rating: this.item.rating,
      },
      personal: this.personalState(),
    });
  }

  onRatingChanged(): void {
    this.closePopover();
    this.personalChanged.emit();
  }

  onPopoverTrigger(event: Event): void {
    const popover = this.popoverRef?.nativeElement;
    if (popover && typeof popover.showPopover === 'function') {
      this.positionPopover();
      return; // Native popovertarget handles toggling and light-dismiss.
    }
    event.preventDefault();
    this.fallbackOpen.update(open => !open);
    this.open.set(this.fallbackOpen());
  }

  onPopoverToggle(event: Event): void {
    const newState = (event as Event & { newState?: string }).newState;
    this.open.set(newState === 'open');
    this.fallbackOpen.set(false);
    if (newState === 'open' && typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => this.positionPopover());
    }
  }

  closePopover(restoreFocus = true): void {
    const popover = this.popoverRef?.nativeElement;
    if (popover && typeof popover.hidePopover === 'function') {
      // The toggle event can arrive after the click handler, so the signal is
      // not a reliable indication of the native popover's current state.
      // hidePopover is idempotent for an already-hidden popover.
      try {
        popover.hidePopover();
      } catch {
        // Older implementations may throw when it is already hidden.
      }
    }
    this.open.set(false);
    this.fallbackOpen.set(false);
    if (restoreFocus) this.popoverTrigger?.nativeElement.focus();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.fallbackOpen()) this.closePopover();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.fallbackOpen()) return;
    const element = event.target as Element | null;
    if (element?.closest(`#${this.popoverId}`) || element?.closest(`[popovertarget="${this.popoverId}"]`)) return;
    this.closePopover(false);
  }

  private positionPopover(): void {
    const popover = this.popoverRef?.nativeElement;
    const trigger = this.popoverTrigger?.nativeElement;
    if (!popover || !trigger || typeof window === 'undefined') return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8));
    popover.style.width = `${width}px`;
    popover.style.left = `${left}px`;
    popover.style.maxHeight = `${window.innerHeight - 16}px`;
    const height = popover.offsetHeight || 360;
    const above = rect.top - height - 8;
    popover.style.top = `${above >= 8 ? above : Math.min(rect.bottom + 8, window.innerHeight - height - 8)}px`;
  }
}

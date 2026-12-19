import { Component, ElementRef, HostListener, ViewChild, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { LogService } from '../../core/logs/log.service';
import { PersonalService, EMPTY_PERSONAL, normalizePersonal } from '../../core/personal/personal.service';
import { LogModalRequest, LogRequest, isReviewDiaryEntry } from '../../core/models/log.models';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { PersonalTarget, personalKey } from '../../core/models/personal.models';
import { MediaSnapshot, PersonalState } from '../../core/models/watchlist.models';
import { SearchAutocompleteComponent } from '../search-autocomplete/search-autocomplete.component';
import { RatingInputComponent } from '../rating-input/rating-input.component';
import { describeError } from '../../core/forms/describe-error';

@Component({
  selector: 'app-log-modal',
  standalone: true,
  imports: [FormsModule, SearchAutocompleteComponent, RatingInputComponent],
  templateUrl: './log-modal.component.html',
  styleUrl: './log-modal.component.css',
})
export class LogModalComponent {
  readonly modal = inject(LogModalService);
  private readonly logs = inject(LogService);
  private readonly personalService = inject(PersonalService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  @ViewChild('dialog') private dialog?: ElementRef<HTMLElement>;
  @ViewChild('closeButton') private closeButton?: ElementRef<HTMLButtonElement>;

  target: PersonalTarget | null = null;
  snapshot: MediaSnapshot | null = null;
  personal: PersonalState = { ...EMPTY_PERSONAL };
  watchedOnEnabled = true;
  watchedOn = today();
  rewatch = false;
  score: number | null = null;
  favorite = false;
  reviewBody = '';
  ratingTouched = false;
  favoriteTouched = false;

  readonly saving = signal(false);
  readonly hydrating = signal(false);
  readonly error = signal('');
  readonly todayMax = today();
  readonly maxBody = 5000;
  private hydrationGeneration = 0;
  private previousFocus: HTMLElement | null = null;
  private previousOverflow = '';

  constructor() {
    effect(() => {
      const request = this.modal.request();
      if (request) this.initialize(request);
      else this.clearDraft();
    });
  }

  private initialize(request: LogModalRequest): void {
    if (!this.auth.isAuthenticated()) {
      this.modal.close();
      void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    this.previousFocus = document.activeElement as HTMLElement | null;
    this.previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    this.target = request.target ? { ...request.target } : null;
    this.snapshot = request.snapshot ? { ...request.snapshot } : null;
    this.personal = normalizePersonal(request.personal);
    this.watchedOnEnabled = true;
    this.watchedOn = today();
    this.reviewBody = '';
    this.error.set('');
    this.saving.set(false);
    this.hydrating.set(false);
    this.hydrationGeneration++;
    this.applyPersonal(this.personal);
    setTimeout(() => this.closeButton?.nativeElement.focus());
  }

  private clearDraft(): void {
    this.hydrationGeneration++;
    document.body.style.overflow = this.previousOverflow;
    this.previousFocus?.focus();
    this.target = null;
    this.snapshot = null;
    this.reviewBody = '';
    this.saving.set(false);
    this.hydrating.set(false);
    this.error.set('');
  }

  private applyPersonal(personal: PersonalState): void {
    this.personal = normalizePersonal(personal);
    this.score = this.personal.rating;
    this.favorite = this.personal.favorite;
    this.rewatch = this.personal.watched || this.personal.logCount > 0;
    this.ratingTouched = false;
    this.favoriteTouched = false;
  }

  close(): void {
    if (this.saving()) return;
    this.modal.close();
    document.body.style.overflow = this.previousOverflow;
    this.previousFocus?.focus();
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) this.close();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (!this.modal.request()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab' || !this.dialog) return;
    const focusable = Array.from(this.dialog.nativeElement.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter(element => element.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  onTitleSelected(item: MediaCardDto): void {
    if (item.mediaType !== 'MOVIE' && item.mediaType !== 'TV') return;
    const generation = ++this.hydrationGeneration;
    this.target = { mediaType: item.mediaType, tmdbId: item.id };
    this.snapshot = {
      title: item.title,
      subtitle: null,
      posterUrl: item.posterUrl,
      releaseDate: item.date,
      rating: item.rating,
    };
    this.hydrating.set(true);
    this.error.set('');
    this.personalService.hydrate(this.target).subscribe({
      next: response => {
        if (generation !== this.hydrationGeneration) return;
        this.target = response.target;
        this.snapshot = response.snapshot;
        this.applyPersonal(response.personal);
        this.hydrating.set(false);
      },
      error: (error: unknown) => {
        if (generation !== this.hydrationGeneration) return;
        this.target = null;
        this.hydrating.set(false);
        this.error.set(describeError(error, 'Could not load that title. Please try another result.'));
      },
    });
  }

  setScore(score: number | null): void {
    this.ratingTouched = true;
    this.score = score;
  }

  toggleFavorite(): void {
    this.favoriteTouched = true;
    this.favorite = !this.favorite;
  }

  onWatchedDateToggle(enabled: boolean): void {
    this.watchedOnEnabled = enabled;
    if (!this.createsDiary()) this.rewatch = false;
  }

  onReviewBodyChange(value: string): void {
    this.reviewBody = value;
    if (!this.createsDiary()) this.rewatch = false;
  }

  createsDiary(): boolean {
    return this.watchedOnEnabled || this.reviewBody.trim().length > 0;
  }

  canSave(): boolean {
    return !!this.target && !!this.snapshot && !this.saving() && !this.hydrating()
      && this.reviewBody.length <= this.maxBody
      && (!this.watchedOnEnabled || (!!this.watchedOn && this.watchedOn <= this.todayMax))
      && (this.createsDiary() || !this.rewatch);
  }

  save(): void {
    if (!this.canSave() || !this.target) return;
    const request = this.buildRequest(this.target);
    const sessionGeneration = this.personalService.generation;
    this.saving.set(true);
    this.error.set('');
    this.logs.create(request).subscribe({
      next: response => {
        if (sessionGeneration !== this.personalService.generation) {
          this.saving.set(false);
          return;
        }
        this.saving.set(false);
        this.modal.notifySaved({
          target: response.target,
          result: response,
          reviewCreated: response.diaryEntryType === 'REVIEW'
            || isReviewDiaryEntry(response.diaryEntry, request.reviewBody),
        });
        this.modal.close();
        document.body.style.overflow = this.previousOverflow;
        this.previousFocus?.focus();
      },
      error: (error: unknown) => {
        if (sessionGeneration !== this.personalService.generation) {
          this.saving.set(false);
          return;
        }
        this.saving.set(false);
        this.error.set(describeError(error, 'Could not save your log. Please try again.'));
      },
    });
  }

  private buildRequest(target: PersonalTarget): LogRequest {
    const createsDiary = this.createsDiary();
    return {
      mediaType: target.mediaType,
      tmdbId: target.tmdbId,
      seasonNumber: target.seasonNumber ?? null,
      episodeNumber: target.episodeNumber ?? null,
      watchedOn: this.watchedOnEnabled ? this.watchedOn : null,
      rewatch: createsDiary ? this.rewatch : false,
      rating: this.ratingTouched ? this.score : (createsDiary ? this.score : null),
      clearRating: this.ratingTouched && this.score == null,
      favorite: this.favoriteTouched ? this.favorite : null,
      reviewBody: this.reviewBody.trim(),
    };
  }

  sameTarget(target: PersonalTarget): boolean {
    return !!this.target && personalKey(this.target) === personalKey(target);
  }
}

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

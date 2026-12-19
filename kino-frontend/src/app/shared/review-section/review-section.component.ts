import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ReviewService } from '../../core/reviews/review.service';
import { describeError } from '../../core/forms/describe-error';
import { PersonalTarget, personalKey, toStars } from '../../core/models/personal.models';
import { MediaSnapshot, PersonalState } from '../../core/models/watchlist.models';
import { LogModalService } from '../../core/logs/log-modal.service';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';
import { ReviewDto } from '../../core/models/review.models';

const MAX_BODY = 5000;

/**
 * A title's review log: every entry, newest watch date first, plus a form to write a
 * new one. Rewatches are new entries (the log grows); only the author may edit or
 * delete an entry.
 */
@Component({
  selector: 'app-review-section',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './review-section.component.html',
  styleUrl: './review-section.component.css',
})
export class ReviewSectionComponent implements OnInit {
  @Input({ required: true }) target!: PersonalTarget;
  @Input() snapshot: MediaSnapshot | null = null;
  @Input() personal: PersonalState | null = null;
  /** Emitted after an edit/delete so the parent can refresh exact aggregates. */
  @Output() mutated = new EventEmitter<void>();

  private readonly auth = inject(AuthService);
  protected readonly isAuthenticated = this.auth.isAuthenticated;
  private readonly reviews = inject(ReviewService);
  private readonly router = inject(Router);
  private readonly logModal = inject(LogModalService);
  private readonly actions = inject(PersonalActionsService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.logModal.saved.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
      if (event.reviewCreated && personalKey(event.target) === personalKey(this.target)) this.load();
    });
  }
  readonly maxBody = MAX_BODY;
  readonly items = signal<ReviewDto[]>([]);
  readonly totalResults = signal(0);
  readonly averageScore = signal<number | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');

  readonly writing = signal(false);
  /** When set, the form is editing this entry instead of creating a new one. */
  readonly editingId = signal<number | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');

  body = '';
  /** 1–10, or null for no score. */
  score: number | null = null;
  watchedOn = today();
  /** Watched dates cannot be in the future. */
  readonly todayMax = today();
  rewatch = false;

  get returnUrl(): string {
    return this.router.url;
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.reviews.list(this.target).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.items);
        this.totalResults.set(page.totalResults);
        this.averageScore.set(page.summary.averageScore);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(describeError(err, 'Failed to load reviews. Please try again.'));
        this.loading.set(false);
      },
    });
  }

  readonly stars = [1, 2, 3, 4, 5];

  /** The ten selectable halves, each standing for a 1–10 score. */
  readonly halves = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  /** Read-only star fill (0, 0.5, 1) for a stored 1–10 score. */
  fill(score: number | null): number {
    return toStars(score);
  }

  starFill(score: number | null, star: number): string {
    const filled = Math.min(1, Math.max(0, this.fill(score) - (star - 1)));
    return `${filled * 100}%`;
  }

  displayStars(score: number | null): string {
    return `${toStars(score)} / 5`;
  }

  reviewStars(review: ReviewDto): number {
    return review.ratingStars ?? toStars(review.score);
  }

  displayStarValue(stars: number): string {
    return `${stars} / 5`;
  }

  starFillValue(stars: number, star: number): string {
    const filled = Math.min(1, Math.max(0, stars - (star - 1)));
    return `${filled * 100}%`;
  }

  formatWatchedDate(date: string): string {
    const parsed = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
    if (Number.isNaN(parsed.getTime())) return date;
    return parsed.toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
    });
  }

  formTitle(): string {
    return this.editingId() == null ? 'Write a review' : 'Edit review';
  }

  actionPending(): boolean {
    return !!this.target && this.actions.isPending(this.target);
  }

  startNew(): void {
    if (!this.requireAuth() || this.actionPending()) return;
    this.editingId.set(null);
    this.writing.set(false);
    this.logModal.open({
      target: this.target,
      snapshot: this.snapshot ?? {
        title: 'Unknown title', subtitle: null, posterUrl: null, releaseDate: null, rating: null,
      },
      personal: this.personal,
    });
  }

  startEdit(review: ReviewDto): void {
    if (!this.requireAuth() || this.actionPending()) return;
    this.editingId.set(review.id);
    this.body = review.body;
    this.score = review.score;
    this.watchedOn = review.watchedOn;
    this.rewatch = review.rewatch;
    this.formError.set('');
    this.writing.set(true);
  }

  cancel(): void {
    this.writing.set(false);
    this.editingId.set(null);
    this.formError.set('');
  }

  setFormScore(score: number | null): void {
    this.score = this.score === score ? null : score;
  }

  canSave(): boolean {
    const body = this.body.trim();
    return body.length > 0 && body.length <= MAX_BODY && !this.saving();
  }

  save(): void {
    if (!this.requireAuth() || this.actionPending()) return;
    if (this.editingId() == null) {
      this.startNew();
      return;
    }
    if (!this.canSave()) return;

    this.saving.set(true);
    this.formError.set('');
    const request = {
      mediaType: this.target.mediaType,
      tmdbId: this.target.tmdbId,
      seasonNumber: this.target.seasonNumber ?? null,
      episodeNumber: this.target.episodeNumber ?? null,
      body: this.body.trim(),
      score: this.score,
      watchedOn: this.watchedOn || null,
      rewatch: this.rewatch,
    };

    const editing = this.editingId();
    const call = editing == null ? this.reviews.create(request) : this.reviews.update(editing, request);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.writing.set(false);
        this.editingId.set(null);
        this.mutated.emit();
        this.load();
      },
      error: err => {
        this.saving.set(false);
        this.formError.set(describeError(err, 'Could not save your review. Please try again.'));
      },
    });
  }

  remove(review: ReviewDto): void {
    if (!this.requireAuth() || this.actionPending()) return;
    if (!window.confirm('Delete this review entry?')) return;
    this.removeError.set('');
    this.reviews.delete(review.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.mutated.emit();
        this.load();
      },
      error: err => this.removeError.set(describeError(err, 'Could not delete this review.')),
    });
  }

  readonly removeError = signal('');

  private requireAuth(): boolean {
    if (this.auth.isAuthenticated()) return true;
    void this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
    return false;
  }
}

function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

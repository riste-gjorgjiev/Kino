import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, viewChild } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ReviewSectionComponent } from './review-section.component';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';

const review = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 1, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, authorId: 7, authorDisplayName: 'Riste',
  body: 'Great film', score: 9, watchedOn: '2026-12-17', rewatch: false,
  createdAt: '2026-12-17T20:00:00Z', updatedAt: '2026-12-17T20:00:00Z',
  mine: true, detailId: 550, seasonNumber: null, episodeNumber: null,
  ...overrides,
});

const page = (items: unknown[], summary = { count: items.length, averageScore: 9 }) => ({
  page: 1, totalPages: 1, totalResults: items.length, items, summary,
});

@Component({
  imports: [ReviewSectionComponent],
  template: `<app-review-section #section [target]="{ mediaType: 'MOVIE', tmdbId: 550 }" />`,
})
class Host {
  readonly section = viewChild.required(ReviewSectionComponent);
}

const LIST_URL = `${environment.apiUrl}/reviews`;

const USER = { id: 7, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'r', USER as never);
}

describe('ReviewSectionComponent', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Host],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.clear();
    http.verify();
  });

  function create(items: unknown[] = [review(), review({ id: 2, mine: false, authorDisplayName: 'Ana', rewatch: true })]): ComponentFixture<Host> {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    http.expectOne(req => req.url === LIST_URL).flush(page(items));
    fixture.detectChanges();
    return fixture;
  }

  const el = (fixture: ComponentFixture<Host>) => fixture.nativeElement as HTMLElement;

  it('renders every entry with author, score, rewatch badge and watch date', () => {
    const fixture = create();
    const text = el(fixture).textContent ?? '';

    expect(text).toContain('2 entries');
    expect(text).toContain('avg 4.5 / 5');
    expect(text).toContain('Riste');
    expect(text).toContain('Ana');
    expect(text).toContain('Great film');
    expect(text).toContain('Rewatch');
    expect(text).toContain('2026-12-17');
    expect(el(fixture).querySelectorAll('.review').length).toBe(2);
  });

  it('keeps reviews public but hides every write control from guests', () => {
    const fixture = create([review()]);
    const element = el(fixture);

    expect(element.querySelector('.write-btn')).toBeNull();
    expect(element.querySelector('.review-actions')).toBeNull();
    expect(element.querySelector('.guest-review-cta')?.textContent).toContain('Sign in to write a review.');
    expect(element.querySelector('.guest-review-cta a[href^="/login"]')).not.toBeNull();
    expect(element.textContent).toContain('Great film');
  });

  it('binds full and half star fills as valid CSS percentages', () => {
    signIn();
    const fixture = create([review()]);
    const readOnlyStars = el(fixture).querySelectorAll<HTMLElement>('.review-stars .star');
    expect(readOnlyStars[0].style.getPropertyValue('--fill')).toBe('100%');
    expect(readOnlyStars[4].style.getPropertyValue('--fill')).toBe('50%');

    el(fixture).querySelector<HTMLButtonElement>('.write-btn')!.click();
    fixture.detectChanges();
    el(fixture).querySelectorAll<HTMLButtonElement>('.pick-half')[6].click();
    fixture.detectChanges();

    const pickStars = el(fixture).querySelectorAll<HTMLElement>('.pick-star');
    expect(pickStars[0].style.getPropertyValue('--fill')).toBe('100%');
    expect(pickStars[3].style.getPropertyValue('--fill')).toBe('50%');
  });

  it('shows edit and delete only on my own entries', () => {
    signIn();
    const fixture = create();
    const mine = [...el(fixture).querySelectorAll('.review')].find(r => r.classList.contains('mine'))!;
    const theirs = [...el(fixture).querySelectorAll('.review')].find(r => !r.classList.contains('mine'))!;

    expect(mine.querySelectorAll('.review-actions button').length).toBe(2);
    expect(theirs.querySelector('.review-actions')).toBeNull();
  });

  it('writes a new entry (watched date and rewatch included)', () => {
    signIn();
    const fixture = create([]);
    el(fixture).querySelector<HTMLButtonElement>('.write-btn')!.click();
    fixture.detectChanges();

    // ngModel does not observe synthetic input events in this harness, so drive the
    // bound fields directly (what typing and clicking the checkbox ultimately do).
    const section = fixture.componentInstance.section();
    section.body = 'Rewatched it';
    section.rewatch = true;
    // Pick 7 (3.5 stars): the seventh half-star hit area.
    el(fixture).querySelectorAll<HTMLButtonElement>('.pick-half')[6].click();
    fixture.detectChanges();

    fixture.componentInstance.section().save();

    const request = http.expectOne(req => req.url === LIST_URL && req.method === 'POST');
    expect(request.request.body).toMatchObject({
      mediaType: 'MOVIE', tmdbId: 550, body: 'Rewatched it', score: 7, rewatch: true,
    });
    expect(request.request.body.watchedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    request.flush(review());
    http.expectOne(req => req.url === LIST_URL).flush(page([review()]));
    fixture.detectChanges();

    expect(el(fixture).querySelector('.review-form')).toBeNull();
  });

  it('editing an entry PUTs to its id and keeps the watched date', () => {
    signIn();
    const fixture = create([review({ body: 'Old text', watchedOn: '2020-01-01' })]);

    el(fixture).querySelector<HTMLButtonElement>('.review-actions .ghost')!.click();
    // The form is prefilled from the entry being edited.
    expect(fixture.componentInstance.section().body).toBe('Old text');
    expect(fixture.componentInstance.section().editingId()).toBe(1);
    fixture.detectChanges();

    const section = fixture.componentInstance.section();
    section.body = 'New text';
    section.save();

    const request = http.expectOne(`${LIST_URL}/1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ body: 'New text', watchedOn: '2020-01-01', score: 9 });
    request.flush(review({ body: 'New text' }));
    http.expectOne(req => req.url === LIST_URL).flush(page([review()]));
  });

  it('cannot save an empty, blank or over-long body', async () => {
    signIn();
    const fixture = create([]);
    el(fixture).querySelector<HTMLButtonElement>('.write-btn')!.click();
    // Let the form's first render settle so later field writes are just normal updates.
    await fixture.whenStable();
    const section = fixture.componentInstance.section();

    section.body = '   ';
    expect(section.canSave()).toBe(false);

    section.body = 'x'.repeat(5001);
    expect(section.canSave()).toBe(false);

    section.body = 'ok';
    expect(section.canSave()).toBe(true);
  });

  it('shows an inline error when saving fails', () => {
    signIn();
    const fixture = create([]);
    el(fixture).querySelector<HTMLButtonElement>('.write-btn')!.click();
    textareaSet(fixture, 'Text');
    fixture.detectChanges();

    fixture.componentInstance.section().save();
    http.expectOne(req => req.url === LIST_URL && req.method === 'POST').flush(
      { status: 400, message: 'Validation failed' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain('Validation failed');
  });

  it('deletes my entry after confirmation', () => {
    signIn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const fixture = create([review()]);

    el(fixture).querySelector<HTMLButtonElement>('.review-actions .danger')!.click();

    const request = http.expectOne(`${LIST_URL}/1`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    http.expectOne(req => req.url === LIST_URL).flush(page([]));
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain('No reviews yet');
  });

  it('does not delete when the confirmation is dismissed', () => {
    signIn();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const fixture = create([review()]);

    el(fixture).querySelector<HTMLButtonElement>('.review-actions .danger')!.click();

    http.expectNone(`${LIST_URL}/1`);
  });

  it('shows an error with retry when loading fails', () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    http.expectOne(req => req.url === LIST_URL).flush(
      { status: 500, message: 'Server exploded' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain('Server exploded');

    el(fixture).querySelector<HTMLButtonElement>('.error .ghost')!.click();
    http.expectOne(req => req.url === LIST_URL).flush(page([]));
    fixture.detectChanges();

    expect(el(fixture).textContent).toContain('No reviews yet');
  });
});

function textareaSet(fixture: ComponentFixture<Host>, value: string): void {
  fixture.componentInstance.section().body = value;
  fixture.detectChanges();
}

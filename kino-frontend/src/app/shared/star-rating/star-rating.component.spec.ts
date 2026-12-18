import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, viewChild } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { StarRatingComponent } from './star-rating.component';
import { RatingService } from '../../core/ratings/rating.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { UserDto } from '../../core/models/auth.models';
import { environment } from '../../../environments/environment';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function signedInToken(): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `h.${payload}.s`;
}

const rated = (score: number, id = 9) => ({
  id, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4,
  score, ratedAt: '2026-12-01T00:00:00Z', detailId: 550, seasonNumber: null, episodeNumber: null,
});

@Component({
  imports: [StarRatingComponent],
  template: `<app-star-rating #stars [target]="{ mediaType: 'MOVIE', tmdbId: 550 }" [initialScore]="initial" />`,
})
class Host {
  initial: number | null = null;
  readonly stars = viewChild.required(StarRatingComponent);
}

describe('StarRatingComponent', () => {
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
    TestBed.inject(RatingService).reset();
    http.verify();
  });

  function create(options: { signedIn?: boolean; initial?: number | null } = {}): ComponentFixture<Host> {
    if (options.signedIn) TokenStorage.save(signedInToken(), 'r', user);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.initial = options.initial ?? null;
    fixture.detectChanges();
    return fixture;
  }

  const halfStar = (fixture: ComponentFixture<Host>, value: number) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(`.hit[aria-pressed]`) &&
    [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.hit')][value - 1];

  it('renders ten half-star hit areas and the current label', () => {
    const fixture = create({ initial: 7 });
    const hits = (fixture.nativeElement as HTMLElement).querySelectorAll('.hit');
    expect(hits.length).toBe(10);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('3.5 of 5 stars');
  });

  it('clicking a half star rates with that 1–10 score', () => {
    const fixture = create({ signedIn: true });
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Not rated');

    halfStar(fixture, 7)!.click();

    const request = http.expectOne(`${environment.apiUrl}/ratings`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ mediaType: 'MOVIE', tmdbId: 550, score: 7 });
    request.flush(rated(7));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('3.5 of 5 stars');
  });

  it('clicking the same score again clears the rating', () => {
    const fixture = create({ signedIn: true, initial: 8 });

    halfStar(fixture, 8)!.click();

    // The rating id was never seen this session, so the list is fetched once.
    http.expectOne(req => req.url === `${environment.apiUrl}/ratings`)
      .flush({ page: 1, totalPages: 1, items: [rated(8)], totalResults: 1 });
    const request = http.expectOne(`${environment.apiUrl}/ratings/9`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    // Leaving the stars clears the hover preview, revealing the stored (empty) score.
    fixture.componentInstance.stars().leave();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Not rated');
  });

  it('clears using the id captured when the score was first saved', () => {
    const fixture = create({ signedIn: true });

    halfStar(fixture, 8)!.click();
    http.expectOne(`${environment.apiUrl}/ratings`).flush(rated(8));
    fixture.detectChanges();

    halfStar(fixture, 8)!.click();
    const request = http.expectOne(`${environment.apiUrl}/ratings/9`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    fixture.componentInstance.stars().leave();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Not rated');
  });

  it('reverts when saving fails', () => {
    const fixture = create({ signedIn: true, initial: 4 });

    halfStar(fixture, 8)!.click();
    http.expectOne(`${environment.apiUrl}/ratings`).flush(
      { status: 500, message: 'Server exploded' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.componentInstance.stars().leave();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('2 of 5 stars');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Server exploded');
  });

  it('sends anonymous visitors to login', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = create();

    halfStar(fixture, 6)!.click();

    expect(navigate).toHaveBeenCalledWith(
      ['/login'],
      expect.objectContaining({ queryParams: expect.objectContaining({ returnUrl: expect.any(String) }) }),
    );
    http.expectNone(`${environment.apiUrl}/ratings`);
  });
});

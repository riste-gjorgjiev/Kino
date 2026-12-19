import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, viewChild } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { StarRatingComponent } from './star-rating.component';
import { TokenStorage } from '../../core/auth/token-storage';
import { UserDto } from '../../core/models/auth.models';
import {
  PersonalRowIds,
  PersonalTarget,
} from '../../core/models/personal.models';
import { PersonalState } from '../../core/models/watchlist.models';
import { PersonalActionsService } from '../../core/personal/personal-actions.service';
import { PersonalService } from '../../core/personal/personal.service';
import { environment } from '../../../environments/environment';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };
const target: PersonalTarget = { mediaType: 'MOVIE', tmdbId: 550 };
const empty: PersonalState = { inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0 };
const noIds: PersonalRowIds = { watchlistItemId: null, favoriteItemId: null, ratingId: null };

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
  template: `
    <app-star-rating #stars [target]="movie" [initialScore]="initial" />
    @if (pair) {
      <app-star-rating [target]="movie" [initialScore]="initial" />
    }
  `,
})
class Host {
  readonly movie = target;
  initial: number | null = null;
  pair = false;
  readonly stars = viewChild.required(StarRatingComponent);
}

describe('StarRatingComponent', () => {
  let http: HttpTestingController;
  let personal: PersonalService;
  let actions: PersonalActionsService;

  beforeEach(async () => {
    localStorage.clear();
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

  function create(options: { signedIn?: boolean; initial?: number | null; pair?: boolean } = {}): ComponentFixture<Host> {
    if (options.signedIn) TokenStorage.save(signedInToken(), 'r', user);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.initial = options.initial ?? null;
    fixture.componentInstance.pair = options.pair ?? false;
    fixture.detectChanges();
    personal = TestBed.inject(PersonalService);
    actions = TestBed.inject(PersonalActionsService);
    return fixture;
  }

  async function hydrate(
    fixture: ComponentFixture<Host>,
    state: Partial<PersonalState> = {},
    ids: Partial<PersonalRowIds> = {},
  ): Promise<void> {
    const rowIds = { ...noIds, ...ids };
    const done = firstValueFrom(personal.hydrateMany([target]));
    const request = http.expectOne(`${environment.apiUrl}/personal/batch`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body.targets).toEqual([{
      mediaType: 'MOVIE', tmdbId: 550, seasonNumber: null, episodeNumber: null,
    }]);
    request.flush({ items: [{ target, personal: { ...empty, ...state }, ...rowIds }] });
    await done;
    fixture.detectChanges();
    expect(personal.status(target)).toBe('loaded');
  }

  const roots = (fixture: ComponentFixture<Host>) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.rating')];

  const halfStar = (fixture: ComponentFixture<Host>, value: number, index = 0) =>
    roots(fixture)[index].querySelectorAll<HTMLButtonElement>('.hit')[value - 1];

  const label = (fixture: ComponentFixture<Host>, index = 0) =>
    roots(fixture)[index].querySelector('.label')?.textContent;

  const clearButton = (fixture: ComponentFixture<Host>) =>
    roots(fixture)[0].querySelector<HTMLButtonElement>('.clear-rating')!;

  const isListRead = (req: { method: string; url: string }) =>
    req.method === 'GET' && req.url === `${environment.apiUrl}/ratings`;

  it('renders ten half-star hit areas and uses the initial score only as a fallback', () => {
    const fixture = create({ initial: 7 });
    expect(roots(fixture)[0].querySelectorAll('.hit').length).toBe(10);
    expect(label(fixture)).toContain('3.5 of 5 stars');
    expect(clearButton(fixture).textContent).toContain('×');
  });

  it('updates every instance optimistically and shares per-target pending state', async () => {
    const fixture = create({ signedIn: true, pair: true });
    await hydrate(fixture, { inWatchlist: true }, { watchlistItemId: 4 });

    halfStar(fixture, 7).click();

    expect(personal.value(target)).toMatchObject({ rating: 7, watched: true, inWatchlist: false });
    expect(actions.isPending(target)).toBe(true);
    fixture.detectChanges();
    expect(label(fixture, 0)).toContain('3.5 of 5 stars');
    expect(label(fixture, 1)).toContain('3.5 of 5 stars');
    for (const root of roots(fixture)) {
      for (const button of root.querySelectorAll<HTMLButtonElement>('button')) {
        expect(button.disabled).toBe(true);
      }
    }

    halfStar(fixture, 8, 1).click();
    const requests = http.match(req => req.method === 'PUT' && req.url === `${environment.apiUrl}/ratings`);
    expect(requests.length).toBe(1);
    expect(requests[0].request.body).toMatchObject({ mediaType: 'MOVIE', tmdbId: 550, score: 7 });
    requests[0].flush(rated(7));
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    fixture.detectChanges();

    expect(personal.rowIds(target).ratingId).toBe(9);
    expect(actions.isPending(target)).toBe(false);
    expect(label(fixture, 0)).toContain('3.5 of 5 stars');
    expect(label(fixture, 1)).toContain('3.5 of 5 stars');
    http.expectNone(isListRead);
  });

  it('clears explicitly with the batch-provided rating id without walking list pages', async () => {
    const fixture = create({ signedIn: true });
    await hydrate(
      fixture,
      { favorite: true, rating: 8, watched: true, logCount: 2 },
      { favoriteItemId: 5, ratingId: 9 },
    );

    clearButton(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/ratings/9`);
    expect(request.request.method).toBe('DELETE');
    expect(personal.value(target)).toMatchObject({
      favorite: true, rating: null, watched: true, logCount: 2,
    });
    fixture.detectChanges();
    expect(label(fixture)).toContain('Not rated');
    http.expectNone(isListRead);

    request.flush(null);
    fixture.componentInstance.stars().leave();
    fixture.detectChanges();

    expect(label(fixture)).toContain('Not rated');
    expect(personal.value(target)).toMatchObject({
      favorite: true, rating: null, watched: true, logCount: 2,
    });
    expect(personal.rowIds(target).ratingId).toBeNull();
    expect(clearButton(fixture).disabled).toBe(true);
    http.expectNone(isListRead);
  });

  it('rolls back the complete shared snapshot when saving fails', async () => {
    const fixture = create({ signedIn: true });
    await hydrate(
      fixture,
      { inWatchlist: true, favorite: true, rating: 4, watched: false, logCount: 3 },
      { watchlistItemId: 4, favoriteItemId: 5, ratingId: 6 },
    );
    const before = personal.capture(target);

    halfStar(fixture, 8).click();
    const request = http.expectOne(`${environment.apiUrl}/ratings`);
    expect(request.request.method).toBe('PUT');
    expect(personal.value(target)).toMatchObject({
      inWatchlist: false, favorite: true, rating: 8, watched: true, logCount: 3,
    });

    request.flush(
      { status: 500, message: 'Server exploded' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.componentInstance.stars().leave();
    fixture.detectChanges();

    expect(personal.capture(target)).toEqual(before);
    expect(actions.isPending(target)).toBe(false);
    expect(label(fixture)).toContain('2 of 5 stars');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Server exploded');
    http.expectNone(`${environment.apiUrl}/watchlist/count`);
    http.expectNone(isListRead);
  });

  it('sends anonymous visitors to login without writing or hydrating', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = create();

    halfStar(fixture, 6).click();

    expect(navigate).toHaveBeenCalledWith(
      ['/login'],
      expect.objectContaining({ queryParams: expect.objectContaining({ returnUrl: expect.any(String) }) }),
    );
    http.expectNone(`${environment.apiUrl}/ratings`);
    http.expectNone(`${environment.apiUrl}/personal/batch`);
  });
});

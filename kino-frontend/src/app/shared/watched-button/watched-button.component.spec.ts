import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { WatchedButtonComponent } from './watched-button.component';
import { TokenStorage } from '../../core/auth/token-storage';
import { UserDto } from '../../core/models/auth.models';
import { PersonalRowIds, PersonalTarget } from '../../core/models/personal.models';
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

@Component({
  imports: [WatchedButtonComponent],
  template: `
    <app-watched-button
      [target]="movie"
      [initialWatched]="startWatched"
      [initialLogCount]="startLogCount"
      [compact]="compact"
    />
    @if (pair) {
      <app-watched-button
        [target]="movie"
        [initialWatched]="startWatched"
        [initialLogCount]="startLogCount"
        [compact]="compact"
      />
    }
  `,
})
class Host {
  readonly movie = target;
  startWatched = false;
  startLogCount = 0;
  compact = false;
  pair = false;
}

describe('WatchedButtonComponent', () => {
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

  function create(options: {
    signedIn?: boolean;
    startWatched?: boolean;
    startLogCount?: number;
    compact?: boolean;
    pair?: boolean;
  } = {}): ComponentFixture<Host> {
    if (options.signedIn) TokenStorage.save(signedInToken(), 'r', user);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.startWatched = options.startWatched ?? false;
    fixture.componentInstance.startLogCount = options.startLogCount ?? 0;
    fixture.componentInstance.compact = options.compact ?? false;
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
    request.flush({ items: [{ target, personal: { ...empty, ...state }, ...rowIds }] });
    await done;
    fixture.detectChanges();
    expect(personal.status(target)).toBe('loaded');
  }

  const buttons = (fixture: ComponentFixture<Host>) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.watched-btn')];

  const buttonOf = (fixture: ComponentFixture<Host>, index = 0) => buttons(fixture)[index];

  it('marks watched optimistically, reconciles the response, and shares pending state', async () => {
    const fixture = create({ signedIn: true, pair: true });
    await hydrate(
      fixture,
      { inWatchlist: true, favorite: true, rating: 6, watched: false, logCount: 2 },
      { watchlistItemId: 4, favoriteItemId: 5, ratingId: 6 },
    );

    buttonOf(fixture).click();

    expect(personal.value(target)).toMatchObject({
      inWatchlist: false, favorite: true, rating: 6, watched: true, logCount: 2,
    });
    expect(actions.isPending(target)).toBe(true);
    fixture.detectChanges();
    expect(buttonOf(fixture, 0).getAttribute('aria-pressed')).toBe('true');
    expect(buttonOf(fixture, 1).getAttribute('aria-pressed')).toBe('true');
    expect(buttonOf(fixture, 0).disabled).toBe(true);
    expect(buttonOf(fixture, 1).disabled).toBe(true);

    const request = http.expectOne(`${environment.apiUrl}/watched`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({
      mediaType: 'MOVIE', tmdbId: 550, removeFromWatchlist: true,
    });
    request.flush({
      target,
      snapshot: {
        title: 'Fight Club', subtitle: null, posterUrl: null,
        releaseDate: '1999-10-15', rating: 8.4,
      },
      personal: { inWatchlist: false, favorite: true, rating: 6, watched: true, logCount: 2 },
    });
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    fixture.detectChanges();

    expect(personal.value(target)).toMatchObject({ watched: true, logCount: 2, inWatchlist: false });
    expect(personal.rowIds(target).watchlistItemId).toBeNull();
    expect(actions.isPending(target)).toBe(false);
    expect(buttonOf(fixture, 0).getAttribute('aria-pressed')).toBe('true');
    expect(buttonOf(fixture, 1).getAttribute('aria-pressed')).toBe('true');
    expect(buttonOf(fixture, 0).disabled).toBe(false);
    expect(buttonOf(fixture, 1).disabled).toBe(false);
  });

  it('removes only the current marker and preserves watched history', async () => {
    const fixture = create({ signedIn: true });
    await hydrate(
      fixture,
      { favorite: true, rating: 8, watched: true, logCount: 3 },
      { favoriteItemId: 5, ratingId: 9 },
    );

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/watched/MOVIE/550`);
    expect(request.request.method).toBe('DELETE');
    expect(personal.value(target)).toMatchObject({
      favorite: true, rating: 8, watched: false, logCount: 3,
    });
    request.flush(null);
    fixture.detectChanges();

    expect(personal.value(target)).toMatchObject({
      favorite: true, rating: 8, watched: false, logCount: 3,
    });
    expect(buttonOf(fixture).getAttribute('aria-pressed')).toBe('false');
    expect(buttonOf(fixture).getAttribute('aria-label')).toBe('Mark as watched');
    expect(buttonOf(fixture).getAttribute('title')).toContain('3 diary entries');
    http.expectNone(`${environment.apiUrl}/watchlist/count`);
    http.expectNone(req => req.method === 'GET' && req.url === `${environment.apiUrl}/watched`);
  });

  it('fully rolls back a failed marker removal without losing history', async () => {
    const fixture = create({ signedIn: true });
    await hydrate(
      fixture,
      { inWatchlist: true, favorite: true, rating: 8, watched: true, logCount: 3 },
      { watchlistItemId: 4, favoriteItemId: 5, ratingId: 9 },
    );
    const before = personal.capture(target);

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/watched/MOVIE/550`);
    expect(personal.value(target)).toMatchObject({ watched: false, logCount: 3 });
    request.flush(
      { message: 'Marker removal failed' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect(personal.capture(target)).toEqual(before);
    expect(personal.value(target).logCount).toBe(3);
    expect(actions.isPending(target)).toBe(false);
    expect(buttonOf(fixture).getAttribute('aria-pressed')).toBe('true');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Marker removal failed');
  });

  it('sends anonymous visitors to login without writing or hydrating', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = create();

    buttonOf(fixture).click();

    expect(navigate).toHaveBeenCalledWith(
      ['/login'],
      expect.objectContaining({ queryParams: expect.objectContaining({ returnUrl: expect.any(String) }) }),
    );
    http.expectNone(`${environment.apiUrl}/watched`);
    http.expectNone(`${environment.apiUrl}/personal/batch`);
  });

  it('keeps compact fallback controls accessible and exposes history in the title', () => {
    const fixture = create({ startWatched: true, startLogCount: 3, compact: true });
    const button = buttonOf(fixture);

    expect(button.querySelector('span')).toBeNull();
    expect(button.getAttribute('aria-label')).toBe('Remove watched marker (history is preserved)');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('title')).toContain('3 diary entries');
  });
});

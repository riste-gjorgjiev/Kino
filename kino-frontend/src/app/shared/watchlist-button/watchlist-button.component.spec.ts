import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { WatchlistButtonComponent } from './watchlist-button.component';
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
  imports: [WatchlistButtonComponent],
  template: `
    <app-watchlist-button
      [target]="movie"
      [initialSaved]="startSaved"
      [compact]="compact"
    />
    @if (pair) {
      <app-watchlist-button
        [target]="movie"
        [initialSaved]="startSaved"
        [compact]="compact"
      />
    }
  `,
})
class Host {
  readonly movie = target;
  startSaved = false;
  compact = false;
  pair = false;
}

const entry = (id: number) => ({
  id, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: null, rating: null, addedAt: '2026-12-01T00:00:00Z',
  detailId: 550, seasonNumber: null, episodeNumber: null,
});

describe('WatchlistButtonComponent', () => {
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
    startSaved?: boolean;
    compact?: boolean;
    pair?: boolean;
  } = {}): ComponentFixture<Host> {
    if (options.signedIn) TokenStorage.save(signedInToken(), 'r', user);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.startSaved = options.startSaved ?? false;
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
    [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.watchlist-btn')];

  const buttonOf = (fixture: ComponentFixture<Host>, index = 0) => buttons(fixture)[index];

  const isListRead = (req: { method: string; url: string }) =>
    req.method === 'GET' && req.url === `${environment.apiUrl}/watchlist`;

  it('saves optimistically and synchronizes state and pending across instances', async () => {
    const fixture = create({ signedIn: true, pair: true });
    await hydrate(fixture);

    buttonOf(fixture).click();

    expect(personal.value(target).inWatchlist).toBe(true);
    expect(actions.isPending(target)).toBe(true);
    fixture.detectChanges();
    expect(buttonOf(fixture, 0).textContent).toContain('In watchlist');
    expect(buttonOf(fixture, 1).textContent).toContain('In watchlist');
    expect(buttonOf(fixture, 0).getAttribute('aria-pressed')).toBe('true');
    expect(buttonOf(fixture, 1).getAttribute('aria-pressed')).toBe('true');
    expect(buttonOf(fixture, 0).disabled).toBe(true);
    expect(buttonOf(fixture, 1).disabled).toBe(true);

    const request = http.expectOne(`${environment.apiUrl}/watchlist`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toMatchObject({ mediaType: 'MOVIE', tmdbId: 550 });
    request.flush(entry(42));
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 1 });
    fixture.detectChanges();

    expect(personal.rowIds(target).watchlistItemId).toBe(42);
    expect(actions.isPending(target)).toBe(false);
    expect(buttonOf(fixture, 0).textContent).toContain('In watchlist');
    expect(buttonOf(fixture, 1).textContent).toContain('In watchlist');
    expect(buttonOf(fixture, 0).disabled).toBe(false);
    expect(buttonOf(fixture, 1).disabled).toBe(false);
  });

  it('removes with the batch-provided id and never walks watchlist pages', async () => {
    const fixture = create({ signedIn: true });
    await hydrate(fixture, { inWatchlist: true }, { watchlistItemId: 42 });

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/watchlist/42`);
    expect(request.request.method).toBe('DELETE');
    expect(personal.value(target).inWatchlist).toBe(false);
    fixture.detectChanges();
    expect(buttonOf(fixture).textContent).toContain('Add to watchlist');
    http.expectNone(isListRead);

    request.flush(null);
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    fixture.detectChanges();

    expect(buttonOf(fixture).textContent).toContain('Add to watchlist');
    expect(buttonOf(fixture).getAttribute('aria-pressed')).toBe('false');
    expect(personal.rowIds(target).watchlistItemId).toBeNull();
    http.expectNone(isListRead);
  });

  it('rolls back the complete shared snapshot when saving fails', async () => {
    const fixture = create({ signedIn: true });
    await hydrate(
      fixture,
      { inWatchlist: false, favorite: true, rating: 6, watched: true, logCount: 2 },
      { favoriteItemId: 5, ratingId: 6 },
    );
    const before = personal.capture(target);

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/watchlist`);
    expect(personal.value(target)).toMatchObject({
      inWatchlist: true, favorite: true, rating: 6, watched: true, logCount: 2,
    });
    request.flush(
      { status: 502, message: 'Upstream media service is unavailable', path: '/api/watchlist' },
      { status: 502, statusText: 'Bad Gateway' },
    );
    fixture.detectChanges();

    expect(personal.capture(target)).toEqual(before);
    expect(actions.isPending(target)).toBe(false);
    expect(buttonOf(fixture).textContent).toContain('Add to watchlist');
    expect(fixture.nativeElement.querySelector('.watchlist-error')?.textContent)
      .toContain('Upstream media service is unavailable');
    http.expectNone(`${environment.apiUrl}/watchlist/count`);
    http.expectNone(isListRead);
  });

  it('sends anonymous visitors to login with a return URL and no requests', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = create();

    buttonOf(fixture).click();

    expect(navigate).toHaveBeenCalledWith(
      ['/login'],
      expect.objectContaining({ queryParams: expect.objectContaining({ returnUrl: expect.any(String) }) }),
    );
    http.expectNone(`${environment.apiUrl}/watchlist`);
    http.expectNone(`${environment.apiUrl}/personal/batch`);
  });

  it('compact variant hides the fallback label but keeps an accessible name', () => {
    const fixture = create({ startSaved: true, compact: true });
    const button = buttonOf(fixture);

    expect(button.querySelector('.label')).toBeNull();
    expect(button.getAttribute('aria-label')).toBe('Remove from watchlist');
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });
});

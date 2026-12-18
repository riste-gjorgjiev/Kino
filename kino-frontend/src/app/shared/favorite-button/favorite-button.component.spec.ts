import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, viewChild } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { FavoriteButtonComponent } from './favorite-button.component';
import { FavoriteService } from '../../core/favorites/favorite.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { UserDto } from '../../core/models/auth.models';
import { environment } from '../../../environments/environment';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function signedInToken(): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `h.${payload}.s`;
}

const entry = (id: number) => ({
  id, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: null, rating: null, addedAt: '2026-12-01T00:00:00Z',
  detailId: 550, seasonNumber: null, episodeNumber: null,
});

@Component({
  imports: [FavoriteButtonComponent],
  template: `<app-favorite-button #btn [target]="{ mediaType: 'MOVIE', tmdbId: 550 }" [initialFavorite]="start" />`,
})
class Host {
  start = false;
  readonly button = viewChild.required(FavoriteButtonComponent);
}

describe('FavoriteButtonComponent', () => {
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
    TestBed.inject(FavoriteService).reset();
    http.verify();
  });

  function create(options: { signedIn?: boolean; start?: boolean } = {}): ComponentFixture<Host> {
    if (options.signedIn) TokenStorage.save(signedInToken(), 'r', user);
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.start = options.start ?? false;
    fixture.detectChanges();
    return fixture;
  }

  const buttonOf = (fixture: ComponentFixture<Host>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.favorite-btn')!;

  it('favorites on click and flips the label', () => {
    const fixture = create({ signedIn: true });
    expect(buttonOf(fixture).textContent).toContain('Favorite');
    expect(buttonOf(fixture).getAttribute('aria-pressed')).toBe('false');

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/favorites`);
    expect(request.request.method).toBe('PUT');
    request.flush(entry(42));
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 1 });
    fixture.detectChanges();

    expect(buttonOf(fixture).textContent).toContain('Favorited');
    expect(buttonOf(fixture).getAttribute('aria-pressed')).toBe('true');
  });

  it('unfavorites a title loaded from details by finding its id via the list', () => {
    const fixture = create({ signedIn: true, start: true });

    buttonOf(fixture).click();
    // The id was never seen this session, so the service asks for the list once.
    http.expectOne(req => req.url === `${environment.apiUrl}/favorites`)
      .flush({ page: 1, totalPages: 1, items: [entry(42)], totalResults: 1 });
    const request = http.expectOne(`${environment.apiUrl}/favorites/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 0 });
    fixture.detectChanges();

    expect(buttonOf(fixture).textContent).toContain('Favorite');
  });

  it('unfavorites using the id captured when it was added', () => {
    const fixture = create({ signedIn: true });

    buttonOf(fixture).click();
    http.expectOne(`${environment.apiUrl}/favorites`).flush(entry(42));
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 1 });
    fixture.detectChanges();

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/favorites/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 0 });
    fixture.detectChanges();

    expect(buttonOf(fixture).textContent).toContain('Favorite');
  });

  it('sends anonymous visitors to login', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = create();

    buttonOf(fixture).click();

    expect(navigate).toHaveBeenCalledWith(
      ['/login'],
      expect.objectContaining({ queryParams: expect.objectContaining({ returnUrl: expect.any(String) }) }),
    );
  });

  it('reverts the optimistic flip when the request fails', () => {
    const fixture = create({ signedIn: true });

    buttonOf(fixture).click();
    http.expectOne(`${environment.apiUrl}/favorites`).flush(
      { status: 502, message: 'Upstream media service is unavailable' },
      { status: 502, statusText: 'Bad Gateway' },
    );
    fixture.detectChanges();

    expect(buttonOf(fixture).getAttribute('aria-pressed')).toBe('false');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Upstream media service is unavailable');
  });
});

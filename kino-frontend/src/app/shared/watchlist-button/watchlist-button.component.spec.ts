import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, viewChild } from '@angular/core';
import { WatchlistButtonComponent } from './watchlist-button.component';
import { TokenStorage } from '../../core/auth/token-storage';
import { WatchlistService } from '../../core/watchlist/watchlist.service';
import { UserDto } from '../../core/models/auth.models';
import { environment } from '../../../environments/environment';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function signedInToken(): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `h.${payload}.s`;
}

@Component({
  imports: [WatchlistButtonComponent],
  template: `<app-watchlist-button #btn [target]="{ mediaType: 'MOVIE', tmdbId: 550 }" [initialSaved]="startSaved" [compact]="compact" />`,
})
class Host {
  startSaved = false;
  compact = false;
  readonly button = viewChild.required(WatchlistButtonComponent);
}

const entry = (id: number) => ({
  id, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, title: 'Fight Club',
  subtitle: null, posterUrl: null, releaseDate: null, rating: null, addedAt: '2026-12-01T00:00:00Z',
  detailId: 550, seasonNumber: null, episodeNumber: null,
});

describe('WatchlistButtonComponent', () => {
  let http: HttpTestingController;

  function create(options: { signedIn?: boolean; startSaved?: boolean; compact?: boolean } = {}): ComponentFixture<Host> {
    if (options.signedIn) {
      TokenStorage.save(signedInToken(), 'r', user);
    }
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.startSaved = options.startSaved ?? false;
    fixture.componentInstance.compact = options.compact ?? false;
    fixture.detectChanges();
    return fixture;
  }

  const buttonOf = (fixture: ComponentFixture<Host>) =>
    fixture.nativeElement.querySelector('button') as HTMLButtonElement;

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
    TestBed.inject(WatchlistService).reset();
  });

  it('saves on click when signed in and flips the label', () => {
    const fixture = create({ signedIn: true });
    const button = buttonOf(fixture);
    expect(button.textContent).toContain('Add to watchlist');
    expect(button.getAttribute('aria-pressed')).toBe('false');

    button.click();
    const request = http.expectOne(`${environment.apiUrl}/watchlist`);
    expect(request.request.method).toBe('PUT');
    request.flush(entry(42));
    fixture.detectChanges();

    expect(button.textContent).toContain('In watchlist');
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });

  it('removes using the row id captured when it was saved', () => {
    const fixture = create({ signedIn: true });
    buttonOf(fixture).click();
    http.expectOne(`${environment.apiUrl}/watchlist`).flush(entry(42));
    fixture.detectChanges();

    buttonOf(fixture).click();
    const request = http.expectOne(`${environment.apiUrl}/watchlist/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    fixture.detectChanges();

    expect(buttonOf(fixture).textContent).toContain('Add to watchlist');
  });

  it('sends anonymous visitors to login with a return URL', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = create();

    buttonOf(fixture).click();

    expect(navigate).toHaveBeenCalledWith(
      ['/login'],
      expect.objectContaining({ queryParams: expect.objectContaining({ returnUrl: expect.any(String) }) }),
    );
    http.expectNone(`${environment.apiUrl}/watchlist`);
  });

  it('reverts the optimistic update when the save fails', () => {
    const fixture = create({ signedIn: true });
    const button = buttonOf(fixture);

    button.click();
    http.expectOne(`${environment.apiUrl}/watchlist`).flush(
      { status: 502, message: 'Upstream media service is unavailable', path: '/api/watchlist' },
      { status: 502, statusText: 'Bad Gateway' },
    );
    fixture.detectChanges();

    expect(button.textContent).toContain('Add to watchlist');
    expect(fixture.nativeElement.querySelector('.watchlist-error')?.textContent)
      .toContain('Upstream media service is unavailable');
  });

  it('an initially saved title without a known row id stays saved and explains why', () => {
    const fixture = create({ signedIn: true, startSaved: true });
    const button = buttonOf(fixture);
    expect(button.textContent).toContain('In watchlist');

    button.click();
    fixture.detectChanges();

    http.expectNone(`${environment.apiUrl}/watchlist/undefined`);
    expect(button.textContent).toContain('In watchlist');
    expect(fixture.nativeElement.querySelector('.watchlist-error')).not.toBeNull();
  });

  it('compact variant hides the text label but keeps an accessible name', () => {
    const fixture = create({ startSaved: true, compact: true });
    const button = buttonOf(fixture);

    expect(button.querySelector('.label')).toBeNull();
    expect(button.getAttribute('aria-label')).toBe('Remove from watchlist');
  });
});

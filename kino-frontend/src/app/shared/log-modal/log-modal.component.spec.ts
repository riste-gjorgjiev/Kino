import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { LogModalComponent } from './log-modal.component';
import { LogModalService } from '../../core/logs/log-modal.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';

const target = { mediaType: 'MOVIE' as const, tmdbId: 550 };
const snapshot = { title: 'Fight Club', subtitle: null, posterUrl: null, releaseDate: '1999-10-15', rating: 8.4 };
const personal = { inWatchlist: true, favorite: false, rating: null, watched: false, logCount: 0 };
const USER = { id: 7, email: 'a@b.c', displayName: 'Riste', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'r', USER as never);
}

describe('LogModalComponent', () => {
  let http: HttpTestingController;
  let modal: LogModalService;
  let fixture: ComponentFixture<LogModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LogModalComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    modal = TestBed.inject(LogModalService);
    signIn();
  });

  afterEach(() => {
    modal.reset();
    localStorage.clear();
    document.body.style.overflow = '';
    http.verify();
  });

  async function open(): Promise<void> {
    modal.open({ target, snapshot, personal });
    fixture = TestBed.createComponent(LogModalComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('saves one atomic log with draft rating and Like, then closes', async () => {
    await open();
    const component = fixture.componentInstance;
    component.reviewBody = 'Great film';
    component.setScore(9);
    component.toggleFavorite();
    component.save();

    const request = http.expectOne(`${environment.apiUrl}/logs`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      mediaType: 'MOVIE', tmdbId: 550, rating: 9, clearRating: false,
      favorite: true, reviewBody: 'Great film', rewatch: false,
    });
    expect(request.request.body.watchedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    request.flush({
      target,
      snapshot,
      personal: { inWatchlist: false, favorite: true, rating: 9, watched: true, logCount: 1 },
      diaryEntry: {
        id: 1, itemType: 'MOVIE', mediaType: 'MOVIE', tmdbId: 550, detailId: 550,
        authorId: 7, authorDisplayName: 'Member', body: 'Great film', score: 9, ratingStars: 4.5,
        watchedOn: '2026-12-19', rewatch: false, createdAt: '2026-12-19T00:00:00Z',
        updatedAt: '2026-12-19T00:00:00Z', mine: true, seasonNumber: null, episodeNumber: null,
        entryType: 'REVIEW', title: 'Fight Club', subtitle: null, posterUrl: null,
        releaseDate: '1999-10-15', releaseYear: 1999, liked: true,
      },
      diaryEntryType: 'REVIEW',
      removedFromWatchlist: true,
    });
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    http.expectOne(`${environment.apiUrl}/favorites/count`).flush({ count: 1 });
    http.expectOne(`${environment.apiUrl}/personal/batch`).flush({
      items: [{
        target,
        personal: { inWatchlist: false, favorite: true, rating: 9, watched: true, logCount: 1 },
        watchlistItemId: null,
        favoriteItemId: 2,
        ratingId: 3,
      }],
    });
    fixture.detectChanges();

    expect(modal.request()).toBeNull();
    expect(component.saving()).toBe(false);
  });

  it('keeps the draft open and shows an error when saving fails', async () => {
    await open();
    fixture.componentInstance.save();
    http.expectOne(`${environment.apiUrl}/logs`).flush(
      { message: 'Could not save' },
      { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();

    expect(modal.request()).not.toBeNull();
    expect(fixture.componentInstance.saving()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Could not save');
  });

  it('keeps the current title fixed and hides the title search for a target', async () => {
    await open();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('#log-title-search')).toBeNull();
    expect(element.textContent).toContain('Fight Club');
  });

  it('opens the title-first search flow for a new log', async () => {
    modal.openBlank();
    fixture = TestBed.createComponent(LogModalComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#log-title-search')).not.toBeNull();
    expect(fixture.componentInstance.target).toBeNull();
  });

  it('hydrates a title picked in the global log flow before applying its state', async () => {
    await open();
    const component = fixture.componentInstance;
    component.onTitleSelected({
      id: 551, mediaType: 'MOVIE', title: 'Another Film', posterUrl: null, rating: 7.5, date: '2024-01-01',
    });
    const request = http.expectOne(req => req.url === `${environment.apiUrl}/personal`);
    expect(request.request.params.get('tmdbId')).toBe('551');
    request.flush({
      target: { mediaType: 'MOVIE', tmdbId: 551 },
      snapshot: { ...snapshot, title: 'Another Film' },
      personal: { inWatchlist: false, favorite: true, rating: 7, watched: true, logCount: 2 },
    });

    expect(component.hydrating()).toBe(false);
    expect(component.target?.tmdbId).toBe(551);
    expect(component.score).toBe(7);
    expect(component.favorite).toBe(true);
    expect(component.rewatch).toBe(true);
  });
});

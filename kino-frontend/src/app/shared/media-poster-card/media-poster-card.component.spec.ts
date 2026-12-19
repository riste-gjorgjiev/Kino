import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { MediaPosterCardComponent } from './media-poster-card.component';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { PersonalTarget } from '../../core/models/personal.models';
import { PersonalService } from '../../core/personal/personal.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';

const movie: MediaCardDto = {
  id: 550, mediaType: 'MOVIE', title: 'Fight Club', posterUrl: '/poster.jpg', rating: 8.4, date: '1999-10-15',
};
const target: PersonalTarget = { mediaType: 'MOVIE', tmdbId: 550 };

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'refresh', {
    id: 7, email: 'member@example.com', displayName: 'Member', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
  });
}

describe('MediaPosterCardComponent', () => {
  let fixture: ComponentFixture<MediaPosterCardComponent>;
  let component: MediaPosterCardComponent;
  let http: HttpTestingController;
  let personal: PersonalService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [MediaPosterCardComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  async function create(signedIn = true, item: MediaCardDto = movie): Promise<void> {
    if (signedIn) signIn();
    fixture = TestBed.createComponent(MediaPosterCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
    personal = TestBed.inject(PersonalService);
    await fixture.whenStable();
  }

  async function hydrate(): Promise<void> {
    const done = firstValueFrom(personal.hydrateMany([target]));
    http.expectOne(`${environment.apiUrl}/personal/batch`).flush({
      items: [{
        target,
        personal: { inWatchlist: false, favorite: false, rating: null, watched: false, logCount: 0 },
        watchlistItemId: null, favoriteItemId: null, ratingId: null,
      }],
    });
    await done;
    fixture.detectChanges();
  }

  it('renders guests with navigation and no editable action DOM', async () => {
    await create(false);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-poster-actions]')).toBeNull();
    expect(element.querySelector('a')?.getAttribute('title')).toBe('Fight Club (1999)');
    http.expectNone(`${environment.apiUrl}/personal/batch`);
  });

  it('does not hydrate itself and enables actions only after surface hydration', async () => {
    await create();
    http.expectNone(`${environment.apiUrl}/personal/batch`);
    const watch = fixture.nativeElement.querySelector('button[aria-label="Mark watched"]') as HTMLButtonElement;
    expect(watch.disabled).toBe(true);
    await hydrate();
    const ready = fixture.nativeElement.querySelector('button[aria-label="Mark watched"]') as HTMLButtonElement;
    expect(ready.disabled).toBe(false);
  });

  it('updates watched state optimistically and reconciles the response', async () => {
    await create();
    await hydrate();
    (fixture.nativeElement.querySelector('button[aria-label="Mark watched"]') as HTMLButtonElement).click();
    expect(personal.value(target).watched).toBe(true);
    const request = http.expectOne(`${environment.apiUrl}/watched`);
    expect(request.request.method).toBe('PUT');
    request.flush({
      target,
      snapshot: { title: movie.title, subtitle: null, posterUrl: movie.posterUrl, releaseDate: movie.date, rating: movie.rating },
      personal: { inWatchlist: false, favorite: false, rating: null, watched: true, logCount: 0 },
    });
    http.expectOne(`${environment.apiUrl}/watchlist/count`).flush({ count: 0 });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button[aria-label="Remove watched marker"]')).not.toBeNull();
  });

  it('rolls back and shows an error when a quick action fails', async () => {
    await create();
    await hydrate();
    (fixture.nativeElement.querySelector('button[aria-label="Mark watched"]') as HTMLButtonElement).click();
    http.expectOne(`${environment.apiUrl}/watched`).flush(
      { message: 'Failed' }, { status: 500, statusText: 'Failed' },
    );
    fixture.detectChanges();
    expect(personal.value(target).watched).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Failed');
  });

  it('opens the root log modal with the latest shared state from the popover', async () => {
    await create();
    await hydrate();
    const trigger = fixture.nativeElement.querySelector('button[aria-label^="More actions"]') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    expect(component.fallbackOpen()).toBe(true);
    const logButton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find(button => button.textContent?.includes('Review or log...'));
    logButton?.click();
    const request = TestBed.inject(LogModalService).request();
    expect(request?.target).toEqual(target);
    expect(request?.snapshot?.title).toBe('Fight Club');
    expect(component.fallbackOpen()).toBe(false);
  });

  it('never renders actions for people', async () => {
    await create(true, { ...movie, mediaType: 'PERSON', title: 'A Person' });
    expect(fixture.nativeElement.querySelector('[data-poster-actions]')).toBeNull();
  });

  it('renders a read-only watched indicator without hydrating personal state', async () => {
    await create(false);
    fixture.componentRef.setInput('quickActions', false);
    fixture.componentRef.setInput('watched', true);
    fixture.detectChanges();
    const indicator = fixture.nativeElement.querySelector('.watched-indicator');
    expect(indicator?.getAttribute('data-watched')).toBe('true');
    expect(indicator?.getAttribute('aria-label')).toBe('Watched');
    expect(fixture.nativeElement.querySelector('[data-poster-actions]')).toBeNull();
    http.expectNone(`${environment.apiUrl}/personal/batch`);

    fixture.componentRef.setInput('watched', null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.watched-indicator')).toBeNull();
    fixture.componentRef.setInput('watched', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.watched-indicator')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-watched="false"]')?.textContent).toContain('Not watched');
  });
});

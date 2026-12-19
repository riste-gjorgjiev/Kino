import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { DetailActionPanelComponent } from './detail-action-panel.component';
import { PersonalTarget } from '../../core/models/personal.models';
import { MediaSnapshot } from '../../core/models/watchlist.models';
import { PersonalService } from '../../core/personal/personal.service';
import { LogModalService } from '../../core/logs/log-modal.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { environment } from '../../../environments/environment';

const target: PersonalTarget = { mediaType: 'MOVIE', tmdbId: 550 };
const snapshot: MediaSnapshot = {
  title: 'Fight Club', subtitle: null, posterUrl: '/p.jpg', releaseDate: '1999-10-15', rating: 8.4,
};

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '7', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'refresh', {
    id: 7, email: 'member@example.com', displayName: 'Member', role: 'USER', createdAt: '2026-01-01T00:00:00Z',
  });
}

describe('DetailActionPanelComponent', () => {
  let fixture: ComponentFixture<DetailActionPanelComponent>;
  let component: DetailActionPanelComponent;
  let http: HttpTestingController;
  let personal: PersonalService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [DetailActionPanelComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  async function create(signedIn: boolean): Promise<void> {
    if (signedIn) signIn();
    fixture = TestBed.createComponent(DetailActionPanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('target', target);
    fixture.componentRef.setInput('snapshot', snapshot);
    fixture.componentRef.setInput('returnUrl', '/movies/details/550');
    fixture.componentRef.setInput('shareUrl', 'https://kino.test/movies/details/550');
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

  it('renders only auth CTAs for guests', async () => {
    await create(false);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Sign in to log, rate or review');
    expect(element.querySelector('a[href^="/login"]')?.getAttribute('href')).toContain('returnUrl=');
    expect(element.querySelector('a[href^="/register"]')).not.toBeNull();
    expect(element.querySelector('app-star-rating')).toBeNull();
    expect(element.querySelector('app-watched-button')).toBeNull();
  });

  it('disables member writes until batch hydration completes', async () => {
    await create(true);
    expect(component.ready()).toBe(false);
    expect(component.disabled()).toBe(true);
    await hydrate();
    expect(component.ready()).toBe(true);
    expect(component.disabled()).toBe(false);
  });

  it('opens the root log modal with authoritative shared state', async () => {
    await create(true);
    await hydrate();
    component.openLog();
    const request = TestBed.inject(LogModalService).request();
    expect(request?.target).toEqual(target);
    expect(request?.snapshot).toEqual(snapshot);
    expect(request?.personal).toEqual(personal.value(target));
  });

  it('shows clipboard success and failure feedback', async () => {
    await create(true);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await component.share();
    expect(writeText).toHaveBeenCalledWith('https://kino.test/movies/details/550');
    expect(component.shareMessage()).toBe('Link copied to clipboard');
    expect(component.shareError()).toBe(false);

    writeText.mockRejectedValueOnce(new Error('denied'));
    await component.share();
    expect(component.shareError()).toBe(true);
    expect(component.shareMessage()).toContain('Could not copy');
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Home } from './home';
import { KinoApiService } from '../../kino-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { TokenStorage } from '../../core/auth/token-storage';
import { UserDto } from '../../core/models/auth.models';

const user: UserDto = {
  id: 1,
  email: 'a@b.c',
  displayName: 'Riste',
  role: 'USER',
  createdAt: '2026-01-01T00:00:00Z',
};

const landing = {
  hero: null,
  popular: [],
};

const emptyPage = { page: 1, totalPages: 1, totalResults: 0, items: [] };

function signIn(): void {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + 3600 }));
  TokenStorage.save(`h.${payload}.s`, 'r', user);
}

describe('Home', () => {
  let fixture: ComponentFixture<Home>;
  let api: Record<'homeLanding' | 'homeActivity' | 'trendingMovies' | 'trendingTv', ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    localStorage.clear();
    api = {
      homeLanding: vi.fn(() => of(landing)),
      homeActivity: vi.fn(() => of([])),
      trendingMovies: vi.fn(() => of(emptyPage)),
      trendingTv: vi.fn(() => of(emptyPage)),
    };

    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), { provide: KinoApiService, useValue: api }],
    }).compileComponents();
  });

  afterEach(() => localStorage.clear());

  function create(): void {
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
  }

  it('shows only the guest landing to anonymous visitors', () => {
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-guest-landing')).not.toBeNull();
    expect(element.querySelector('app-member-home')).toBeNull();
    expect(element.textContent).toContain("Track films & shows you've watched.");
    expect(element.textContent).toContain('Kino Lets You…');
    expect(api.homeLanding).toHaveBeenCalled();
    expect(api.homeActivity).not.toHaveBeenCalled();
  });

  it('shows only the member home to signed-in users', () => {
    signIn();
    create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-member-home')).not.toBeNull();
    expect(element.querySelector('app-guest-landing')).toBeNull();
    expect(element.textContent).toContain('Welcome back, Riste.');
    expect(element.textContent).not.toContain('Kino Lets You…');
    expect(api.trendingMovies).toHaveBeenCalledWith('week', 1);
    expect(api.trendingTv).toHaveBeenCalledWith('week', 1);
    expect(api.homeActivity).toHaveBeenCalled();
  });

  it('switches back to the guest landing when the session is cleared', () => {
    signIn();
    create();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-member-home')).not.toBeNull();

    TestBed.inject(AuthService).clearSession();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('app-member-home')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-guest-landing')).not.toBeNull();
  });
});

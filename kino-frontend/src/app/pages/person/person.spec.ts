import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { Person } from './person';
import { KinoApiService } from '../../kino-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { WatchedService } from '../../core/watched/watched.service';
import { PersonCreditDto } from '../../core/models/person-credit-dto';
import { PersonDetailsDto } from '../../core/models/person-details-dto';

function credit(id: number, mediaType: 'MOVIE' | 'TV', title: string, overrides: Partial<PersonCreditDto> = {}): PersonCreditDto {
  return {
    id,
    mediaType,
    title,
    posterUrl: null,
    rating: 7.5,
    date: '2024-01-15',
    character: null,
    popularity: 50,
    roles: [],
    ...overrides,
  };
}

const cast = (character = 'Role', creditId: string | null = null) => ({
  creditId, type: 'CAST' as const, character, department: null, job: null,
});
const crew = (job: string | null, department = 'Directing', creditId: string | null = null) => ({
  creditId, type: 'CREW' as const, character: null, department, job,
});

function personWith(credits: PersonCreditDto[]): PersonDetailsDto {
  return {
    id: 1000,
    name: 'Test Actor',
    biography: 'A test biography',
    profileUrl: 'https://image.tmdb.org/t/p/w500/actor.jpg',
    birthday: '1980-05-15',
    deathday: null,
    placeOfBirth: 'Los Angeles, USA',
    alsoKnownAs: ['Test Actor Jr.'],
    knownForDepartment: 'Acting',
    credits,
  };
}

const mockPerson = personWith([
  credit(100, 'MOVIE', 'Test Movie', {
    character: 'Test Character',
    popularity: 10,
    roles: [cast('Test Character', 'cast-1')],
  }),
]);

describe('Person', () => {
  let component: Person;
  let fixture: ComponentFixture<Person>;
  let apiService: { personDetails: ReturnType<typeof vi.fn> };
  let watchedService: { check: ReturnType<typeof vi.fn> };
  let authenticated: ReturnType<typeof signal<boolean>>;
  let sessionCleared: Subject<void>;
  let sessionStarted: Subject<void>;
  let routerEvents: Subject<NavigationEnd>;
  let router: { events: Subject<NavigationEnd>; navigate: ReturnType<typeof vi.fn> };
  let currentId = '1000';
  let currentQuery: Record<string, string> = {};
  let route: ActivatedRoute;

  beforeEach(async () => {
    currentId = '1000';
    currentQuery = {};
    authenticated = signal(false);
    sessionCleared = new Subject<void>();
    sessionStarted = new Subject<void>();
    routerEvents = new Subject<NavigationEnd>();
    router = { events: routerEvents, navigate: vi.fn().mockResolvedValue(true) };
    route = {
      snapshot: {
        get paramMap() { return convertToParamMap({ id: currentId }); },
        get queryParamMap() { return convertToParamMap(currentQuery); },
      },
    } as unknown as ActivatedRoute;
    apiService = { personDetails: vi.fn().mockReturnValue(of(mockPerson)) };
    watchedService = {
      check: vi.fn().mockImplementation((mediaType: 'MOVIE' | 'TV') => of({
        mediaType,
        watchedTmdbIds: [],
      })),
    };

    await TestBed.configureTestingModule({
      imports: [Person],
      providers: [
        { provide: KinoApiService, useValue: apiService },
        { provide: WatchedService, useValue: watchedService },
        {
          provide: AuthService,
          useValue: { isAuthenticated: authenticated, sessionCleared, sessionStarted },
        },
        { provide: ActivatedRoute, useValue: route },
        { provide: Router, useValue: router },
      ],
    }).overrideComponent(Person, { set: { template: '' } }).compileComponents();

    fixture = TestBed.createComponent(Person);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.clear();
  });

  function init(): void {
    fixture.detectChanges();
  }

  function navigate(): void {
    routerEvents.next(new NavigationEnd(1, `/person/${currentId}`, `/person/${currentId}`));
  }

  it('should create and load person details exactly once on init', () => {
    init();
    navigate();
    expect(component).toBeTruthy();
    expect(apiService.personDetails).toHaveBeenCalledTimes(1);
    expect(apiService.personDetails).toHaveBeenCalledWith(1000);
    expect(component.data).toEqual(mockPerson);
    expect(component.loading).toBeFalsy();
  });

  it('should handle public errors independently from private progress', () => {
    apiService.personDetails.mockReturnValue(throwError(() => new Error('API error')));
    init();
    expect(component.error).toBe('Failed to load person details');
    expect(component.loading).toBeFalsy();
    expect(component.progressError).toBe('');
    expect(watchedService.check).not.toHaveBeenCalled();
  });

  it('retries a failed public load explicitly without changing the private error channel', () => {
    apiService.personDetails
      .mockReturnValueOnce(throwError(() => new Error('API error')))
      .mockReturnValueOnce(of(mockPerson));
    init();
    expect(component.error).toBe('Failed to load person details');
    component.load();
    expect(apiService.personDetails).toHaveBeenCalledTimes(2);
    expect(component.data).toEqual(mockPerson);
    expect(component.error).toBe('');
    expect(component.progressError).toBe('');
  });

  it('should calculate age and format dates and credit links', () => {
    init();
    expect(component.calculateAge()).toBeGreaterThanOrEqual(44);
    expect(component.formatDate('2024-01-15')).toContain('2024');
    expect(component.formatDate(null)).toBe('');
    expect(component.getCreditYear('2024-01-15')).toBe('2024');
    expect(component.getCreditYear(null)).toBe('');
    expect(component.getCreditLink(mockPerson.credits[0])).toEqual(['/movies/details', 100]);
    expect(component.getCreditLink(credit(200, 'TV', 'Show'))).toEqual(['/tv/details', 200]);
    expect(component.calculateAge()).not.toBeNull();
    component.data = { ...mockPerson, birthday: null };
    expect(component.calculateAge()).toBeNull();
  });

  it('matches every Role×Media combination using any CAST and only Director crew jobs', () => {
    const credits = [
      credit(1, 'MOVIE', 'Same', { roles: [cast('A', '1a'), crew('Director', 'Directing', '1b')] }),
      credit(2, 'MOVIE', 'Same', { roles: [crew('director', 'Directing', '2a')] }),
      credit(3, 'TV', 'Same', { roles: [cast('B', '3a')] }),
      credit(4, 'TV', 'Same', { roles: [crew('Producer', 'Directing', '4a')] }),
      // A duplicate with another role must not create another denominator.
      credit(1, 'MOVIE', 'Same', { roles: [cast('C', '1c')] }),
    ];
    component.data = personWith(credits);

    component.roleFilter = 'all';
    component.mediaTypeFilter = 'ALL';
    expect(component.filteredCredits.map(item => item.id)).toEqual([1, 2, 3, 4]);
    component.roleFilter = 'actor';
    expect(component.filteredCredits.map(item => item.id)).toEqual([1, 3]);
    component.mediaTypeFilter = 'MOVIE';
    expect(component.filteredCredits.map(item => item.id)).toEqual([1]);
    component.mediaTypeFilter = 'TV';
    expect(component.filteredCredits.map(item => item.id)).toEqual([3]);
    component.roleFilter = 'director';
    expect(component.filteredCredits.map(item => item.id)).toEqual([]);
    component.mediaTypeFilter = 'ALL';
    expect(component.filteredCredits.map(item => item.id)).toEqual([1, 2]);
    component.mediaTypeFilter = 'MOVIE';
    expect(component.filteredCredits.map(item => item.id)).toEqual([1, 2]);
    component.roleFilter = 'all';
    component.mediaTypeFilter = 'TV';
    expect(component.filteredCredits.map(item => item.id)).toEqual([3, 4]);
  });

  it('sorts popularity and release date descending with nulls last and deterministic ties', () => {
    component.data = personWith([
      credit(4, 'MOVIE', 'Zulu', { popularity: null, date: null }),
      credit(3, 'TV', 'Alpha', { popularity: 10, date: '2020-01-01' }),
      credit(2, 'MOVIE', 'Alpha', { popularity: 10, date: '2024-01-01' }),
      credit(1, 'MOVIE', 'Beta', { popularity: 5, date: '2024-01-01' }),
    ]);
    component.sortBy = 'popularity';
    expect(component.filteredCredits.map(item => item.id)).toEqual([2, 3, 1, 4]);
    component.sortBy = 'releaseDate';
    expect(component.filteredCredits.map(item => item.id)).toEqual([2, 1, 3, 4]);
  });

  it('uses all unique filtered credits for progress, rounds, and reuses one full-set check', () => {
    authenticated.set(true);
    watchedService.check.mockImplementation((mediaType: 'MOVIE' | 'TV') => of({
      mediaType,
      watchedTmdbIds: mediaType === 'MOVIE' ? [1] : [],
    }));
    apiService.personDetails.mockReturnValue(of(personWith([
      credit(1, 'MOVIE', 'One', { roles: [cast('A', '1a'), crew('Director', 'Directing', '1b')] }),
      credit(1, 'MOVIE', 'One', { roles: [cast('Again', '1c')] }),
      credit(2, 'MOVIE', 'Two', { roles: [cast('B', '2a')] }),
      credit(3, 'TV', 'Three', { roles: [cast('C', '3a')] }),
    ])));
    init();
    expect(watchedService.check).toHaveBeenCalledTimes(2);
    expect(watchedService.check).toHaveBeenCalledWith('MOVIE', [1, 2]);
    expect(watchedService.check).toHaveBeenCalledWith('TV', [3]);
    expect(component.progressTotal).toBe(3);
    expect(component.progressWatched).toBe(1);
    expect(component.progressPercent).toBe(33);
    expect(component.progressText).toBe("You've watched 1 of 3 · 33%");

    component.setRole('actor');
    component.setMediaType('MOVIE');
    expect(component.progressTotal).toBe(2);
    expect(component.progressWatched).toBe(1);
    expect(component.progressPercent).toBe(50);
    expect(watchedService.check).toHaveBeenCalledTimes(2);
    expect(apiService.personDetails).toHaveBeenCalledTimes(1);
    expect(component.watchedFor(component.filteredCredits[0])).toBe(true);
    expect(component.watchedFor(component.filteredCredits[1])).toBe(false);
  });

  it('has a clean zero-denominator state and never turns loading or failure into false', () => {
    authenticated.set(true);
    component.data = personWith([credit(1, 'MOVIE', 'One', { roles: [cast()] })]);
    component.roleFilter = 'director';
    component.progressLoaded = true;
    expect(component.progressTotal).toBe(0);
    expect(component.progressPercent).toBe(0);
    expect(component.progressText).toBe("You've watched 0 of 0 · 0%");
    component.progressLoaded = false;
    expect(component.watchedFor(component.uniqueCredits[0])).toBeNull();
    component.progressError = 'Failed to load watched progress';
    expect(component.watchedFor(component.uniqueCredits[0])).toBeNull();
  });

  it('makes zero private calls for guests', () => {
    init();
    expect(watchedService.check).not.toHaveBeenCalled();
    expect(component.progressStatus).toBe('guest');
    expect(component.watchedFor(mockPerson.credits[0])).toBeNull();
  });

  it('keeps public data visible after progress failure and retries only progress', () => {
    authenticated.set(true);
    watchedService.check.mockImplementation((mediaType: 'MOVIE' | 'TV') => mediaType === 'MOVIE'
      ? throwError(() => new Error('private'))
      : of({ mediaType, watchedTmdbIds: [] }));
    init();
    expect(component.data).toEqual(mockPerson);
    expect(component.error).toBe('');
    expect(component.progressError).toBe('Failed to load watched progress');
    expect(component.progressLoaded).toBe(false);

    watchedService.check.mockImplementation((mediaType: 'MOVIE' | 'TV') => of({
      mediaType, watchedTmdbIds: mediaType === 'MOVIE' ? [100] : [],
    }));
    component.retryProgress();
    expect(component.progressError).toBe('');
    expect(component.progressLoaded).toBe(true);
    expect(component.progressWatched).toBe(1);
    expect(apiService.personDetails).toHaveBeenCalledTimes(1);
  });

  it('restores URL filters on navigation without refetching details', () => {
    currentQuery = { role: 'director', mediaType: 'TV', sortBy: 'releaseDate' };
    init();
    expect(component.roleFilter).toBe('director');
    expect(component.mediaTypeFilter).toBe('TV');
    expect(component.sortBy).toBe('releaseDate');
    expect(component.canonicalUrl).toContain('role=director');
    expect(component.canonicalUrl).toContain('mediaType=TV');
    expect(component.canonicalUrl).toContain('sortBy=releaseDate');

    currentQuery = { role: 'actor', mediaType: 'MOVIE', sortBy: 'popularity' };
    navigate();
    expect(component.roleFilter).toBe('actor');
    expect(component.mediaTypeFilter).toBe('MOVIE');
    expect(component.sortBy).toBe('popularity');
    expect(apiService.personDetails).toHaveBeenCalledTimes(1);
    currentQuery = { role: 'director', mediaType: 'TV', sortBy: 'releaseDate' };
    navigate();
    expect(component.roleFilter).toBe('director');
    expect(component.mediaTypeFilter).toBe('TV');
    expect(component.sortBy).toBe('releaseDate');
    expect(apiService.personDetails).toHaveBeenCalledTimes(1);
  });

  it('omits default filters from canonical share URLs and reports clipboard success/failure', async () => {
    init();
    expect(component.canonicalUrl).toMatch(/\/person\/1000$/);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    component.setRole('actor');
    component.setMediaType('TV');
    component.setSortBy('releaseDate');
    await component.share();
    expect(writeText).toHaveBeenCalledWith(component.canonicalUrl);
    expect(component.shareMessage()).toBe('Link copied to clipboard');
    expect(component.shareError()).toBe(false);

    writeText.mockRejectedValue(new Error('denied'));
    await component.share();
    expect(component.shareError()).toBe(true);
    expect(component.shareMessage()).toContain('Could not copy');
  });

  it('limits rendered credits to 50 and Show more increments without changing counts', () => {
    const credits = Array.from({ length: 120 }, (_, index) => credit(index + 1, 'MOVIE', `Film ${index + 1}`));
    apiService.personDetails.mockReturnValue(of(personWith(credits)));
    init();
    expect(component.visibleCredits).toHaveLength(50);
    expect(component.filteredCount).toBe(120);
    component.showMore();
    expect(component.visibleCredits).toHaveLength(100);
    component.showMore();
    expect(component.visibleCredits).toHaveLength(120);
    expect(component.hasMoreCredits).toBe(false);
    expect(apiService.personDetails).toHaveBeenCalledTimes(1);
  });

  it('ignores stale person ids and late progress from a cleared session', () => {
    authenticated.set(true);
    const first = new Subject<PersonDetailsDto>();
    const second = new Subject<PersonDetailsDto>();
    apiService.personDetails.mockImplementation((id: number) => id === 1000 ? first : second);
    init();
    currentId = '2000';
    navigate();
    first.next(personWith([credit(1, 'MOVIE', 'Old')]));
    expect(component.data).toBeUndefined();
    second.next({ ...personWith([credit(2, 'MOVIE', 'New')]), id: 2000 });
    expect(component.data?.id).toBe(2000);
    expect(component.data?.credits[0].title).toBe('New');

    const late = new Subject<{ mediaType: 'MOVIE'; watchedTmdbIds: number[] }>();
    watchedService.check.mockReturnValue(late);
    component.retryProgress();
    authenticated.set(false);
    sessionCleared.next();
    late.next({ mediaType: 'MOVIE', watchedTmdbIds: [2] });
    expect(component.progressLoaded).toBe(false);
    expect(component.progressStatus).toBe('guest');
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { Search } from './search';
import { KinoApiService } from '../../kino-api.service';

const results = {
  page: 1,
  totalPages: 1,
  totalResults: 1,
  items: [{ id: 3, mediaType: 'MOVIE' as const, title: 'Batman Begins', posterUrl: null, rating: 8, date: '2005-01-01' }],
};

describe('Search', () => {
  let component: Search;
  let fixture: ComponentFixture<Search>;
  let queryParams: BehaviorSubject<ParamMap>;
  let api: Record<'searchAll' | 'searchMovies' | 'searchTv', ReturnType<typeof vi.fn>>;
  let router: { navigate: ReturnType<typeof vi.fn>; url: string };

  async function setup(initial: Record<string, string> = {}): Promise<void> {
    queryParams = new BehaviorSubject(convertToParamMap(initial));
    api = {
      searchAll: vi.fn(() => of(results)),
      searchMovies: vi.fn(() => of(results)),
      searchTv: vi.fn(() => of(results)),
    };
    await TestBed.configureTestingModule({
      imports: [Search],
      providers: [
        provideRouter([]),
        { provide: KinoApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
              get queryParamMap() { return queryParams.value; },
            },
            queryParamMap: queryParams.asObservable(),
          },
        },
      ],
    }).compileComponents();

    const actualRouter = TestBed.inject(Router);
    router = { navigate: vi.spyOn(actualRouter, 'navigate').mockResolvedValue(true), url: '/search' };
    fixture = TestBed.createComponent(Search);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('creates without searching when q is absent', async () => {
    await setup();

    expect(component).toBeTruthy();
    expect(component.hasSearched).toBe(false);
    expect(api.searchAll).not.toHaveBeenCalled();
  });

  it('restores and runs an all search from q while keeping the legacy URL compatible', async () => {
    await setup({ q: 'batman' });

    expect(component.q).toBe('batman');
    expect(component.tab).toBe('all');
    expect(component.hasSearched).toBe(true);
    expect(api.searchAll).toHaveBeenCalledWith('batman', 1, component.filter);
    expect(component.allItems).toEqual(results.items);
  });

  it('reacts to query URL changes such as browser back navigation', async () => {
    await setup({ q: 'batman' });
    api.searchAll.mockClear();

    queryParams.next(convertToParamMap({ q: 'superman' }));

    expect(component.q).toBe('superman');
    expect(api.searchAll).toHaveBeenCalledWith('superman', 1, component.filter);
  });

  it('writes a submitted query to the URL', async () => {
    await setup();
    component.q = '  new query  ';

    component.submit();

    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { q: 'new query', page: null },
      queryParamsHandling: 'merge',
    }));
  });

  it('restores a scoped tab and its page from the URL', async () => {
    await setup({ q: 'batman', tab: 'movie', page: '2' });

    expect(component.tab).toBe('movie');
    expect(component.currentPage).toBe(2);
    expect(api.searchMovies).toHaveBeenCalledWith('batman', 2, component.filter);
    expect(api.searchAll).not.toHaveBeenCalled();
  });

  it('writes tab buttons to the URL and resets pagination before fetching', async () => {
    await setup({ q: 'batman', tab: 'movie', page: '2' });
    api.searchTv.mockClear();

    component.setTab('tv');

    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { tab: 'tv', page: null },
      queryParamsHandling: 'merge',
    }));
    expect(api.searchTv).not.toHaveBeenCalled();

    queryParams.next(convertToParamMap({ q: 'batman', tab: 'tv' }));
    expect(component.tab).toBe('tv');
    expect(component.currentPage).toBe(1);
    expect(api.searchTv).toHaveBeenCalledWith('batman', 1, component.filter);
  });

  it('restores tabs on back and forward navigation', async () => {
    await setup({ q: 'batman', tab: 'movie' });

    queryParams.next(convertToParamMap({ q: 'batman', tab: 'tv' }));
    expect(component.tab).toBe('tv');
    expect(api.searchTv).toHaveBeenCalledTimes(1);

    queryParams.next(convertToParamMap({ q: 'batman', tab: 'movie' }));
    expect(component.tab).toBe('movie');
    expect(api.searchMovies).toHaveBeenCalledTimes(2);
  });

  it('writes catalog pagination to the URL instead of bypassing it', async () => {
    await setup({ q: 'batman', tab: 'movie' });
    api.searchMovies.mockReturnValue(of({ ...results, totalPages: 3 }));
    component.movieTotalPages = 3;

    component.next();

    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { page: 2 },
      queryParamsHandling: 'merge',
    }));

    queryParams.next(convertToParamMap({ q: 'batman', tab: 'movie', page: '2' }));
    expect(api.searchMovies).toHaveBeenLastCalledWith('batman', 2, component.filter);
  });

  it('resets pagination for a new query and for filter changes', async () => {
    await setup({ q: 'batman', tab: 'movie', page: '3' });
    component.q = 'superman';
    component.submit();
    expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
      queryParams: { q: 'superman', page: null },
    }));

    component.onFilterChanged({ yearFrom: 2020, yearTo: 2029, sortBy: null, sortOrder: 'asc' });
    component.applyFilters();
    expect(router.navigate).toHaveBeenLastCalledWith([], expect.objectContaining({
      queryParams: expect.objectContaining({ page: null, yearFrom: 2020, yearTo: 2029 }),
    }));
  });

  it('falls back safely to all search for an unknown tab', async () => {
    await setup({ q: 'batman', tab: 'invalid' });

    expect(component.tab).toBe('all');
    expect(api.searchAll).toHaveBeenCalledWith('batman', 1, component.filter);
  });
});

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

  it('restores and runs a search from the q URL parameter', async () => {
    await setup({ q: 'batman' });

    expect(component.q).toBe('batman');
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
      queryParams: { q: 'new query' },
      queryParamsHandling: 'merge',
    }));
  });
});

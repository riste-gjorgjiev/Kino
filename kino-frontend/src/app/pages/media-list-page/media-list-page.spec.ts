import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { MediaListPage } from './media-list-page';
import { KinoApiService } from '../../kino-api.service';

const response = { page: 1, totalPages: 3, totalResults: 0, items: [] };

describe('MediaListPage', () => {
  let component: MediaListPage;
  let fixture: ComponentFixture<MediaListPage>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: { navigate: ReturnType<typeof vi.fn> };
  let data: BehaviorSubject<Record<string, unknown>>;
  let paramMap: BehaviorSubject<ParamMap>;
  let queryParamMap: BehaviorSubject<ParamMap>;

  async function setup(options: {
    media?: 'movies' | 'tv';
    path?: string;
    query?: Record<string, string>;
  } = {}): Promise<void> {
    const media = options.media ?? 'movies';
    data = new BehaviorSubject<Record<string, unknown>>({ media, category: 'popular' });
    paramMap = new BehaviorSubject(convertToParamMap({}));
    queryParamMap = new BehaviorSubject(convertToParamMap(options.query ?? {}));
    api = Object.fromEntries([
      'popularMovies', 'upcomingMovies', 'topRatedMovies', 'popularTv',
      'topRatedTv', 'onTheAirTv', 'trendingMovies', 'trendingTv',
    ].map(method => [method, vi.fn(() => of(response))]));

    await TestBed.configureTestingModule({
      imports: [MediaListPage],
      providers: [
        provideRouter([]),
        { provide: KinoApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get data() { return data.value; },
              get paramMap() { return paramMap.value; },
              get queryParamMap() { return queryParamMap.value; },
              url: [{ path: options.path ?? (media === 'movies' ? 'films' : 'shows') }],
            },
            data: data.asObservable(),
            paramMap: paramMap.asObservable(),
            queryParamMap: queryParamMap.asObservable(),
          },
        },
      ],
    }).compileComponents();

    router = { navigate: vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) };
    fixture = TestBed.createComponent(MediaListPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('loads the temporary Films popular list', async () => {
    await setup();

    expect(component).toBeTruthy();
    expect(component.media).toBe('movies');
    expect(component.category).toBe('popular');
    expect(api['popularMovies']).toHaveBeenCalledWith(1, component.filter);
  });

  it('loads the temporary Shows popular list', async () => {
    await setup({ media: 'tv' });

    expect(component.media).toBe('tv');
    expect(api['popularTv']).toHaveBeenCalledWith(1, component.filter);
  });

  it('restores category and page from compatibility query parameters', async () => {
    await setup({ query: { category: 'top-rated', page: '2' } });

    expect(component.category).toBe('top-rated');
    expect(api['topRatedMovies']).toHaveBeenCalledWith(2, component.filter);
  });

  it('writes pager navigation back to the URL', async () => {
    await setup();
    component.page = 1;
    component.totalPages = 3;

    component.next();

    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { page: 2 },
      queryParamsHandling: 'merge',
    }));
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { MediaListPage } from './media-list-page';
import { KinoApiService } from '../../kino-api.service';
import { MediaCardDto } from '../../core/models/media-card.dto';
import {
  BrowseMedia,
  BrowseRequestParams,
  RecentReviewDto,
} from '../../core/models/browse.models';

const genres = [{ id: 878, name: 'Science Fiction' }, { id: 28, name: 'Action' }];

const recentMovie: RecentReviewDto = {
  id: 1,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 11,
  detailId: 11,
  title: 'Reviewed Film',
  subtitle: null,
  posterUrl: null,
  releaseDate: '2024-01-01',
  authorDisplayName: 'Public Reviewer',
  score: 9,
  createdAt: '2026-12-18T10:00:00Z',
  seasonNumber: null,
  episodeNumber: null,
};

const recentEpisode: RecentReviewDto = {
  ...recentMovie,
  id: 2,
  itemType: 'EPISODE',
  mediaType: 'TV',
  tmdbId: 99,
  detailId: 99,
  title: 'Reviewed Show',
  subtitle: 'The Crossing',
  authorDisplayName: 'Episode Reviewer',
  score: 7,
  seasonNumber: 2,
  episodeNumber: 3,
};

function cards(media: BrowseMedia): MediaCardDto[] {
  return Array.from({ length: 7 }, (_, index) => ({
    id: index + 1,
    mediaType: media === 'movies' ? 'MOVIE' : 'TV',
    title: `Weekly ${media === 'movies' ? 'Film' : 'Show'} ${index + 1}`,
    posterUrl: null,
    rating: 8.5,
    date: '2024-01-01',
  }));
}

function page(media: BrowseMedia, pageNumber = 1) {
  return {
    page: pageNumber,
    totalPages: 3,
    totalResults: 42,
    items: cards(media),
  };
}

describe('MediaListPage', () => {
  let component: MediaListPage;
  let fixture: ComponentFixture<MediaListPage>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let router: { navigate: ReturnType<typeof vi.fn> };
  let data: BehaviorSubject<Record<string, unknown>>;
  let queryParamMap: BehaviorSubject<ParamMap>;

  function detectChanges(): void {
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  async function setup(options: {
    media?: BrowseMedia;
    path?: string;
    query?: Record<string, string>;
    recent?: 'items' | 'empty' | 'error';
    browse?: 'success' | 'error';
  } = {}): Promise<void> {
    const media = options.media ?? 'movies';
    data = new BehaviorSubject<Record<string, unknown>>({ media });
    queryParamMap = new BehaviorSubject(convertToParamMap(options.query ?? {}));
    const browse = (params: BrowseRequestParams) => options.browse === 'error'
      ? throwError(() => new Error('offline'))
      : of(page(media, params.page ?? 1));
    api = {
      browseMovies: vi.fn(browse),
      browseTv: vi.fn(browse),
      movieGenres: vi.fn(() => of(genres)),
      tvGenres: vi.fn(() => of(genres)),
      recentReviews: vi.fn(() => options.recent === 'error'
        ? throwError(() => new Error('offline'))
        : of(options.recent === 'empty' ? [] : [recentMovie, recentEpisode])),
    };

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
              get queryParamMap() { return queryParamMap.value; },
              url: [{ path: options.path ?? (media === 'movies' ? 'films' : 'shows') }],
            },
            data: data.asObservable(),
            queryParamMap: queryParamMap.asObservable(),
          },
        },
      ],
    }).compileComponents();

    router = { navigate: vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) };
    fixture = TestBed.createComponent(MediaListPage);
    component = fixture.componentInstance;
    detectChanges();
    await fixture.whenStable();
    detectChanges();
  }

  async function emitQuery(query: Record<string, string>): Promise<void> {
    queryParamMap.next(convertToParamMap(query));
    detectChanges();
    await fixture.whenStable();
    detectChanges();
  }

  it('loads the initial Films feed without default popularWindow or sortBy params', async () => {
    await setup();

    expect(component.media).toBe('movies');
    expect(api['browseMovies']).toHaveBeenCalledWith({ page: 1 });
    expect(api['browseMovies']).toHaveBeenCalledTimes(1);
    expect(api['browseTv']).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Browse Films');
    expect(fixture.nativeElement.querySelector('.category-tabs')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-filter-controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('.clear-filters')).toBeNull();
  });

  it('uses route data only to select Shows and scopes quick search', async () => {
    await setup({ media: 'tv', path: 'films' });

    expect(api['browseTv']).toHaveBeenCalledWith({ page: 1 });
    expect(api['browseMovies']).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Browse Shows');
    expect(fixture.nativeElement.querySelector('#weekly-hero-title').textContent).toBe('Popular Shows This Week');
    const quickSearch = fixture.nativeElement.querySelector('#browse-show-search') as HTMLInputElement;
    expect(quickSearch.placeholder).toBe('Find a show');
  });

  it('builds the default hero and complete grid from the same weekly response', async () => {
    await setup();

    expect(api['browseMovies']).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('[data-testid="weekly-hero"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelectorAll('.browse-hero app-media-card')).toHaveLength(6);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="catalog-grid"] app-media-card')).toHaveLength(7);
    expect(fixture.nativeElement.querySelector('.hero-feature h3').textContent).toBe('Weekly Film 1');
    expect(fixture.nativeElement.querySelector('[data-testid="catalog-grid"] app-media-card').textContent).toContain('Weekly Film 1');
    expect(fixture.nativeElement.querySelectorAll('.rating-pill')).toHaveLength(0);
  });

  it('shows recent public authors and half-star personal scores independently', async () => {
    await setup();

    expect(api['recentReviews']).toHaveBeenCalledTimes(1);
    const recent = fixture.nativeElement.querySelector('[data-testid="recent-reviews"]');
    expect(recent.textContent).toContain('Recently Reviewed on Kino');
    expect(recent.textContent).toContain('Public Reviewer');
    expect(recent.textContent).toContain('Public review by');
    expect(recent.textContent).toContain('4.5/5');
    expect(recent.querySelector('.recent-stars').getAttribute('aria-label')).toBe('Personal rating: 4.5 out of 5 stars');
    expect(component.starFill(5, 9)).toBe(0.5);
    expect(component.recentLink(recentEpisode)).toEqual(['/tv/details', 99]);
    expect(component.recentQueryParams(recentEpisode)).toEqual({ seasonNumber: 2, episodeNumber: 3 });
  });

  it('hides an empty recent strip without affecting the grid', async () => {
    await setup({ recent: 'empty' });

    expect(fixture.nativeElement.querySelector('[data-testid="recent-reviews"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="catalog-grid"] app-media-card')).toHaveLength(7);
    expect(component.error).toBe('');
  });

  it('hides a failed recent strip without blocking or replacing the grid', async () => {
    await setup({ recent: 'error' });

    expect(component.recentError).not.toBe('');
    expect(fixture.nativeElement.querySelector('[data-testid="recent-reviews"]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-testid="catalog-grid"] app-media-card')).toHaveLength(7);
    expect(component.error).toBe('');
  });

  it('omits hero and recent on default pages after page 1', async () => {
    await setup({ query: { page: '2' } });

    expect(api['browseMovies']).toHaveBeenCalledWith({ page: 2 });
    expect(api['recentReviews']).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[data-testid="weekly-hero"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="recent-reviews"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="catalog-grid"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.pager').textContent).toContain('Page 2 / 3');
  });

  it('keeps weekly presentation for an explicit popularWindow=week and emits only that explicit value', async () => {
    await setup({ query: { popularWindow: 'week' } });

    expect(api['browseMovies']).toHaveBeenCalledWith({ page: 1, popularWindow: 'week' });
    expect(component.showDefaultHero).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="weekly-hero"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="recent-reviews"]')).not.toBeNull();
  });

  it('restores canonical filtered state, total count, chips, and dense grid from the URL', async () => {
    await setup({ query: {
      genreId: '878',
      decade: '2020',
      minRating: '7.5',
      sortBy: 'vote_average.desc',
      popularWindow: 'month',
      page: '2',
    } });

    expect(api['browseMovies']).toHaveBeenCalledWith({
      page: 2,
      popularWindow: 'month',
      decade: 2020,
      genreId: 878,
      minRating: 7.5,
      sortBy: 'vote_average.desc',
    });
    expect(api['recentReviews']).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('h1').textContent).toBe('Discover Films');
    expect(fixture.nativeElement.querySelector('[data-testid="weekly-hero"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.results-count').textContent).toContain('42 films found');
    expect(fixture.nativeElement.querySelector('.active-chips').textContent).toContain('2020s');
    expect(fixture.nativeElement.querySelector('.active-chips').textContent).toContain('Science Fiction');
    expect(fixture.nativeElement.querySelector('.active-chips').textContent).toContain('TMDB 7.5+');
    expect(fixture.nativeElement.querySelector('.active-chips').textContent).toContain('Highest Rated');
  });

  it('resets page to 1 on filter changes and loads only after the URL emits', async () => {
    await setup({ query: { genreId: '28', page: '3' } });
    api['browseMovies'].mockClear();
    router.navigate.mockClear();

    component.onFilterChange({ genreId: 878, decade: 2020, sortBy: 'vote_average.desc' });

    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { genreId: 878, decade: 2020, sortBy: 'vote_average.desc' },
      replaceUrl: false,
    }));
    expect(api['browseMovies']).not.toHaveBeenCalled();

    await emitQuery({ genreId: '878', decade: '2020', sortBy: 'vote_average.desc' });
    expect(api['browseMovies']).toHaveBeenCalledWith({
      page: 1,
      decade: 2020,
      genreId: 878,
      sortBy: 'vote_average.desc',
    });
  });

  it('uses query emissions for back/forward default and filtered presentation', async () => {
    await setup();
    api['browseMovies'].mockClear();

    await emitQuery({ genreId: '878' });
    expect(component.isFiltered).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="weekly-hero"]')).toBeNull();

    await emitQuery({});
    expect(component.isFiltered).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="weekly-hero"]')).not.toBeNull();
    expect(api['browseMovies']).toHaveBeenLastCalledWith({ page: 1 });
  });

  it('writes pager navigation to the URL and preserves other canonical params', async () => {
    await setup({ query: { genreId: '878' } });
    router.navigate.mockClear();
    api['browseMovies'].mockClear();

    component.next();
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { genreId: '878', page: 2 },
    }));
    expect(api['browseMovies']).not.toHaveBeenCalled();

    await emitQuery({ genreId: '878', page: '2' });
    expect(api['browseMovies']).toHaveBeenCalledWith({ page: 2, genreId: 878 });
    router.navigate.mockClear();
    component.prev();
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { genreId: '878' },
    }));
  });

  it('normalizes legacy bookmarks with replaceUrl before loading canonical state', async () => {
    await setup({ query: { category: 'top-rated', page: '2', campaign: 'shared' } });

    expect(api['browseMovies']).not.toHaveBeenCalled();
    expect(api['recentReviews']).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { page: '2', sortBy: 'vote_average.desc', campaign: 'shared' },
      replaceUrl: true,
    }));

    await emitQuery({ page: '2', sortBy: 'vote_average.desc', campaign: 'shared' });
    expect(api['browseMovies']).toHaveBeenCalledWith({ page: 2, sortBy: 'vote_average.desc' });
    expect(component.state.category).toBeNull();
  });

  it('normalizes legacy ascending sort defaults without restoring old page filtering', async () => {
    await setup({ query: { sortBy: 'rating', page: '4' } });

    expect(api['browseMovies']).not.toHaveBeenCalled();
    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({
      queryParams: { sortBy: 'vote_average.asc', page: '4' },
      replaceUrl: true,
    }));
  });

  it('ignores a stale catalog response after a legacy URL normalization', async () => {
    await setup();
    const stale = new Subject<ReturnType<typeof page>>();
    api['browseMovies'].mockReturnValue(stale);

    await emitQuery({ genreId: '28' });
    queryParamMap.next(convertToParamMap({ category: 'top-rated' }));
    detectChanges();

    stale.next({
      ...page('movies'),
      items: [{ ...cards('movies')[0], title: 'Stale Film' }],
    });
    stale.complete();
    detectChanges();

    expect(router.navigate).toHaveBeenCalledWith([], expect.objectContaining({ replaceUrl: true }));
    expect(component.items[0].title).not.toBe('Stale Film');
  });

  it('retains deprecated exact-range aliases for the backend', async () => {
    await setup({ query: { yearFrom: '2000', yearTo: '2009', page: '2' } });

    expect(api['browseMovies']).toHaveBeenCalledWith({
      page: 2,
      yearFrom: 2000,
      yearTo: 2009,
    });
    expect(component.state.year).toBeNull();
    expect(component.state.decade).toBeNull();
  });

  it('shows validation and makes no browse or recent call for conflicting dates', async () => {
    await setup({ query: { yearFrom: '2000', yearTo: '2009', decade: '2020' } });

    expect(api['browseMovies']).not.toHaveBeenCalled();
    expect(api['recentReviews']).not.toHaveBeenCalled();
    expect(component.validationError).toContain('cannot be combined');
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Check your browse URL');
  });

  it('shows validation and makes no invalid TMDB call for bad canonical values', async () => {
    await setup({ query: { page: '501', minRating: '11', popularWindow: 'day' } });

    expect(api['browseMovies']).not.toHaveBeenCalled();
    expect(api['recentReviews']).not.toHaveBeenCalled();
    expect(component.validationError).toContain('Page');
    expect(component.validationError).toContain('Minimum rating');
    expect(component.validationError).toContain('Popular window');
  });

  it('offers catalog retry independently of recent reviews', async () => {
    await setup({ browse: 'error', recent: 'error' });
    expect(fixture.nativeElement.querySelector('.retry-btn')).not.toBeNull();

    api['browseMovies'].mockReturnValue(of(page('movies')));
    component.load();
    detectChanges();

    expect(component.error).toBe('');
    expect(fixture.nativeElement.querySelectorAll('[data-testid="catalog-grid"] app-media-card')).toHaveLength(7);
    expect(fixture.nativeElement.querySelector('[data-testid="recent-reviews"]')).toBeNull();
  });

  it('uses the required 2/3/5/6-column responsive catalog classes', async () => {
    await setup();
    const className = fixture.nativeElement.querySelector('[data-testid="catalog-grid"]').getAttribute('class');

    expect(className).toContain('grid-cols-2');
    expect(className).toContain('min-[480px]:grid-cols-3');
    expect(className).toContain('lg:grid-cols-5');
    expect(className).toContain('xl:grid-cols-6');
  });
});

// The app runs on zone.js; loading it here gives these specs its usual change
// detection (a single detectChanges() renders and runs ngOnInit).
import 'zone.js';
import 'zone.js/testing';
import { TestBed } from '@angular/core/testing';
import { provideZoneChangeDetection } from '@angular/core';
import { HttpParams, provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { Watchlist } from './watchlist';
import { WatchlistEntryDto } from '../../core/models/watchlist.models';
import { environment } from '../../../environments/environment';

const LIST_URL = `${environment.apiUrl}/watchlist`;

const movie: WatchlistEntryDto = {
  id: 42,
  itemType: 'MOVIE',
  mediaType: 'MOVIE',
  tmdbId: 550,
  title: 'Fight Club',
  subtitle: null,
  posterUrl: null,
  releaseDate: '1999-10-15',
  rating: 8.4,
  addedAt: '2026-12-01T10:00:00Z',
  detailId: 550,
  seasonNumber: null,
  episodeNumber: null,
};

const searchMovie = {
  id: 550,
  mediaType: 'MOVIE' as const,
  title: 'Fight Club',
  posterUrl: null,
  rating: 8.4,
  date: '1999-10-15',
};

const episode: WatchlistEntryDto = {
  ...movie,
  id: 43,
  itemType: 'EPISODE',
  mediaType: 'TV',
  tmdbId: 1396,
  title: 'Breaking Bad — Pilot',
  subtitle: 'Pilot',
  detailId: 1396,
  seasonNumber: 1,
  episodeNumber: 2,
};

interface Paged {
  page: number;
  totalPages: number;
  items: WatchlistEntryDto[];
  totalResults: number;
}

const emptyPage: Paged = { page: 1, totalPages: 0, items: [], totalResults: 0 };

/** The GET for a list request whose query params contain all of `params`. */
function matches(params: Record<string, string>) {
  return (req: { url: string; method: string; params: HttpParams }) =>
    req.url === LIST_URL &&
    req.method === 'GET' &&
    Object.keys(params).every(key => req.params.get(key) === params[key]);
}

describe('Watchlist page', () => {
  let http: HttpTestingController;
  let component: Watchlist;
  let fixture: ReturnType<typeof TestBed.createComponent<Watchlist>>;
  let element: HTMLElement;
  let url: BehaviorSubject<ParamMap>;

  beforeEach(async () => {
    url = new BehaviorSubject<ParamMap>(convertToParamMap({}));

    await TestBed.configureTestingModule({
      imports: [Watchlist],
      providers: [
        provideZoneChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({}) },
            queryParamMap: url.asObservable(),
          },
        },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Watchlist);
    component = fixture.componentInstance;
    element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    // Requests for a URL a test navigated away from are expected; close them so the
    // controller's final check only flags the unexpected ones.
    http.match(() => true).forEach(request => request.flush(emptyPage));
    http.verify();
  });

  /**
   * The list GET for a URL state. Fields the URL does not set use the page defaults
   * (page 1, sorted by "added" descending).
   */
  function listRequest(params: Record<string, string>): TestRequest {
    return http.expectOne(matches({ page: '1', sortBy: 'added', sortOrder: 'desc', ...params }));
  }

  /**
   * Navigates like the router (new URL, then render) and answers the resulting
   * list request. A filtered first page also asks for the saved total.
   */
  function goTo(params: Record<string, string>, body: Paged = emptyPage): void {
    url.next(convertToParamMap(params));
    fixture.detectChanges();

    const apiParams: Record<string, string> = { ...params };
    if (apiParams['type']) apiParams['itemType'] = apiParams['type'];
    delete apiParams['type'];
    listRequest(apiParams).flush(body);
    // A filtered first page also refreshes the saved total (issued mid-flush).
    if (params['type']) {
      http.match(req => req.url === `${LIST_URL}/count`)
        .forEach(req => req.flush({ count: body.totalResults }));
    }
    fixture.detectChanges();
  }

  const text = () => element.textContent ?? '';

  it('loads the first page with the URL defaults', () => {
    listRequest({ page: '1' }).flush(emptyPage);
    fixture.detectChanges();

    expect(component.type).toBe('ALL');
    expect(component.sortBy).toBe('added');
    expect(component.sortOrder).toBe('desc');
    expect(component.page).toBe(1);
  });

  it('renders rows and the saved total', () => {
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie, episode], totalResults: 2 });
    fixture.detectChanges();

    expect(text()).toContain('2 saved titles');
    expect(text()).toContain('Fight Club');
    expect(text()).toContain('Breaking Bad');
    expect(element.querySelectorAll('app-watchlist-card').length).toBe(2);
  });

  it('reads type, sorting and page from the URL', async () => {
    await goTo({ type: 'EPISODE', sortBy: 'title', sortOrder: 'asc', page: '3' }, {
      page: 3,
      totalPages: 3,
      items: [episode],
      totalResults: 41,
    });

    expect(text()).toContain('S1 E2');
    expect(text()).toContain('Page 3 / 3');
    expect(element.querySelector('.type-tab.active')?.textContent?.trim()).toBe('Episodes');
  });

  it('ignores an unknown type in the URL', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();

    url.next(convertToParamMap({ type: 'PERSON' }));
    fixture.detectChanges();

    const request = http.expectOne(matches({ page: '1' }));
    expect(request.request.params.has('itemType')).toBe(false);
    request.flush(emptyPage);
    fixture.detectChanges();

    expect(text()).toContain('Your watchlist is empty.');
  });

  it('clicking a type tab navigates with the type and resets to page 1', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();

    goTo({ page: '2' }, { page: 2, totalPages: 2, items: [movie], totalResults: 41 });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    const tvTab = [...element.querySelectorAll<HTMLButtonElement>('.type-tab')]
      .find(tab => tab.textContent?.trim() === 'TV')!;
    tvTab.click();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { type: 'TV' }, replaceUrl: true }),
    );
  });

  it('picking a text sort field sorts ascending, "Recently added" newest-first', () => {
    listRequest({ page: '1' }).flush(emptyPage);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.setSortBy('title');
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { sortBy: 'title', sortOrder: 'asc' } }),
    );

    // Once the URL carries a sort field, going back to "Recently added" is a change again.
    goTo({ sortBy: 'title', sortOrder: 'asc' });
    component.setSortBy('added');
    expect(navigate).toHaveBeenLastCalledWith([], expect.objectContaining({ queryParams: {} }));
  });

  it('removes a listed row by id, refreshes the count and refetches the page', () => {
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie, episode], totalResults: 2 });
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.remove-btn')!.click();

    const request = http.expectOne(`${LIST_URL}/42`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null);

    http.expectOne(`${LIST_URL}/count`).flush({ count: 1 });

    // Reloading is what actually drops the row: a same-URL navigate would be a router no-op.
    listRequest({}).flush({ page: 1, totalPages: 1, items: [episode], totalResults: 1 });
    fixture.detectChanges();

    expect(element.querySelectorAll('app-watchlist-card').length).toBe(1);
    expect(element.textContent).not.toContain('Fight Club');
  });

  it('keeps the row and shows its error when removal fails', () => {
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.remove-btn')!.click();
    http.expectOne(`${LIST_URL}/42`).flush(
      { status: 404, message: 'Watchlist item 42 was not found' },
      { status: 404, statusText: 'Not Found' },
    );
    fixture.detectChanges();

    expect(element.querySelectorAll('app-watchlist-card').length).toBe(1);
    expect(text()).toContain('Watchlist item 42 was not found');
  });

  it('shows an error with Retry, and Retry refetches', () => {
    http.expectOne(matches({ page: '1' })).flush(
      { status: 500, message: 'Server exploded' },
      { status: 500, statusText: 'Internal Server Error' },
    );
    fixture.detectChanges();

    expect(text()).toContain('Server exploded');

    element.querySelector<HTMLButtonElement>('.retry-btn')!.click();
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    expect(text()).not.toContain('Server exploded');
    expect(element.querySelectorAll('app-watchlist-card').length).toBe(1);
  });

  it('shows an empty hint with links to browse', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();

    expect(text()).toContain('Your watchlist is empty.');
    expect(element.querySelector('a[href="/films"]')).not.toBeNull();
    expect(element.querySelector('app-watchlist-card')).toBeNull();
  });

  it('shows a type-specific empty message on a filtered tab', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();

    goTo({ type: 'MOVIE' });

    expect(text()).toContain('Nothing saved in this category yet.');
  });

  it('disables the pager at the bounds', () => {
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    const buttons = [...element.querySelectorAll<HTMLButtonElement>('.pager button')];
    expect(buttons.map(b => b.disabled)).toEqual([true, true]);
  });

  it('adds a selected title once, refreshes personal state, count and visible rows', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();

    component.add(searchMovie);
    component.add(searchMovie); // pending writes are idempotent in the UI
    const request = http.expectOne(req => req.url === LIST_URL && req.method === 'PUT');
    expect(request.request.body).toMatchObject({ mediaType: 'MOVIE', tmdbId: 550 });
    request.flush(movie, { status: 201, statusText: 'Created' });
    http.expectOne(`${LIST_URL}/count`).flush({ count: 1 });
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    expect(text()).toContain('Fight Club added to your watchlist.');
    expect(element.querySelectorAll('app-watchlist-card')).toHaveLength(1);
  });

  it('treats an existing saved title as an idempotent duplicate without another PUT', () => {
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    component.add(searchMovie);
    http.expectNone(req => req.url === LIST_URL && req.method === 'PUT');
    http.expectOne(`${LIST_URL}/count`).flush({ count: 1 });
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    expect(text()).toContain('Fight Club is already in your watchlist.');
  });

  it('uses a 200 response to recognize an existing title absent from the visible page', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();

    component.add(searchMovie);
    http.expectOne(req => req.url === LIST_URL && req.method === 'PUT')
      .flush(movie, { status: 200, statusText: 'OK' });
    http.expectOne(`${LIST_URL}/count`).flush({ count: 1 });
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();

    expect(text()).toContain('Fight Club is already in your watchlist.');
    expect(text()).not.toContain('Fight Club added to your watchlist.');
  });

  it('handles a backend duplicate conflict as an idempotent refresh', () => {
    listRequest({}).flush(emptyPage);
    fixture.detectChanges();
    component.add(searchMovie);
    http.expectOne(req => req.url === LIST_URL && req.method === 'PUT').flush(
      { message: 'Already saved' },
      { status: 409, statusText: 'Conflict' },
    );
    http.expectOne(`${LIST_URL}/count`).flush({ count: 1 });
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();
    expect(text()).toContain('Fight Club is already in your watchlist.');
  });

  it('shows an inline add error and keeps the current list when the write fails', () => {
    listRequest({}).flush({ page: 1, totalPages: 1, items: [movie], totalResults: 1 });
    fixture.detectChanges();
    component.add({ ...searchMovie, id: 551, title: 'Another Film' });
    http.expectOne(req => req.url === LIST_URL && req.method === 'PUT').flush(
      { message: 'Could not save title' },
      { status: 500, statusText: 'Server Error' },
    );
    fixture.detectChanges();

    expect(text()).toContain('Could not save title');
    expect(element.querySelectorAll('app-watchlist-card')).toHaveLength(1);
    http.expectNone(`${LIST_URL}/count`);
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { SearchAutocompleteComponent } from './search-autocomplete.component';
import { KinoApiService } from '../../kino-api.service';
import { MediaCardDto } from '../../core/models/media-card.dto';
import { PagedResponseDto } from '../../core/models/paged-response.dto';

const movie: MediaCardDto = { id: 1, mediaType: 'MOVIE', title: 'Batman Begins', posterUrl: '/movie.jpg', rating: 8, date: '2005-06-01' };
const show: MediaCardDto = { id: 2, mediaType: 'TV', title: 'Batwoman', posterUrl: '/tv.jpg', rating: 7, date: '2019-10-01' };
const person: MediaCardDto = { id: 3, mediaType: 'PERSON', title: 'Christian Bale', posterUrl: '/person.jpg', rating: null, date: null };

function page(items: MediaCardDto[]): PagedResponseDto<MediaCardDto> {
  return { page: 1, totalPages: 1, totalResults: items.length, items };
}

describe('SearchAutocompleteComponent', () => {
  let fixture: ComponentFixture<SearchAutocompleteComponent>;
  let component: SearchAutocompleteComponent;
  let api: Record<'searchAll' | 'searchMovies' | 'searchTv', ReturnType<typeof vi.fn>>;
  let router: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      searchAll: vi.fn(() => of(page([movie, show, person]))),
      searchMovies: vi.fn(() => of(page([movie, show, person]))),
      searchTv: vi.fn(() => of(page([movie, show, person]))),
    };
    router = { navigate: vi.fn(() => Promise.resolve(true)) };

    await TestBed.configureTestingModule({
      imports: [SearchAutocompleteComponent],
      providers: [
        { provide: KinoApiService, useValue: api },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchAutocompleteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.useRealTimers();
  });

  function type(query: string): void {
    component.query.setValue(query);
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
  }

  it('debounces for 300ms and ignores queries shorter than two characters', () => {
    component.query.setValue('b');
    vi.advanceTimersByTime(300);
    expect(api.searchAll).not.toHaveBeenCalled();
    expect(component.open()).toBe(false);

    component.query.setValue('ba');
    vi.advanceTimersByTime(299);
    expect(api.searchAll).not.toHaveBeenCalled();
    expect(component.loading()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(api.searchAll).toHaveBeenCalledWith('ba');
  });

  it('groups movie, TV and person matches with images and metadata', () => {
    type('bat');

    expect(component.groups().map(group => group.label)).toEqual(['Films', 'Shows', 'People']);
    expect(component.results()).toEqual([movie, show, person]);
    const options = fixture.nativeElement.querySelectorAll('[role="option"]');
    expect(options).toHaveLength(3);
    expect(options[2].textContent).toContain('Christian Bale');
    expect(options[2].textContent).toContain('Person');
    expect(options[2].querySelector('img').getAttribute('src')).toBe('/person.jpg');
  });

  it('limits each group to three matches', () => {
    api.searchAll.mockReturnValue(of(page([
      { ...movie, id: 1 }, { ...movie, id: 2 }, { ...movie, id: 3 }, { ...movie, id: 4 },
    ])));

    type('bat');

    expect(component.groups()[0].items).toHaveLength(3);
  });

  it('supports arrow keys and Enter to open the active result', () => {
    type('bat');

    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.activeIndex()).toBe(1);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(router.navigate).toHaveBeenCalledWith(['/tv/details', 2]);
    expect(component.open()).toBe(false);
    expect(component.query.value).toBe('');
  });

  it('opens a person result directly', () => {
    type('bat');

    component.select(person);

    expect(router.navigate).toHaveBeenCalledWith(['/person', 3]);
  });

  it('uses Enter for the full search when no result is active', () => {
    type('bat');

    component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(router.navigate).toHaveBeenCalledWith(['/search'], { queryParams: { q: 'bat' } });
  });

  it('closes on Escape and click outside', () => {
    type('bat');
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.open()).toBe(false);

    component.openResults();
    expect(component.open()).toBe(true);
    component.onDocumentClick(new MouseEvent('click', { bubbles: true }));
    expect(component.open()).toBe(false);
  });

  it('uses the scoped endpoint for movie-only search', () => {
    fixture.componentRef.setInput('scope', 'movie');
    fixture.detectChanges();

    type('bat');

    expect(api.searchMovies).toHaveBeenCalledWith('bat');
    expect(api.searchAll).not.toHaveBeenCalled();
    expect(component.groups().map(group => group.type)).toEqual(['MOVIE']);
  });

  for (const scope of ['movie', 'tv'] as const) {
    it(`hands Enter and See all to the Search page with tab=${scope}`, () => {
      fixture.componentRef.setInput('scope', scope);
      fixture.detectChanges();
      component.query.setValue('bat');

      component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));

      expect(router.navigate).toHaveBeenCalledWith(['/search'], {
        queryParams: { q: 'bat', tab: scope },
      });

      component.query.setValue('batman');
      component.submitAll();
      expect(router.navigate).toHaveBeenLastCalledWith(['/search'], {
        queryParams: { q: 'batman', tab: scope },
      });
    });
  }

  it('cancels stale searches', () => {
    const first = new Subject<PagedResponseDto<MediaCardDto>>();
    const second = new Subject<PagedResponseDto<MediaCardDto>>();
    api.searchAll.mockImplementation((query: string) => query === 'ba' ? first : second);

    component.query.setValue('ba');
    vi.advanceTimersByTime(300);
    component.query.setValue('bat');
    vi.advanceTimersByTime(300);

    second.next(page([{ ...movie, title: 'New result' }]));
    second.complete();
    first.next(page([{ ...movie, title: 'Stale result' }]));
    first.complete();

    expect(component.results()[0].title).toBe('New result');
  });

  it('shows an accessible error state when search fails', () => {
    api.searchAll.mockReturnValue(throwError(() => new Error('offline')));

    type('bat');

    expect(component.error()).toContain('Search is unavailable');
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Search is unavailable');
  });
});

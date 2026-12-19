import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';
import { KinoApiService } from '../../kino-api.service';
import { MediaCardDto, MediaType } from '../../core/models/media-card.dto';
import { PagedResponseDto } from '../../core/models/paged-response.dto';

export type SearchScope = 'all' | 'movie' | 'tv';

interface SearchGroup {
  type: MediaType;
  label: string;
  items: MediaCardDto[];
}

interface SearchResult {
  query: string;
  response: PagedResponseDto<MediaCardDto> | null;
  failed: boolean;
}

const GROUP_LABELS: Record<MediaType, string> = {
  MOVIE: 'Films',
  TV: 'Shows',
  PERSON: 'People',
};

const TYPE_LABELS: Record<MediaType, string> = {
  MOVIE: 'Film',
  TV: 'Show',
  PERSON: 'Person',
};

const MAX_PER_GROUP = 3;

@Component({
  selector: 'app-search-autocomplete',
  imports: [ReactiveFormsModule],
  templateUrl: './search-autocomplete.component.html',
  styleUrl: './search-autocomplete.component.css',
})
export class SearchAutocompleteComponent {
  @Input() scope: SearchScope = 'all';
  @Input() inputId = 'site-search';
  @Input() placeholder = 'Search films, shows and people…';
  /** Selection mode for dialogs; navigation-oriented navbar behavior remains the default. */
  @Input() navigateOnSelect = true;
  @Input() includePeople = true;
  @Input() showSeeAll = true;
  @Input() allowSubmitAll = true;
  @Output() selected = new EventEmitter<MediaCardDto>();

  private readonly api = inject(KinoApiService);
  private readonly router = inject(Router);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly query = new FormControl('', { nonNullable: true });
  readonly queryText = signal('');
  readonly groups = signal<SearchGroup[]>([]);
  readonly open = signal(false);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly activeIndex = signal(-1);

  readonly results = computed(() => this.groups().flatMap(group => group.items));
  readonly activeDescendant = computed(() => {
    const index = this.activeIndex();
    return index >= 0 && index < this.results().length ? this.optionId(index) : null;
  });

  constructor() {
    this.query.valueChanges
      .pipe(
        tap(value => this.onQueryInput(value)),
        debounceTime(300),
        map(value => value.trim()),
        switchMap(query => this.search(query)),
        takeUntilDestroyed(),
      )
      .subscribe(result => this.applyResult(result));
  }

  private onQueryInput(value: string): void {
    this.queryText.set(value);
    this.groups.set([]);
    this.open.set(false);
    this.loading.set(false);
    this.error.set('');
    this.activeIndex.set(-1);

    if (value.trim().length >= 2) {
      this.open.set(true);
      this.loading.set(true);
    }
  }

  private search(query: string): Observable<SearchResult> {
    if (query.length < 2) {
      return of({ query, response: null, failed: false });
    }

    this.loading.set(true);
    this.error.set('');

    let request: Observable<PagedResponseDto<MediaCardDto>>;
    switch (this.scope) {
      case 'movie':
        request = this.api.searchMovies(query);
        break;
      case 'tv':
        request = this.api.searchTv(query);
        break;
      case 'all':
        request = this.api.searchAll(query);
        break;
    }

    return request.pipe(
      map(response => ({ query, response, failed: false })),
      catchError(() => of({ query, response: null, failed: true })),
    );
  }

  private applyResult(result: SearchResult): void {
    if (result.query !== this.query.value.trim()) return;

    this.loading.set(false);
    if (result.query.length < 2) {
      this.open.set(false);
      return;
    }

    this.open.set(true);
    if (result.failed) {
      this.error.set('Search is unavailable right now. Please try again.');
      this.groups.set([]);
      return;
    }

    const items = result.response?.items ?? [];
    const types: MediaType[] = this.scope === 'all'
      ? (this.includePeople ? ['MOVIE', 'TV', 'PERSON'] : ['MOVIE', 'TV'])
      : [this.scope === 'movie' ? 'MOVIE' : 'TV'];

    this.groups.set(
      types
        .map(type => ({
          type,
          label: GROUP_LABELS[type],
          items: items.filter(item => item.mediaType === type).slice(0, MAX_PER_GROUP),
        }))
        .filter(group => group.items.length > 0),
    );
    this.activeIndex.set(-1);
  }

  entryIndex(item: MediaCardDto): number {
    return this.results().indexOf(item);
  }

  optionId(index: number): string {
    return `${this.inputId}-option-${index}`;
  }

  typeLabel(type: MediaType): string {
    return TYPE_LABELS[type];
  }

  year(item: MediaCardDto): string {
    return item.date?.slice(0, 4) ?? '';
  }

  onKeydown(event: KeyboardEvent): void {
    const results = this.results();
    switch (event.key) {
      case 'ArrowDown':
        if (!results.length) return;
        event.preventDefault();
        this.open.set(true);
        this.activeIndex.update(index => (index + 1 + results.length) % results.length);
        break;
      case 'ArrowUp':
        if (!results.length) return;
        event.preventDefault();
        this.open.set(true);
        this.activeIndex.update(index => (index <= 0 ? results.length - 1 : index - 1));
        break;
      case 'Enter': {
        event.preventDefault();
        const active = results[this.activeIndex()];
        if (this.open() && active) {
          this.select(active);
        } else if (this.allowSubmitAll) {
          this.submitAll();
        }
        break;
      }
      case 'Escape':
        event.preventDefault();
        this.close();
        break;
    }
  }

  select(item: MediaCardDto): void {
    const commands = item.mediaType === 'MOVIE'
      ? ['/movies/details', item.id]
      : item.mediaType === 'TV'
        ? ['/tv/details', item.id]
        : ['/person', item.id];
    this.close();
    this.selected.emit(item);
    this.clear();
    if (this.navigateOnSelect) void this.router.navigate(commands);
  }

  submitAll(): void {
    const query = this.queryText().trim();
    if (!query) return;
    this.close();
    const queryParams: { q: string; tab?: 'movie' | 'tv' } = { q: query };
    if (this.scope === 'movie' || this.scope === 'tv') {
      queryParams.tab = this.scope;
    }
    void this.router.navigate(['/search'], { queryParams });
  }

  openResults(): void {
    if (this.queryText().trim().length >= 2) {
      this.open.set(true);
    }
  }

  close(): void {
    this.open.set(false);
    this.activeIndex.set(-1);
  }

  private clear(): void {
    this.query.setValue('', { emitEvent: false });
    this.queryText.set('');
    this.groups.set([]);
    this.loading.set(false);
    this.error.set('');
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    if (!this.elementRef.nativeElement.contains(event.target as Node)) {
      this.close();
    }
  }
}

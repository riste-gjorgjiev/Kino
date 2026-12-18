import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {NgClass} from '@angular/common';
import {FormsModule} from '@angular/forms';
import {MediaCardDto} from '../../core/models/media-card.dto';
import {KinoApiService} from '../../kino-api.service';
import {ActivatedRoute, Router} from '@angular/router';
import {DEFAULT_FILTER, FilterState} from '../../core/models/filter-state.model';
import {FilterControlsComponent} from '../../shared/filter-controls/filter-controls.component';
import {MediaCardComponent} from '../../shared/media-card/media-card.component';
import {SkeletonLoaderComponent} from '../../shared/components/skeleton-loader/skeleton-loader.component';
import {EmptyStateComponent} from '../../shared/components/empty-state/empty-state.component';

type SearchTab = 'all' | 'movie' | 'tv'

@Component({
  selector: 'app-search',
  standalone: true,
  imports: [NgClass, FormsModule, FilterControlsComponent, MediaCardComponent, SkeletonLoaderComponent, EmptyStateComponent],
  templateUrl: './search.html',
  styleUrl: './search.css',
})
export class Search {
  q = '';
  tab: SearchTab = 'all'

  moviePage = 1;
  tvPage = 1;
  allPage = 1;
  movieTotalPages = 1;
  tvTotalPages = 1;
  allTotalPages = 1;

  movieItems: MediaCardDto[] = [];
  tvItems: MediaCardDto[] = [];
  allItems: MediaCardDto[] = [];

  loading = false;
  error = '';
  hasSearched = false;

  filter: FilterState = { ...DEFAULT_FILTER }

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private api: KinoApiService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.q = params.get('q') ?? '';
        this.readFiltersFromUrl();
        this.resetPagination();
        this.hasSearched = this.q.trim().length > 0;
        if (this.hasSearched) {
          this.fetch();
        } else {
          this.movieItems = [];
          this.tvItems = [];
          this.allItems = [];
          this.loading = false;
          this.error = '';
        }
      });
  }

  onFilterChanged(filter: FilterState): void {
    this.filter = { ...filter };
  }

  applyFilters(): void {
    this.resetPagination();
    this.syncFiltersToUrl();
  }

  get currentItems(): MediaCardDto[] {
    if (this.tab === 'movie') return this.movieItems;
    if (this.tab === 'tv') return this.tvItems;
    return this.allItems;
  }

  get currentPage(): number {
    if (this.tab === 'movie') return this.moviePage;
    if (this.tab === 'tv') return this.tvPage;
    return this.allPage;
  }

  get currentTotalPages(): number {
    if (this.tab === 'movie') return this.movieTotalPages;
    if (this.tab === 'tv') return this.tvTotalPages;
    return this.allTotalPages;
  }

  prev(): void {
    if (this.tab === 'movie') this.prevMovies();
    else if (this.tab === 'tv') this.prevTv();
    else if (this.allPage > 1) {
      this.allPage--;
      this.fetch();
    }
  }

  next(): void {
    if (this.tab === 'movie') this.nextMovie();
    else if (this.tab === 'tv') this.nextTv();
    else if (this.allPage < this.allTotalPages) {
      this.allPage++;
      this.fetch();
    }
  }

  private readFiltersFromUrl(): void {
    const queryParams = this.route.snapshot.queryParamMap;
    this.filter = {
      yearFrom: queryParams.has('yearFrom') ? Number(queryParams.get('yearFrom')) : null,
      yearTo: queryParams.has('yearTo') ? Number(queryParams.get('yearTo')) : null,
      sortBy: queryParams.get('sortBy'),
      sortOrder: (queryParams.get('sortOrder') as 'asc' | 'desc') || 'asc',
    };
  }

  private syncFiltersToUrl(): void {
    const queryParams: any = {};
    if (this.filter.yearFrom != null) queryParams.yearFrom = this.filter.yearFrom;
    if (this.filter.yearTo != null) queryParams.yearTo = this.filter.yearTo;
    if (this.filter.sortBy) queryParams.sortBy = this.filter.sortBy;
    if (this.filter.sortOrder !== 'asc') queryParams.sortOrder = this.filter.sortOrder;

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
    });
  }

  private resetPagination(): void {
    this.moviePage = 1;
    this.tvPage = 1;
    this.allPage = 1;
  }

  submit(){
    const query = this.q.trim();
    if (!query) return;

    this.resetPagination();
    if (this.hasSearched && query === this.route.snapshot.queryParamMap.get('q')) {
      this.fetch();
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: query },
      queryParamsHandling: 'merge',
    });
  }

  setTab(t: SearchTab){
    if (this.tab === t) return;

    this.tab = t;
    if (this.hasSearched){
      this.resetPagination();
      this.fetch();
    }
  }

  fetch(){
    const query = this.q.trim();
    if (!query){
      this.error = 'Please enter search parameters';
      return;
    }

    this.loading = true;
    this.error = '';

    if (this.tab === 'all'){
      this.api.searchAll(query, this.allPage, this.filter).subscribe({
        next: res => {
          this.allItems = res.items;
          this.allTotalPages = res.totalPages;
          this.loading = false;
        },
        error: err => {
          this.error = err?.error?.message ?? 'Search failed. Try again';
          this.loading = false;
        }
      });
      return;
    }

    if (this.tab === 'movie'){
      this.api.searchMovies(query, this.moviePage, this.filter).subscribe({
        next: res => {
          this.movieItems = res.items;
          this.movieTotalPages = res.totalPages;
          this.loading = false;
        },
        error: err => {
          this.error = err?.error?.message ?? 'Search failed. Try again';
          this.loading = false;
        }
      });
      return;
    }
    if (this.tab === 'tv'){
      this.api.searchTv(query, this.tvPage, this.filter).subscribe({
        next: res => {
          this.tvItems = res.items;
          this.tvTotalPages = res.totalPages;
          this.loading = false;
        },
        error: err => {
          this.error = err?.error?.message ?? 'Search failed. Try again';
          this.loading = false;
        }
      });
      return;
    }
  }

  prevMovies(){
    if (this.moviePage > 1) this.moviePage--;
    this.fetch();
  }
  prevTv(){
    if (this.tvPage > 1) this.tvPage--;
    this.fetch();
  }

  nextMovie(){
    if (this.moviePage < this.movieTotalPages){
      this.moviePage++;
      this.fetch();
    }
  }
  nextTv(){
    if (this.tvPage < this.tvTotalPages){
      this.tvPage++;
      this.fetch();
    }
  }
}

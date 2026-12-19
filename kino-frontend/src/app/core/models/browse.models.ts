import type { ParamMap } from '@angular/router';

export type BrowseMedia = 'movies' | 'tv';
export type PopularWindow = 'week' | 'month' | 'year' | 'all_time';
export type BrowseCategoryAlias = 'upcoming' | 'on-the-air';

/**
 * Canonical browse sorts, plus the directional aliases produced when old
 * bookmarks are normalized. The backend maps title.* to name.* for TV.
 */
export type BrowseSort =
  | 'popularity.desc'
  | 'vote_average.desc'
  | 'vote_average.asc'
  | 'primary_release_date.desc'
  | 'primary_release_date.asc'
  | 'title.asc'
  | 'title.desc';

export interface BrowseState {
  page: number;
  popularWindow: PopularWindow | null;
  year: number | null;
  decade: number | null;
  genreId: number | null;
  minRating: number | null;
  sortBy: BrowseSort | null;
  /** Deprecated exact-range aliases, retained for old shared bookmarks. */
  yearFrom: number | null;
  yearTo: number | null;
  /** Deprecated date-feed aliases which still need backend date mapping. */
  category: BrowseCategoryAlias | null;
}

export type BrowseFilterPatch = Partial<Omit<BrowseState, 'page'>>;

export interface BrowseRequestParams {
  page?: number;
  popularWindow?: PopularWindow;
  year?: number;
  decade?: number;
  genreId?: number;
  minRating?: number;
  sortBy?: BrowseSort;
  yearFrom?: number;
  yearTo?: number;
  category?: BrowseCategoryAlias;
}

export interface GenreDto {
  id: number;
  name: string;
}

export interface RecentReviewDto {
  id: number;
  itemType: 'MOVIE' | 'TV' | 'EPISODE';
  mediaType: 'MOVIE' | 'TV';
  tmdbId: number;
  detailId: number;
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  authorDisplayName: string;
  score: number | null;
  createdAt: string;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

export const DEFAULT_BROWSE_STATE: Readonly<BrowseState> = {
  page: 1,
  popularWindow: null,
  year: null,
  decade: null,
  genreId: null,
  minRating: null,
  sortBy: null,
  yearFrom: null,
  yearTo: null,
  category: null,
};

export const BROWSE_QUERY_KEYS = [
  'page',
  'popularWindow',
  'year',
  'decade',
  'genreId',
  'minRating',
  'sortBy',
  'sortOrder',
  'category',
  'yearFrom',
  'yearTo',
] as const;

const BROWSE_KEY_SET = new Set<string>(BROWSE_QUERY_KEYS);
const POPULAR_WINDOWS = new Set<PopularWindow>(['week', 'month', 'year', 'all_time']);
const CANONICAL_SORTS = new Set<BrowseSort>([
  'popularity.desc',
  'vote_average.desc',
  'vote_average.asc',
  'primary_release_date.desc',
  'primary_release_date.asc',
  'title.asc',
  'title.desc',
]);

export interface NormalizedBrowseQuery {
  state: BrowseState;
  queryParams: Record<string, string>;
  changed: boolean;
  errors: string[];
}

/** True for Discover presentation; page and popularWindow=week alone stay weekly. */
export function isBrowseFiltered(state: BrowseState): boolean {
  return state.year !== null
    || state.decade !== null
    || state.genreId !== null
    || state.minRating !== null
    || state.sortBy !== null
    || state.yearFrom !== null
    || state.yearTo !== null
    || state.category !== null
    || (state.popularWindow !== null && state.popularWindow !== 'week');
}

/** Clear is offered for an explicit week too, although week retains weekly presentation. */
export function hasActiveBrowseFilters(state: BrowseState): boolean {
  return isBrowseFiltered(state) || state.popularWindow !== null;
}

/** Build API params without inventing defaults the backend uses to select weekly trending. */
export function browseRequestParams(state: BrowseState): BrowseRequestParams {
  const params: BrowseRequestParams = { page: state.page };
  if (state.popularWindow !== null) params.popularWindow = state.popularWindow;
  if (state.year !== null) params.year = state.year;
  if (state.decade !== null) params.decade = state.decade;
  if (state.genreId !== null) params.genreId = state.genreId;
  if (state.minRating !== null) params.minRating = state.minRating;
  if (state.sortBy !== null) params.sortBy = state.sortBy;
  if (state.yearFrom !== null) params.yearFrom = state.yearFrom;
  if (state.yearTo !== null) params.yearTo = state.yearTo;
  if (state.category !== null) params.category = state.category;
  return params;
}

/** Preserve unrelated params (campaign tags, for example) when clearing browse filters. */
export function clearBrowseQueryParams(
  current: Record<string, string | number | null>,
): Record<string, string | number | null> {
  return Object.fromEntries(Object.entries(current).filter(([key]) => !BROWSE_KEY_SET.has(key)));
}

/**
 * Parse the URL as the sole browse state source and losslessly normalize old
 * bookmarks. Invalid/conflicting values return errors and never reach TMDB.
 */
export function normalizeBrowseQuery(params: ParamMap): NormalizedBrowseQuery {
  const original = Object.fromEntries(params.keys.map(key => [key, params.get(key) ?? '']));
  const state: BrowseState = { ...DEFAULT_BROWSE_STATE };
  const errors: string[] = [];

  const rawPage = params.get('page');
  if (rawPage !== null) {
    const page = Number(rawPage);
    if (!Number.isInteger(page) || page < 1 || page > 500 || rawPage.trim() === '') {
      errors.push('Page must be a whole number from 1 to 500.');
    } else {
      state.page = page;
    }
  }

  const rawPopularWindow = params.get('popularWindow');
  if (rawPopularWindow !== null) {
    if (POPULAR_WINDOWS.has(rawPopularWindow as PopularWindow)) {
      state.popularWindow = rawPopularWindow as PopularWindow;
    } else {
      errors.push('Popular window must be week, month, year, or all_time.');
    }
  }

  state.year = readYear(params.get('year'), 'Year', errors);
  state.decade = readYear(params.get('decade'), 'Decade', errors, true);
  state.yearFrom = readYear(params.get('yearFrom'), 'yearFrom', errors);
  state.yearTo = readYear(params.get('yearTo'), 'yearTo', errors);

  const rawGenreId = params.get('genreId');
  if (rawGenreId !== null) {
    const genreId = Number(rawGenreId);
    if (rawGenreId.trim() === '' || !Number.isSafeInteger(genreId) || genreId <= 0) {
      errors.push('Genre must be a positive numeric id.');
    } else {
      state.genreId = genreId;
    }
  }

  const rawMinRating = params.get('minRating');
  if (rawMinRating !== null) {
    const minRating = Number(rawMinRating);
    if (rawMinRating.trim() === '' || !Number.isFinite(minRating) || minRating < 0 || minRating > 10) {
      errors.push('Minimum rating must be between 0 and 10.');
    } else {
      state.minRating = minRating;
    }
  }

  const rawSortBy = params.get('sortBy');
  const rawSortOrder = params.get('sortOrder');
  if (rawSortOrder !== null && rawSortOrder !== 'asc' && rawSortOrder !== 'desc') {
    errors.push('Sort order must be asc or desc.');
  }
  if (rawSortBy !== null) {
    state.sortBy = readSort(rawSortBy, rawSortOrder, errors);
  }

  if (state.year !== null && state.decade !== null) {
    errors.push('Choose either year or decade, not both.');
  }
  if ((state.yearFrom !== null || state.yearTo !== null)
    && (state.year !== null || state.decade !== null)) {
    errors.push('Exact year ranges cannot be combined with year or decade.');
  }
  if (state.yearFrom !== null && state.yearTo !== null && state.yearFrom > state.yearTo) {
    errors.push('yearFrom must not be later than yearTo.');
  }

  const rawCategory = params.get('category');
  let categoryWindow: PopularWindow | null = null;
  let categorySort: BrowseSort | null = null;
  if (rawCategory !== null) {
    switch (rawCategory) {
      case 'popular':
        categoryWindow = 'all_time';
        break;
      case 'trending':
        categoryWindow = 'week';
        break;
      case 'top-rated':
        categorySort = 'vote_average.desc';
        break;
      case 'upcoming':
      case 'on-the-air':
        state.category = rawCategory;
        break;
      default:
        errors.push('This legacy category is not supported.');
    }
  }

  if (categoryWindow !== null && rawPopularWindow !== null && state.popularWindow !== categoryWindow) {
    errors.push(`category=${rawCategory} conflicts with the explicit popularWindow.`);
  }
  if (categorySort !== null && rawSortBy !== null && state.sortBy !== categorySort) {
    errors.push(`category=${rawCategory} conflicts with the explicit sortBy.`);
  }
  if (state.category !== null
    && (state.year !== null || state.decade !== null || state.yearFrom !== null || state.yearTo !== null)) {
    errors.push(`category=${state.category} cannot be combined with an explicit date filter.`);
  }

  if (errors.length > 0) {
    return { state, queryParams: original, changed: false, errors: unique(errors) };
  }

  // Apply mapped category values only after checking for explicit-param conflicts.
  if (categoryWindow !== null) state.popularWindow = categoryWindow;
  if (categorySort !== null) state.sortBy = categorySort;

  const queryParams: Record<string, string> = Object.fromEntries(
    Object.entries(original).filter(([key]) => !BROWSE_KEY_SET.has(key)),
  );
  if (rawPage !== null) queryParams['page'] = String(state.page);
  putIfPresent(queryParams, 'popularWindow', state.popularWindow);
  putIfPresent(queryParams, 'year', state.year);
  putIfPresent(queryParams, 'decade', state.decade);
  putIfPresent(queryParams, 'genreId', state.genreId);
  putIfPresent(queryParams, 'minRating', state.minRating);
  putIfPresent(queryParams, 'sortBy', state.sortBy);
  putIfPresent(queryParams, 'yearFrom', state.yearFrom);
  putIfPresent(queryParams, 'yearTo', state.yearTo);
  putIfPresent(queryParams, 'category', state.category);

  return {
    state,
    queryParams,
    changed: !sameQuery(original, queryParams),
    errors: [],
  };
}

function readSort(raw: string, rawOrder: string | null, errors: string[]): BrowseSort | null {
  const order = rawOrder ?? 'asc';
  switch (raw) {
    case 'rating':
      return order === 'asc' ? 'vote_average.asc' : 'vote_average.desc';
    case 'rating_desc':
      if (rawOrder === 'asc') {
        errors.push('rating_desc conflicts with sortOrder=asc.');
        return null;
      }
      return 'vote_average.desc';
    case 'date':
      return order === 'asc' ? 'primary_release_date.asc' : 'primary_release_date.desc';
    case 'title':
      return order === 'desc' ? 'title.desc' : 'title.asc';
    default:
      if (CANONICAL_SORTS.has(raw as BrowseSort)) return raw as BrowseSort;
      errors.push('This sort value is not supported.');
      return null;
  }
}

function readYear(
  raw: string | null,
  label: string,
  errors: string[],
  decade = false,
): number | null {
  if (raw === null) return null;
  const value = Number(raw);
  if (!/^\d{4}$/.test(raw) || value < 1000 || (decade && value % 10 !== 0)) {
    errors.push(`${label} must be a four-digit ${decade ? 'decade start ending in 0' : 'year'}.`);
    return null;
  }
  return value;
}

function putIfPresent(
  target: Record<string, string>,
  key: string,
  value: string | number | null,
): void {
  if (value !== null) target[key] = String(value);
}

function sameQuery(a: Record<string, string>, b: Record<string, string>): boolean {
  const aKeys = Object.keys(a).sort();
  const bKeys = Object.keys(b).sort();
  return aKeys.length === bKeys.length
    && aKeys.every((key, index) => key === bKeys[index] && a[key] === b[key]);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

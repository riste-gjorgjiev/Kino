import { convertToParamMap } from '@angular/router';
import {
  browseRequestParams,
  clearBrowseQueryParams,
  hasActiveBrowseFilters,
  isBrowseFiltered,
  normalizeBrowseQuery,
} from './browse.models';

describe('browse models and URL normalization', () => {
  it('keeps the initial request free of popularWindow and sortBy defaults', () => {
    const result = normalizeBrowseQuery(convertToParamMap({}));

    expect(result.changed).toBe(false);
    expect(result.errors).toEqual([]);
    expect(browseRequestParams(result.state)).toEqual({ page: 1 });
    expect(isBrowseFiltered(result.state)).toBe(false);
    expect(hasActiveBrowseFilters(result.state)).toBe(false);
  });

  it('does not treat page or an explicit week as filtered presentation', () => {
    const paged = normalizeBrowseQuery(convertToParamMap({ page: '2' }));
    const week = normalizeBrowseQuery(convertToParamMap({ popularWindow: 'week' }));

    expect(isBrowseFiltered(paged.state)).toBe(false);
    expect(isBrowseFiltered(week.state)).toBe(false);
    expect(hasActiveBrowseFilters(week.state)).toBe(true);
    expect(browseRequestParams(week.state)).toEqual({ page: 1, popularWindow: 'week' });
  });

  it('emits only explicit filters and lets the backend choose all-time Discover', () => {
    const result = normalizeBrowseQuery(convertToParamMap({ genreId: '878', sortBy: 'vote_average.desc' }));

    expect(browseRequestParams(result.state)).toEqual({
      page: 1,
      genreId: 878,
      sortBy: 'vote_average.desc',
    });
    expect(browseRequestParams(result.state)).not.toHaveProperty('popularWindow');
    expect(isBrowseFiltered(result.state)).toBe(true);
  });

  it('restores every canonical filter without inventing others', () => {
    const result = normalizeBrowseQuery(convertToParamMap({
      page: '2',
      popularWindow: 'month',
      decade: '2020',
      genreId: '878',
      minRating: '7.5',
      sortBy: 'primary_release_date.desc',
    }));

    expect(result.errors).toEqual([]);
    expect(browseRequestParams(result.state)).toEqual({
      page: 2,
      popularWindow: 'month',
      decade: 2020,
      genreId: 878,
      minRating: 7.5,
      sortBy: 'primary_release_date.desc',
    });
  });

  it('allows an explicit year or decade to coexist with and override a popular window', () => {
    const result = normalizeBrowseQuery(convertToParamMap({
      year: '2024',
      popularWindow: 'week',
    }));

    expect(result.errors).toEqual([]);
    expect(browseRequestParams(result.state)).toEqual({
      page: 1,
      popularWindow: 'week',
      year: 2024,
    });
  });

  it.each([
    ['popular', 'all_time'],
    ['trending', 'week'],
  ])('normalizes legacy category %s to popularWindow=%s', (category, window) => {
    const result = normalizeBrowseQuery(convertToParamMap({ category, page: '2', campaign: 'shared' }));

    expect(result.changed).toBe(true);
    expect(result.state.popularWindow).toBe(window);
    expect(result.queryParams).toEqual({
      page: '2',
      popularWindow: window,
      campaign: 'shared',
    });
    expect(result.queryParams).not.toHaveProperty('category');
  });

  it('normalizes top-rated and retains date-feed aliases that still need backend mapping', () => {
    const top = normalizeBrowseQuery(convertToParamMap({ category: 'top-rated' }));
    const upcoming = normalizeBrowseQuery(convertToParamMap({ category: 'upcoming', page: '3' }));
    const onAir = normalizeBrowseQuery(convertToParamMap({ category: 'on-the-air' }));

    expect(top.queryParams).toEqual({ sortBy: 'vote_average.desc' });
    expect(upcoming.queryParams).toEqual({ category: 'upcoming', page: '3' });
    expect(onAir.queryParams).toEqual({ category: 'on-the-air' });
  });

  it.each([
    ['rating', 'vote_average.asc'],
    ['date', 'primary_release_date.asc'],
    ['title', 'title.asc'],
  ])('uses the backend ASC default for legacy sortBy=%s without sortOrder', (legacy, canonical) => {
    const result = normalizeBrowseQuery(convertToParamMap({ sortBy: legacy }));

    expect(result.errors).toEqual([]);
    expect(result.state.sortBy).toBe(canonical);
    expect(result.queryParams).toEqual({ sortBy: canonical });
    expect(normalizeBrowseQuery(convertToParamMap(result.queryParams)).changed).toBe(false);
  });

  it('honors explicit legacy sortOrder and rating_desc', () => {
    expect(normalizeBrowseQuery(convertToParamMap({ sortBy: 'rating', sortOrder: 'desc' })).state.sortBy)
      .toBe('vote_average.desc');
    expect(normalizeBrowseQuery(convertToParamMap({ sortBy: 'date', sortOrder: 'desc' })).state.sortBy)
      .toBe('primary_release_date.desc');
    expect(normalizeBrowseQuery(convertToParamMap({ sortBy: 'title', sortOrder: 'desc' })).state.sortBy)
      .toBe('title.desc');
    expect(normalizeBrowseQuery(convertToParamMap({ sortBy: 'rating_desc' })).state.sortBy)
      .toBe('vote_average.desc');
  });

  it('does not alter canonical dotted sort values', () => {
    const result = normalizeBrowseQuery(convertToParamMap({ sortBy: 'popularity.desc' }));

    expect(result.changed).toBe(false);
    expect(result.state.sortBy).toBe('popularity.desc');
  });

  it('retains exact-range aliases but rejects date conflicts without a request-ready state', () => {
    const range = normalizeBrowseQuery(convertToParamMap({ yearFrom: '2000', yearTo: '2009', page: '2' }));
    const conflict = normalizeBrowseQuery(convertToParamMap({
      yearFrom: '2000',
      yearTo: '2009',
      decade: '2020',
    }));

    expect(range.queryParams).toEqual({ yearFrom: '2000', yearTo: '2009', page: '2' });
    expect(conflict.errors.join(' ')).toContain('cannot be combined');
    expect(conflict.changed).toBe(false);
  });

  it.each([
    [{ page: '501' }, 'Page'],
    [{ page: '1.5' }, 'Page'],
    [{ popularWindow: 'day' }, 'Popular window'],
    [{ year: '20x4' }, 'Year'],
    [{ decade: '2024' }, 'Decade'],
    [{ genreId: '-2' }, 'Genre'],
    [{ minRating: '11' }, 'Minimum rating'],
    [{ sortBy: 'unknown' }, 'sort value'],
  ])('rejects invalid URL values safely: %j', (query, message) => {
    const result = normalizeBrowseQuery(convertToParamMap(query));

    expect(result.errors.join(' ')).toContain(message);
    expect(result.changed).toBe(false);
  });

  it('rejects year XOR decade violations and legacy category conflicts', () => {
    expect(normalizeBrowseQuery(convertToParamMap({ year: '2024', decade: '2020' })).errors.join(' '))
      .toContain('either year or decade');
    expect(normalizeBrowseQuery(convertToParamMap({
      category: 'top-rated',
      sortBy: 'rating',
    })).errors.join(' ')).toContain('conflicts');
  });

  it('clears only browse params and preserves unrelated shared-url state', () => {
    expect(clearBrowseQueryParams({
      genreId: '878',
      page: '3',
      sortOrder: 'asc',
      campaign: 'friend',
    })).toEqual({ campaign: 'friend' });
  });
});

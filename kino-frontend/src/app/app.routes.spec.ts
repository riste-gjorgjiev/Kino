import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, RedirectFunction, Router, RouterStateSnapshot, UrlTree, convertToParamMap, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { authGuard } from './core/auth/auth.guard';

describe('App routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('keeps discovery routes public and private routes guarded', () => {
    const publicPaths = ['', 'films', 'shows', 'search', 'lists', 'reviews', 'person/:id', 'movies/details/:id', 'tv/details/:id'];
    for (const path of publicPaths) {
      expect(routes.find(route => route.path === path)?.canActivate, path).toBeUndefined();
    }

    expect(routes.find(route => route.path === 'profile')?.canActivate).toEqual([authGuard]);
    expect(routes.find(route => route.path === 'watchlist')?.canActivate).toEqual([authGuard]);
    expect(routes.find(route => route.path === 'activity')?.canActivate).toEqual([authGuard]);
    expect(routes.find(route => route.path === 'diary')?.canActivate?.[0]).toBe(authGuard);
    expect(routes.find(route => route.path === 'journal')?.canActivate?.[0]).toBe(authGuard);
    expect(routes.find(route => route.path === 'favorites')?.canActivate?.[0]).toBe(authGuard);
    expect(routes.find(route => route.path === 'ratings')?.canActivate?.[0]).toBe(authGuard);
  });

  it('redirects legacy movie categories with compatibility query state', () => {
    const redirect = routes.find(route => route.path === 'movies/:category')?.redirectTo as RedirectFunction;
    const snapshot = {
      paramMap: convertToParamMap({ category: 'top-rated' }),
      queryParams: { page: '2', sortBy: 'rating' },
    } as unknown as ActivatedRouteSnapshot;

    const tree = TestBed.runInInjectionContext(() => redirect(snapshot)) as UrlTree;
    const router = TestBed.inject(Router);

    expect(router.serializeUrl(tree)).toContain('/films?');
    expect(tree.queryParams).toEqual({ page: '2', sortBy: 'rating', category: 'top-rated' });
  });

  it('redirects Diary and legacy private aliases while preserving their query state', () => {
    const snapshot = {
      paramMap: convertToParamMap({}),
      queryParams: { year: '2026', mediaType: 'EPISODE', page: '2', campaign: 'abc' },
    } as unknown as ActivatedRouteSnapshot;
    const router = TestBed.inject(Router);
    const state = {} as RouterStateSnapshot;
    const diary = routes.find(route => route.path === 'diary')?.canActivate?.[1] as CanActivateFn;
    const diaryTree = TestBed.runInInjectionContext(() => diary(snapshot, state)) as UrlTree;
    expect(router.serializeUrl(diaryTree)).toBe('/profile?year=2026&mediaType=EPISODE&page=2&campaign=abc&tab=diary');

    const favorites = routes.find(route => route.path === 'favorites')?.canActivate?.[1] as CanActivateFn;
    const favoritesTree = TestBed.runInInjectionContext(() => favorites(snapshot, state)) as UrlTree;
    expect(favoritesTree.queryParams['tab']).toBe('likes');
    const ratings = routes.find(route => route.path === 'ratings')?.canActivate?.[1] as CanActivateFn;
    const ratingsTree = TestBed.runInInjectionContext(() => ratings(snapshot, state)) as UrlTree;
    expect(ratingsTree.queryParams['tab']).toBe('watched');
  });

  it('redirects legacy TV categories to Shows', () => {
    const redirect = routes.find(route => route.path === 'tv/:category')?.redirectTo as RedirectFunction;
    const snapshot = {
      paramMap: convertToParamMap({ category: 'on-the-air' }),
      queryParams: {},
    } as unknown as ActivatedRouteSnapshot;

    const tree = TestBed.runInInjectionContext(() => redirect(snapshot)) as UrlTree;

    expect(TestBed.inject(Router).serializeUrl(tree)).toBe('/shows?category=on-the-air');
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RedirectFunction, Router, UrlTree, convertToParamMap, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { authGuard } from './core/auth/auth.guard';

describe('App routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('keeps discovery routes public and private routes guarded', () => {
    const publicPaths = ['', 'films', 'shows', 'search', 'lists', 'person/:id', 'movies/details/:id', 'tv/details/:id'];
    for (const path of publicPaths) {
      expect(routes.find(route => route.path === path)?.canActivate, path).toBeUndefined();
    }

    expect(routes.find(route => route.path === 'profile')?.canActivate).toEqual([authGuard]);
    expect(routes.find(route => route.path === 'watchlist')?.canActivate).toEqual([authGuard]);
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

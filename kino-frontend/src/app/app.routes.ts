import { inject } from '@angular/core';
import { Routes, Router, type RedirectFunction } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';

function legacyListRedirect(destination: 'films' | 'shows'): RedirectFunction {
  return route => {
    const router = inject(Router);
    const category = route.paramMap.get('category') ?? 'popular';
    return router.createUrlTree(['/', destination], {
      queryParams: { ...route.queryParams, category },
    });
  };
}

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then(m => m.Home),
  },
  {
    path: 'films',
    data: { media: 'movies', category: 'popular' },
    loadComponent: () => import('./pages/media-list-page/media-list-page').then(m => m.MediaListPage),
  },
  {
    path: 'shows',
    data: { media: 'tv', category: 'popular' },
    loadComponent: () => import('./pages/media-list-page/media-list-page').then(m => m.MediaListPage),
  },
  {
    path: 'movies/details/:id',
    loadComponent: () => import('./pages/details/details').then(m => m.Details),
  },
  {
    path: 'tv/details/:id',
    loadComponent: () => import('./pages/details/details').then(m => m.Details),
  },
  {
    path: 'movies/:category',
    redirectTo: legacyListRedirect('films'),
  },
  {
    path: 'tv/:category',
    redirectTo: legacyListRedirect('shows'),
  },
  {
    path: 'person/:id',
    loadComponent: () => import('./pages/person/person').then(m => m.Person),
  },
  {
    path: 'search',
    loadComponent: () => import('./pages/search/search').then(m => m.Search),
  },
  {
    path: 'lists',
    loadComponent: () => import('./pages/lists/lists').then(m => m.Lists),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/auth/login/login').then(m => m.Login),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/auth/register/register').then(m => m.Register),
  },
  {
    path: 'watchlist',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/watchlist/watchlist').then(m => m.Watchlist),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/profile/profile').then(m => m.Profile),
  },
  { path: '**', redirectTo: '' },
];

import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { authGuard, guestGuard } from './auth.guard';
import { TokenStorage } from './token-storage';
import { UserDto } from '../models/auth.models';

const user: UserDto = { id: 1, email: 'a@b.c', displayName: 'A', role: 'USER', createdAt: '2026-01-01T00:00:00Z' };

function token(offsetSeconds: number): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp: Math.floor(Date.now() / 1000) + offsetSeconds }));
  return `h.${payload}.s`;
}

const route = {} as never;
const state = { url: '/profile' } as never;

describe('authGuard', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => localStorage.clear());

  it('allows signed-in users', () => {
    TokenStorage.save(token(3600), 'r', user);

    expect(TestBed.runInInjectionContext(() => authGuard(route, state))).toBe(true);
  });

  it('redirects signed-out users to /login with a returnUrl', () => {
    const result = TestBed.runInInjectionContext(() => authGuard(route, state));

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fprofile');
  });
});

describe('guestGuard', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => localStorage.clear());

  it('lets guests through', () => {
    expect(TestBed.runInInjectionContext(() => guestGuard(route, state))).toBe(true);
  });

  it('sends signed-in users to the home page', () => {
    TokenStorage.save(token(3600), 'r', user);

    const result = TestBed.runInInjectionContext(() => guestGuard(route, state));

    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/');
  });
});

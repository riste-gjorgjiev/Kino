import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService, isExpired } from './auth.service';
import { TokenStorage } from './token-storage';
import { AuthResponse, UserDto } from '../models/auth.models';
import { environment } from '../../../environments/environment';

const user: UserDto = {
  id: 1,
  email: 'riste@example.com',
  displayName: 'Riste',
  role: 'USER',
  createdAt: '2026-01-01T00:00:00Z',
};

const futureExp = Math.floor(Date.now() / 1000) + 3600;
const pastExp = Math.floor(Date.now() / 1000) - 3600;

function tokenWith(exp: number): string {
  const payload = btoa(JSON.stringify({ sub: '1', exp }));
  return `header.${payload}.signature`;
}

function response(accessExp = futureExp): AuthResponse {
  return {
    accessToken: tokenWith(accessExp),
    refreshToken: 'refresh-1',
    expiresInSeconds: 900,
    refreshExpiresInSeconds: 2592000,
    user,
  };
}

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [AuthService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('starts signed out', () => {
    expect(service.isAuthenticated()).toBe(false);
    expect(service.user()).toBeNull();
  });

  it('login stores tokens and user and flips isAuthenticated', () => {
    service.login({ email: user.email, password: 'password123' }).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/auth/login`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: user.email, password: 'password123' });
    request.flush(response());

    expect(service.isAuthenticated()).toBe(true);
    expect(service.user()?.displayName).toBe('Riste');
    expect(TokenStorage.accessToken).toBeTruthy();
    expect(TokenStorage.refreshToken).toBe('refresh-1');
    expect(TokenStorage.user?.email).toBe(user.email);
  });

  it('register posts to /auth/register', () => {
    service.register({ email: user.email, password: 'password123', displayName: 'Riste' }).subscribe();

    const request = http.expectOne(`${environment.apiUrl}/auth/register`);
    request.flush(response());

    expect(service.isAuthenticated()).toBe(true);
  });

  it('refresh sends the stored refresh token', () => {
    TokenStorage.save(tokenWith(pastExp), 'stored-refresh', user);

    service.refresh().subscribe();

    const request = http.expectOne(`${environment.apiUrl}/auth/refresh`);
    expect(request.request.body).toEqual({ refreshToken: 'stored-refresh' });
    request.flush(response());
    expect(service.isAuthenticated()).toBe(true);
  });

  it('refresh throws synchronously without a stored token', () => {
    expect(() => service.refresh()).toThrowError();
  });

  it('logout clears the session and notifies the server', () => {
    TokenStorage.save(tokenWith(futureExp), 'stored-refresh', user);
    service.logout();

    const request = http.expectOne(`${environment.apiUrl}/auth/logout`);
    expect(request.request.body).toEqual({ refreshToken: 'stored-refresh' });
    request.flush(null);

    expect(service.isAuthenticated()).toBe(false);
    expect(TokenStorage.accessToken).toBeNull();
  });

  it('clearSession wipes storage even without a server call', () => {
    TokenStorage.save(tokenWith(futureExp), 'r', user);

    service.clearSession();

    expect(TokenStorage.accessToken).toBeNull();
    expect(TokenStorage.refreshToken).toBeNull();
    expect(service.user()).toBeNull();
  });
});

describe('isExpired', () => {
  it('detects expired and valid tokens', () => {
    expect(isExpired(tokenWith(pastExp))).toBe(true);
    expect(isExpired(tokenWith(futureExp))).toBe(false);
  });

  it('treats malformed tokens as expired', () => {
    expect(isExpired('not-a-jwt')).toBe(true);
    expect(isExpired('')).toBe(true);
    expect(isExpired('a.%%%.c')).toBe(true);
  });
});

import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest, UserDto } from '../models/auth.models';
import { TokenStorage } from './token-storage';

interface JwtPayload {
  exp?: number;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly tokenSignal = signal<string | null>(TokenStorage.accessToken);
  private readonly userSignal = signal<UserDto | null>(TokenStorage.user);

  readonly user = this.userSignal.asReadonly();
  readonly accessToken = this.tokenSignal.asReadonly();
  /** True when a non-expired access token is present. */
  readonly isAuthenticated = computed(() => {
    const token = this.tokenSignal();
    return token !== null && !isExpired(token);
  });

  register(request: RegisterRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/register`, request)
      .pipe(tap(response => this.apply(response)));
  }

  login(request: LoginRequest): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login`, request)
      .pipe(tap(response => this.apply(response)));
  }

  /**
   * Exchanges the stored refresh token for a new pair. Used by the HTTP interceptor
   * on a 401 and by the app bootstrap to restore a session across reloads.
   */
  refresh(): Observable<AuthResponse> {
    const refreshToken = TokenStorage.refreshToken;
    if (!refreshToken) {
      throw new Error('No refresh token stored');
    }
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/refresh`, { refreshToken })
      .pipe(tap(response => this.apply(response)));
  }

  logout(): void {
    const refreshToken = TokenStorage.refreshToken;
    if (refreshToken) {
      // Best-effort: the local session is cleared even if the server call fails.
      this.http
        .post<void>(`${environment.apiUrl}/auth/logout`, { refreshToken })
        .subscribe({ error: () => undefined });
    }
    this.clearSession();
  }

  clearSession(): void {
    TokenStorage.clear();
    this.tokenSignal.set(null);
    this.userSignal.set(null);
    // Elements (interceptor, guards, sign-out) share this reset point.
    this.sessionCleared.next();
  }

  /** Emits whenever the session is cleared, so user-scoped state can reset. */
  readonly sessionCleared = new Subject<void>();

  /** Emits on sign-in, registration and refresh, so user-scoped data can be loaded. */
  readonly sessionStarted = new Subject<void>();

  private apply(response: AuthResponse): void {
    TokenStorage.save(response.accessToken, response.refreshToken, response.user);
    this.tokenSignal.set(response.accessToken);
    this.userSignal.set(response.user);
    this.sessionStarted.next();
  }
}

/**
 * Reads {@code exp} from the JWT payload. Unreadable tokens count as expired.
 */
export function isExpired(token: string, now: number = Date.now()): boolean {
  const payload = decodePayload(token);
  if (!payload || typeof payload.exp !== 'number') {
    return true;
  }
  return payload.exp * 1000 <= now;
}

function decodePayload(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return JSON.parse(atob(padded)) as JwtPayload;
  } catch {
    return null;
  }
}

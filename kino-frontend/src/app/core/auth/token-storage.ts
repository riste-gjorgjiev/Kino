import { UserDto } from '../models/auth.models';

const ACCESS_TOKEN_KEY = 'kino.auth.accessToken';
const REFRESH_TOKEN_KEY = 'kino.auth.refreshToken';
const USER_KEY = 'kino.auth.user';

/**
 * Persists the session in localStorage so a reload keeps the user signed in.
 *
 * <p>Token theft through XSS is a known limitation of this phase; access tokens
 * are short-lived (15 min) and refresh tokens rotate, which bounds the damage.</p>
 */
export class TokenStorage {
  static get accessToken(): string | null {
    return safeGet(ACCESS_TOKEN_KEY);
  }

  static get refreshToken(): string | null {
    return safeGet(REFRESH_TOKEN_KEY);
  }

  static get user(): UserDto | null {
    const raw = safeGet(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserDto;
    } catch {
      return null;
    }
  }

  static save(accessToken: string, refreshToken: string, user: UserDto): void {
    safeSet(ACCESS_TOKEN_KEY, accessToken);
    safeSet(REFRESH_TOKEN_KEY, refreshToken);
    safeSet(USER_KEY, JSON.stringify(user));
  }

  static saveAccessToken(accessToken: string, user: UserDto): void {
    safeSet(ACCESS_TOKEN_KEY, accessToken);
    safeSet(USER_KEY, JSON.stringify(user));
  }

  static clear(): void {
    safeRemove(ACCESS_TOKEN_KEY);
    safeRemove(REFRESH_TOKEN_KEY);
    safeRemove(USER_KEY);
  }
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function safeGet(key: string): string | null {
  return storage()?.getItem(key) ?? null;
}

function safeSet(key: string, value: string): void {
  storage()?.setItem(key, value);
}

function safeRemove(key: string): void {
  storage()?.removeItem(key);
}

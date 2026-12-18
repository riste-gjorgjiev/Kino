import { returnUrlQuery, sanitizeReturnUrl } from './return-url';

describe('return URL helpers', () => {
  it('preserves local paths, query parameters and fragments', () => {
    expect(sanitizeReturnUrl('/movies/details/1?foo=bar#cast')).toBe('/movies/details/1?foo=bar#cast');
  });

  it('rejects external, protocol-relative and malformed destinations', () => {
    expect(sanitizeReturnUrl('https://evil.example')).toBe('/');
    expect(sanitizeReturnUrl('//evil.example')).toBe('/');
    expect(sanitizeReturnUrl('/\\evil.example')).toBe('/');
    expect(sanitizeReturnUrl('javascript:alert(1)')).toBe('/');
  });

  it('adds the current URL to auth links', () => {
    expect(returnUrlQuery('/films?category=top-rated')).toEqual({
      returnUrl: '/films?category=top-rated',
    });
  });

  it('does not create auth-page return loops or redundant root returns', () => {
    expect(returnUrlQuery('/')).toEqual({});
    expect(returnUrlQuery('/login?returnUrl=%2Ffilms')).toEqual({});
    expect(returnUrlQuery('/register')).toEqual({});
  });
});

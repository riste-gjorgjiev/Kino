/** Return only a local Angular URL, never an external or protocol-relative one. */
export function sanitizeReturnUrl(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return fallback;
  }

  try {
    const base = 'https://kino.local';
    const parsed = new URL(value, base);
    if (parsed.origin !== base) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/** Auth pages should not redirect back to themselves after authentication. */
export function returnUrlQuery(currentUrl: string): Record<string, string> {
  const path = currentUrl.split(/[?#]/, 1)[0];
  const returnUrl = sanitizeReturnUrl(currentUrl);
  return path === '/login' || path === '/register' || returnUrl === '/'
    ? {}
    : { returnUrl };
}

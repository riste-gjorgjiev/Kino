const TMDB_IMAGE_URL = /^(https?:\/\/image\.tmdb\.org\/t\/p\/)(w\d+|original)(\/.*)$/;

/** Upgrade small TMDB images for full-width heroes without downscaling originals. */
export function toHighResBackdropUrl(url: string | null | undefined): string | null {
  if (!url) return null;

  const match = url.match(TMDB_IMAGE_URL);
  if (!match || match[2] === 'original') return url;

  return `${match[1]}w1280${match[3]}`;
}

import { toHighResBackdropUrl } from './tmdb-image';

describe('toHighResBackdropUrl', () => {
  it('upgrades small TMDB backdrop images to w1280', () => {
    expect(toHighResBackdropUrl('https://image.tmdb.org/t/p/w500/backdrop.jpg'))
      .toBe('https://image.tmdb.org/t/p/w1280/backdrop.jpg');
    expect(toHighResBackdropUrl('https://image.tmdb.org/t/p/w780/backdrop.jpg'))
      .toBe('https://image.tmdb.org/t/p/w1280/backdrop.jpg');
  });

  it('preserves original, current high-resolution, and non-TMDB URLs', () => {
    const original = 'https://image.tmdb.org/t/p/original/backdrop.jpg';
    const highRes = 'https://image.tmdb.org/t/p/w1280/backdrop.jpg';
    const custom = 'https://mock.local/backdrop.jpg';

    expect(toHighResBackdropUrl(original)).toBe(original);
    expect(toHighResBackdropUrl(highRes)).toBe(highRes);
    expect(toHighResBackdropUrl(custom)).toBe(custom);
  });

  it('handles missing URLs', () => {
    expect(toHighResBackdropUrl(null)).toBeNull();
    expect(toHighResBackdropUrl(undefined)).toBeNull();
  });
});

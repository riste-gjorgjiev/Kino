import { storedDetailLink, storedDetailQueryParams, storedMediaCard, storedTarget } from './stored-media.models';

const episode = {
  id: 999,
  itemType: 'EPISODE' as const,
  mediaType: 'TV' as const,
  tmdbId: 1396,
  detailId: 1396,
  title: 'Breaking Bad',
  posterUrl: null,
  releaseDate: '2008-01-20',
  seasonNumber: 1,
  episodeNumber: 2,
};

describe('stored media adapters', () => {
  it('uses TMDB targets and detail links, never the database row id', () => {
    expect(storedTarget(episode)).toEqual({
      mediaType: 'EPISODE', tmdbId: 1396, seasonNumber: 1, episodeNumber: 2,
    });
    expect(storedDetailLink(episode)).toEqual(['/tv/details', 1396]);
    expect(storedDetailQueryParams(episode)).toEqual({ seasonNumber: 1, episodeNumber: 2 });
    expect(storedMediaCard(episode).id).toBe(1396);
    expect(storedMediaCard(episode).id).not.toBe(999);
  });

  it('uses release metadata and an intentional unknown-title fallback', () => {
    expect(storedMediaCard({ ...episode, title: null }).title).toBe('Unknown title');
    expect(storedDetailQueryParams({ ...episode, itemType: 'TV' })).toEqual({});
  });
});

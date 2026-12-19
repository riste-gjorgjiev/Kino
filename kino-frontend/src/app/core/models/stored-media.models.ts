import { MediaCardDto, MediaType } from './media-card.dto';
import { PersonalTarget } from './personal.models';
import { MediaItemType } from './watchlist.models';

/** Common identity/snapshot fields on watchlist, Like, watched, review and diary rows. */
export interface StoredMediaRow {
  itemType: MediaItemType;
  mediaType: MediaType;
  /** TMDB target id used by personal writes; never the database row id. */
  tmdbId: number;
  /** Movie/show detail id used by Angular detail links. */
  detailId: number;
  title: string | null;
  subtitle?: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  rating?: number | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

export type StoredTargetRow = {
  itemType: string;
  mediaType?: MediaType;
  tmdbId: number;
  seasonNumber: number | null;
  episodeNumber: number | null;
};

/** Builds a personal target from TMDB identity, retaining episode coordinates. */
export function storedTarget(row: StoredTargetRow): PersonalTarget | null {
  if (row.itemType === 'EPISODE') {
    return {
      mediaType: 'EPISODE',
      tmdbId: row.tmdbId,
      seasonNumber: row.seasonNumber,
      episodeNumber: row.episodeNumber,
    };
  }
  const mediaType = row.itemType === 'MOVIE' || row.itemType === 'TV'
    ? row.itemType
    : row.mediaType === 'MOVIE' || row.mediaType === 'TV' ? row.mediaType : null;
  return mediaType ? { mediaType, tmdbId: row.tmdbId } : null;
}

/** Detail routes use detailId, while personal targets above use tmdbId. */
export function storedDetailLink(row: StoredMediaRow): unknown[] {
  const id = row.detailId || row.tmdbId;
  if (row.mediaType === 'MOVIE' || row.itemType === 'MOVIE') return ['/movies/details', id];
  if (row.mediaType === 'PERSON') return ['/person', id];
  return ['/tv/details', id];
}

/** Episode deep links select the exact season/episode on the parent show page. */
export function storedDetailQueryParams(row: StoredMediaRow): Record<string, number> {
  if (row.itemType === 'EPISODE' && row.seasonNumber != null && row.episodeNumber != null) {
    return { seasonNumber: row.seasonNumber, episodeNumber: row.episodeNumber };
  }
  return {};
}

/** Adapts a stored row without ever substituting its database id for a TMDB id. */
export function storedMediaCard(row: StoredMediaRow): MediaCardDto {
  return {
    id: row.detailId || row.tmdbId,
    mediaType: row.mediaType,
    title: row.title || 'Unknown title',
    posterUrl: row.posterUrl,
    rating: row.rating ?? null,
    date: row.releaseDate,
  };
}

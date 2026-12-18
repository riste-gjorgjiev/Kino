import { MediaCardDto, MediaType } from './media-card.dto';
import { MediaItemType } from './watchlist.models';

export interface HomeHeroDto {
  id: number;
  mediaType: MediaType;
  title: string;
  releaseYear: number | null;
  backdropUrl: string | null;
  tagline: string | null;
  directors: string[];
}

export interface HomeLandingDto {
  hero: HomeHeroDto | null;
  popular: MediaCardDto[];
}

export type HomeActivityType = 'RATING' | 'REVIEW';

export interface HomeActivityDto {
  itemType: MediaItemType;
  mediaType: MediaType;
  tmdbId: number;
  detailId: number;
  title: string;
  subtitle: string | null;
  posterUrl: string | null;
  releaseDate: string | null;
  activityType: HomeActivityType;
  activityAt: string;
  score: number | null;
  seasonNumber: number | null;
  episodeNumber: number | null;
}

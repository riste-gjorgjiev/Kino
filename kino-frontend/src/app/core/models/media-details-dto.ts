import { CastDto } from './cast-dto';
import { KeywordDto } from './keyword-dto';
import { MediaCardDto, MediaType } from './media-card.dto';
import { VideoDto } from './video-dto';
import { CrewGroupDto } from './crew-dto';

export interface MediaDetailsDto{
  id: number
  mediaType: MediaType;
  title: string;
  tagline: string | null;
  overview: string | null;

  posterUrl: string | null;
  backdropUrl: string | null;

  rating: number | null;
  date: string | null;
  genres: string[];
  runtimeMinutes: number | null;
  status: string | null;
  originalLanguage: string | null;
  creator: string | null;
  directors: string[];
  /** Grouped full credits added in S5; optional only for older test fixtures. */
  crew?: CrewGroupDto[];
  spokenLanguages?: string[];
  productionCountries?: string[];
  imdbId?: string | null;
  cast: CastDto[];
  videos: VideoDto[];
  keywords: KeywordDto[];
  recommendations: MediaCardDto[];
  /** The viewer's state; null or absent for anonymous visitors. */
  personal?: import('./watchlist.models').PersonalState | null;
}

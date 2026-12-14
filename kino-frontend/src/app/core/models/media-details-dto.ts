import { CastDto } from './cast-dto';
import { KeywordDto } from './keyword-dto';
import { MediaCardDto, MediaType } from './media-card.dto';
import { VideoDto } from './video-dto';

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
  cast: CastDto[];
  videos: VideoDto[];
  keywords: KeywordDto[];
  recommendations: MediaCardDto[];
  /** The viewer's state; null or absent for anonymous visitors. */
  personal?: import('./watchlist.models').PersonalState | null;
}

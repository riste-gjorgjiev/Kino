export type MediaType = 'MOVIE' | 'TV' | 'PERSON';

export interface MediaCardDto {
  id: number;
  mediaType: MediaType;
  title: string;
  posterUrl: string | null;
  rating: number | null;
  date: string | null;
}

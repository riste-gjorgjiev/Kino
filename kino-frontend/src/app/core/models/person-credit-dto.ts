export interface PersonCreditRoleDto {
  /** The backend credit row id. Aggregated credits can contain several rows. */
  creditId: string | null;
  type: 'CAST' | 'CREW';
  character: string | null;
  department: string | null;
  job: string | null;
}

/**
 * One unique movie/TV title in a person's filmography.
 *
 * `roles` contains every cast/crew row for the title; `character` is retained
 * for compatibility with the original, single-role response shape.
 */
export interface PersonCreditDto {
  id: number;
  mediaType: 'MOVIE' | 'TV';
  title: string | null;
  posterUrl: string | null;
  rating: number | null;
  date: string | null;
  character: string | null;
  popularity: number | null;
  roles: PersonCreditRoleDto[];
}

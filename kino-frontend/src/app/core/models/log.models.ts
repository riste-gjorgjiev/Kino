import { MediaSnapshot, PersonalState } from './watchlist.models';
import { PersonalTarget } from './personal.models';
import { ReviewDto } from './review.models';

/** A diary row returned by POST /logs. WATCH rows never appear in public review reads. */
export type DiaryEntryDto = ReviewDto & {
  entryType?: 'WATCH' | 'REVIEW';
  type?: 'WATCH' | 'REVIEW';
};

export interface PersonalResponseDto {
  target: PersonalTarget;
  snapshot: MediaSnapshot;
  personal: PersonalState;
}

export interface LogRequest {
  mediaType: PersonalTarget['mediaType'];
  tmdbId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  watchedOn?: string | null;
  rewatch?: boolean;
  /** Null with clearRating=false leaves the existing score unchanged. */
  rating?: number | null;
  clearRating?: boolean;
  /** True adds, false removes, and null leaves the current Like unchanged. */
  favorite?: boolean | null;
  reviewBody?: string;
}

export interface LogResponseDto extends PersonalResponseDto {
  diaryEntry: DiaryEntryDto | null;
  diaryEntryType?: 'REVIEW' | 'WATCH' | null;
  removedFromWatchlist: boolean;
}

export interface LogModalRequest {
  /** Null for the global "log a film or show" flow, where the title is picked first. */
  target: PersonalTarget | null;
  snapshot: MediaSnapshot | null;
  personal: PersonalState | null;
}

export interface LogSavedEvent {
  target: PersonalTarget;
  result: LogResponseDto;
  /** True only for a textual REVIEW, never for a dated WATCH-only row. */
  reviewCreated: boolean;
}

export function isReviewDiaryEntry(entry: DiaryEntryDto | null, submittedBody = ''): boolean {
  if (!entry) return false;
  const kind = entry.entryType ?? entry.type;
  return kind ? kind === 'REVIEW' : (entry.body ?? submittedBody).trim().length > 0;
}
